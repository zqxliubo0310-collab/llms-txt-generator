import type { Metadata } from "next";

import { Generator } from "@/components/generator";

export const metadata: Metadata = {
  title: "llms.txt generator",
  description:
    "Generate llms.txt and llms-full.txt from a public website. A one-time file draft for language models, not a mention tracker and not a ranking guarantee.",
};

function checkoutUrl(): string | null {
  const raw = process.env.LEMON_SQUEEZY_CHECKOUT_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6 sm:py-16">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium text-muted-foreground">One-time file draft</p>
        <h1 className="text-3xl font-semibold tracking-tight text-balance">llms.txt generator</h1>
        <p className="text-lg text-balance">Enter your URL to generate an llms.txt for your site.</p>
        <div className="flex max-w-2xl flex-col gap-3 text-sm leading-6 text-muted-foreground">
          <p>
            Paste a public site URL. The tool fetches pages it can read from static HTML and writes
            two Markdown files: a short llms.txt and a longer llms-full.txt. The files can make a
            site easier for a language model to read. They do not guarantee that ChatGPT,
            Perplexity, Claude, or Google AI Mode will crawl, cite, or rank the site.{" "}
            <a
              href="https://llmstxt.org/"
              className="underline underline-offset-4"
            >
              llms.txt
            </a>{" "}
            is a community proposal, not a required format for those products.
          </p>
          <p>
            This page is not a monthly mention tracker, and it does not score the site. There is no
            account. You review the files and publish them yourself.
          </p>
        </div>
      </header>
      <Generator checkoutUrl={checkoutUrl()} />
    </main>
  );
}
