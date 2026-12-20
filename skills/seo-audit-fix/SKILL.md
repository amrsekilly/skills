---
name: seo-audit-fix
description: >-
  Use when auditing, debugging, or improving technical SEO, on-page metadata,
  XML sitemaps, robots.txt, Open Graph / social cards, JSON-LD structured data,
  Lighthouse SEO, or AI search readiness (llms.txt) in any web codebase.
license: MIT
metadata:
  category: quality
  triggers: seo, sitemap, robots.txt, canonical, open-graph, json-ld, schema, lighthouse, meta-tags, llms.txt
---

# SEO Audit & Fix

Run an evidence-led, iterative **technical SEO & AI-search readiness** audit
and remediation loop — combining a zero-dependency crawler/validator script,
Lighthouse SEO verification, JSON-LD structured data checks, and branded social
card inspection.

## Core Principles

- **Separate technical eligibility from rankings.** Technical SEO ensures
  search engines and social platforms can crawl, understand, and preview your
  pages cleanly. Never promise specific ranking jumps or invent ranking-factor
  weights.
- **Audit the built output, not just templates.** Sitemap generators often
  silently include `noindex` redirect stubs, and `summary_large_image` cards
  often point at tiny square avatars.
- **Preserve visible UX and voice.** When a legacy article `<h1>` is too long
  for SERPs (> 65 chars), add an optional `seoTitle` override for `<title>`
  instead of mutating the visible headline or URL slug.
- **Zero-dependency verification first.** Run `scripts/seo-audit.mjs` on local
  previews and again on live production after deploying.

## Step 1: Discover Stack & Crawl Surface

Inspect the repository before editing:

1. **Framework & site URL** (`astro.config.*`, `next.config.*`, `package.json`,
   canonical base URL, trailing-slash convention).
2. **Crawl & feed files** (`public/robots.txt`, sitemap integration, RSS feed,
   `llms.txt`, `404` page, legacy redirect pages, orphan static `.html` files).
3. **Layout & metadata templates** (`<title>`, `<meta name="description">`,
   `canonical`, `robots`, Open Graph, Twitter Card, JSON-LD `<script>` tags).
4. **Social share images** (actual pixel dimensions & aspect ratio of the
   default `og:image` and article hero images).

## Step 2: Run the Baseline Automated Audit

Start a local preview server of the production build, then run the bundled
zero-dependency script:

```bash
node scripts/seo-audit.mjs \
  --base http://127.0.0.1:4321 \
  --site https://example.com \
  --json /tmp/seo-before.json
```

The script audits:
- **`robots.txt`** (HTTP 200, `Sitemap:` directive present)
- **XML sitemap** (`sitemap-index.xml` / `sitemap.xml` reachable, every `<loc>`
  checked for HTTP 200, `<lastmod>` presence, and **zero `noindex` URLs**
  leaked into the sitemap)
- **On-page metadata** (unique `<title>` & length, unique
  `<meta name="description">` & length, `<html lang>`, self-referencing
  `<link rel="canonical">`, single `<h1>`, `robots` meta)
- **Social cards** (Open Graph + Twitter Card completeness, real `og:image` HTTP
  status, and binary-parsed PNG/JPEG pixel dimensions — flagging small or square
  images paired with `summary_large_image`)
- **Structured data** (`<script type="application/ld+json">` valid JSON,
  `@context`, `@type`, required fields for `Person`, `WebSite`, `BlogPosting`,
  `BreadcrumbList`)
- **Link & feed hygiene** (broken internal links, `/404.html` `noindex`,
  `/rss.xml` validity & `<atom:link rel="self">`, `/llms.txt` presence)

Also run Lighthouse SEO on representative pages when Chrome is available:

```bash
npx --yes lighthouse http://127.0.0.1:4321/ --only-categories=seo --quiet
```

## Step 3: Manual Content, Architecture & Social Card Inspection

Check what scripts cannot judge:
- Do `<title>` and `<meta name="description">` read naturally for humans?
- Are breadcrumbs, author `sameAs` links, `jobTitle`, and article `datePublished`
  factually accurate?
- Visually inspect the `1200×630` Open Graph card image for crisp typography,
  brand alignment, and zero clipping.
- Check orphan static HTML files in `public/` (missing `<title>`, `lang`, `viewport`,
  or `noindex`).
- Check Astro/static sitemap exclusions specifically for URL-encoded characters
  (e.g., apostrophes like `What's-...` — always `decodeURIComponent(pathname)`
  inside the sitemap `filter`!).

See [seo-patterns.md](./references/seo-patterns.md) for copy-paste patterns.

## Step 4: Triage & Surgical Remediation

Fix issues in impact order:

1. **Errors (Blockers):** Broken internal links, missing/invalid `robots.txt` or
   sitemap, `noindex` redirect pages inside the sitemap, broken `og:image`,
   invalid JSON-LD, missing `<title>` / `canonical` / `<h1>`, indexable `404`.
2. **Warnings (High Value):** Missing `<lastmod>`, square/small `og:image` on
   `summary_large_image`, missing `BlogPosting`/`Person`/`BreadcrumbList`
   schema, missing `og:site_name`/`og:image:alt`/`article:*` tags,
   `<title>` > 70 chars or description > 160 chars, missing `atom:link` in RSS,
   missing `llms.txt`.
3. **Hygiene:** Orphan static HTML files, theme-color meta tags, snippet
   controls (`max-image-preview:large, max-snippet:-1`).

## Step 5: Re-Audit, Verify Live & Report Honestly

1. Rebuild and re-run `scripts/seo-audit.mjs` against the local preview — target
   **0 errors, 0 warnings**.
2. Re-run Lighthouse SEO on key routes — target **100 / 100**.
3. Deploy, then run `scripts/seo-audit.mjs` directly against the **live
   production URL** to confirm headers, sitemap, OG image, and schema match.
4. Report:
   - Exact **Before → After** errors, warnings, and Lighthouse scores.
   - Changes applied across crawl, metadata, social cards, schema, and GEO.
   - **Pending external checks:** Google Search Console sitemap submission,
     Rich Results Test validation, and real social preview unfurls (LinkedIn,
     X, Slack).
