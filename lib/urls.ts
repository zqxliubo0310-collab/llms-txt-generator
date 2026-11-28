import { bareHostname } from "@/lib/ssrf";

const ASSET_EXTENSIONS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "svg",
  "ico",
  "avif",
  "bmp",
  "css",
  "js",
  "mjs",
  "map",
  "json",
  "xml",
  "txt",
  "pdf",
  "zip",
  "gz",
  "tgz",
  "mp4",
  "mp3",
  "wav",
  "webm",
  "ogg",
  "woff",
  "woff2",
  "ttf",
  "eot",
  "otf",
  "rss",
  "atom",
  "webmanifest",
]);

export function stripTracking(url: URL): void {
  for (const key of [...url.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (
      lower.startsWith("utm_") ||
      lower === "gclid" ||
      lower === "fbclid" ||
      lower === "mc_cid" ||
      lower === "mc_eid"
    ) {
      url.searchParams.delete(key);
    }
  }
}

export function canonicalUrl(input: string | URL): URL {
  const url = typeof input === "string" ? new URL(input) : new URL(input.toString());
  url.hash = "";
  url.hostname = bareHostname(url.hostname);
  if (
    (url.protocol === "https:" && url.port === "443") ||
    (url.protocol === "http:" && url.port === "80")
  ) {
    url.port = "";
  }
  stripTracking(url);
  if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
    url.pathname = url.pathname.slice(0, -1);
  }
  return url;
}

export function canonicalUrlString(input: string | URL): string {
  return canonicalUrl(input).toString();
}

export function sameSite(left: URL, right: URL): boolean {
  const host = (url: URL) => bareHostname(url.hostname).replace(/^www\./, "");
  return host(left) === host(right);
}

export function hasAssetExtension(pathname: string): boolean {
  const last = pathname.split("/").pop() ?? "";
  const dot = last.lastIndexOf(".");
  if (dot <= 0) return false;
  return ASSET_EXTENSIONS.has(last.slice(dot + 1).toLowerCase());
}

export function looksLikeHtml(contentType: string, body: string): boolean {
  if (/text\/html|application\/xhtml\+xml/i.test(contentType)) return true;
  if (contentType && !/text\/plain/i.test(contentType)) return false;
  const head = body.slice(0, 600).toLowerCase();
  return (
    head.includes("<!doctype html") ||
    head.includes("<html") ||
    head.includes("<head") ||
    head.includes("<body")
  );
}
