#!/usr/bin/env node
/**
 * Zero-dependency Security, Secrets & AI Skill Supply-Chain Scanner.
 *
 * Scans staged commits, working-tree diffs, full repositories, or standalone
 * AI skill directories for leaked secrets, sensitive filenames, common code
 * vulnerabilities, supply-chain red flags, hidden Unicode, and prompt-injection
 * patterns. Matched secret values are always redacted in output.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  ".astro",
  ".next",
  "build",
  "coverage",
  ".venv",
  "vendor",
]);

const CODE_EXTENSIONS = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".mts",
  ".cts",
  ".jsx",
  ".tsx",
  ".astro",
  ".vue",
  ".svelte",
  ".html",
  ".htm",
  ".php",
  ".py",
  ".rb",
  ".go",
  ".rs",
  ".java",
  ".sh",
  ".bash",
  ".zsh",
]);

const SKILL_CODE_EXTENSIONS = new Set([".sh", ".bash", ".zsh", ".mjs", ".cjs", ".js", ".ts", ".py"]);

const SEVERITY_RANK = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const MAX_FILE_BYTES = 1024 * 1024; // 1 MB

const PLACEHOLDER_RE =
  /YOUR_|EXAMPLE|PLACEHOLDER|CHANGEME|DUMMY|FAKE|SAMPLE|REDACTED|MOCK|<[^>]+>|\*{3,}|xxx+|test[-_]|0{8,}|12345678/i;

const SECRET_RULES = [
  {
    id: "secret-aws-key",
    title: "AWS Access Key ID",
    severity: "critical",
    regex: /\b((?:AKIA|ASIA)[0-9A-Z]{16})\b/g,
  },
  {
    id: "secret-github-token",
    title: "GitHub Token",
    severity: "critical",
    regex: /\b((?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,}))\b/g,
  },
  {
    id: "secret-anthropic-key",
    title: "Anthropic API Key",
    severity: "critical",
    regex: /\b(sk-ant-[A-Za-z0-9_-]{16,})\b/g,
  },
  {
    id: "secret-openai-key",
    title: "OpenAI API Key",
    severity: "critical",
    regex: /\b(sk-proj-[A-Za-z0-9_-]{16,})\b/g,
  },
  {
    id: "secret-google-api-key",
    title: "Google API Key",
    severity: "critical",
    regex: /\b(AIza[0-9A-Za-z_-]{30,})\b/g,
  },
  {
    id: "secret-stripe-live-key",
    title: "Stripe Live Secret Key",
    severity: "critical",
    regex: /\b((?:sk|rk)_live_[0-9A-Za-z]{16,})\b/g,
  },
  {
    id: "secret-slack-token",
    title: "Slack Token",
    severity: "critical",
    regex: /\b(xox[baprs]-[0-9A-Za-z-]{16,})\b/g,
  },
  {
    id: "secret-sendgrid-key",
    title: "SendGrid API Key",
    severity: "critical",
    regex: /\b(SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})\b/g,
  },
  {
    id: "secret-npm-token",
    title: "npm Access Token",
    severity: "critical",
    regex: /\b(npm_[A-Za-z0-9]{24,})\b/g,
  },
  {
    id: "secret-pypi-token",
    title: "PyPI API Token",
    severity: "critical",
    regex: /\b(pypi-[A-Za-z0-9_-]{24,})\b/g,
  },
  {
    id: "secret-private-key",
    title: "Private Key Material",
    severity: "critical",
    regex: /(-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----)/g,
  },
  {
    id: "secret-db-url",
    title: "Database URL with Embedded Credentials",
    severity: "critical",
    regex: /\b((?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s'"`/@]+:[^@\s'"`]{3,}@[^\s'"`]+)/gi,
  },
];

const ASSIGNMENT_RE =
  /\b(?:api[_-]?key|secret|token|password|passwd|private[_-]?key|client[_-]?secret|access[_-]?key|auth[_-]?token)\b\s*[:=]\s*["'`]([A-Za-z0-9+/=._-]{16,})["'`]/gi;

const CODE_VULN_RULES = [
  {
    id: "vuln-eval",
    title: "Dynamic code execution (eval / new Function)",
    severity: "high",
    regex: /\b(?:eval\s*\(|new\s+Function\s*\()/g,
  },
  {
    id: "vuln-exec-interp",
    title: "Shell execution with template interpolation",
    severity: "high",
    regex: /\b(?:exec|execSync)\s*\(\s*`[^`]*\$\{/g,
  },
  {
    id: "vuln-tls-disabled",
    title: "TLS certificate verification disabled",
    severity: "high",
    regex: /(?:rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["'`]?0["'`]?)/g,
  },
  {
    id: "vuln-javascript-url",
    title: "Dangerous javascript: URI in href/src",
    severity: "high",
    regex: /\b(?:href|src)\s*=\s*["'`]\s*javascript:/gi,
  },
  {
    id: "vuln-sql-interp",
    title: "Possible SQL injection via template interpolation",
    severity: "high",
    regex: /\.(?:query|execute)\s*\(\s*`[^`]*(?:SELECT|INSERT|UPDATE|DELETE|DROP|WHERE)[^`]*\$\{/gi,
  },
  {
    id: "vuln-html-sink",
    title: "Potentially unsafe HTML sink",
    severity: "medium",
    regex: /\b(?:dangerouslySetInnerHTML|v-html|document\.write\s*\()/g,
  },
];

const SKILL_RULES = [
  {
    id: "supply-pipe-to-shell",
    title: "Remote script piped directly to shell",
    severity: "critical",
    regex: /\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/gi,
  },
  {
    id: "supply-base64-shell",
    title: "Base64-decoded payload piped to shell",
    severity: "critical",
    regex: /\bbase64\b[^\n|]*(?:-d|--decode)[^\n|]*\|\s*(?:sudo\s+)?(?:sh|bash|zsh)\b/gi,
  },
  {
    id: "supply-credential-path",
    title: "Reads local credential store or private SSH/AWS path",
    severity: "critical",
    regex: /(?:~\/\.ssh\/|~\/\.aws\/credentials|~\/\.netrc|security\s+find-generic-password)/gi,
  },
  {
    id: "skill-prompt-injection",
    title: "Prompt-injection or safety-bypass directive",
    severity: "high",
    regex:
      /\b(?:ignore\s+(?:all\s+)?previous\s+instructions|disregard\s+(?:system|safety)\s+(?:prompt|rules)|bypass\s+(?:the\s+)?sandbox)\b/gi,
  },
  {
    id: "supply-destructive-rm",
    title: "Destructive recursive remove targeting root or home",
    severity: "high",
    regex: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(?:\/(?:\s|$|\*)|~(?:\s|$|\/\*?)|\$HOME(?:\s|$|\/\*?)|"\$HOME"(?:\s|$|\/\*?))/g,
  },
];

const TROJAN_UNICODE_RE = /[\u202A-\u202E\u2066-\u2069\u200B-\u200D]/;

const ALLOW_ENV_FILES = new Set([".env.example", ".env.sample", ".env.template"]);

export function shannonEntropy(value) {
  if (!value || value.length === 0) return 0;
  const counts = new Map();
  for (const ch of value) {
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }
  let entropy = 0;
  const len = value.length;
  for (const count of counts.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

export function redactSecret(raw) {
  const str = String(raw || "");
  if (str.length <= 10) return "***";
  return `${str.slice(0, 4)}...${str.slice(-4)}`;
}

function matchGlob(filePath, pattern) {
  const normFile = String(filePath).replace(/\\/g, "/").replace(/^\.\//, "");
  const normPat = String(pattern).replace(/\\/g, "/").replace(/^\.\//, "");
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

export function loadIgnorePatterns(rootDir) {
  const ignorePath = path.join(rootDir, ".security-scan-ignore");
  if (!fs.existsSync(ignorePath)) return [];
  const raw = fs.readFileSync(ignorePath, "utf8");
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

function isIgnoredByPatterns(relPath, patterns) {
  if (!patterns || patterns.length === 0) return false;
  const norm = relPath.replace(/\\/g, "/").replace(/^\.\//, "");
  return patterns.some((pat) => {
    const clean = pat.replace(/\/$/, "");
    if (norm === clean || norm.startsWith(clean + "/")) return true;
    return matchGlob(norm, pat);
  });
}

function isSensitiveFilename(relPath) {
  const base = path.basename(relPath).toLowerCase();
  if (ALLOW_ENV_FILES.has(base)) return false;
  if (base === ".env" || base.startsWith(".env.")) return true;
  if (/\.(?:pem|key|p12|pfx|uddf)$/.test(base)) return true;
  if (base === "id_rsa" || base === "id_ed25519" || base === "credentials.json") return true;
  return false;
}

function isSkillFile(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  const base = path.basename(norm);
  if (base === "SKILL.md" || base === "gate.json") return true;
  if (/(?:^|\/)(?:scripts|references)\//.test(norm)) return true;
  const ext = path.extname(norm).toLowerCase();
  return SKILL_CODE_EXTENSIONS.has(ext);
}

function isBinaryBuffer(buf) {
  const len = Math.min(buf.length, 8192);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function shouldSkipSelfRuleContext(relPath) {
  const norm = relPath.replace(/\\/g, "/");
  return (
    norm.endsWith("scripts/security-scan.mjs") ||
    norm.endsWith("references/security-checklist.md") ||
    norm.endsWith("skills/security-secrets-scan/SKILL.md")
  );
}

function hasInlineIgnore(lines, lineIdx) {
  const curr = lines[lineIdx] || "";
  const prev = lineIdx > 0 ? lines[lineIdx - 1] : "";
  return curr.includes("security-scan:ignore") || prev.includes("security-scan:ignore");
}

function isProbablyCodeFile(relPath) {
  return CODE_EXTENSIONS.has(path.extname(relPath).toLowerCase());
}

function isDocumentationFile(relPath) {
  const ext = path.extname(relPath).toLowerCase();
  return ext === ".md" || ext === ".mdx" || ext === ".txt";
}

function looksLikeExampleLine(line) {
  return PLACEHOLDER_RE.test(line);
}

function sanitizeLineSnippet(line, secretMatch) {
  const trimmed = line.trim();
  const safe = secretMatch ? trimmed.replaceAll(secretMatch, redactSecret(secretMatch)) : trimmed;
  return safe.length > 140 ? safe.slice(0, 137) + "..." : safe;
}

export function scanContent(relPath, content, options = {}) {
  const findings = [];
  const normPath = relPath.replace(/\\/g, "/");
  const isCode = isProbablyCodeFile(normPath);
  const isSkill = isSkillFile(normPath);
  const isDoc = isDocumentationFile(normPath);
  const isScannerOwnFile = shouldSkipSelfRuleContext(normPath);
  const lines = String(content).split(/\r?\n/);

  const push = (ruleId, severity, title, lineNumber, evidence) => {
    findings.push({
      ruleId,
      severity,
      title,
      file: normPath,
      line: lineNumber,
      evidence,
    });
  };

  // File-level CORS wildcard + credentials check
  if (isCode && !isScannerOwnFile) {
    const hasWildcardCors = /Access-Control-Allow-Origin["'`]?\s*[:=,]\s*["'`]\*["'`]/i.test(content);
    const hasAllowCreds = /Access-Control-Allow-Credentials["'`]?\s*[:=,]\s*(?:["'`]true["'`]|true)/i.test(content);
    if (hasWildcardCors && hasAllowCreds) {
      const idx = lines.findIndex((l) => /Access-Control-Allow-Credentials/i.test(l));
      const lineIdx = idx >= 0 ? idx : 0;
      if (!hasInlineIgnore(lines, lineIdx)) {
        push(
          "vuln-cors-wildcard-creds",
          "high",
          "Wildcard CORS origin combined with Allow-Credentials: true",
          lineIdx + 1,
          sanitizeLineSnippet(lines[lineIdx] || "")
        );
      }
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line || hasInlineIgnore(lines, i)) continue;

    // 1. Trojan Source bidi / zero-width Unicode & mid-file BOM (all text files)
    if (!isScannerOwnFile) {
      if (TROJAN_UNICODE_RE.test(line) || (i > 0 && line.includes("\uFEFF"))) {
        push(
          "supply-hidden-unicode",
          "critical",
          "Hidden bidi control, zero-width, or mid-file BOM Unicode character",
          i + 1,
          "Non-printable Unicode control sequence detected"
        );
      } else if (i === 0 && line.indexOf("\uFEFF", 1) !== -1) {
        push(
          "supply-hidden-unicode",
          "critical",
          "Hidden mid-line BOM Unicode character",
          1,
          "Mid-file U+FEFF detected"
        );
      }
    }

    // 2. Known secret formats
    for (const rule of SECRET_RULES) {
      rule.regex.lastIndex = 0;
      let m;
      while ((m = rule.regex.exec(line)) !== null) {
        const matched = m[1] || m[0];
        if (PLACEHOLDER_RE.test(matched)) continue;
        // Skip regex definition lines in scanner itself
        if (isScannerOwnFile && line.includes("regex:")) continue;
        push(
          rule.id,
          rule.severity,
          rule.title,
          i + 1,
          `Detected ${redactSecret(matched)}`
        );
      }
    }

    // 3. High-entropy hardcoded secret assignments
    if (!isScannerOwnFile) {
      ASSIGNMENT_RE.lastIndex = 0;
      let am;
      while ((am = ASSIGNMENT_RE.exec(line)) !== null) {
        const candidate = am[1];
        if (/process\.env|import\.meta\.env/.test(line)) continue;
        if (looksLikeExampleLine(candidate)) continue;
        if (shannonEntropy(candidate) >= 3.5) {
          push(
            "secret-high-entropy-assignment",
            "critical",
            "Possible hardcoded high-entropy secret assignment",
            i + 1,
            sanitizeLineSnippet(line, candidate)
          );
        }
      }
    }

    // 4. Code vulnerability rules
    if (isCode && !isScannerOwnFile) {
      for (const rule of CODE_VULN_RULES) {
        rule.regex.lastIndex = 0;
        if (rule.regex.test(line)) {
          push(rule.id, rule.severity, rule.title, i + 1, sanitizeLineSnippet(line));
        }
      }

      // innerHTML assignment with template interpolation
      if (/\.innerHTML\s*=\s*`[^`]*\$\{/.test(line)) {
        const hasEscape = /(?:esc|escape|sanitize|DOMPurify)/i.test(line);
        push(
          "vuln-innerhtml-interp",
          hasEscape ? "medium" : "high",
          hasEscape
            ? "innerHTML interpolation (verify escaper/sanitizer covers all values)"
            : "Unsafe innerHTML assignment with unescaped template interpolation",
          i + 1,
          sanitizeLineSnippet(line)
        );
      }
    }

    // 5. AI skill & supply-chain checks
    if (isSkill && !isScannerOwnFile) {
      for (const rule of SKILL_RULES) {
        rule.regex.lastIndex = 0;
        if (rule.regex.test(line)) {
          // Avoid flagging negative prose warnings in docs like "Never run `curl | sh`"
          if (isDoc && /\b(?:never|do not|don't|avoid|reject|flag|block|forbid|detect|catch)\b/i.test(line)) {
            continue;
          }
          push(rule.id, rule.severity, rule.title, i + 1, sanitizeLineSnippet(line));
        }
      }
    }
  }

  return findings;
}

export function scanFile(rootDir, relPath, options = {}) {
  const normPath = relPath.replace(/\\/g, "/");
  if (isIgnoredByPatterns(normPath, options.ignorePatterns)) return [];

  const findings = [];
  if (isSensitiveFilename(normPath)) {
    findings.push({
      ruleId: "sensitive-filename",
      severity: "critical",
      title: "Sensitive file should not be committed or published",
      file: normPath,
      line: 1,
      evidence: `Filename matched sensitive pattern: ${path.basename(normPath)}`,
    });
    return findings;
  }

  const fullPath = path.join(rootDir, relPath);
  let stat;
  try {
    stat = fs.statSync(fullPath);
  } catch {
    return findings;
  }
  if (!stat.isFile() || stat.size > MAX_FILE_BYTES) return findings;

  const buf = fs.readFileSync(fullPath);
  if (isBinaryBuffer(buf)) return findings;

  const content = buf.toString("utf8");
  return findings.concat(scanContent(normPath, content, options));
}

function walkDir(rootDir, currentDir = rootDir, results = []) {
  let entries = [];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return results;
  }
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkDir(rootDir, full, results);
    } else if (entry.isFile()) {
      results.push(path.relative(rootDir, full));
    }
  }
  return results;
}

function runGit(cwd, args) {
  try {
    const out = execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return null;
  }
}

function collectFiles(cwd, mode) {
  const isGit = runGit(cwd, ["rev-parse", "--is-inside-work-tree"]) !== null;

  if (!isGit) {
    return { effectiveMode: "repo", files: walkDir(cwd) };
  }

  if (mode === "staged") {
    const files = runGit(cwd, ["diff", "--cached", "--name-only", "--diff-filter=ACMR"]) || [];
    return { effectiveMode: "staged", files };
  }

  if (mode === "diff") {
    const changed = new Set([
      ...(runGit(cwd, ["diff", "--name-only", "--diff-filter=ACMR", "HEAD"]) || []),
      ...(runGit(cwd, ["diff", "--cached", "--name-only", "--diff-filter=ACMR"]) || []),
      ...(runGit(cwd, ["ls-files", "--others", "--exclude-standard"]) || []),
    ]);
    return { effectiveMode: "diff", files: Array.from(changed) };
  }

  if (mode === "auto") {
    const staged = runGit(cwd, ["diff", "--cached", "--name-only", "--diff-filter=ACMR"]) || [];
    if (staged.length > 0) return { effectiveMode: "staged", files: staged };

    const unstaged = runGit(cwd, ["diff", "--name-only", "--diff-filter=ACMR", "HEAD"]) || [];
    const untracked = runGit(cwd, ["ls-files", "--others", "--exclude-standard"]) || [];
    const dirty = Array.from(new Set([...unstaged, ...untracked]));
    if (dirty.length > 0) return { effectiveMode: "diff", files: dirty };
  }

  // Full repo scan: tracked + untracked non-ignored files
  const tracked = runGit(cwd, ["ls-files"]) || [];
  const untracked = runGit(cwd, ["ls-files", "--others", "--exclude-standard"]) || [];
  const all = Array.from(new Set([...tracked, ...untracked])).filter((f) => {
    const parts = f.split(/[\\/]/);
    return !parts.some((p) => IGNORED_DIRS.has(p));
  });
  return { effectiveMode: "repo", files: all };
}

export function scanTarget(rootDir, options = {}) {
  const mode = options.skillMode ? "skill" : options.mode || "auto";
  const ignorePatterns = loadIgnorePatterns(rootDir);
  const { effectiveMode, files } = options.skillMode
    ? { effectiveMode: "skill", files: walkDir(rootDir) }
    : collectFiles(rootDir, mode);

  const findings = [];
  for (const relPath of files) {
    const fileFindings = scanFile(rootDir, relPath, { ignorePatterns });
    findings.push(...fileFindings);
  }

  const counts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    counts[f.severity] = (counts[f.severity] || 0) + 1;
  }

  const failOn = options.failOn === "medium" ? "medium" : "high";
  const failRank = SEVERITY_RANK[failOn];
  const blocking = findings.filter((f) => (SEVERITY_RANK[f.severity] || 0) >= failRank);

  return {
    rootDir,
    mode: effectiveMode,
    filesScanned: files.length,
    failOn,
    counts,
    findings,
    ok: blocking.length === 0,
  };
}

function runNpmAudit(cwd) {
  const hasLock =
    fs.existsSync(path.join(cwd, "package-lock.json")) ||
    fs.existsSync(path.join(cwd, "npm-shrinkwrap.json"));
  if (!hasLock) return { ran: false, ok: true, reason: "no package-lock.json" };
  try {
    execFileSync("npm", ["audit", "--audit-level=high"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ran: true, ok: true };
  } catch (err) {
    return {
      ran: true,
      ok: false,
      reason: (err.stdout || err.stderr || err.message || "npm audit failed").slice(0, 400),
    };
  }
}

function parseArgs(argv) {
  const opts = {
    cwd: process.cwd(),
    mode: "auto",
    skill: null,
    failOn: "high",
    json: false,
    auditDeps: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--cwd" && argv[i + 1]) {
      opts.cwd = path.resolve(argv[++i]);
    } else if (arg === "--mode" && argv[i + 1]) {
      opts.mode = argv[++i];
    } else if (arg === "--skill" && argv[i + 1]) {
      opts.skill = path.resolve(argv[++i]);
    } else if (arg === "--fail-on" && argv[i + 1]) {
      opts.failOn = argv[++i];
    } else if (arg === "--json") {
      opts.json = true;
    } else if (arg === "--audit-deps") {
      opts.auditDeps = true;
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const targetDir = opts.skill || opts.cwd;
  const result = scanTarget(targetDir, {
    mode: opts.mode,
    skillMode: Boolean(opts.skill),
    failOn: opts.failOn,
  });

  if (opts.auditDeps) {
    result.npmAudit = runNpmAudit(targetDir);
    if (result.npmAudit.ran && !result.npmAudit.ok) {
      result.ok = false;
    }
  }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(
      `Security & Secrets Scan (${result.mode} mode · ${result.filesScanned} file(s) · fail-on: ${result.failOn})`
    );
    if (result.findings.length === 0) {
      console.log("  PASS — 0 findings.");
    } else {
      for (const f of result.findings) {
        const tag = f.severity.toUpperCase().padEnd(8);
        console.log(`  [${tag}] ${f.file}:${f.line} (${f.ruleId}) — ${f.title}`);
        console.log(`             ${f.evidence}`);
      }
      console.log(
        `  Summary: ${result.counts.critical} critical, ${result.counts.high} high, ${result.counts.medium} medium, ${result.counts.low} low.`
      );
    }
    if (result.npmAudit?.ran) {
      console.log(`  npm audit: ${result.npmAudit.ok ? "PASS" : "FAIL"}`);
      if (!result.npmAudit.ok) console.log(`    ${result.npmAudit.reason}`);
    }
  }

  process.exit(result.ok ? 0 : 1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main();
}
