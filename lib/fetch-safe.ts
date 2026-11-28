import { Agent, fetch as undiciFetch } from "undici";

import {
  MAX_REDIRECTS,
  MAX_RESPONSE_BYTES,
  REQUEST_TIMEOUT_MS,
  USER_AGENT,
} from "@/lib/constants";
import { CrawlError } from "@/lib/errors";
import { assertResolvesPublic, parsePublicUrl, safeLookup } from "@/lib/ssrf";
import type { FetchResult, PageFetcher } from "@/lib/types";

const agent = new Agent({
  connect: {
    lookup: safeLookup,
    timeout: REQUEST_TIMEOUT_MS,
  },
  connectTimeout: REQUEST_TIMEOUT_MS,
  headersTimeout: REQUEST_TIMEOUT_MS,
  bodyTimeout: REQUEST_TIMEOUT_MS,
});

const checkedHosts = new WeakMap<AbortSignal, Set<string>>();

function hostsFor(signal: AbortSignal): Set<string> {
  let hosts = checkedHosts.get(signal);
  if (!hosts) {
    hosts = new Set();
    checkedHosts.set(signal, hosts);
  }
  return hosts;
}

function anySignal(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      return controller.signal;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

function isTimeoutError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = "code" in error ? String(error.code) : "";
  return (
    error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    code === "UND_ERR_HEADERS_TIMEOUT" ||
    code === "UND_ERR_BODY_TIMEOUT" ||
    /timeout/i.test(error.message)
  );
}

function toCrawlError(error: unknown, overall: AbortSignal): CrawlError {
  if (error instanceof CrawlError) return error;
  if (overall.aborted) {
    return new CrawlError("timeout", "The site did not respond in time.");
  }
  if (isTimeoutError(error)) {
    return new CrawlError("page_timeout", "A page did not respond in time.");
  }
  if (error instanceof Error) {
    const code = "code" in error ? String(error.code) : "";
    if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
      return new CrawlError("network", "That host name could not be resolved.");
    }
    if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "EHOSTUNREACH") {
      return new CrawlError("network", "The site refused the connection.");
    }
    if (code === "EBLOCKED" || /non-public|blocked address/i.test(error.message)) {
      return new CrawlError(
        "blocked",
        "That address is not a public website. Local and private network addresses are blocked.",
      );
    }
  }
  return new CrawlError("network", "The site could not be fetched.");
}

function decodeBody(buffer: Buffer, contentType: string): string {
  const match = /charset=([^;]+)/i.exec(contentType);
  const charset = match?.[1]?.trim().replace(/["']/g, "").toLowerCase() || "utf-8";
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

function isTextual(contentType: string): boolean {
  if (!contentType) return true;
  return /text\/|xml|json|javascript/i.test(contentType);
}

export function createSafeFetcher(overall: AbortSignal): PageFetcher {
  return async (target, init) => {
    if (overall.aborted) {
      throw new CrawlError("timeout", "The site did not respond in time.");
    }
    const hosts = hostsFor(overall);
    let current = parsePublicUrl(target);
    const signal = anySignal([AbortSignal.timeout(REQUEST_TIMEOUT_MS), overall]);

    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        const host = current.hostname;
        if (!hosts.has(host)) {
          await assertResolvesPublic(host);
          hosts.add(host);
        }
        const response = await undiciFetch(current, {
          method: "GET",
          redirect: "manual",
          dispatcher: agent,
          signal,
          headers: {
            "user-agent": USER_AGENT,
            accept: init.accept,
            "accept-language": "en",
          },
        });
        const location = response.headers.get("location");
        if (response.status >= 300 && response.status < 400 && location) {
          await response.body?.cancel().catch(() => undefined);
          if (hop === MAX_REDIRECTS) {
            throw new CrawlError("redirects", "The site redirected too many times.");
          }
          current = parsePublicUrl(new URL(location, current).toString());
          continue;
        }

        const contentType = response.headers.get("content-type") ?? "";
        if (contentType && !isTextual(contentType)) {
          await response.body?.cancel().catch(() => undefined);
          return {
            url: current.toString(),
            status: response.status,
            contentType,
            body: "",
            truncated: false,
          } satisfies FetchResult;
        }

        const reader = response.body?.getReader();
        const chunks: Buffer[] = [];
        let received = 0;
        let truncated = false;
        if (reader) {
          while (received < MAX_RESPONSE_BYTES) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value) continue;
            if (received + value.byteLength > MAX_RESPONSE_BYTES) {
              chunks.push(Buffer.from(value.subarray(0, MAX_RESPONSE_BYTES - received)));
              received = MAX_RESPONSE_BYTES;
              truncated = true;
              await reader.cancel();
              break;
            }
            chunks.push(Buffer.from(value));
            received += value.byteLength;
          }
        }
        const buffer = Buffer.concat(chunks);
        return {
          url: current.toString(),
          status: response.status,
          contentType,
          body: decodeBody(buffer, contentType),
          truncated,
        } satisfies FetchResult;
      }
    } catch (error) {
      throw toCrawlError(error, overall);
    }
    throw new CrawlError("redirects", "The site redirected too many times.");
  };
}
