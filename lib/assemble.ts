import type { ExtractedPage } from "@/lib/extract";
import { clampText, oneLine } from "@/lib/text";

export type FilePage = ExtractedPage & {
  section: "key" | "optional";
};

export type AssembledFiles = {
  llmsTxt: string;
  llmsFullTxt: string;
};

function markdownLink(title: string, url: string): string {
  const safeTitle = oneLine(title).replace(/[\[\]()]/g, "").trim() || url;
  const safeUrl = url.replace(/ /g, "%20").replace(/\)/g, "%29");
  return `[${clampText(safeTitle, 80)}](${safeUrl})`;
}

function linkNote(page: FilePage): string {
  if (!page.description) return "No meta description was published on this page.";
  return clampText(oneLine(page.description), 220);
}

function pageTitle(page: FilePage): string {
  if (page.title) return oneLine(page.title).replace(/^#+\s*/, "");
  try {
    const url = new URL(page.url);
    if (url.pathname === "/") return url.hostname.replace(/^www\./, "");
    const segment = url.pathname.split("/").filter(Boolean).pop() ?? url.hostname;
    return decodeURIComponent(segment).replace(/[-_]+/g, " ");
  } catch {
    return page.url;
  }
}

function siteHeading(home: FilePage): string {
  const name = oneLine(home.siteName) || oneLine(home.title) || new URL(home.url).hostname;
  return clampText(name.replace(/#/g, "").trim(), 120) || new URL(home.url).hostname;
}

export function assembleFiles(options: {
  pages: FilePage[];
  origin: string;
  fetchedOn: string;
  thin: boolean;
}): AssembledFiles {
  const root = options.pages.find((page) => new URL(page.url).pathname === "/");
  const home =
    root && (root.description.trim().length > 0 || root.text.trim().length >= 40)
      ? root
      : options.pages[0];
  const siteName = siteHeading(home);
  const summarySource = new URL(home.url).pathname === "/" ? "the homepage" : "the page you entered";
  const summary = home.description
    ? clampText(oneLine(home.description), 500)
    : `No meta description was published on ${summarySource}. The heading above is the page title or the hostname.`;

  const detail = [
    `Generated on ${options.fetchedOn} from public HTML fetched from ${options.origin}.`,
    `${options.pages.length} ${options.pages.length === 1 ? "page is" : "pages are"} listed.`,
    "Link notes are copied from each page's meta description when one was published.",
    "Nothing in this file was added to fill gaps, and the generator does not upload it to the site.",
  ];
  if (home.h1 && oneLine(home.h1) !== oneLine(siteName)) {
    detail.push(`Homepage heading: ${oneLine(home.h1)}.`);
  }
  if (options.thin) {
    detail.push("Some pages had little visible text in the static HTML.");
  }

  const keyPages = options.pages.filter((page) => page.section === "key");
  const optionalPages = options.pages.filter((page) => page.section === "optional");
  const shortLines = [`# ${siteName}`, "", `> ${summary}`, "", detail.join(" "), ""];
  const sections: Array<[string, FilePage[]]> = [];
  if (keyPages.length > 0) sections.push(["Key pages", keyPages]);
  if (optionalPages.length > 0) sections.push(["Optional", optionalPages]);
  if (sections.length === 0) sections.push(["Pages", options.pages]);
  for (const [title, pages] of sections) {
    shortLines.push(`## ${title}`, "");
    for (const page of pages) {
      shortLines.push(`- ${markdownLink(pageTitle(page), page.url)}: ${linkNote(page)}`);
    }
    shortLines.push("");
  }

  const fullLines = [
    `# ${siteName}`,
    "",
    `> ${summary}`,
    "",
    `Expanded text from the same crawl on ${options.fetchedOn}. Each section is one fetched URL. Body text is copied from static HTML and may be truncated.`,
    "",
  ];
  for (const [title, pages] of sections) {
    fullLines.push(`## ${title}`, "");
    for (const page of pages) {
      const extracted = page.text.trim();
      let body = extracted
        ? extracted
        : "_No visible text could be extracted from the static HTML of this page._";
      if (extracted && extracted.length < 80) {
        body += "\n\n_Little text was found in the static HTML of this page._";
      }
      if (page.textTruncated) body += "\n\n(Extracted text truncated.)";
      fullLines.push(
        `### ${pageTitle(page).replace(/#/g, "").trim() || page.url}`,
        "",
        `- Source: ${page.url}`,
        `- Meta description: ${page.description ? clampText(oneLine(page.description), 500) : "None published."}`,
        "",
        body,
        "",
      );
    }
  }

  return {
    llmsTxt: `${shortLines.join("\n").trim()}\n`,
    llmsFullTxt: `${fullLines.join("\n").trim()}\n`,
  };
}
