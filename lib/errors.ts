export type CrawlErrorCode =
  | "invalid_url"
  | "blocked"
  | "timeout"
  | "page_timeout"
  | "robots"
  | "js_heavy"
  | "empty"
  | "http"
  | "redirects"
  | "network";

export class CrawlError extends Error {
  readonly code: CrawlErrorCode;

  constructor(code: CrawlErrorCode, message: string) {
    super(message);
    this.name = "CrawlError";
    this.code = code;
  }
}
