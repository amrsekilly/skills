/**
 * Built-in zero-dependency web release test suite (node:test).
 *
 * Configure via environment variables:
 *   GATE_BASE=http://127.0.0.1:4321
 *   GATE_SITE=https://amrsekilly.com
 *   GATE_ROUTES=/,/writing/,/off-screen/   (optional; auto-discovered from sitemap)
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";

const BASE = (process.env.GATE_BASE || "http://127.0.0.1:4321").replace(/\/$/, "");
const SITE = (process.env.GATE_SITE || BASE).replace(/\/$/, "");
const EXPLICIT_ROUTES = (process.env.GATE_ROUTES || "")
  .split(",")
  .map((r) => r.trim())
  .filter(Boolean);

function toLocal(urlStr) {
  if (!urlStr) return null;
  if (urlStr.startsWith("/")) return `${BASE}${urlStr}`;
  if (urlStr.startsWith(SITE)) return `${BASE}${urlStr.slice(SITE.length)}`;
  return urlStr;
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x22;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function getMeta(html, attrName, attrVal) {
  const re = new RegExp(
    `<meta[^>]*\\b${attrName}=["']${attrVal}["'][^>]*\\bcontent=["']([^"']*)["'][^>]*>|<meta[^>]*\\bcontent=["']([^"']*)["'][^>]*\\b${attrName}=["']${attrVal}["'][^>]*>`,
    "i"
  );
  const m = html.match(re);
  return m ? decodeHtml(m[1] ?? m[2] ?? "") : null;
}

function getCanonical(html) {
  const m = html.match(
    /<link[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["'][^>]*>|<link[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']canonical["'][^>]*>/i
  );
  return m ? decodeHtml(m[1] || m[2]) : null;
}

function extractUrlBlocks(xml) {
  return Array.from(xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)).map((m) => {
    const body = m[1];
    const loc = body.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1];
    const lastmod = body.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1];
    return { loc: loc ? decodeHtml(loc) : null, lastmod: lastmod || null };
  });
}

let robotsTxt = "";
let robotsStatus = 0;
let sitemapEntries = [];
const pages = new Map(); // route -> { status, html, noindex }

before(async () => {
  // Fetch robots.txt
  const rRes = await fetch(`${BASE}/robots.txt`);
  robotsStatus = rRes.status;
  robotsTxt = rRes.ok ? await rRes.text() : "";

  // Discover sitemap
  const sDirective = robotsTxt.match(/^Sitemap:\s*(\S+)/im)?.[1];
  const candidates = sDirective
    ? [sDirective]
    : [`${SITE}/sitemap-index.xml`, `${SITE}/sitemap.xml`];
  for (const cand of candidates) {
    const sRes = await fetch(toLocal(cand));
    if (!sRes.ok) continue;
    const xml = await sRes.text();
    if (!/<(?:sitemapindex|urlset)\b/i.test(xml)) continue;
    if (/<sitemapindex\b/i.test(xml)) {
      const locs = Array.from(xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)).map((m) =>
        decodeHtml(m[1])
      );
      for (const child of locs) {
        const cRes = await fetch(toLocal(child));
        if (cRes.ok) {
          sitemapEntries.push(...extractUrlBlocks(await cRes.text()));
        }
      }
    } else {
      sitemapEntries.push(...extractUrlBlocks(xml));
    }
    break;
  }

  // Collect routes to inspect
  const routeSet = new Set(EXPLICIT_ROUTES);
  if (routeSet.size === 0) {
    for (const e of sitemapEntries) {
      if (!e.loc) continue;
      try {
        routeSet.add(new URL(e.loc).pathname);
      } catch {}
    }
  }
  if (routeSet.size === 0) routeSet.add("/");

  for (const route of routeSet) {
    const res = await fetch(`${BASE}${route}`, { redirect: "manual" });
    const html = res.ok ? await res.text() : "";
    const robots = getMeta(html, "name", "robots") || "";
    pages.set(route, {
      status: res.status,
      html,
      noindex: /\bnoindex\b/i.test(robots),
    });
  }
});

describe("Routes & Crawlability", () => {
  it("serves robots.txt with a Sitemap directive", () => {
    assert.equal(robotsStatus, 200, `Expected robots.txt HTTP 200, got ${robotsStatus}`);
    assert.match(robotsTxt, /^Sitemap:\s*https?:\/\//im, "robots.txt must include Sitemap: directive");
  });

  it("exposes a valid XML sitemap with lastmod and zero noindex URLs", () => {
    assert.ok(sitemapEntries.length > 0, "Expected at least 1 URL in XML sitemap");
    const missingLastmod = sitemapEntries.filter((e) => !e.lastmod);
    assert.equal(missingLastmod.length, 0, `${missingLastmod.length} sitemap URLs missing <lastmod>`);
    for (const [route, info] of pages.entries()) {
      const inSitemap = sitemapEntries.some((e) => {
        try {
          return new URL(e.loc).pathname === route;
        } catch {
          return false;
        }
      });
      if (inSitemap) {
        assert.equal(info.noindex, false, `noindex page ${route} must not appear in sitemap`);
      }
    }
  });

  it("returns HTTP 200 non-empty HTML for every audited route", () => {
    for (const [route, info] of pages.entries()) {
      assert.equal(info.status, 200, `Expected HTTP 200 for ${route}, got ${info.status}`);
      assert.ok(info.html.length > 100, `Expected non-empty HTML for ${route}`);
    }
  });

  it("marks /404.html with noindex when present", async () => {
    const res = await fetch(`${BASE}/404.html`);
    if (res.status === 404) return;
    const html = await res.text();
    const robots = getMeta(html, "name", "robots") || "";
    assert.match(robots, /\bnoindex\b/i, "/404.html must include meta robots noindex");
  });
});

describe("HTML & Accessibility Contracts", () => {
  it("includes doctype, html lang, skip link, single <main>, and single <h1>", () => {
    for (const [route, { html, noindex }] of pages.entries()) {
      if (noindex) continue;
      assert.match(html, /^<!doctype html>/i, `${route}: missing <!doctype html>`);
      assert.match(html, /<html[^>]*\blang=["'][^"']+["']/i, `${route}: missing <html lang>`);
      assert.match(
        html,
        /<a[^>]*class=["'][^"']*skip-link[^"']*["']|<a[^>]*href=["']#main/i,
        `${route}: missing skip-to-main-content link`
      );
      const mains = (html.match(/<main[\s>]/gi) || []).length;
      assert.equal(mains, 1, `${route}: expected 1 <main>, found ${mains}`);
      const h1s = (html.match(/<h1[\s>]/gi) || []).length;
      assert.equal(h1s, 1, `${route}: expected 1 <h1>, found ${h1s}`);
    }
  });

  it("avoids redundant role words inside <nav aria-label>", () => {
    for (const [route, { html }] of pages.entries()) {
      for (const m of html.matchAll(/<nav[^>]*\baria-label=["']([^"']+)["']/gi)) {
        assert.doesNotMatch(
          m[1],
          /\bnavigation\b/i,
          `${route}: <nav aria-label="${m[1]}"> redundantly repeats "navigation"`
        );
      }
    }
  });

  it("provides alt attributes on all images and avoids duplicate IDs", () => {
    for (const [route, { html }] of pages.entries()) {
      for (const m of html.matchAll(/<img\b([^>]*)>/gi)) {
        assert.match(m[1], /\balt=/i, `${route}: <img> missing alt attribute: ${m[0].slice(0, 80)}`);
      }
      const seen = new Set();
      for (const m of html.matchAll(/\bid=["']([^"']+)["']/gi)) {
        const id = m[1];
        assert.ok(!seen.has(id), `${route}: duplicate id="${id}"`);
        seen.add(id);
      }
    }
  });
});

describe("SEO, Structured Data & Feeds", () => {
  it("provides unique titles (<=70 chars), descriptions (<=160 chars), and canonical URLs", () => {
    const titles = new Map();
    const descs = new Map();
    for (const [route, { html, noindex }] of pages.entries()) {
      if (noindex) continue;
      const rawTitle = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "";
      const title = decodeHtml(rawTitle.trim());
      assert.ok(title.length >= 10 && title.length <= 70, `${route}: title length ${title.length} out of range (10-70): "${title}"`);
      assert.ok(!titles.has(title), `${route}: duplicate title also on ${titles.get(title)}`);
      titles.set(title, route);

      const desc = getMeta(html, "name", "description") || "";
      assert.ok(desc.length >= 50 && desc.length <= 160, `${route}: description length ${desc.length} out of range (50-160)`);
      assert.ok(!descs.has(desc), `${route}: duplicate description also on ${descs.get(desc)}`);
      descs.set(desc, route);

      const canonical = getCanonical(html);
      assert.ok(canonical && canonical.startsWith(SITE), `${route}: invalid canonical "${canonical}"`);
    }
  });

  it("includes Open Graph metadata, reachable og:image, and valid JSON-LD", async () => {
    const checkedImages = new Set();
    for (const [route, { html, noindex }] of pages.entries()) {
      if (noindex) continue;
      for (const prop of ["og:title", "og:description", "og:image", "og:image:alt", "og:site_name"]) {
        assert.ok(getMeta(html, "property", prop), `${route}: missing ${prop}`);
      }
      const ogImg = getMeta(html, "property", "og:image");
      if (ogImg && !checkedImages.has(ogImg)) {
        checkedImages.add(ogImg);
        const res = await fetch(toLocal(ogImg));
        assert.equal(res.status, 200, `${route}: unreachable og:image ${ogImg} (HTTP ${res.status})`);
      }

      const ldBlocks = Array.from(
        html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
      ).map((m) => m[1]);
      assert.ok(ldBlocks.length > 0, `${route}: missing JSON-LD structured data`);
      let hasBlogPosting = false;
      for (const raw of ldBlocks) {
        const parsed = JSON.parse(raw);
        assert.ok(parsed["@context"], `${route}: JSON-LD missing @context`);
        const nodes = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
        for (const node of nodes) {
          if (node["@type"] === "BlogPosting") {
            hasBlogPosting = true;
            for (const req of ["headline", "datePublished", "author", "image"]) {
              assert.ok(node[req], `${route}: BlogPosting missing ${req}`);
            }
          }
        }
      }
      if (/^\/writing\/[^/]+\/$/.test(route)) {
        assert.ok(hasBlogPosting, `${route}: article missing BlogPosting JSON-LD`);
      }
    }
  });

  it("serves valid RSS feed with atom:link and /llms.txt", async () => {
    const rss = await fetch(`${BASE}/rss.xml`);
    assert.equal(rss.status, 200, `Expected /rss.xml HTTP 200, got ${rss.status}`);
    const rssXml = await rss.text();
    assert.match(rssXml, /atom:link[^>]*rel=["']self["']/i, "/rss.xml missing atom:link rel=self");

    const llms = await fetch(`${BASE}/llms.txt`);
    assert.equal(llms.status, 200, `Expected /llms.txt HTTP 200, got ${llms.status}`);
  });
});

describe("Security & Privacy Hygiene", () => {
  const SECRET_PATTERNS = [
    /AKIA[0-9A-Z]{16}/,
    /BEGIN (?:RSA|EC|OPENSSH) PRIVATE KEY/,
    /\b(?:ADMIN_TOKEN|UPLOAD_TOKEN)\s*[:=]\s*["'][A-Za-z0-9_\-]{12,}/,
  ];

  it("contains no leaked secret patterns or insecure http:// media embeds", () => {
    for (const [route, { html }] of pages.entries()) {
      for (const pat of SECRET_PATTERNS) {
        assert.doesNotMatch(html, pat, `${route}: matched secret pattern ${pat}`);
      }
      for (const m of html.matchAll(/<(?:img|script)\b[^>]*\bsrc=["'](http:\/\/[^"']+)["']/gi)) {
        assert.match(
          m[1],
          /^http:\/\/(?:127\.0\.0\.1|localhost)/i,
          `${route}: insecure http:// embed found: ${m[1]}`
        );
      }
    }
  });

  it("uses rel=noopener on every target=_blank anchor", () => {
    for (const [route, { html }] of pages.entries()) {
      for (const m of html.matchAll(/<a\b[^>]*\btarget=["']_blank["'][^>]*>/gi)) {
        assert.match(
          m[0],
          /\brel=["'][^"']*noopener[^"']*["']/i,
          `${route}: target="_blank" link missing rel="noopener": ${m[0].slice(0, 120)}`
        );
      }
    }
  });
});
