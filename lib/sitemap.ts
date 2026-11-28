export type SitemapDocument = {
  kind: "index" | "urlset" | "unknown";
  locs: string[];
};

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function cleanLoc(raw: string): string {
  const trimmed = raw.trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(trimmed);
  if (cdata) return cdata[1]?.trim() ?? "";
  return decodeXml(trimmed);
}

export function parseSitemap(xml: string): SitemapDocument {
  const locs: string[] = [];
  const pattern = /<loc>([\s\S]*?)<\/loc>/gi;
  for (const match of xml.matchAll(pattern)) {
    const loc = cleanLoc(match[1] ?? "");
    if (loc) locs.push(loc);
    if (locs.length >= 2000) break;
  }
  if (/<sitemapindex[\s>]/i.test(xml)) return { kind: "index", locs };
  if (/<urlset[\s>]/i.test(xml) || locs.length > 0) return { kind: "urlset", locs };
  return { kind: "unknown", locs: [] };
}
