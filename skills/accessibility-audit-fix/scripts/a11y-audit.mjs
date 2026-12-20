#!/usr/bin/env node
/**
 * Dual-theme automated accessibility audit script (axe-core + structural heuristics).
 *
 * Requires `puppeteer-core` and `axe-core` available on NODE_PATH or locally installed.
 * Usage:
 *   NODE_PATH=/tmp/a11y-runner/node_modules node scripts/a11y-audit.mjs \
 *     --base http://127.0.0.1:4321 \
 *     --routes /,/writing/,/off-screen/ \
 *     --themes dark,light \
 *     --json /tmp/a11y-report.json
 */
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
const axePath = require.resolve("axe-core/axe.min.js");
const axeSource = fs.readFileSync(axePath, "utf8");

function parseArgs(argv) {
  const args = {
    base: "http://127.0.0.1:4321",
    routes: ["/"],
    themes: ["dark", "light"],
    json: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === "--base" && next) {
      args.base = next.replace(/\/$/, "");
      i++;
    } else if (flag === "--routes" && next) {
      args.routes = next.split(",").map((r) => r.trim()).filter(Boolean);
      i++;
    } else if (flag === "--themes" && next) {
      args.themes = next.split(",").map((t) => t.trim()).filter(Boolean);
      i++;
    } else if (flag === "--json" && next) {
      args.json = next;
      i++;
    }
  }
  return args;
}

function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(
    "Chrome/Chromium executable not found. Set CHROME_PATH environment variable."
  );
}

async function runHeuristics(page) {
  return page.evaluate(() => {
    const findings = [];

    // 1. HTML lang
    if (!document.documentElement.getAttribute("lang")?.trim()) {
      findings.push({ rule: "html-lang", severity: "serious", detail: "Missing lang attribute on <html>" });
    }

    // 2. Skip link
    const skip = document.querySelector('a[href^="#main"], a.skip-link, a[href="#content"]');
    if (!skip) {
      findings.push({ rule: "skip-link", severity: "serious", detail: "No skip-to-main-content link found" });
    }

    // 3. Main landmark
    const mains = document.querySelectorAll("main");
    if (mains.length !== 1) {
      findings.push({ rule: "main-landmark", severity: "moderate", detail: `Expected 1 <main> landmark, found ${mains.length}` });
    }

    // 4. Redundant role word in <nav aria-label>
    document.querySelectorAll("nav[aria-label]").forEach((nav) => {
      const label = (nav.getAttribute("aria-label") || "").trim();
      if (/\bnavigation\b/i.test(label)) {
        findings.push({
          rule: "nav-redundant-label",
          severity: "moderate",
          detail: `<nav aria-label="${label}"> repeats the word "navigation"`,
        });
      }
    });

    // 5. Duplicate IDs
    const seen = new Map();
    document.querySelectorAll("[id]").forEach((el) => {
      const id = el.getAttribute("id");
      if (!id) return;
      seen.set(id, (seen.get(id) || 0) + 1);
    });
    for (const [id, count] of seen.entries()) {
      if (count > 1) {
        findings.push({ rule: "duplicate-id", severity: "serious", detail: `Duplicate id="${id}" (${count} occurrences)` });
      }
    }

    // 6. Invisible (opacity: 0) interactive controls still in tab order
    document.querySelectorAll("button, a[href], input, select, textarea").forEach((el) => {
      if (el.getAttribute("tabindex") === "-1") return;
      if (el.closest("[hidden], [aria-hidden='true']")) return;
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") return;
      if (parseFloat(style.opacity) === 0 && style.pointerEvents === "none") {
        findings.push({
          rule: "hidden-tabbable",
          severity: "serious",
          detail: `Element <${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}> has opacity:0 & pointer-events:none but remains tabbable`,
        });
      }
    });

    return findings;
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const executablePath = findChrome();

  const browser = await puppeteer.launch({
    executablePath,
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
  });

  const results = [];
  let totalAxeViolations = 0;
  let totalHeuristics = 0;

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    for (const route of args.routes) {
      const url = `${args.base}${route}`;
      for (const theme of args.themes) {
        await page.emulateMediaFeatures([
          { name: "prefers-color-scheme", value: theme },
          { name: "prefers-reduced-motion", value: "reduce" },
        ]);
        await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
        await page.evaluate((t) => {
          document.documentElement.setAttribute("data-theme", t);
          // Ensure reveal animations have settled cleanly before contrast checks
          document.querySelectorAll(".reveal").forEach((el) => {
            el.style.animation = "none";
            el.style.opacity = "1";
            el.style.transform = "none";
          });
        }, theme);
        await new Promise((r) => setTimeout(r, 150));

        await page.evaluate(axeSource);
        const axe = await page.evaluate(async () => {
          return window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          });
        });
        const heuristics = await runHeuristics(page);

        const violations = axe.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          tags: v.tags,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            html: n.html.slice(0, 220),
            summary: n.failureSummary,
          })),
        }));

        totalAxeViolations += violations.length;
        totalHeuristics += heuristics.length;

        results.push({ route, theme, violations, heuristics });
        console.log(
          `${violations.length === 0 && heuristics.length === 0 ? "PASS" : "FAIL"}  [${theme.padEnd(5)}]  ${route.padEnd(28)}  axe:${String(violations.length).padStart(2)}  heur:${String(heuristics.length).padStart(2)}`
        );
        for (const v of violations) {
          console.log(`      - [axe/${v.impact}] ${v.id} (${v.nodes.length} node${v.nodes.length === 1 ? "" : "s"}): ${v.help}`);
        }
        for (const h of heuristics) {
          console.log(`      - [heur/${h.severity}] ${h.rule}: ${h.detail}`);
        }
      }
    }
  } finally {
    await browser.close();
  }

  const report = {
    base: args.base,
    routes: args.routes,
    themes: args.themes,
    totalAxeViolations,
    totalHeuristics,
    results,
  };

  if (args.json) {
    fs.writeFileSync(args.json, JSON.stringify(report, null, 2));
  }

  console.log(`\nSummary: ${results.length} audits | axe violations: ${totalAxeViolations} | heuristic findings: ${totalHeuristics}`);
  if (totalAxeViolations > 0 || totalHeuristics > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
