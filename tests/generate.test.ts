import { describe, expect, it } from "vitest";

import { assembleFiles } from "@/lib/assemble";
import { extractHtml } from "@/lib/extract";
import { generateFromSite } from "@/lib/generate";
import type { PageFetcher } from "@/lib/types";
import { canonicalUrlString } from "@/lib/urls";

const HOME = `<!doctype html>
<html>
  <head>
    <title>Northwind Docs</title>
    <meta name="description" content="Guides for the Northwind API.">
    <meta property="og:site_name" content="Northwind">
  </head>
  <body>
    <header>
      <nav>
        <a href="/guides">Guides</a>
        <a href="/pricing">Pricing</a>
        <a href="/private/secret">Secret</a>
        <a href="https://evil.example/phish">Elsewhere</a>
      </nav>
    </header>
    <main>
      <h1>Northwind Docs</h1>
      <p>These guides explain the Northwind API for server-rendered apps.</p>
    </main>
  </body>
</html>`;

const PRICING = `<!doctype html>
<html>
  <head>
    <title>Pricing</title>
    <meta name="description" content="Northwind costs are listed on this page.">
  </head>
  <body>
    <main>
      <h1>Pricing</h1>
      <p>Prices are printed on this page.</p>
    </main>
  </body>
</html>`;

const GUIDES = `<!doctype html>
<html>
  <head><title>Guides</title></head>
  <body>
    <main>
      <h1>Guides</h1>
      <p>Start with the install guide, then read the API reference for each endpoint.</p>
    </main>
  </body>
</html>`;

const SHELL = `<!doctype html>
<html>
  <head><title>Shop</title></head>
  <body>
    <div id="root"></div>
    <script src="https://cdn.shopify.com/shopifycloud/storefront/assets/storefront.js"></script>
    <script>Shopify.theme = {};</script>
    <script src="/app.js"></script>
    <script src="/vendor.js"></script>
    <script src="/runtime.js"></script>
    <script src="/main.js"></script>
  </body>
</html>`;

function fixture(pages: Record<string, { status?: number; body: string }>) {
  const hits: string[] = [];
  const fetcher: PageFetcher = async (url) => {
    hits.push(url);
    const key = canonicalUrlString(url);
    const entry = pages[key];
    if (!entry) {
      return { url: key, status: 404, contentType: "text/html", body: "", truncated: false };
    }
    return {
      url: key,
      status: entry.status ?? 200,
      contentType: "text/html; charset=utf-8",
      body: entry.body,
      truncated: false,
    };
  };
  return { fetcher, hits };
}

describe("extraction and assembly", () => {
  it("copies visible text and does not treat a normal page as a shell", () => {
    const page = extractHtml(HOME, "https://docs.example.com/");
    expect(page.title).toBe("Northwind Docs");
    expect(page.siteName).toBe("Northwind");
    expect(page.description).toBe("Guides for the Northwind API.");
    expect(page.text).toContain("server-rendered apps");
    expect(page.jsShell).toBe(false);
    expect(page.links.some((link) => link.includes("evil.example"))).toBe(true);
  });

  it("flags an empty Shopify-style shell", () => {
    const page = extractHtml(SHELL, "https://shop.example/");
    expect(page.jsShell).toBe(true);
    expect(page.text.length).toBeLessThan(80);
  });

  it("keeps the short file in llms.txt order and marks thin pages", () => {
    const extracted = extractHtml(PRICING, "https://docs.example.com/pricing");
    const files = assembleFiles({
      pages: [{ ...extracted, section: "key" }],
      origin: "https://docs.example.com",
      fetchedOn: "2026-11-28",
      thin: true,
    });
    expect(files.llmsTxt.startsWith("# Pricing\n\n> Northwind costs are listed on this page.\n")).toBe(
      true,
    );
    expect(files.llmsTxt).toContain("## Key pages");
    expect(files.llmsTxt).toContain("https://docs.example.com/pricing");
    expect(files.llmsTxt).not.toContain("leading");
    expect(files.llmsFullTxt).toContain("Prices are printed on this page.");
    expect(files.llmsFullTxt).toContain("Little text was found in the static HTML");
  });
});

describe("generateFromSite", () => {
  it("writes both files from fetched pages and skips private or off-site links", async () => {
    const site = fixture({
      "https://docs.example.com/robots.txt": {
        body: "User-agent: *\nDisallow: /private\n",
      },
      "https://docs.example.com/": { body: HOME },
      "https://docs.example.com/pricing": { body: PRICING },
      "https://docs.example.com/guides": { body: GUIDES },
    });
    const result = await generateFromSite("https://docs.example.com/", {
      fetcher: site.fetcher,
      now: new Date("2026-11-28T00:00:00Z"),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.llmsTxt).toContain("# Northwind");
    expect(result.llmsTxt).toContain("> Guides for the Northwind API.");
    expect(result.llmsTxt).toContain("https://docs.example.com/pricing");
    expect(result.llmsTxt).toContain("No meta description was published on this page.");
    expect(result.llmsTxt).not.toContain("evil.example");
    expect(result.llmsTxt).not.toContain("leading");
    expect(result.llmsFullTxt).toContain("server-rendered apps");
    expect(result.llmsFullTxt).toContain("install guide");
    expect(result.pageCount).toBe(3);
    expect(site.hits.some((hit) => hit.includes("/private"))).toBe(false);
    expect(site.hits.some((hit) => hit.includes("evil.example"))).toBe(false);
    expect(site.hits.some((hit) => hit.includes("/pricing"))).toBe(true);
  });

  it("stops when robots.txt disallows the URL", async () => {
    const site = fixture({
      "https://docs.example.com/robots.txt": { body: "User-agent: *\nDisallow: /\n" },
      "https://docs.example.com/": { body: HOME },
    });
    const result = await generateFromSite("https://docs.example.com/", { fetcher: site.fetcher });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("robots");
    expect(result.error).toMatch(/robots\.txt disallows/);
    expect(site.hits).toEqual(["https://docs.example.com/robots.txt"]);
  });

  it("fails clearly when static HTML is an app shell", async () => {
    const site = fixture({
      "https://shop.example/": { body: SHELL },
    });
    const result = await generateFromSite("https://shop.example/", { fetcher: site.fetcher });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("js_heavy");
    expect(result.error).toMatch(/static HTML/i);
    expect(result.error).toMatch(/Shopify/);
  });

  it("does not fetch localhost", async () => {
    let called = false;
    const fetcher: PageFetcher = async () => {
      called = true;
      throw new Error("should not fetch");
    };
    const result = await generateFromSite("http://127.0.0.1/", { fetcher });
    expect(called).toBe(false);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("blocked");
  });
});
