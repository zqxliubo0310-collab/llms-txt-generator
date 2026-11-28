import type { Metadata } from "next";

import { Generator } from "@/components/generator";
import { Guide } from "@/components/guide";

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
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-12 sm:px-6 sm:py-16">
      <header className="mx-auto mb-8 flex max-w-2xl flex-col items-center gap-3 text-center">
        <p className="text-sm font-medium text-muted-foreground">Free file draft</p>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          llms.txt generator
        </h1>
        <p className="text-lg text-balance">Enter your URL to generate an llms.txt for your site.</p>
      </header>
      <Generator />
      <Guide checkoutUrl={checkoutUrl()} />
    </main>
  );
}
