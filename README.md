# Agent Skills

Reusable, open-source skills for AI coding agents (Antigravity, Claude Code, Codex, Cursor, and any agent supporting `SKILL.md`).

## Available Skills

| Skill | Description |
|---|---|
| [`macos-terminal-setup`](./skills/macos-terminal-setup/SKILL.md) | Installs and configures a modern, 100% free and open-source macOS terminal setup (**Ghostty**, **JetBrainsMono Nerd Font**, **Starship**, **zsh-autosuggestions**, and **zsh-syntax-highlighting**) with safe, non-destructive shell migration. |
| [`accessibility-audit-fix`](./skills/accessibility-audit-fix/SKILL.md) | Evidence-led **WCAG 2.2 AA** audit-and-remediation workflow combining a dual-theme (`dark` + `light`) headless Chrome + `axe-core` scanner, structural heuristics, remediation patterns, and real keyboard/focus verification. |
| [`seo-audit-fix`](./skills/seo-audit-fix/SKILL.md) | Zero-dependency **technical SEO & AI-search readiness** audit-and-fix workflow validating `robots.txt`, XML sitemaps (`noindex` leaks & `<lastmod>`), canonicals, Open Graph cards & binary image dimensions, JSON-LD schema, RSS `atom:link`, and `llms.txt`. |
| [`pre-publish-quality-gate`](./skills/pre-publish-quality-gate/SKILL.md) | Extensible **pre-commit / pre-publish gate** with built-in `node:test` release tests that auto-discovers and runs all relevant quality skills via `gate.json` manifests (`accessibility-audit-fix`, `security-secrets-scan`, `seo-audit-fix`, and any future skill) and blocks publishing on failure. |
| [`security-secrets-scan`](./skills/security-secrets-scan/SKILL.md) | Zero-dependency **security, secrets & AI skill supply-chain scanner** checking commits, repos, and skills for leaked credentials (redacted output), sensitive files, common code vulnerabilities, remote pipe-to-shell commands, hidden Trojan Source Unicode, and prompt-injection patterns. |
| [`macos-disk-cleanup`](./skills/macos-disk-cleanup/SKILL.md) | Read-only-first **macOS disk cleanup & deep app uninstall** workflow that safely reclaims space from caches, logs, recordings, old installers, `node_modules`, and legacy Intel `/usr/local` toolchains, and removes every remnant of uninstalled apps (Library state, LaunchAgents/Daemons, VPN services, installer receipts, `schg`-locked stubs, and SIP-protected System Extension instructions). |
| [`wifi-router-audit-fix`](./skills/wifi-router-audit-fix/SKILL.md) | Evidence-led **home Wi-Fi & router audit, hardening, and optimization** workflow with a zero-dependency redacted CDP inspector (`router-cdp.mjs`): baselines RSSI/SNR and LAN vs. WAN packet loss, fixes *"Weak Security"* (`WPA2-AES`), disables WPS/Band Steering, splits 2.4 GHz & 5 GHz cleanly, sets custom DNS, checks physical WAN line health, and re-verifies before/after results. |

## Install on Another Mac

### Antigravity (global)

Using SSH:

```bash
git clone git@github.com:amrsekilly/skills.git ~/skills
mkdir -p ~/.gemini/config/skills
ln -s ~/skills/skills/macos-terminal-setup ~/.gemini/config/skills/macos-terminal-setup
ln -s ~/skills/skills/macos-disk-cleanup ~/.gemini/config/skills/macos-disk-cleanup
ln -s ~/skills/skills/accessibility-audit-fix ~/.gemini/config/skills/accessibility-audit-fix
ln -s ~/skills/skills/seo-audit-fix ~/.gemini/config/skills/seo-audit-fix
ln -s ~/skills/skills/pre-publish-quality-gate ~/.gemini/config/skills/pre-publish-quality-gate
ln -s ~/skills/skills/security-secrets-scan ~/.gemini/config/skills/security-secrets-scan
ln -s ~/skills/skills/wifi-router-audit-fix ~/.gemini/config/skills/wifi-router-audit-fix
```

Using HTTPS (useful on work machines without personal SSH keys):

```bash
git clone https://github.com/amrsekilly/skills.git ~/skills
mkdir -p ~/.gemini/config/skills
ln -s ~/skills/skills/macos-terminal-setup ~/.gemini/config/skills/macos-terminal-setup
ln -s ~/skills/skills/macos-disk-cleanup ~/.gemini/config/skills/macos-disk-cleanup
ln -s ~/skills/skills/accessibility-audit-fix ~/.gemini/config/skills/accessibility-audit-fix
ln -s ~/skills/skills/seo-audit-fix ~/.gemini/config/skills/seo-audit-fix
ln -s ~/skills/skills/pre-publish-quality-gate ~/.gemini/config/skills/pre-publish-quality-gate
ln -s ~/skills/skills/security-secrets-scan ~/.gemini/config/skills/security-secrets-scan
ln -s ~/skills/skills/wifi-router-audit-fix ~/.gemini/config/skills/wifi-router-audit-fix
```

### Agent Skills CLI (Antigravity, Claude Code, Codex, Cursor, etc.)

```bash
npx skills add amrsekilly/skills
```

### Manual Copy (Claude Code / generic `.agents`)

```bash
cp -r ~/skills/skills/macos-terminal-setup ~/.claude/skills/
cp -r ~/skills/skills/macos-disk-cleanup ~/.claude/skills/
cp -r ~/skills/skills/accessibility-audit-fix ~/.claude/skills/
cp -r ~/skills/skills/seo-audit-fix ~/.claude/skills/
cp -r ~/skills/skills/pre-publish-quality-gate ~/.claude/skills/
cp -r ~/skills/skills/security-secrets-scan ~/.claude/skills/
cp -r ~/skills/skills/wifi-router-audit-fix ~/.claude/skills/
```

## Running Tests

```bash
node --test skills/pre-publish-quality-gate/tests/gate-runner.test.mjs
node --test skills/security-secrets-scan/tests/security-scan.test.mjs
```

## Adding Future Quality Skills to the Gate

Drop a `gate.json` manifest into any new skill under `skills/<name>/gate.json` (see [`gate-contract.md`](./skills/pre-publish-quality-gate/references/gate-contract.md)). `pre-publish-quality-gate` discovers and enforces it automatically on the next run.

## Example Usage

> "Use the `macos-terminal-setup` skill to set up Ghostty with Catppuccin Mocha, JetBrainsMono Nerd Font, Starship, and zsh plugins."

> "Use the `accessibility-audit-fix` skill to audit my web app for WCAG 2.2 AA compliance across light and dark modes, fix every violation, and re-verify keyboard flows."

> "Use the `seo-audit-fix` skill to audit my site's crawlability, sitemap, Open Graph cards, JSON-LD schema, and `llms.txt`, fix every issue, and re-verify live."

> "Run the `pre-publish-quality-gate` skill before committing or deploying these changes."

> "Use the `security-secrets-scan` skill to scan my staged commit and any new AI skills for secrets, vulnerabilities, or supply-chain risks before committing."

> "Use the `macos-disk-cleanup` skill to audit what's using disk space on my Mac and help me safely free up space, or completely remove all remnants of an uninstalled app."

> "Use the `wifi-router-audit-fix` skill to diagnose unstable Wi-Fi, fix the Weak Security warning on my Apple devices, optimize channels and DNS on my router, and verify the before/after improvement."
