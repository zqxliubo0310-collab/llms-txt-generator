import { describe, expect, it } from "vitest";

import { assertResolvesPublic, isBlockedIp, parsePublicUrl } from "@/lib/ssrf";
import { CrawlError } from "@/lib/errors";

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(CrawlError);
    return (error as CrawlError).code;
  }
  throw new Error("expected a crawl error");
}

describe("public URL checks", () => {
  it("accepts a normal https URL and adds a scheme when the host is obvious", () => {
    expect(parsePublicUrl("https://llmstxt.org/docs").hostname).toBe("llmstxt.org");
    expect(parsePublicUrl("llmstxt.org").toString()).toBe("https://llmstxt.org/");
  });

  it("blocks loopback, private, metadata, and non-http URLs", () => {
    const blocked = [
      "http://127.0.0.1/",
      "http://127.1/",
      "http://2130706433/",
      "http://0x7f000001/",
      "http://[::1]/",
      "http://[::ffff:127.0.0.1]/",
      "http://169.254.169.254/latest/meta-data",
      "http://10.1.2.3/",
      "http://192.168.1.5/",
      "http://localhost/admin",
      "http://metadata.google.internal/",
      "http://printer.local/",
    ];
    for (const input of blocked) {
      expect(codeOf(() => parsePublicUrl(input)), input).toBe("blocked");
    }
    expect(codeOf(() => parsePublicUrl("file:///etc/passwd"))).toBe("invalid_url");
    expect(codeOf(() => parsePublicUrl("https://example.com:8443/"))).toBe("invalid_url");
    expect(codeOf(() => parsePublicUrl("http://user:pass@example.com/"))).toBe("blocked");
  });

  it("treats public addresses as reachable and private addresses as blocked", async () => {
    expect(isBlockedIp("8.8.8.8")).toBe(false);
    expect(isBlockedIp("2001:4860:4860::8888")).toBe(false);
    expect(isBlockedIp("127.0.0.1")).toBe(true);
    expect(isBlockedIp("::1")).toBe(true);
    await expect(assertResolvesPublic("127.0.0.1")).rejects.toMatchObject({ code: "blocked" });
  });
});
