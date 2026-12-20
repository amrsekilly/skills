#!/usr/bin/env node
/**
 * Zero-dependency technical SEO, structured-data, social-card, and feed auditor.
 * Requires Node 20+ (uses built-in fetch).
 *
 * Usage:
 *   node scripts/seo-audit.mjs \
 *     --base http://127.0.0.1:4321 \
 *     --site https://amrsekilly.com \
 *     --json /tmp/seo-report.json
 */
import fs from "node:fs";

function parseArgs(argv) {
  const args = {
    base: "http://127.0.0.1:4321",
    site: null,
    routes: [],
    json: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const f = argv[i];
    const n = argv[i + 1];
    if (f === "--base" && n) {
      args.base = n.replace(/\/$/, "");
      i++;
    } else if (f === "--site" && n) {
      args.site = n.replace(/\/$/, "");
      i++;
    } else if (f === "--routes" && n) {
      args.routes = n.split(",").map((r) => r.trim()).filter(Boolean);
      i++;
    } else if (f === "--json" && n) {
      args.json = n;
      i++;
    }
  }
  if (!args.site) args.site = args.base;
  return args;
}

function toLocalUrl(urlStr, site, base) {
  if (!urlStr) return null;
  if (urlStr.startsWith("/")) return `${base}${urlStr}`;
  if (urlStr.startsWith(site)) return `${base}${urlStr.slice(site.length)}`;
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
  const m = html.match(/<link[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["'][^>]*>|<link[^>]*\bhref=["']([^"']+)["'][^>]*\brel=["']canonical["'][^>]*>/i);
  return m ? decodeHtml(m[1] || m[2]) : null;
}

function parseImageSize(buf) {
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), type: "png" };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), type: "jpeg" };
      }
      i += 2 + len;
    }
  }
  return null;
}

function extractLocs(xml) {
  return Array.from(xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)).map((m) => decodeHtml(m[1]));
}

function extractUrlBlocks(xml) {
  return Array.from(xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)).map((m) => {
    const body = m[1];
    const loc = body.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1];
    const lastmod = body.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1];
    return { loc: loc ? decodeHtml(loc) : null, lastmod: lastmod || null };
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const errors = [];
  const warnings = [];
  const err = (scope, msg) => errors.push({ scope, msg });
  const warn = (scope, msg) => warnings.push({ scope, msg });

  // 1. robots.txt
  let sitemapUrls = [];
  try {
    const r = await fetch(`${args.base}/robots.txt`);
    if (!r.ok) {
      err("robots.txt", `HTTP ${r.status}`);
    } else {
      const txt = await r.text();
      const sLine = txt.match(/^Sitemap:\s*(\S+)/gim);
      if (!sLine) {
        warn("robots.txt", "Missing Sitemap: directive");
      } else {
        sitemapUrls = sLine.map((l) => l.replace(/^Sitemap:\s*/i, "").trim());
      }
    }
  } catch (e) {
    err("robots.txt", String(e.message));
  }

  // 2. Sitemaps
  const sitemapEntries = [];
  const seedSitemaps = sitemapUrls.length
    ? sitemapUrls
    : [`${args.site}/sitemap-index.xml`, `${args.site}/sitemap.xml`];
  let foundSitemap = false;
  for (const sm of seedSitemaps) {
    const localSm = toLocalUrl(sm, args.site, args.base);
    const r = await fetch(localSm);
    if (!r.ok) continue;
    foundSitemap = true;
    const xml = await r.text();
    if (/<sitemapindex/i.test(xml)) {
      for (const child of extractLocs(xml)) {
        const cr = await fetch(toLocalUrl(child, args.site, args.base));
        if (!cr.ok) {
          err("sitemap", `Child sitemap HTTP ${cr.status}: ${child}`);
          continue;
        }
        const cxml = await cr.text();
        sitemapEntries.push(...extractUrlBlocks(cxml));
      }
    } else {
      sitemapEntries.push(...extractUrlBlocks(xml));
    }
    break;
  }
  if (!foundSitemap) {
    err("sitemap", "No reachable sitemap-index.xml or sitemap.xml found");
  } else {
    const missingLastmod = sitemapEntries.filter((e) => !e.lastmod).length;
    if (missingLastmod > 0) {
      warn("sitemap", `${missingLastmod}/${sitemapEntries.length} URLs missing <lastmod>`);
    }
  }

  // Build route list
  const routeSet = new Set(args.routes);
  for (const entry of sitemapEntries) {
    if (!entry.loc) continue;
    try {
      const u = new URL(entry.loc);
      routeSet.add(u.pathname);
    } catch {}
  }
  const routes = Array.from(routeSet).sort();

  // 3. Audit each route
  const titles = new Map();
  const descriptions = new Map();
  const internalLinks = new Set();
  const ogImageCache = new Map();
  const pageReports = [];

  for (const route of routes) {
    const res = await fetch(`${args.base}${route}`, { redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      warn(route, `Sitemap/route returns HTTP ${res.status} redirect`);
      continue;
    }
    if (!res.ok) {
      err(route, `HTTP ${res.status}`);
      continue;
    }
    const html = await res.text();
    const isSitemapEntry = sitemapEntries.some((e) => {
      try {
        return new URL(e.loc).pathname === route || decodeURIComponent(new URL(e.loc).pathname) === decodeURIComponent(route);
      } catch {
        return false;
      }
    });

    const robots = getMeta(html, "name", "robots") || "";
    const isNoindex = /\bnoindex\b/i.test(robots);
    if (isNoindex && isSitemapEntry) {
      err(route, `Contains meta robots="${robots}" (noindex) but is listed in the XML sitemap`);
    }

    const lang = html.match(/<html[^>]*\blang=["']([^"']+)["']/i)?.[1];
    if (!lang) err(route, "Missing <html lang>");

    const titleRaw = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const title = titleRaw ? decodeHtml(titleRaw.trim()) : "";
    if (!title) {
      err(route, "Missing <title>");
    } else if (!isNoindex) {
      if (title.length > 70) warn(route, `<title> is ${title.length} chars (>70): "${title}"`);
      if (title.length < 10) warn(route, `<title> is short (${title.length} chars): "${title}"`);
      if (titles.has(title)) warn(route, `Duplicate <title> also on ${titles.get(title)}`);
      else titles.set(title, route);
    }

    if (isNoindex) {
      pageReports.push({ route, status: res.status, noindex: true, title });
      continue;
    }

    const desc = getMeta(html, "name", "description") || "";
    if (!desc) {
      err(route, "Missing meta description");
    } else {
      if (desc.length < 50) warn(route, `Meta description is short (${desc.length} chars)`);
      if (desc.length > 160) warn(route, `Meta description is long (${desc.length} chars >160)`);
      if (descriptions.has(desc)) warn(route, `Duplicate meta description also on ${descriptions.get(desc)}`);
      else descriptions.set(desc, route);
    }

    const canonical = getCanonical(html);
    if (!canonical) {
      err(route, "Missing <link rel=\"canonical\">");
    } else if (!canonical.startsWith(args.site)) {
      warn(route, `Canonical "${canonical}" does not match site origin "${args.site}"`);
    }

    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    if (h1Count !== 1) err(route, `Expected 1 <h1>, found ${h1Count}`);

    // Open Graph & Twitter
    const ogTitle = getMeta(html, "property", "og:title");
    const ogDesc = getMeta(html, "property", "og:description");
    const ogImage = getMeta(html, "property", "og:image");
    const ogSiteName = getMeta(html, "property", "og:site_name");
    const ogImageAlt = getMeta(html, "property", "og:image:alt");
    const twCard = getMeta(html, "name", "twitter:card");

    if (!ogTitle) err(route, "Missing og:title");
    if (!ogDesc) err(route, "Missing og:description");
    if (!ogImage) err(route, "Missing og:image");
    if (!ogSiteName) warn(route, "Missing og:site_name");
    if (!ogImageAlt) warn(route, "Missing og:image:alt");
    if (!twCard) warn(route, "Missing twitter:card");

    if (ogImage) {
      if (!ogImageCache.has(ogImage)) {
        const localImg = toLocalUrl(ogImage, args.site, args.base);
        try {
          const ir = await fetch(localImg);
          if (!ir.ok) {
            ogImageCache.set(ogImage, { ok: false, status: ir.status });
          } else {
            const buf = Buffer.from(await ir.arrayBuffer());
            const dims = parseImageSize(buf);
            ogImageCache.set(ogImage, { ok: true, status: ir.status, dims });
          }
        } catch (e) {
          ogImageCache.set(ogImage, { ok: false, error: String(e.message) });
        }
      }
      const imgInfo = ogImageCache.get(ogImage);
      if (!imgInfo.ok) {
        err(route, `og:image unreachable (${imgInfo.status || imgInfo.error}): ${ogImage}`);
      } else if (twCard === "summary_large_image" && imgInfo.dims) {
        const { width, height } = imgInfo.dims;
        const ratio = width / Math.max(1, height);
        if (width < 800 || ratio < 1.3) {
          warn(
            route,
            `og:image ${width}x${height} (ratio ${ratio.toFixed(2)}) is small/non-landscape for summary_large_image: ${ogImage}`
          );
        }
      }
    }

    // JSON-LD
    const ldBlocks = Array.from(
      html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
    ).map((m) => m[1]);
    if (ldBlocks.length === 0) {
      warn(route, "No JSON-LD structured data found");
    } else {
      let hasBlogPosting = false;
      for (const raw of ldBlocks) {
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (e) {
          err(route, `Invalid JSON-LD: ${e.message}`);
          continue;
        }
        if (!parsed["@context"]) err(route, "JSON-LD missing @context");
        const nodes = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
        for (const node of nodes) {
          if (node["@type"] === "BlogPosting") {
            hasBlogPosting = true;
            for (const req of ["headline", "datePublished", "author", "image"]) {
              if (!node[req]) err(route, `BlogPosting JSON-LD missing "${req}"`);
            }
          } else if (node["@type"] === "Person") {
            if (!node.name || !node.url) err(route, "Person JSON-LD missing name or url");
          }
        }
      }
      if (/^\/writing\/[^/]+\/$/.test(route) && !hasBlogPosting) {
        warn(route, "Article route missing BlogPosting JSON-LD schema");
      }
    }

    // Collect internal links
    for (const m of html.matchAll(/<a[^>]*\bhref=["'](\/[^"'#]*)["']/gi)) {
      const href = m[1].split("?")[0];
      if (href && !href.startsWith("//") && href !== "/rss.xml") {
        internalLinks.add(href);
      }
    }

    pageReports.push({ route, status: res.status, noindex: false, title, descLen: desc.length, h1Count, jsonLdCount: ldBlocks.length });
  }

  // 4. Verify internal links return 200
  let brokenLinks = 0;
  for (const href of internalLinks) {
    const r = await fetch(`${args.base}${href}`);
    if (!r.ok) {
      err("internal-link", `Broken internal link HTTP ${r.status}: ${href}`);
      brokenLinks++;
    }
  }

  // 5. 404.html noindex check
  try {
    const r404 = await fetch(`${args.base}/404.html`);
    if (r404.ok) {
      const h404 = await r404.text();
      const robots404 = getMeta(h404, "name", "robots") || "";
      if (!/\bnoindex\b/i.test(robots404)) {
        warn("/404.html", "404 page is missing <meta name=\"robots\" content=\"noindex\">");
      }
    }
  } catch {}

  // 6. RSS feed check
  try {
    const rss = await fetch(`${args.base}/rss.xml`);
    if (!rss.ok) {
      warn("/rss.xml", `HTTP ${rss.status}`);
    } else {
      const xml = await rss.text();
      if (!/atom:link[^>]*rel=["']self["']/i.test(xml)) {
        warn("/rss.xml", 'Missing <atom:link rel="self"> element');
      }
    }
  } catch (e) {
    warn("/rss.xml", String(e.message));
  }

  // 7. llms.txt check
  try {
    const llms = await fetch(`${args.base}/llms.txt`);
    if (!llms.ok) {
      warn("/llms.txt", `Missing /llms.txt (HTTP ${llms.status})`);
    }
  } catch {
    warn("/llms.txt", "Missing /llms.txt");
  }

  // Print concise report
  console.log(`SEO Audit: ${args.base} (site: ${args.site})`);
  console.log(`Sitemap URLs: ${sitemapEntries.length} | Audited pages: ${pageReports.length} | Internal links checked: ${internalLinks.size} (broken: ${brokenLinks})`);
  console.log(`Errors: ${errors.length} | Warnings: ${warnings.length}\n`);

  if (errors.length) {
    console.log("ERRORS:");
    for (const e of errors) console.log(`  [ERR]  ${e.scope}: ${e.msg}`);
  }
  if (warnings.length) {
    console.log("WARNINGS:");
    for (const w of warnings) console.log(`  [WARN] ${w.scope}: ${w.msg}`);
  }

  const report = {
    base: args.base,
    site: args.site,
    sitemapCount: sitemapEntries.length,
    pagesAudited: pageReports.length,
    internalLinksChecked: internalLinks.size,
    errorCount: errors.length,
    warningCount: warnings.length,
    errors,
    warnings,
    pages: pageReports,
  };
  if (args.json) {
    fs.writeFileSync(args.json, JSON.stringify(report, null, 2));
  }
  if (errors.length > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
