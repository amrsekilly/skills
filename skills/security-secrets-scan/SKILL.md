---
name: security-secrets-scan
description: >-
  Use before committing, pushing, or publishing any code change or AI skill to
  scan for leaked secrets, sensitive files, common code vulnerabilities,
  supply-chain red flags, hidden Unicode tricks, and prompt-injection patterns.
license: MIT
metadata:
  category: quality
  triggers: security, secrets, vulnerability, scan, audit, pre-commit, skill-security, prompt-injection, xss, injection, credentials
---

# Security & Secrets Scan

Run a fast, zero-dependency static security scan across commits, repositories,
and AI agent skills (`SKILL.md`, `gate.json`, `scripts/**`, `references/**`)
before committing or publishing.

## Core Principles

- **Zero secret leakage in output.** Matched secret values are always redacted
  (`first4...last4`) in terminal output and JSON reports.
- **Defense in depth, not a guarantee.** Static scanning catches common leaks,
  unsafe patterns, and supply-chain red flags fast, but it complements — never
  replaces — human code review, dependency audits (`--audit-deps`), and runtime
  security testing.
- **Plug-and-play quality gate.** Ships with a `gate.json` manifest so
  `pre-publish-quality-gate` discovers and enforces it automatically on every
  change (`**/*`).
- **Low noise, explicit suppressions.** Test placeholders, environment lookups
  (`process.env.*`, `import.meta.env.*`), and binary files are skipped by
  default. Verified false positives can be suppressed with `.security-scan-ignore`
  or an inline `security-scan:ignore` comment.

## Workflow

### Step 1: Run the Scanner

Choose the scope that matches what you are about to commit or publish:

```bash
# Auto-detect scope (staged -> working diff + untracked -> full repo)
node scripts/security-scan.mjs --cwd . --mode auto

# Scan only staged files right before `git commit`
node scripts/security-scan.mjs --cwd . --mode staged

# Scan uncommitted changes vs HEAD (plus untracked files)
node scripts/security-scan.mjs --cwd . --mode diff

# Scan the entire repository (tracked files + untracked non-ignored files)
node scripts/security-scan.mjs --cwd . --mode repo

# Scan a single AI skill directory before installing or publishing it
node scripts/security-scan.mjs --skill /path/to/my-skill

# Optional: also run `npm audit --audit-level=high` if a lockfile exists
node scripts/security-scan.mjs --cwd . --mode auto --audit-deps
```

Useful flags:
- `--fail-on high|medium` (default: `high`) — choose the minimum severity that
  causes a non-zero exit code. (`critical` always fails.)
- `--json` — emit structured JSON output for CI or tooling.

### Step 2: Inspect Findings by Severity

| Severity | Examples | Action |
|---|---|---|
| **critical** | Provider API keys/tokens, private keys, DB URLs with passwords, sensitive files (`.env`, `*.pem`, `id_rsa`, `*.uddf`), `curl \| sh`, `base64 -d \| sh`, credential path reads, Trojan Source bidi / zero-width Unicode | Stop immediately. Remove/rotate before committing. |
| **high** | `eval()` / `new Function()`, shell-interpolated `exec`/`execSync`, `rejectUnauthorized: false`, wildcard CORS + credentials, `javascript:` URLs, interpolated SQL, unsafe `innerHTML`, prompt-injection directives, destructive `rm -rf /` / `~` / `$HOME` | Fix the code or skill instructions before shipping. |
| **medium** | `dangerouslySetInnerHTML`, `v-html`, `document.write()`, or non-interpolated/escaped sink reviews worth double-checking | Verify escaping/sanitization or refactor. |

### Step 3: Remediate Cleanly

See [`references/security-checklist.md`](./references/security-checklist.md) for
concrete remediation patterns:

- **Leaked secret:** Rotate/revoke the credential immediately (removing it from
  a new commit does not erase git history), load it from environment variables
  or a secret manager, and keep only `.env.example` in git.
- **Unsafe code pattern:** Replace shell string interpolation with argument
  arrays (`spawnSync` / `execFileSync`), parameterize SQL queries, sanitize or
  escape HTML sinks, and remove TLS verification bypasses.
- **Skill supply-chain risk:** Never instruct agents to pipe remote scripts into
  a shell, read `~/.ssh`/`~/.aws`, bypass sandboxes, or embed hidden Unicode
  characters.

### Step 4: Re-scan to Exit `0`

Re-run the scanner (and `--mode staged` before committing) until it exits `0`
with zero findings at or above `--fail-on`. Run the bundled test suite whenever
modifying rules:

```bash
node --test tests/security-scan.test.mjs
```
