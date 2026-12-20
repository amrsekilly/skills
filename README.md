# Agent Skills

Reusable, open-source skills for AI coding agents (Antigravity, Claude Code, Codex, Cursor, and any agent supporting `SKILL.md`).

## Available Skills

| Skill | Description |
|---|---|
| [`macos-terminal-setup`](./skills/macos-terminal-setup/SKILL.md) | Installs and configures a modern, 100% free and open-source macOS terminal setup (**Ghostty**, **JetBrainsMono Nerd Font**, **Starship**, **zsh-autosuggestions**, and **zsh-syntax-highlighting**) with safe, non-destructive shell migration. |
| [`accessibility-audit-fix`](./skills/accessibility-audit-fix/SKILL.md) | Evidence-led **WCAG 2.2 AA** audit-and-remediation workflow combining a dual-theme (`dark` + `light`) headless Chrome + `axe-core` scanner, structural heuristics, remediation patterns, and real keyboard/focus verification. |

## Install on Another Mac

### Antigravity (global)

Using SSH:

```bash
git clone git@github.com:amrsekilly/skills.git ~/skills
mkdir -p ~/.gemini/config/skills
ln -s ~/skills/skills/macos-terminal-setup ~/.gemini/config/skills/macos-terminal-setup
ln -s ~/skills/skills/accessibility-audit-fix ~/.gemini/config/skills/accessibility-audit-fix
```

Using HTTPS (useful on work machines without personal SSH keys):

```bash
git clone https://github.com/amrsekilly/skills.git ~/skills
mkdir -p ~/.gemini/config/skills
ln -s ~/skills/skills/macos-terminal-setup ~/.gemini/config/skills/macos-terminal-setup
ln -s ~/skills/skills/accessibility-audit-fix ~/.gemini/config/skills/accessibility-audit-fix
```

### Agent Skills CLI (Antigravity, Claude Code, Codex, Cursor, etc.)

```bash
npx skills add amrsekilly/skills
```

### Manual Copy (Claude Code / generic `.agents`)

```bash
cp -r ~/skills/skills/macos-terminal-setup ~/.claude/skills/
cp -r ~/skills/skills/accessibility-audit-fix ~/.claude/skills/
```

## Example Usage

> "Use the `macos-terminal-setup` skill to set up Ghostty with Catppuccin Mocha, JetBrainsMono Nerd Font, Starship, and zsh plugins."

> "Use the `accessibility-audit-fix` skill to audit my web app for WCAG 2.2 AA compliance across light and dark modes, fix every violation, and re-verify keyboard flows."
