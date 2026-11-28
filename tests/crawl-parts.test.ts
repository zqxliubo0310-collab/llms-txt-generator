import { describe, expect, it } from "vitest";

import { parseRobots } from "@/lib/robots";
import { selectPageUrls } from "@/lib/select-urls";
import { parseSitemap } from "@/lib/sitemap";
import { USER_AGENT } from "@/lib/constants";

describe("robots.txt", () => {
  it("lets a longer allow rule win and keeps sitemap URLs", () => {
    const rules = parseRobots(
      `
        User-agent: *
        Disallow: /private
        Allow: /private/ok$

        Sitemap: https://docs.example.com/sitemap.xml
      `,
      USER_AGENT,
    );
    expect(rules.sitemaps).toEqual(["https://docs.example.com/sitemap.xml"]);
    expect(rules.allows(new URL("https://docs.example.com/pricing"))).toBe(true);
    expect(rules.allows(new URL("https://docs.example.com/private/secret"))).toBe(false);
    expect(rules.allows(new URL("https://docs.example.com/private/ok"))).toBe(true);
  });

  it("uses a matching user-agent group instead of the star group", () => {
    const rules = parseRobots(
      `
        User-agent: *
        Disallow: /

        User-agent: llms-txt-generator
        Allow: /
      `,
      USER_AGENT,
    );
    expect(rules.allows(new URL("https://docs.example.com/guide"))).toBe(true);
  });
});

describe("sitemaps", () => {
  it("reads page URLs and sitemap indexes", () => {
    const pages = parseSitemap(`
      <urlset>
        <url><loc>https://docs.example.com/pricing</loc></url>
        <url><loc>https://docs.example.com/a&amp;b</loc></url>
        <url><loc><![CDATA[https://docs.example.com/c&d]]></loc></url>
      </urlset>
    `);
    expect(pages.kind).toBe("urlset");
    expect(pages.locs).toEqual([
      "https://docs.example.com/pricing",
      "https://docs.example.com/a&b",
      "https://docs.example.com/c&d",
    ]);

    const index = parseSitemap(`
      <sitemapindex>
        <sitemap><loc>https://docs.example.com/sitemap-pages.xml</loc></sitemap>
      </sitemapindex>
    `);
    expect(index.kind).toBe("index");
    expect(index.locs).toEqual(["https://docs.example.com/sitemap-pages.xml"]);
  });
});

describe("page selection", () => {
  it("caps blog posts and drops disallowed URLs", () => {
    const start = new URL("https://docs.example.com/");
    const posts = Array.from({ length: 10 }, (_, index) => `https://docs.example.com/blog/post-${index}`);
    const selected = selectPageUrls({
      start,
      candidates: [
        ...posts,
        "https://docs.example.com/pricing",
        "https://docs.example.com/private/secret",
        "https://evil.example/phish",
        "https://docs.example.com/photo.png",
      ],
      allows: (url) => !url.pathname.startsWith("/private"),
      maxPages: 40,
      maxBlogPosts: 8,
    });
    const blogPosts = selected.urls.filter((url) => url.includes("/blog/post-"));
    expect(blogPosts).toHaveLength(8);
    expect(selected.urls[0]).toBe("https://docs.example.com/");
    expect(selected.urls).toContain("https://docs.example.com/pricing");
    expect(selected.urls.some((url) => url.includes("evil.example"))).toBe(false);
    expect(selected.urls.some((url) => url.endsWith(".png"))).toBe(false);
    expect(selected.skippedRobots).toBe(1);
    expect(selected.urls.indexOf("https://docs.example.com/pricing")).toBeLessThan(
      selected.urls.indexOf(blogPosts[0]),
    );
  });
});
