#!/usr/bin/env node
/**
 * Extensible Pre-Publish Quality Gate Orchestrator (zero dependencies).
 *
 * Auto-discovers quality skills via `gate.json` manifests across sibling
 * skills directories and `~/.gemini/config/skills`, runs build & built-in
 * `node:test` release tests, executes all matched skills, and exits non-zero
 * if any required gate fails.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_ROOT = path.resolve(__dirname, "..");
const RELEASE_TESTS = path.join(__dirname, "release-tests.mjs");

export function matchGlob(filePath, pattern) {
  const normFile = String(filePath).replace(/\\/g, "/").replace(/^\.\//, "");
  const normPat = String(pattern).replace(/\\/g, "/").replace(/^\.\//, "");

  // Convert glob to regex cleanly
  let re = "^";
  for (let i = 0; i < normPat.length; i++) {
    const ch = normPat[i];
    const next = normPat[i + 1];
    const next2 = normPat[i + 2];
    if (ch === "*" && next === "*" && next2 === "/") {
      re += "(?:.*/)?";
      i += 2;
    } else if (ch === "*" && next === "*") {
      re += ".*";
      i += 1;
    } else if (ch === "*") {
      re += "[^/]*";
    } else if (ch === "?") {
      re += "[^/]";
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      re += "\\" + ch;
    } else {
      re += ch;
    }
  }
  re += "$";
  return new RegExp(re).test(normFile);
}

export function matchesAny(fileList, patterns) {
  if (!patterns || patterns.length === 0) return true;
  return fileList.some((file) => patterns.some((pat) => matchGlob(file, pat)));
}

export function loadRepoConfig(cwd) {
  const cfgPath = path.join(cwd, ".quality-gate.json");
  if (!fs.existsSync(cfgPath)) return {};
  return JSON.parse(fs.readFileSync(cfgPath, "utf8"));
}

export function discoverGates(skillsDirs) {
  const found = new Map();
  for (const dir of skillsDirs) {
    if (!dir || !fs.existsSync(dir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
      const skillDir = path.join(dir, entry.name);
      const manifestPath = path.join(skillDir, "gate.json");
      if (!fs.existsSync(manifestPath)) continue;
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
        const id = manifest.id || entry.name;
        if (!found.has(id)) {
          found.set(id, {
            id,
            name: manifest.name || id,
            required: manifest.required !== false,
            match: Array.isArray(manifest.match) ? manifest.match : ["**/*"],
            command: manifest.command,
            requiresRunnerDeps: Array.isArray(manifest.requiresRunnerDeps)
              ? manifest.requiresRunnerDeps
              : [],
            timeoutSec: Number(manifest.timeoutSec || 120),
            skillDir: fs.realpathSync(skillDir),
          });
        }
      } catch (err) {
        console.warn(`[gate] Skipping invalid manifest ${manifestPath}: ${err.message}`);
      }
    }
  }
  return Array.from(found.values()).sort((a, b) => a.id.localeCompare(b.id));
}

export function selectGates(gates, changedFiles, options = {}) {
  const disabled = new Set(options.disable || []);
  return gates.filter((gate) => {
    if (disabled.has(gate.id)) return false;
    if (options.runAll) return true;
    return matchesAny(changedFiles, gate.match);
  });
}

export function buildCommand(template, vars) {
  return String(template).replace(/\{(skillDir|cwd|base|site|routes|themes)\}/g, (_, key) => {
    return vars[key] ?? "";
  });
}

function getChangedFiles(cwd) {
  const files = new Set();
  const cmds = [
    ["diff", "--name-only", "HEAD"],
    ["diff", "--cached", "--name-only"],
    ["ls-files", "--others", "--exclude-standard"],
  ];
  for (const args of cmds) {
    const r = spawnSync("git", args, { cwd, encoding: "utf8" });
    if (r.status === 0 && r.stdout) {
      for (const line of r.stdout.split("\n")) {
        const trimmed = line.trim();
        if (trimmed) files.add(trimmed);
      }
    }
  }
  return Array.from(files);
}

function detectSite(cwd, explicitSite, repoConfig) {
  if (explicitSite) return explicitSite.replace(/\/$/, "");
  if (repoConfig.site) return String(repoConfig.site).replace(/\/$/, "");
  for (const cfg of ["astro.config.mjs", "astro.config.ts", "astro.config.js"]) {
    const p = path.join(cwd, cfg);
    if (!fs.existsSync(p)) continue;
    const m = fs.readFileSync(p, "utf8").match(/site\s*:\s*["'](https?:\/\/[^"']+)["']/);
    if (m) return m[1].replace(/\/$/, "");
  }
  return null;
}

async function discoverRoutes(base, site) {
  try {
    const sRes = await fetch(`${base}/sitemap-index.xml`);
    let xml = sRes.ok ? await sRes.text() : "";
    if (!/<(?:sitemapindex|urlset)\b/i.test(xml)) {
      const s2 = await fetch(`${base}/sitemap.xml`);
      xml = s2.ok ? await s2.text() : "";
    }
    if (!/<(?:sitemapindex|urlset)\b/i.test(xml)) return ["/"];
    const urls = [];
    if (/<sitemapindex/i.test(xml)) {
      const children = Array.from(xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)).map((m) => m[1]);
      for (const child of children) {
        const local = child.startsWith(site) ? `${base}${child.slice(site.length)}` : child;
        const cRes = await fetch(local);
        if (cRes.ok) {
          const cXml = await cRes.text();
          urls.push(...Array.from(cXml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)).map((m) => m[1]));
        }
      }
    } else {
      urls.push(...Array.from(xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)).map((m) => m[1]));
    }
    const paths = new Set();
    for (const u of urls) {
      try {
        paths.add(new URL(u).pathname);
      } catch {}
    }
    return paths.size > 0 ? Array.from(paths).sort() : ["/"];
  } catch {
    return ["/"];
  }
}

function ensureRunnerDeps(deps, runnerDir, shouldInstall) {
  if (!deps.length) return null;
  const nodeModules = path.join(runnerDir, "node_modules");
  const missing = deps.filter((d) => !fs.existsSync(path.join(nodeModules, d)));
  if (missing.length === 0) return nodeModules;
  if (!shouldInstall) {
    console.warn(`[gate] Missing runner deps (${missing.join(", ")}) in ${runnerDir}. Pass --install-runner to install automatically.`);
    return nodeModules;
  }
  fs.mkdirSync(runnerDir, { recursive: true });
  const pkgJson = path.join(runnerDir, "package.json");
  if (!fs.existsSync(pkgJson)) {
    fs.writeFileSync(pkgJson, JSON.stringify({ name: "a11y-runner", private: true }, null, 2));
  }
  console.log(`[gate] Installing isolated runner deps (${missing.join(", ")}) in ${runnerDir}...`);
  const r = spawnSync("npm", ["install", "--no-audit", "--no-fund", ...missing], {
    cwd: runnerDir,
    stdio: "inherit",
  });
  if (r.status !== 0) {
    throw new Error(`Failed installing runner deps: ${missing.join(", ")}`);
  }
  return nodeModules;
}

function runShell(label, command, cwd, env, timeoutSec) {
  const started = Date.now();
  console.log(`\n━━━ [${label}] ━━━\n$ ${command}`);
  const r = spawnSync(command, {
    cwd,
    shell: true,
    stdio: "inherit",
    env: { ...process.env, ...env },
    timeout: timeoutSec * 1000,
  });
  const durationMs = Date.now() - started;
  const ok = r.status === 0;
  return { label, ok, status: r.status ?? 1, durationMs };
}

function parseCli(argv) {
  const opts = {
    cwd: process.cwd(),
    base: "http://127.0.0.1:4321",
    site: null,
    routes: null,
    themes: null,
    skillsDirs: [],
    runAll: false,
    skipBuild: false,
    skipReleaseTests: false,
    installRunner: false,
    runnerNodePath: null,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const f = argv[i];
    const n = argv[i + 1];
    if (f === "--cwd" && n) { opts.cwd = path.resolve(n); i++; }
    else if (f === "--base" && n) { opts.base = n.replace(/\/$/, ""); i++; }
    else if (f === "--site" && n) { opts.site = n.replace(/\/$/, ""); i++; }
    else if (f === "--routes" && n) { opts.routes = n.split(",").map((r) => r.trim()).filter(Boolean); i++; }
    else if (f === "--themes" && n) { opts.themes = n.split(",").map((t) => t.trim()).filter(Boolean); i++; }
    else if (f === "--skills-dir" && n) { opts.skillsDirs.push(path.resolve(n)); i++; }
    else if (f === "--runner-node-path" && n) { opts.runnerNodePath = path.resolve(n); i++; }
    else if (f === "--all") opts.runAll = true;
    else if (f === "--skip-build") opts.skipBuild = true;
    else if (f === "--skip-release-tests") opts.skipReleaseTests = true;
    else if (f === "--install-runner") opts.installRunner = true;
    else if (f === "--dry-run") opts.dryRun = true;
  }
  return opts;
}

async function main() {
  const opts = parseCli(process.argv.slice(2));
  const repoConfig = loadRepoConfig(opts.cwd);
  const site = detectSite(opts.cwd, opts.site, repoConfig) || opts.base;
  const themes = opts.themes || repoConfig.themes || ["dark", "light"];
  const skillsDirs = opts.skillsDirs.length
    ? opts.skillsDirs
    : [path.resolve(SKILL_ROOT, ".."), path.join(os.homedir(), ".gemini", "config", "skills")];

  const discovered = discoverGates(skillsDirs);
  const extras = (repoConfig.extraChecks || []).map((c) => ({
    id: c.id,
    name: c.name || c.id,
    required: c.required !== false,
    match: Array.isArray(c.match) ? c.match : ["**/*"],
    command: c.command,
    requiresRunnerDeps: Array.isArray(c.requiresRunnerDeps) ? c.requiresRunnerDeps : [],
    timeoutSec: Number(c.timeoutSec || 120),
    skillDir: opts.cwd,
  }));

  const changedFiles = opts.runAll ? [] : getChangedFiles(opts.cwd);
  const selected = selectGates([...discovered, ...extras], changedFiles, {
    runAll: opts.runAll,
    disable: repoConfig.disable || [],
  });

  const routes = opts.routes || repoConfig.routes || (opts.dryRun ? ["/"] : await discoverRoutes(opts.base, site));
  const vars = {
    cwd: opts.cwd,
    base: opts.base,
    site,
    routes: routes.join(","),
    themes: themes.join(","),
  };

  console.log(`Pre-Publish Quality Gate`);
  console.log(`  Repo:       ${opts.cwd}`);
  console.log(`  Preview:    ${opts.base} (site: ${site})`);
  console.log(`  Routes:     ${routes.length} (${routes.slice(0, 5).join(", ")}${routes.length > 5 ? ", ..." : ""})`);
  console.log(`  Mode:       ${opts.runAll ? "--all" : `${changedFiles.length} changed file(s)`}`);
  console.log(`  Discovered: ${discovered.map((g) => g.id).join(", ") || "(none)"}`);
  console.log(`  Selected:   ${selected.map((g) => g.id).join(", ") || "(none)"}`);

  if (opts.dryRun) {
    for (const g of selected) {
      console.log(`  [DRY-RUN] ${g.id} -> ${buildCommand(g.command, { ...vars, skillDir: g.skillDir })}`);
    }
    return;
  }

  const results = [];

  // 1. Build step
  if (!opts.skipBuild) {
    const pkgPath = path.join(opts.cwd, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      if (pkg.scripts?.build) {
        const res = runShell("build", "npm run build", opts.cwd, {}, 180);
        results.push({ ...res, required: true });
      }
      if (pkg.scripts?.test && !/no test specified/i.test(pkg.scripts.test)) {
        const res = runShell("project-tests", "npm test", opts.cwd, {}, 180);
        results.push({ ...res, required: true });
      }
    }
  }

  // 2. Built-in release test suite
  if (!opts.skipReleaseTests) {
    const res = runShell(
      "release-tests",
      `node --test "${RELEASE_TESTS}"`,
      opts.cwd,
      { GATE_BASE: opts.base, GATE_SITE: site, GATE_ROUTES: vars.routes },
      120
    );
    results.push({ ...res, required: true });
  }

  // 3. Discovered quality skills
  const allRunnerDeps = Array.from(new Set(selected.flatMap((g) => g.requiresRunnerDeps || [])));
  let runnerNodePath = opts.runnerNodePath || process.env.NODE_PATH || null;
  if (allRunnerDeps.length > 0 && !runnerNodePath) {
    runnerNodePath = ensureRunnerDeps(allRunnerDeps, "/tmp/a11y-runner", opts.installRunner);
  }

  for (const gate of selected) {
    const cmd = buildCommand(gate.command, { ...vars, skillDir: gate.skillDir });
    const env = runnerNodePath && gate.requiresRunnerDeps?.length ? { NODE_PATH: runnerNodePath } : {};
    const res = runShell(gate.id, cmd, opts.cwd, env, gate.timeoutSec);
    results.push({ ...res, required: gate.required });
  }

  // Summary table
  console.log("\n━━━ Quality Gate Summary ━━━");
  let requiredFailures = 0;
  for (const r of results) {
    const status = r.ok ? "PASS" : r.required ? "FAIL" : "WARN";
    if (!r.ok && r.required) requiredFailures++;
    const secs = (r.durationMs / 1000).toFixed(1) + "s";
    console.log(`  [${status}]  ${r.label.padEnd(26)}  ${secs}`);
  }

  if (requiredFailures > 0) {
    console.error(`\nBLOCKED: ${requiredFailures} required gate(s) failed. Fix issues and re-run before committing/publishing.`);
    process.exit(1);
  }
  console.log(`\nALL REQUIRED GATES PASSED (${results.length} check(s)). Safe to commit & publish.`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(2);
  });
}
