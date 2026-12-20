---
name: pre-publish-quality-gate
description: >-
  Use before committing, opening a PR, publishing, or deploying any web app
  change. Enforces an extensible quality gate that runs build and automated
  release tests, auto-discovers and executes all relevant quality skills
  (accessibility-audit-fix, seo-audit-fix, and any future skill with a gate.json
  manifest), blocks publishing on failures, and verifies the live deploy.
license: MIT
metadata:
  category: discipline
  triggers: commit, push, publish, deploy, release, pre-commit, pre-publish, quality-gate, pull-request, ship
---

# Pre-Publish Quality Gate

Never commit, push, or publish web app changes until every relevant quality
gate passes against the **final** built output. This skill auto-discovers
installed quality skills via `gate.json` manifests so future skills
(performance, security, i18n, link checking, etc.) are enforced automatically
with zero changes here.

## Non-Negotiable Rule

If **any** required gate fails (`exit code !== 0`), **STOP**. Do not commit,
push, or open a PR. Fix the root cause using the failing skill's workflow,
rebuild, and re-run the gate from the start. Only bypass a failing gate if the
user explicitly approves an override for that specific run.

### Anti-Rationalization Check

| Common excuse | Why it fails |
|---|---|
| "It's just a 1-line CSS tweak." | Color/opacity tweaks break dark/light contrast and focus rings silently. |
| "It's just a blog post." | Long titles, missing descriptions, or bad frontmatter break SEO, RSS, and JSON-LD. |
| "I already ran the scan earlier." | Scans before your last edit are stale evidence. Re-run after the final build. |
| "We'll fix it in a follow-up PR." | Broken accessibility and crawl bugs ship to real users immediately. |

## Step-by-Step Workflow

### Step 1: Detect Changes & Auto-Discover Quality Skills

Run the bundled orchestrator from any web project (or pass `--cwd`):

```bash
node scripts/run-gate.mjs \
  --cwd /path/to/web-app \
  --base http://127.0.0.1:4321 \
  --site https://example.com \
  --install-runner
```

Useful flags:
- `--all` — force-run **every** discovered `gate.json` skill regardless of git diff.
- `--dry-run` — preview which skills match the current diff and exact commands.
- `--routes /,/writing/,...` — override routes (auto-discovered from sitemap when omitted).
- `--themes dark,light` — themes passed to visual/contrast skills (default `dark,light`).
- `--skip-build` / `--skip-release-tests` — skip steps already executed in CI.
- `--install-runner` — install missing `requiresRunnerDeps` (e.g. `puppeteer-core`, `axe-core`) into an isolated `/tmp/a11y-runner` without touching the project's `package.json`.

The runner scans sibling skill directories (`../../*`) and
`~/.gemini/config/skills/*` for `gate.json` manifests, plus optional repo-level
overrides in `.quality-gate.json`.

### Step 2: Build & Project Unit Tests

Unless `--skip-build` is passed, `run-gate.mjs` executes `npm run build` (and
`npm test` if a non-placeholder test script exists in `package.json`).

### Step 3: Built-In Release Test Suite (`node:test`)

Runs `scripts/release-tests.mjs` against `--base` (zero external dependencies)
covering four contract suites:
1. **Routes & Crawlability** — `robots.txt` + `Sitemap:`, reachable XML sitemap, HTTP 200 HTML on every sitemap URL, zero `noindex` leaks, `<lastmod>`, `/404.html` `noindex`.
2. **HTML & Accessibility Contracts** — `<!doctype html>`, `<html lang>`, skip link, single `<main>`, single `<h1>`, no redundant `"navigation"` inside `<nav aria-label>`, `alt` attribute on every `<img>`, no duplicate `id`s.
3. **SEO, Structured Data & Feeds** — unique `<title>` (≤ 70 chars) and `<meta name="description">` (≤ 160 chars), absolute canonical URL, complete Open Graph tags & reachable `og:image`, valid JSON-LD (`BlogPosting` required fields on articles), RSS `<atom:link rel="self">`, reachable `/llms.txt`.
4. **Security & Privacy Hygiene** — zero leaked token/key patterns, no insecure `http://` subresource embeds on HTTPS pages, and `rel="noopener"` on every `target="_blank"` link.

### Step 4: Execute All Matched Quality Skills

Every skill whose `gate.json` `match` globs match the git diff (or all skills
with `--all`) runs automatically:
- **`accessibility-audit-fix`** — dual-theme headless Chrome + `axe-core` WCAG 2.2 AA scan + structural heuristics.
- **`seo-audit-fix`** — sitemap, canonical, `og:image` binary dimensions, JSON-LD, links, RSS, and `llms.txt`.
- **Any future skill** — automatically discovered via its `gate.json` manifest!

If any required gate fails, invoke that skill's fix workflow, rebuild, and
re-run `run-gate.mjs` until **every gate reports `PASS`**.

### Step 5: Publish & Verify Live

Only after `run-gate.mjs` exits `0`:
1. Commit and push/deploy normally.
2. Once live, re-run the zero-dependency checks against production:
   ```bash
   GATE_BASE=https://example.com GATE_SITE=https://example.com \
     node --test scripts/release-tests.mjs
   ```
3. Report the gate summary table (pass/fail + durations + live status) to the user.

## Adding a Future Quality Skill

Drop a `gate.json` file into any new skill folder under `skills/<name>/gate.json`
— `pre-publish-quality-gate` automatically discovers and enforces it on the
next run. See [gate-contract.md](./references/gate-contract.md) for the schema
and examples.

## Running the Skill's Own Tests

```bash
node --test tests/gate-runner.test.mjs
```
