# llms.txt generator

A single-page tool for indie site owners and small SaaS or Shopify teams. Paste a public URL. The app fetches pages it can read from static HTML and writes two Markdown files:

- `llms.txt`, a short index in the [llmstxt.org](https://llmstxt.org/) shape: a title, a summary, and lists of links
- `llms-full.txt`, a longer file with the title, meta description, and visible text extracted from each fetched page

The files can make a site easier for a language model to read. They do not guarantee that ChatGPT, Perplexity, Claude, or Google AI Mode will crawl, cite, or rank the site. `llms.txt` is a community proposal, not a required format for those products.

## What this is not

This is not a monthly brand-mention tracker. Products in that category, such as Otterly, Peec, Rankscale, Scrunch, or Profound, watch prompts and answers over time and are usually sold as subscriptions. This page does not do that, and it does not score a site from 0 to 100 the way a technical audit page does.

It also does not rewrite `robots.txt`, emit JSON-LD, or create an account. Version 1 only drafts the two text files from HTML it actually fetched. Nothing is invented to fill gaps. If a page has no meta description, the file says so.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The page is the generator first, then a short guide: what the two files contain, how they differ from robots.txt and a sitemap, and where to publish them. A useful example is a small static or docs site:

[https://llmstxt.org](https://llmstxt.org)

Generate, read the preview, then download the zip. The zip contains the complete `llms.txt` and `llms-full.txt`. The on-page preview shows the full short file and the first 10 lines of the long file.

```bash
npm test
npm run build
```

## Payment

No payment provider is required. Generation and the zip download work with Lemon Squeezy unset.

A later one-time unlock, planned around $9.90 and not a monthly subscription, can be wired to `LEMON_SQUEEZY_CHECKOUT_URL` in `.env.example`. Until that URL is set, the page only shows a note. The checkout does not gate the files.

## Crawl behavior

Version 1 does not use Firecrawl or any other paid crawl API.

- Fetches `robots.txt` first and skips URLs it disallows. If `robots.txt` disallows the URL you entered, the crawl stops.
- Reads `sitemap.xml` when it is linked or present at the usual path. A missing sitemap falls back to the page you entered and same-site links found in its HTML.
- Fetches up to 40 public HTML pages, with a short timeout on each request and a crawl budget of about 22 seconds.
- Keeps the title, meta description, visible text, and links. Script, style, and navigation chrome are left out of the body text.
- If the HTML is an app shell (common on JavaScript-rendered Shopify storefronts) and almost no text comes back, the page stops and says version 1 cannot reliably generate a file for that kind of site.

The crawler only follows `http` and `https` on ports 80 and 443. It refuses localhost, private and link-local addresses, and URLs with a username or password, including at redirect time. Responses are capped at about 1 MB.

Publish the files yourself. This app does not upload them to the site.

## Deploy

The app is a Next.js project and can be deployed on Vercel with no extra services. The generate route asks for up to 60 seconds. The crawl stops itself earlier, at about 22 seconds.
