# Security Remediation Checklist

Concise fixes for findings reported by `scripts/security-scan.mjs`.

## 1. Secrets & Credentials

- **Never hardcode tokens, keys, or passwords** in source, configs, docs, or tests.
- **Rotate immediately** if a real secret was ever written to a tracked file or pushed — deleting it in a later commit does not remove it from git history.
- **Load at runtime:** use `process.env.MY_SECRET` (Node/workers), `import.meta.env.PUBLIC_*` (public client values only), or your platform's secret manager (e.g. `wrangler secret put`).
- **Tests:** construct synthetic token-like strings dynamically (e.g. `["gh", "p_", ...].join("")`) so test suites do not contain contiguous secret literals or trigger GitHub Push Protection.
- **Sensitive files:** keep `.env`, `.env.local`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `id_rsa`, `id_ed25519`, `credentials.json`, and raw export files (`*.uddf`) in `.gitignore`. Commit only `.env.example` / `.env.sample` / `.env.template` with empty placeholders.

## 2. Injection, XSS & Transport Safety

- **Command execution:** replace `` exec(`tool ${arg}`) `` with argument arrays:
  ```js
  import { execFileSync } from "node:child_process";
  execFileSync("tool", [arg], { encoding: "utf8" });
  ```
- **SQL queries:** use parameterized placeholders (`$1`, `?`, ORM bindings) instead of template-literal interpolation inside `.query()` or `.execute()`.
- **Dynamic code:** avoid `eval()` and `new Function()`; use structured lookups (`Map`, `switch`), `JSON.parse()`, or safe template rendering.
- **HTML / DOM sinks:** escape untrusted strings before assigning `innerHTML`, or prefer `textContent` / `createElement`. In Astro/React/Vue, sanitize untrusted HTML with a trusted sanitizer (e.g., DOMPurify) before using `set:html`, `dangerouslySetInnerHTML`, or `v-html`.
- **Links:** validate dynamic URLs to allow only `http:`, `https:`, `mailto:`, or relative paths; never emit `javascript:` in `href` or `src`.
- **TLS verification:** never ship `rejectUnauthorized: false` or `NODE_TLS_REJECT_UNAUTHORIZED=0`. Fix the CA bundle instead.
- **CORS:** never combine `Access-Control-Allow-Origin: *` with `Access-Control-Allow-Credentials: true`. Reflect only explicitly allowlisted origins.
- **Secret comparisons:** compare tokens/HMAC signatures with `crypto.timingSafeEqual` on equal-length buffers.

## 3. AI Skill & Supply-Chain Hygiene

- **No remote pipe-to-shell:** avoid `curl ... | sh`, `wget ... | sh`, or `base64 -d | sh` inside `SKILL.md` or bundled scripts. Download, inspect, and pin versions/checksums instead.
- **Least privilege:** skills must not read `~/.ssh/`, `~/.aws/credentials`, `~/.netrc`, or keychain passwords (`security find-generic-password`).
- **No hidden Unicode (Trojan Source):** strip bidi control characters (`U+202A–U+202E`, `U+2066–U+2069`), zero-width characters (`U+200B–U+200D`), and mid-file BOM (`U+FEFF`).
- **No prompt-injection phrases:** reject instructions telling agents to ignore previous instructions, disregard safety rules, or bypass sandboxes.
- **No destructive wildcards:** never emit `rm -rf /`, `rm -rf ~`, or `rm -rf $HOME`.

## 4. Suppressing Verified False Positives

- **Inline suppression** (same line or immediately preceding line):
  ```js
  const sample = getSampleValue(); // security-scan:ignore
  ```
- **Path ignore file** (`.security-scan-ignore` at repo root, one glob/path per line, `#` for comments):
  ```text
  # Documentation examples verified safe
  docs/security-examples/**
  ```
  Suppress only after confirming the line is genuinely safe — never suppress real credentials or production vulnerabilities.
