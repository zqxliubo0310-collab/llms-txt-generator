import type { ReactNode } from "react";

function safeCheckout(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-2xl font-semibold tracking-tight text-balance">{title}</h2>
      {children}
    </section>
  );
}

export function Guide({ checkoutUrl }: { checkoutUrl: string | null }) {
  const checkout = safeCheckout(checkoutUrl);

  return (
    <div className="mt-16 flex flex-col gap-16">
      <Section title="What the two files contain">
        <p className="text-sm leading-6 text-muted-foreground">
          The zip has both complete files. On this page, llms.txt is shown in full and llms-full.txt
          shows its first 10 lines.
        </p>
        <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
          <table className="w-full min-w-[36rem] border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="px-4 py-3 font-medium" />
                <th className="px-4 py-3 font-medium">llms.txt</th>
                <th className="px-4 py-3 font-medium">llms-full.txt</th>
              </tr>
            </thead>
            <tbody className="text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">Role</th>
                <td className="px-4 py-3">Short index of the site</td>
                <td className="px-4 py-3">The same pages, with extracted text</td>
              </tr>
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">
                  Titles and meta descriptions
                </th>
                <td className="px-4 py-3">Yes</td>
                <td className="px-4 py-3">Yes</td>
              </tr>
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">
                  Visible text from the fetch
                </th>
                <td className="px-4 py-3">No</td>
                <td className="px-4 py-3">Yes, truncated when a page is long</td>
              </tr>
              <tr>
                <th className="px-4 py-3 text-left font-medium text-foreground">Download</th>
                <td className="px-4 py-3">Complete file in the zip</td>
                <td className="px-4 py-3">Complete file in the zip</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-sm leading-6 text-muted-foreground">
          No payment is required. A later one-time Lemon Squeezy unlock, planned around $9.90 and
          not a monthly subscription, is not connected.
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
      </Section>

      <Section title="What is llms.txt?">
        <ul className="grid gap-3 sm:grid-cols-3">
          <li className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h3 className="font-medium">Markdown, not config</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              A title, a short summary, then groups of links. There are no crawl rules in the file.
            </p>
          </li>
          <li className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h3 className="font-medium">A shortlist, not an archive</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              It points at pages worth reading. A list of every URL is a sitemap, and sites often
              have one already.
            </p>
          </li>
          <li className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h3 className="font-medium">A proposal, not a requirement</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              The format lives at{" "}
              <a href="https://llmstxt.org/" className="underline underline-offset-4">
                llmstxt.org
              </a>
              . ChatGPT, Perplexity, Claude, and Google AI Mode do not require it.
            </p>
          </li>
        </ul>
      </Section>

      <Section title="How it differs from robots.txt and sitemap.xml">
        <p className="text-sm leading-6 text-muted-foreground">
          These files do different jobs. This generator only writes the two Markdown files. It does
          not replace robots.txt or your sitemap.
        </p>
        <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="px-4 py-3 font-medium" />
                <th className="px-4 py-3 font-medium">robots.txt</th>
                <th className="px-4 py-3 font-medium">sitemap.xml</th>
                <th className="px-4 py-3 font-medium">llms.txt</th>
              </tr>
            </thead>
            <tbody className="text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">Written for</th>
                <td className="px-4 py-3">Crawlers</td>
                <td className="px-4 py-3">Search engines</td>
                <td className="px-4 py-3">Language models</td>
              </tr>
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">Says</th>
                <td className="px-4 py-3">What may be fetched</td>
                <td className="px-4 py-3">Which URLs exist</td>
                <td className="px-4 py-3">What the main pages are about</td>
              </tr>
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">Format</th>
                <td className="px-4 py-3">Directives</td>
                <td className="px-4 py-3">XML</td>
                <td className="px-4 py-3">Markdown</td>
              </tr>
              <tr>
                <th className="px-4 py-3 text-left font-medium text-foreground">Required</th>
                <td className="px-4 py-3">No</td>
                <td className="px-4 py-3">No</td>
                <td className="px-4 py-3">No</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="How the generator works">
        <ol className="grid gap-3 sm:grid-cols-3">
          <li className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <p className="text-sm font-medium text-muted-foreground">1</p>
            <h3 className="mt-2 font-medium">Enter a public URL</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              We fetch robots.txt first, then a sitemap when one is listed or sitting at the usual
              path. If there is no sitemap, we use the page you entered and same-site links in its
              HTML.
            </p>
          </li>
          <li className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <p className="text-sm font-medium text-muted-foreground">2</p>
            <h3 className="mt-2 font-medium">Read static HTML</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Titles, meta descriptions, and visible text are copied from the fetch. Pages we could
              not read are left out. Missing descriptions stay missing.
            </p>
          </li>
          <li className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <p className="text-sm font-medium text-muted-foreground">3</p>
            <h3 className="mt-2 font-medium">Preview and download</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Check the short file, then download the zip. You publish the files yourself.
            </p>
          </li>
        </ol>
      </Section>

      <Section title="How to publish the files">
        <p className="text-sm leading-6 text-muted-foreground">
          People following the proposal look for <span className="font-mono">/llms.txt</span> at the
          site root, in the same place as robots.txt. Put llms-full.txt next to it if you want the
          longer file public too.
        </p>
        <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
          <table className="w-full min-w-[32rem] border-collapse text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="px-4 py-3 font-medium">Site</th>
                <th className="px-4 py-3 font-medium">Where the file goes</th>
              </tr>
            </thead>
            <tbody className="text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">
                  Next.js, Astro, or another static site
                </th>
                <td className="px-4 py-3 font-mono text-xs">public/llms.txt</td>
              </tr>
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">WordPress</th>
                <td className="px-4 py-3">The site root, not wp-content</td>
              </tr>
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">Shopify</th>
                <td className="px-4 py-3">
                  Upload the file, then redirect /llms.txt to it. Many Shopify storefronts are
                  JavaScript-rendered, and this version may not be able to read them.
                </td>
              </tr>
              <tr className="border-b">
                <th className="px-4 py-3 text-left font-medium text-foreground">
                  cPanel or shared hosting
                </th>
                <td className="px-4 py-3 font-mono text-xs">public_html/llms.txt</td>
              </tr>
              <tr>
                <th className="px-4 py-3 text-left font-medium text-foreground">
                  Netlify, Vercel, or GitHub Pages
                </th>
                <td className="px-4 py-3">Commit the file to the public folder</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Questions">
        <div className="flex flex-col divide-y rounded-xl bg-card px-4 ring-1 ring-foreground/10">
          <article className="py-4">
            <h3 className="font-medium">Is llms.txt an official standard?</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              No. It is a community proposal. It has not been required by ChatGPT, Perplexity,
              Claude, or Google.
            </p>
          </article>
          <article className="py-4">
            <h3 className="font-medium">Will this make those products cite or rank my site?</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              No. The files can make a site easier to read after a model fetches them. Publishing
              them does not cause a crawl, a citation, or a ranking.
            </p>
          </article>
          <article className="py-4">
            <h3 className="font-medium">Does Google use llms.txt for search?</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              This tool does not claim that Google Search or AI Mode reads the file. You do not need
              one for ordinary search.
            </p>
          </article>
          <article className="py-4">
            <h3 className="font-medium">What if the crawl comes back almost empty?</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Version 1 reads static HTML only. A JavaScript app shell, which is common on Shopify,
              usually fails with a clear error instead of a file full of guesses.
            </p>
          </article>
          <article className="py-4">
            <h3 className="font-medium">Do I have to pay or create an account?</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              No. Generation and the zip work without a payment provider. The $9.90 unlock is only a
              later plan, and it is not a monthly tracker.
            </p>
          </article>
        </div>
      </Section>
    </div>
  );
}
