export const USER_AGENT =
  "llms-txt-generator/1.0 (+https://llmstxt.org; static HTML crawl for an llms.txt draft)";

export const MAX_PAGES = 40;
export const MAX_BLOG_POSTS = 8;
export const MAX_SITEMAP_FILES = 4;
export const MAX_RESPONSE_BYTES = 1_000_000;
export const REQUEST_TIMEOUT_MS = 8_000;
export const CRAWL_TIMEOUT_MS = 22_000;
export const MAX_REDIRECTS = 5;
export const CRAWL_CONCURRENCY = 4;

export const HTML_ACCEPT = "text/html,application/xhtml+xml;q=0.9";
export const ROBOTS_ACCEPT = "text/plain,text/html;q=0.5,*/*;q=0.2";
export const SITEMAP_ACCEPT = "application/xml,text/xml,text/plain;q=0.8,*/*;q=0.2";

export const BLOCKED_ADDRESS_MESSAGE =
  "That address is not a public website. Local and private network addresses are blocked.";

export const JS_HEAVY_MESSAGE =
  "This site looks JavaScript-rendered, or it returned a bot check. Version 1 reads static HTML only, so it cannot reliably generate a file for this kind of site. Shopify storefronts and other app shells often come back nearly empty.";
