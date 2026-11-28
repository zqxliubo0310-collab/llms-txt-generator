import { assembleFiles, type FilePage } from "@/lib/assemble";
import {
  CRAWL_CONCURRENCY,
  CRAWL_TIMEOUT_MS,
  HTML_ACCEPT,
  JS_HEAVY_MESSAGE,
  MAX_PAGES,
  MAX_SITEMAP_FILES,
  ROBOTS_ACCEPT,
  SITEMAP_ACCEPT,
  USER_AGENT,
} from "@/lib/constants";
import { CrawlError } from "@/lib/errors";
import { extractHtml, type ExtractedPage } from "@/lib/extract";
import { createSafeFetcher } from "@/lib/fetch-safe";
import { allowAllRobots, parseRobots, type RobotsRules } from "@/lib/robots";
import { isKeyPage, selectPageUrls } from "@/lib/select-urls";
import { parseSitemap } from "@/lib/sitemap";
import { parsePublicUrl } from "@/lib/ssrf";
import type { FetchResult, GenerateResult, PageFetcher } from "@/lib/types";
import { canonicalUrlString, looksLikeHtml, sameSite } from "@/lib/urls";

type GenerateOptions = {
  fetcher?: PageFetcher;
  now?: Date;
  maxPages?: number;
  timeoutMs?: number;
};

function usable(page: ExtractedPage): boolean {
  return (
    page.text.trim().length >= 80 ||
    page.description.trim().length >= 40 ||
    (page.title.trim().length > 0 && page.text.trim().length >= 40)
  );
}

async function mapPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index]);
    }
  }
  const workers = Math.min(Math.max(limit, 1), Math.max(items.length, 1));
  if (items.length === 0) return results;
  await Promise.all(Array.from({ length: workers }, () => run()));
  return results;
}

async function loadRobots(origin: string, fetcher: PageFetcher): Promise<{
  rules: RobotsRules;
  warning?: string;
}> {
  const robotsUrl = new URL("/robots.txt", origin).toString();
  try {
    const response = await fetcher(robotsUrl, { accept: ROBOTS_ACCEPT });
    if (response.status === 404 || response.status === 410) return { rules: allowAllRobots() };
    if (response.status < 200 || response.status >= 300) {
      throw new CrawlError(
        "http",
        "robots.txt could not be fetched, so the crawl stopped before reading pages.",
      );
    }
    if (/<html[\s>]/i.test(response.body) && !/user-agent|disallow|sitemap/i.test(response.body)) {
      return { rules: allowAllRobots() };
    }
    return { rules: parseRobots(response.body, USER_AGENT) };
  } catch (error) {
    if (error instanceof CrawlError && error.code === "page_timeout") {
      throw new CrawlError("timeout", "robots.txt did not respond in time, so the crawl stopped.");
    }
    throw error;
  }
}

async function loadSitemapUrls(
  origin: string,
  seeds: string[],
  fetcher: PageFetcher,
  allows: (url: URL) => boolean,
  start: URL,
): Promise<{ urls: string[]; warnings: string[]; timedOut: boolean }> {
  const warnings: string[] = [];
  const queue = [...seeds];
  const seen = new Set<string>();
  const pages: string[] = [];
  let filesRead = 0;
  let indexWasLarge = false;
  let timedOut = false;

  if (queue.length === 0) queue.push(new URL("/sitemap.xml", origin).toString());

  while (queue.length > 0 && filesRead < MAX_SITEMAP_FILES) {
    const next = queue.shift();
    if (!next || seen.has(next)) continue;
    let parsed: URL;
    try {
      parsed = parsePublicUrl(next);
    } catch {
      continue;
    }
    if (!sameSite(parsed, start)) continue;
    seen.add(parsed.toString());
    filesRead += 1;
    let response: FetchResult;
    try {
      response = await fetcher(parsed.toString(), { accept: SITEMAP_ACCEPT });
    } catch (error) {
      if (error instanceof CrawlError && error.code === "timeout") {
        timedOut = true;
        warnings.push(
          "The crawl hit its time limit while reading a sitemap. Some URLs were left out.",
        );
        break;
      }
      if (error instanceof CrawlError && error.code === "blocked") {
        warnings.push("A sitemap link was skipped because it did not point at a public address.");
        continue;
      }
      warnings.push("A sitemap could not be fetched. The crawl used the pages it could still find.");
      continue;
    }
    if (response.status < 200 || response.status >= 300 || !response.body.includes("<loc")) {
      continue;
    }
    if (response.truncated) {
      warnings.push("A sitemap was larger than this version reads, so some URLs were left out.");
    }
    const document = parseSitemap(response.body);
    if (document.kind === "index") {
      const children = document.locs.filter((loc) => !seen.has(loc));
      if (children.length > MAX_SITEMAP_FILES) indexWasLarge = true;
      queue.push(...children.slice(0, MAX_SITEMAP_FILES));
      continue;
    }
    for (const loc of document.locs) {
      try {
        const url = parsePublicUrl(loc);
        if (!sameSite(url, start) || !allows(url)) continue;
        pages.push(url.toString());
      } catch {
        continue;
      }
    }
  }

  if (indexWasLarge || (!timedOut && queue.length > 0)) {
    warnings.push("The sitemap index was large. Only the first few sitemap files were read.");
  }
  return { urls: pages, warnings, timedOut };
}

function assignSections(pages: ExtractedPage[], start: URL): FilePage[] {
  let keyCount = 0;
  const assigned = pages.map((page) => {
    const url = new URL(page.url);
    const key = isKeyPage(url, start) && keyCount < 12;
    if (key) keyCount += 1;
    return { ...page, section: key ? ("key" as const) : ("optional" as const) };
  });
  return [
    ...assigned.filter((page) => page.section === "key"),
    ...assigned.filter((page) => page.section === "optional"),
  ];
}

async function run(input: string, options: GenerateOptions): Promise<GenerateResult> {
  const requested = parsePublicUrl(input);
  const warnings: string[] = [];
  const timeoutMs = options.timeoutMs ?? CRAWL_TIMEOUT_MS;
  const overall = new AbortController();
  const timer = options.fetcher ? null : setTimeout(() => overall.abort(), timeoutMs);
  const fetcher = options.fetcher ?? createSafeFetcher(overall.signal);
  let overallTimedOut = false;

  const rememberTimeout = async <T>(work: Promise<T>): Promise<T> => {
    try {
      return await work;
    } catch (error) {
      if (error instanceof CrawlError && error.code === "timeout") overallTimedOut = true;
      throw error;
    }
  };

  try {
    const initialRobots = await rememberTimeout(loadRobots(requested.origin, fetcher));
    if (initialRobots.warning) warnings.push(initialRobots.warning);
    if (!initialRobots.rules.allows(requested)) {
      throw new CrawlError(
        "robots",
        "robots.txt disallows fetching this URL, so the crawl stopped.",
      );
    }

    const startResponse = await rememberTimeout(
      fetcher(requested.toString(), { accept: HTML_ACCEPT }),
    );
    if (startResponse.status === 401 || startResponse.status === 403) {
      throw new CrawlError(
        "http",
        `The site refused the fetch (HTTP ${startResponse.status}).`,
      );
    }
    if (startResponse.status < 200 || startResponse.status >= 300) {
      throw new CrawlError(
        "http",
        `The site returned HTTP ${startResponse.status} for the URL you entered.`,
      );
    }
    if (!looksLikeHtml(startResponse.contentType, startResponse.body)) {
      throw new CrawlError(
        "empty",
        "The URL did not return HTML, so there is nothing to summarize.",
      );
    }

    const finalUrl = parsePublicUrl(startResponse.url);
    let rules = initialRobots.rules;
    if (finalUrl.origin !== requested.origin) {
      const nextRobots = await rememberTimeout(loadRobots(finalUrl.origin, fetcher));
      if (nextRobots.warning) warnings.push(nextRobots.warning);
      rules = nextRobots.rules;
      if (!rules.allows(finalUrl)) {
        throw new CrawlError(
          "robots",
          "robots.txt disallows fetching this URL, so the crawl stopped.",
        );
      }
    }

    const startPage = extractHtml(startResponse.body, canonicalUrlString(finalUrl));
    const sitemapSeeds = rules.sitemaps.flatMap((value) => {
      try {
        return [new URL(value, finalUrl.origin).toString()];
      } catch {
        return [];
      }
    });
    const sitemap = await loadSitemapUrls(
      finalUrl.origin,
      sitemapSeeds,
      fetcher,
      (url) => rules.allows(url),
      finalUrl,
    );
    if (sitemap.timedOut) overallTimedOut = true;
    warnings.push(...sitemap.warnings);
    if (sitemap.urls.length === 0) {
      warnings.push(
        "No sitemap was found. Pages came from the URL you entered and same-site links on that page.",
      );
    }

    const selected = selectPageUrls({
      start: finalUrl,
      candidates: [...sitemap.urls, ...startPage.links],
      allows: (url) => rules.allows(url),
      maxPages: options.maxPages ?? MAX_PAGES,
    });
    if (selected.skippedRobots > 0) {
      warnings.push(
        `Left out ${selected.skippedRobots} ${selected.skippedRobots === 1 ? "URL" : "URLs"} that robots.txt disallows.`,
      );
    }

    const startKey = canonicalUrlString(finalUrl);
    const pending = selected.urls.filter((url) => url !== startKey);
    let blockedSkips = 0;
    let timeoutSkips = 0;
    const fetched = await mapPool(pending, CRAWL_CONCURRENCY, async (url) => {
      if (overall.signal.aborted) {
        overallTimedOut = true;
        return null;
      }
      try {
        const response = await fetcher(url, { accept: HTML_ACCEPT });
        if (response.status < 200 || response.status >= 300) return null;
        if (!looksLikeHtml(response.contentType, response.body)) return null;
        return extractHtml(response.body, response.url || url);
      } catch (error) {
        if (error instanceof CrawlError && error.code === "timeout") {
          overallTimedOut = true;
          return null;
        }
        if (error instanceof CrawlError && error.code === "page_timeout") {
          timeoutSkips += 1;
          return null;
        }
        if (error instanceof CrawlError && error.code === "blocked") {
          blockedSkips += 1;
          return null;
        }
        return null;
      }
    });

    if (blockedSkips > 0) {
      warnings.push("A link was skipped because it did not point at a public address.");
    }
    if (timeoutSkips > 0) {
      warnings.push("Some pages timed out and were left out.");
    }
    if (overallTimedOut) {
      warnings.push(
        "The crawl hit its time limit. The files include only the pages fetched before it stopped.",
      );
    }

    const pages = [startPage, ...fetched.filter((page): page is ExtractedPage => page !== null)];
    const kept = pages.filter((page, index) => {
      if (index === 0) return true;
      return Boolean(page.title.trim() || page.description.trim() || page.text.trim().length >= 40);
    });
    if (!kept.some(usable)) {
      if (overallTimedOut) {
        throw new CrawlError("timeout", "The site did not respond in time.");
      }
      throw new CrawlError("js_heavy", JS_HEAVY_MESSAGE);
    }

    const thin = kept.filter((page) => page.text.trim().length < 80).length * 2 >= kept.length;
    if (thin) {
      warnings.push(
        "Extraction was thin. The files only include text that was present in the static HTML, and short pages are marked in llms-full.txt.",
      );
    }

    const files = assembleFiles({
      pages: assignSections(kept, finalUrl),
      origin: finalUrl.origin,
      fetchedOn: (options.now ?? new Date()).toISOString().slice(0, 10),
      thin,
    });

    return {
      ok: true,
      origin: finalUrl.origin,
      finalUrl: startPage.url,
      pageCount: kept.length,
      warnings,
      thin,
      llmsTxt: files.llmsTxt,
      llmsFullTxt: files.llmsFullTxt,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function generateFromSite(
  input: string,
  options: GenerateOptions = {},
): Promise<GenerateResult> {
  try {
    return await run(input, options);
  } catch (error) {
    if (error instanceof CrawlError) {
      return { ok: false, code: error.code, error: error.message };
    }
    throw error;
  }
}
