import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  matchGlob,
  discoverGates,
  selectGates,
  loadRepoConfig,
  buildCommand,
} from "../scripts/run-gate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUN_GATE = path.resolve(__dirname, "../scripts/run-gate.mjs");
const RELEASE_TESTS = path.resolve(__dirname, "../scripts/release-tests.mjs");

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("Glob matching & gate selection", () => {
  it("matches nested paths, extensions, and exact files", () => {
    assert.equal(matchGlob("src/styles/global.css", "src/**"), true);
    assert.equal(matchGlob("src/styles/global.css", "**/*.css"), true);
    assert.equal(matchGlob("public/robots.txt", "public/**"), true);
    assert.equal(matchGlob("astro.config.mjs", "astro.config.*"), true);
    assert.equal(matchGlob("README.md", "src/**"), false);
    assert.equal(matchGlob("docs/notes.txt", "**/*.css"), false);
  });

  it("selects only applicable skills based on changed files, or all with --all", () => {
    const gates = [
      { id: "a11y", match: ["**/*.css", "**/*.astro"], required: true },
      { id: "seo", match: ["public/robots.txt", "astro.config.*"], required: true },
    ];
    assert.deepEqual(selectGates(gates, ["src/styles/global.css"]).map((g) => g.id), ["a11y"]);
    assert.deepEqual(selectGates(gates, ["public/robots.txt"]).map((g) => g.id), ["seo"]);
    assert.deepEqual(selectGates(gates, ["README.md"]).map((g) => g.id), []);
    assert.deepEqual(selectGates(gates, ["README.md"], { runAll: true }).map((g) => g.id), ["a11y", "seo"]);
    assert.deepEqual(selectGates(gates, ["README.md"], { runAll: true, disable: ["seo"] }).map((g) => g.id), ["a11y"]);
  });

  it("replaces command placeholders accurately", () => {
    const cmd = buildCommand("node {skillDir}/run.mjs --base {base} --site {site} --routes {routes}", {
      skillDir: "/s",
      base: "http://127.0.0.1:4321",
      site: "https://example.com",
      routes: "/,/about/",
    });
    assert.equal(cmd, "node /s/run.mjs --base http://127.0.0.1:4321 --site https://example.com --routes /,/about/");
  });
});

describe("Auto-discovery & blocking behavior", () => {
  it("discovers a brand-new future skill dropped into a skills directory and passes when it exits 0", () => {
    const skillsDir = makeTmpDir("skills-pass-");
    const repoDir = makeTmpDir("repo-pass-");
    try {
      const mockDir = path.join(skillsDir, "mock-perf-skill");
      fs.mkdirSync(mockDir, { recursive: true });
      fs.writeFileSync(
        path.join(mockDir, "gate.json"),
        JSON.stringify({
          id: "mock-perf-skill",
          name: "Mock Future Perf Skill",
          required: true,
          match: ["src/**"],
          command: "node -e \"console.log('mock-perf ok')\"",
        })
      );

      const discovered = discoverGates([skillsDir]);
      assert.equal(discovered.length, 1);
      assert.equal(discovered[0].id, "mock-perf-skill");

      const r = spawnSync(
        process.execPath,
        [RUN_GATE, "--cwd", repoDir, "--skills-dir", skillsDir, "--all", "--skip-build", "--skip-release-tests"],
        { encoding: "utf8" }
      );
      assert.equal(r.status, 0, r.stderr || r.stdout);
      assert.match(r.stdout, /mock-perf-skill/);
      assert.match(r.stdout, /ALL REQUIRED GATES PASSED/);
    } finally {
      fs.rmSync(skillsDir, { recursive: true, force: true });
      fs.rmSync(repoDir, { recursive: true, force: true });
    }
  });

  it("blocks (exit code 1) when any required future skill fails", () => {
    const skillsDir = makeTmpDir("skills-fail-");
    const repoDir = makeTmpDir("repo-fail-");
    try {
      const failDir = path.join(skillsDir, "mock-security-skill");
      fs.mkdirSync(failDir, { recursive: true });
      fs.writeFileSync(
        path.join(failDir, "gate.json"),
        JSON.stringify({
          id: "mock-security-skill",
          name: "Mock Security Gate",
          required: true,
          match: ["**/*"],
          command: "node -e \"process.exit(1)\"",
        })
      );

      const r = spawnSync(
        process.execPath,
        [RUN_GATE, "--cwd", repoDir, "--skills-dir", skillsDir, "--all", "--skip-build", "--skip-release-tests"],
        { encoding: "utf8" }
      );
      assert.equal(r.status, 1);
      assert.match(r.stdout, /\[FAIL\]\s+mock-security-skill/);
      assert.match(r.stderr, /BLOCKED/);
    } finally {
      fs.rmSync(skillsDir, { recursive: true, force: true });
      fs.rmSync(repoDir, { recursive: true, force: true });
    }
  });

  it("loads repo-level .quality-gate.json overrides cleanly", () => {
    const repoDir = makeTmpDir("repo-cfg-");
    try {
      fs.writeFileSync(
        path.join(repoDir, ".quality-gate.json"),
        JSON.stringify({ site: "https://example.org", disable: ["foo"] })
      );
      const cfg = loadRepoConfig(repoDir);
      assert.equal(cfg.site, "https://example.org");
      assert.deepEqual(cfg.disable, ["foo"]);
    } finally {
      fs.rmSync(repoDir, { recursive: true, force: true });
    }
  });
});

function startMockServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, base: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function runNodeTestAsync(filePath, env) {
  const cleanEnv = { ...env };
  delete cleanEnv.NODE_TEST_CONTEXT;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--test", filePath], { env: cleanEnv });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

describe("Built-in release-tests.mjs verification", () => {
  it("passes against a clean mock site", async () => {
    const { server, base } = await startMockServer((req, res) => {
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end(`User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
      } else if (req.url === "/sitemap.xml") {
        res.writeHead(200, { "content-type": "application/xml" });
        res.end(`<?xml version="1.0"?><urlset><url><loc>${base}/</loc><lastmod>2026-12-20T00:00:00Z</lastmod></url></urlset>`);
      } else if (req.url === "/og.png") {
        res.writeHead(200, { "content-type": "image/png" });
        res.end(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      } else if (req.url === "/404.html") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(`<!doctype html><html lang="en"><head><meta name="robots" content="noindex"><title>Not Found</title></head><body><h1>404</h1></body></html>`);
      } else if (req.url === "/rss.xml") {
        res.writeHead(200, { "content-type": "application/xml" });
        res.end(`<rss xmlns:atom="http://www.w3.org/2005/Atom"><channel><atom:link href="${base}/rss.xml" rel="self" type="application/rss+xml"/></channel></rss>`);
      } else if (req.url === "/llms.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("# Mock Site\n");
      } else {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(`<!doctype html><html lang="en"><head>
          <title>Clean Mock Site — Quality Gate</title>
          <meta name="description" content="A clean mock web page created strictly to validate the pre-publish quality gate release test suite." />
          <link rel="canonical" href="${base}/" />
          <meta property="og:title" content="Clean Mock Site" />
          <meta property="og:description" content="A clean mock web page for testing." />
          <meta property="og:image" content="${base}/og.png" />
          <meta property="og:image:alt" content="Mock OG card" />
          <meta property="og:site_name" content="Mock Site" />
          <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "Mock Site" })}</script>
        </head><body>
          <a href="#main-content" class="skip-link">Skip to main content</a>
          <header><nav aria-label="Primary"><a href="https://example.com" target="_blank" rel="noopener noreferrer">Ext</a></nav></header>
          <main id="main-content"><h1>Hello World</h1><img src="${base}/og.png" alt="Logo"/></main>
        </body></html>`);
      }
    });
    try {
      const r = await runNodeTestAsync(RELEASE_TESTS, {
        ...process.env,
        GATE_BASE: base,
        GATE_SITE: base,
      });
      assert.equal(r.status, 0, r.stdout + r.stderr);
    } finally {
      server.close();
    }
  });

  it("fails when a page omits skip link, rel=noopener, or leaks noindex into sitemap", async () => {
    const { server, base } = await startMockServer((req, res) => {
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("User-agent: *\nAllow: /\n");
      } else if (req.url === "/sitemap.xml") {
        res.writeHead(200, { "content-type": "application/xml" });
        res.end(`<?xml version="1.0"?><urlset><url><loc>${base}/</loc></url></urlset>`);
      } else {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(`<!doctype html><html><head><meta name="robots" content="noindex"><title>Bad</title></head><body><a href="https://example.com" target="_blank">Oops</a></body></html>`);
      }
    });
    try {
      const r = await runNodeTestAsync(RELEASE_TESTS, {
        ...process.env,
        GATE_BASE: base,
        GATE_SITE: base,
      });
      assert.notEqual(r.status, 0, "Expected release-tests.mjs to fail on broken mock site");
      assert.match(r.stdout, /Sitemap directive|skip-link|noopener|noindex/i);
    } finally {
      server.close();
    }
  });
});
