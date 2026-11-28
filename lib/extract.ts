import { load, type Cheerio, type CheerioAPI } from "cheerio";
import type { AnyNode } from "domhandler";

import { oneLine } from "@/lib/text";

export type ExtractedPage = {
  url: string;
  siteName: string;
  title: string;
  description: string;
  h1: string;
  text: string;
  textTruncated: boolean;
  links: string[];
  jsShell: boolean;
};

const BLOCK_SELECTOR = "h1, h2, h3, h4, p, li, blockquote, pre, figcaption";
const TEXT_LIMIT = 4000;

function blockText($: CheerioAPI, root: Cheerio<AnyNode>): { text: string; truncated: boolean } {
  const lines: string[] = [];
  const seen = new Set<string>();
  for (const node of root.find(BLOCK_SELECTOR).toArray()) {
    if ($(node).find(BLOCK_SELECTOR).length > 0) continue;
    const line = oneLine($(node).text());
    if (line.length < 2 || seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  const joined = lines.length > 0 ? lines.join("\n\n") : oneLine(root.text());
  return {
    text: joined.slice(0, TEXT_LIMIT).trim(),
    truncated: joined.length > TEXT_LIMIT,
  };
}

function resolveLink(pageUrl: string, href: string): string | null {
  const trimmed = href.trim();
  if (!trimmed || /^(#|mailto:|tel:|javascript:|data:)/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed, pageUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

export function detectJsShell(html: string, text: string): boolean {
  if (text.trim().length >= 80) return false;
  const sample = html.slice(0, 30_000).toLowerCase();
  const shopify = sample.includes("cdn.shopify.com") || sample.includes("shopify.theme");
  const emptyRoot = /<div[^>]+id=["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i.test(html);
  const challenge =
    sample.includes("cf-browser-verification") ||
    sample.includes("just a moment") ||
    sample.includes("attention required");
  const scriptCount = (html.match(/<script\b/gi) ?? []).length;
  return shopify || emptyRoot || challenge || scriptCount >= 8;
}

export function extractHtml(html: string, pageUrl: string): ExtractedPage {
  const $ = load(html);
  const siteName = oneLine($('meta[property="og:site_name"]').attr("content"));
  const title =
    oneLine($("title").first().text()) ||
    oneLine($('meta[property="og:title"]').attr("content")) ||
    oneLine($("h1").first().text());
  const description =
    oneLine($('meta[name="description"]').attr("content")) ||
    oneLine($('meta[property="og:description"]').attr("content"));
  const h1 = oneLine($("h1").first().text());

  const links: string[] = [];
  $("a[href]").each((_, element) => {
    if (links.length >= 80) return;
    const href = $(element).attr("href");
    if (!href) return;
    const absolute = resolveLink(pageUrl, href);
    if (absolute) links.push(absolute);
  });

  $("script, style, noscript, svg, iframe, template, canvas").remove();
  const candidates = [$("main").first(), $("article").first(), $("[role='main']").first()];
  let text = "";
  let textTruncated = false;
  for (const candidate of candidates) {
    if (!candidate.length) continue;
    const block = blockText($, candidate);
    if (block.text.length > text.length) {
      text = block.text;
      textTruncated = block.truncated;
    }
  }
  if (text.length < 40) {
    const body = $("body").clone();
    body.find("nav, footer, header").remove();
    const block = blockText($, body.length ? body : $.root());
    text = block.text;
    textTruncated = block.truncated;
  }

  return {
    url: pageUrl,
    siteName,
    title,
    description,
    h1,
    text,
    textTruncated,
    links,
    jsShell: detectJsShell(html, text),
  };
}
