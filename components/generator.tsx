"use client";

import { useState, type FormEvent } from "react";
import { strToU8, zipSync } from "fflate";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { GenerateResult } from "@/lib/types";

const EXAMPLE_URL = "https://llmstxt.org";
const PREVIEW_LINES = 10;

type Success = Extract<GenerateResult, { ok: true }>;

function firstLines(text: string, count: number): { text: string; total: number; truncated: boolean } {
  const lines = text.split("\n");
  return {
    text: lines.slice(0, count).join("\n"),
    total: lines.length,
    truncated: lines.length > count,
  };
}

function zipName(finalUrl: string): string {
  try {
    const host = new URL(finalUrl).hostname.replace(/^www\./, "").replace(/[^a-z0-9.-]+/gi, "-");
    return `llms-txt-${host || "site"}.zip`;
  } catch {
    return "llms-txt.zip";
  }
}

function downloadZip(result: Success) {
  const zipped = zipSync({
    "llms.txt": strToU8(result.llmsTxt),
    "llms-full.txt": strToU8(result.llmsFullTxt),
  });
  const blob = new Blob([Uint8Array.from(zipped)], { type: "application/zip" });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = zipName(result.finalUrl);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

function safeHttpUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function Generator({ checkoutUrl }: { checkoutUrl: string | null }) {
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Success | null>(null);
  const [view, setView] = useState<"short" | "full">("short");
  const checkout = checkoutUrl ? safeHttpUrl(checkoutUrl) : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextUrl = url.trim();
    if (!nextUrl) {
      setError("Enter a full URL starting with http:// or https://.");
      setResult(null);
      return;
    }

    setPending(true);
    setError(null);
    setResult(null);
    setView("short");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: nextUrl }),
        signal: controller.signal,
      });
      const payload = (await response.json().catch(() => null)) as GenerateResult | null;
      if (!payload || payload.ok !== true) {
        setError(
          payload && payload.ok === false
            ? payload.error
            : "The crawl failed before a file could be written.",
        );
        return;
      }
      setResult(payload);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        setError("The site did not respond in time.");
      } else {
        setError("The request did not finish. Check the connection and try again.");
      }
    } finally {
      window.clearTimeout(timer);
      setPending(false);
    }
  }

  const fullPreview = result ? firstLines(result.llmsFullTxt, PREVIEW_LINES) : null;
  const previewText = result
    ? view === "short"
      ? result.llmsTxt
      : (fullPreview?.text ?? "")
    : "";
  const siteHref = result && safeHttpUrl(result.finalUrl);

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor="site-url">Website URL</Label>
                <Input
                  id="site-url"
                  name="url"
                  type="text"
                  inputMode="url"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="url"
                  placeholder={EXAMPLE_URL}
                  value={url}
                  disabled={pending}
                  onChange={(event) => setUrl(event.target.value)}
                  className="h-10 px-3"
                  required
                />
              </div>
              <Button
                type="submit"
                size="lg"
                className="h-10 w-full sm:w-auto"
                disabled={pending}
              >
                {pending ? "Fetching pages…" : "Generate"}
              </Button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground">
                Public http or https only. The crawl stops at 40 pages.
              </p>
              <Button
                type="button"
                variant="link"
                className="h-auto justify-start px-0 sm:justify-center"
                onClick={() => setUrl(EXAMPLE_URL)}
                disabled={pending}
              >
                Use the example, {EXAMPLE_URL}
              </Button>
            </div>
          </form>
          {pending ? (
            <p role="status" className="text-sm text-muted-foreground">
              Fetching public pages. This usually takes a few seconds.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Could not generate the files</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {result ? (
        <Card>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-medium">Preview</h2>
              <p className="text-sm text-muted-foreground">
                {result.pageCount} {result.pageCount === 1 ? "page" : "pages"} from{" "}
                {siteHref ? (
                  <a
                    href={siteHref}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    {new URL(siteHref).hostname}
                  </a>
                ) : (
                  result.origin
                )}
                . The short file is shown in full. The long file preview is the first {PREVIEW_LINES}{" "}
                lines. The zip contains both complete files.
              </p>
            </div>

            {result.warnings.length > 0 ? (
              <Alert>
                <AlertTitle>Notes from the crawl</AlertTitle>
                <AlertDescription>
                  <div className="flex flex-col gap-1">
                    {result.warnings.map((warning, index) => (
                      <p key={`${index}-${warning}`}>{warning}</p>
                    ))}
                  </div>
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={view === "short" ? "default" : "outline"}
                aria-pressed={view === "short"}
                onClick={() => setView("short")}
              >
                llms.txt
              </Button>
              <Button
                type="button"
                size="sm"
                variant={view === "full" ? "default" : "outline"}
                aria-pressed={view === "full"}
                onClick={() => setView("full")}
              >
                llms-full.txt preview
              </Button>
            </div>

            <pre
              aria-label={view === "short" ? "llms.txt preview" : "llms-full.txt preview"}
              className="max-h-[28rem] overflow-auto rounded-lg border bg-muted/40 p-4 font-mono text-xs leading-5 whitespace-pre-wrap break-words"
            >
              {previewText}
            </pre>
            {view === "full" && fullPreview?.truncated ? (
              <p className="text-sm text-muted-foreground">
                Showing the first {PREVIEW_LINES} lines. The zip has the complete llms-full.txt (
                {fullPreview.total} lines).
              </p>
            ) : null}

            <Button type="button" className="h-10 w-full sm:w-auto" onClick={() => downloadZip(result)}>
              Download zip
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <p className="text-sm leading-6 text-muted-foreground">
        No payment is required to generate or download. A later one-time Lemon Squeezy unlock,
        planned around $9.90 and not a monthly subscription, is not connected in this version.
        {checkout ? (
          <>
            {" "}
            <a href={checkout} className="underline underline-offset-4">
              Checkout link
            </a>{" "}
            (it does not gate the files).
          </>
        ) : null}
      </p>
    </div>
  );
}
