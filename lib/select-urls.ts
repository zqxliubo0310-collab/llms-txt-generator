import { canonicalUrl, canonicalUrlString, hasAssetExtension, sameSite } from "@/lib/urls";

const KEY_PATH =
  /\/(about|pricing|price|prices|product|products|features|feature|docs|doc|documentation|guide|guides|help|support|contact|faq|services|solutions|customers|use-cases|blog|news)(\/|$)/i;

const SKIP_PATH =
  /\/(wp-admin|wp-json|xmlrpc\.php|cdn-cgi|cart|checkout|account|login|signin|sign-in|signup|sign-up|register|search)(\/|$)/i;

export function isBlogPost(url: URL): boolean {
  const parts = url.pathname.split("/").filter(Boolean);
  const index = parts.findIndex((part) =>
    ["blog", "posts", "news", "articles"].includes(part.toLowerCase()),
  );
  return index >= 0 && index < parts.length - 1;
}

export function scoreUrl(url: URL, start: URL): number {
  let score = 0;
  const path = url.pathname.toLowerCase();
  if (canonicalUrlString(url) === canonicalUrlString(start)) score += 1000;
  const depth = path.split("/").filter(Boolean).length;
  score += Math.max(0, 24 - depth * 6);
  if (start.pathname !== "/" && path.startsWith(start.pathname.replace(/\/[^/]*$/, "/"))) {
    score += 12;
  }
  const hints: Array<[string, number]> = [
    ["pricing", 20],
    ["about", 18],
    ["docs", 18],
    ["documentation", 16],
    ["features", 16],
    ["product", 14],
    ["faq", 12],
    ["contact", 10],
    ["guide", 10],
    ["help", 8],
    ["blog", 4],
  ];
  for (const [hint, value] of hints) {
    if (path.includes(hint)) score += value;
  }
  if (SKIP_PATH.test(path)) score -= 40;
  if (isBlogPost(url)) score -= 8;
  return score;
}

export function isKeyPage(url: URL, start: URL): boolean {
  if (canonicalUrlString(url) === canonicalUrlString(start)) return true;
  if (isBlogPost(url)) return false;
  const path = url.pathname;
  if (path === "/") return true;
  const depth = path.split("/").filter(Boolean).length;
  if (KEY_PATH.test(path) && depth <= 2) return true;
  return depth === 1 && !SKIP_PATH.test(path);
}

export function selectPageUrls(options: {
  start: URL;
  candidates: string[];
  allows: (url: URL) => boolean;
  maxPages?: number;
  maxBlogPosts?: number;
}): { urls: string[]; skippedRobots: number } {
  const maxPages = options.maxPages ?? 40;
  const maxBlogPosts = options.maxBlogPosts ?? 8;
  const startKey = canonicalUrlString(options.start);
  const seen = new Set<string>();
  const items: Array<{ url: string; score: number; blog: boolean }> = [];
  let skippedRobots = 0;

  for (const candidate of [options.start.toString(), ...options.candidates]) {
    let parsed: URL;
    try {
      parsed = canonicalUrl(candidate);
    } catch {
      continue;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
    if (!sameSite(parsed, options.start)) continue;
    if (hasAssetExtension(parsed.pathname)) continue;
    if (SKIP_PATH.test(parsed.pathname)) continue;
    const key = parsed.toString();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!options.allows(parsed)) {
      if (key !== startKey) skippedRobots += 1;
      continue;
    }
    items.push({ url: key, score: scoreUrl(parsed, options.start), blog: isBlogPost(parsed) });
  }

  items.sort((left, right) => right.score - left.score || left.url.localeCompare(right.url));
  const chosen: Array<{ url: string; blog: boolean }> = [];
  let blogCount = 0;
  const startItem = items.find((item) => item.url === startKey);
  const rest = items.filter((item) => item.url !== startKey);
  if (startItem) chosen.push(startItem);
  for (const item of rest) {
    if (chosen.length >= maxPages) break;
    if (item.blog) {
      if (blogCount >= maxBlogPosts) continue;
      blogCount += 1;
    }
    chosen.push(item);
  }

  return { urls: chosen.map((item) => item.url), skippedRobots };
}
