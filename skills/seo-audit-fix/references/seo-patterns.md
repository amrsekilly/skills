# Technical SEO, Schema & GEO Patterns

Reusable, MIT-licensed patterns for static and component-based web apps.

## 1. `robots.txt`

```text
User-agent: *
Allow: /

Sitemap: https://example.com/sitemap-index.xml
```

## 2. Filtering `noindex` Legacy Redirects in `@astrojs/sitemap`

Static redirect stubs (`meta http-equiv="refresh"` + `noindex`) are generated
as HTML files and will leak into XML sitemaps unless filtered explicitly:

```js
// astro.config.mjs
const EXCLUDED_PATHS = new Set([
  "/old-post-slug/",
  "/404/",
]);

export default defineConfig({
  site: "https://example.com",
  integrations: [
    sitemap({
      filter: (page) => {
        const pathname = decodeURIComponent(new URL(page).pathname);
        return !EXCLUDED_PATHS.has(pathname);
      },
      serialize: (item) => ({
        ...item,
        lastmod: new Date().toISOString(),
      }),
    }),
  ],
});
```

## 3. Complete Canonical, Robots, Open Graph & Twitter Meta

```html
<link rel="canonical" href={canonicalURL} />
<meta name="author" content="Your Name" />
<meta
  name="robots"
  content={noindex ? "noindex, follow" : "index, follow, max-image-preview:large, max-snippet:-1"}
/>
<meta property="og:site_name" content="Site Name" />
<meta property="og:locale" content="en_US" />
<meta property="og:type" content={type} />
<meta property="og:url" content={canonicalURL} />
<meta property="og:title" content={title} />
<meta property="og:description" content={description} />
<meta property="og:image" content={ogImageURL} />
<meta property="og:image:alt" content={imageAlt} />
<!-- Include width/height/type when known (default 1200x630 card) -->
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:type" content="image/png" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content={title} />
<meta name="twitter:description" content={description} />
<meta name="twitter:image" content={ogImageURL} />
<meta name="twitter:image:alt" content={imageAlt} />
```

## 4. `1200×630` Social Card Spec (`summary_large_image`)

- Dimensions: **1200 × 630 px** (`1.91:1` aspect ratio).
- Never point `summary_large_image` at a small square avatar (`400×400`) — it
  gets awkwardly cropped or rejected on LinkedIn, X, and Slack.
- Keep key text inside the center safe zone (`~80px` horizontal padding).

## 5. JSON-LD `@graph` (`Person` + `WebSite` + `BreadcrumbList` + `BlogPosting`)

```json
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": "https://example.com/#person",
      "name": "Your Name",
      "url": "https://example.com/",
      "image": "https://example.com/images/avatar.jpg",
      "jobTitle": "Engineering Manager",
      "sameAs": [
        "https://github.com/you",
        "https://www.linkedin.com/in/you/"
      ]
    },
    {
      "@type": "WebSite",
      "@id": "https://example.com/#website",
      "url": "https://example.com/",
      "name": "Your Name",
      "publisher": { "@id": "https://example.com/#person" }
    },
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://example.com/" },
        { "@type": "ListItem", "position": 2, "name": "Writing", "item": "https://example.com/writing/" }
      ]
    },
    {
      "@type": "BlogPosting",
      "headline": "Article Headline",
      "description": "Concise 120–155 char summary.",
      "image": "https://example.com/images/post-hero.jpg",
      "datePublished": "2026-01-15T00:00:00.000Z",
      "author": { "@id": "https://example.com/#person" },
      "publisher": { "@id": "https://example.com/#person" },
      "mainEntityOfPage": "https://example.com/writing/post-slug/"
    }
  ]
}
```

## 6. Optional `seoTitle` for Long Legacy Article Headlines

Preserve the full visible `<h1>` and URL slug while keeping `<title>` concise
for SERP display (50–60 chars):

```yaml
---
title: "Very Long Descriptive Legacy Headline That Exceeds Seventy Characters"
seoTitle: "Concise SERP Title — Author Name"
---
```

## 7. RSS Feed `<atom:link rel="self">`

```ts
return rss({
  title: "Site Name",
  description: "Site description.",
  site: context.site,
  xmlns: { atom: "http://www.w3.org/2005/Atom" },
  customData: `<language>en-us</language><atom:link href="https://example.com/rss.xml" rel="self" type="application/rss+xml" />`,
  items,
});
```

## 8. `llms.txt` (AI Search / GEO Readiness)

Place a concise Markdown overview at `/llms.txt`:

```markdown
# Your Name

> One-sentence factual summary of who you are and what this site covers.

## Pages
- [Home](https://example.com/): Overview and featured work
- [Writing](https://example.com/writing/): Technical articles and guides

## Selected Writing
- [Article Title](https://example.com/writing/slug/): Short summary
```
