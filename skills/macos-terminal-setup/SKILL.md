---
name: macos-terminal-setup
description: >-
  Install and configure a modern, 100% free and open-source macOS terminal setup
  (Ghostty, JetBrainsMono Nerd Font, Starship prompt, zsh-autosuggestions, and
  zsh-syntax-highlighting) with safe, non-destructive shell migration. Use when
  setting up a new Mac or replacing iTerm2 or Terminal.app with a fast, modern
  terminal environment.
---

# macOS Terminal Setup

Set up a fast, clean, 100% free and open-source macOS terminal environment with
**Ghostty**, **JetBrainsMono Nerd Font**, **Starship**, **zsh-autosuggestions**,
and **zsh-syntax-highlighting** — without breaking the user's existing shell
config.

## Step 1: Clarify Preferences

Skip any question the user has already answered.

- **Terminal emulator (100% free & open-source)**:
  - Default: **Ghostty** (native macOS, Metal GPU-accelerated, built-in tabs/splits, simple config).
  - Alternatives: **WezTerm**, **Kitty**, or **Alacritty** (see [ghostty-config.md](./references/ghostty-config.md#alternative-free-open-source-terminals)).
- **Color theme**:
  - Default: **Catppuccin Mocha**.
  - Alternatives: **Tokyo Night**, **Gruvbox Dark**, or **Auto light/dark** (`Catppuccin Latte` / `Catppuccin Mocha`).
- **Shell upgrade**:
  - Default: JetBrainsMono Nerd Font + Starship prompt + `zsh-autosuggestions` + `zsh-syntax-highlighting`.

## Step 2: Inspect the Environment (Read-Only)

1. Check macOS version and CPU architecture:
   ```bash
   sw_vers && uname -m
   ```
2. Detect native Homebrew explicitly:
   - On `arm64` (Apple Silicon): prefer `/opt/homebrew/bin/brew` (`BREW_PREFIX=/opt/homebrew`), even if a migrated Intel `/usr/local/bin/brew` appears earlier in `PATH`.
   - On `x86_64` (Intel): use `/usr/local/bin/brew` (`BREW_PREFIX=/usr/local`).
   - If neither exists, stop and ask the user before installing Homebrew.
3. Read `~/.zshrc` and `~/.zprofile` to spot:
   - Existing prompt frameworks (Oh My Zsh, Powerlevel10k, `~/.p10k.zsh`, Starship, Prezto, Zinit).
   - Duplicate plugins (e.g., `zsh-autosuggestions` or `zsh-syntax-highlighting` already listed in Oh My Zsh `plugins=(...)`).
4. Check for an overriding Ghostty config path:
   ```bash
   ls -la "$HOME/Library/Application Support/com.mitchellh.ghostty/config" 2>&1 || true
   ```
   Ghostty reads `~/Library/Application Support/com.mitchellh.ghostty/config` in
   addition to `~/.config/ghostty/config`, so check both to avoid silent overrides.

## Step 3: Install Packages via Native Homebrew

Always invoke `"$BREW_BIN"` explicitly (never bare `brew` on machines with dual
Homebrew installs):

```bash
"$BREW_BIN" install --cask ghostty font-jetbrains-mono-nerd-font
"$BREW_BIN" install starship zsh-autosuggestions zsh-syntax-highlighting
```

Confirm the exact built-in theme and font family names registered by Ghostty:

```bash
/Applications/Ghostty.app/Contents/MacOS/ghostty +list-themes | grep -i catppuccin
/Applications/Ghostty.app/Contents/MacOS/ghostty +list-fonts | grep -i "JetBrainsMono"
```

> **Pitfall:** Ghostty registers the monospace Nerd Font family as
> `JetBrainsMono Nerd Font Mono` (not `JetBrainsMono Nerd Font`). Always use the
> exact name printed by `+list-fonts`.

## Step 4: Configure Ghostty

1. Create `~/.config/ghostty/config` using the baseline template and chosen
   theme snippet in [ghostty-config.md](./references/ghostty-config.md).
2. Validate the config immediately:
   ```bash
   /Applications/Ghostty.app/Contents/MacOS/ghostty +validate-config
   ```
   It must exit `0` with no errors. If Ghostty flags a renamed key (for example,
   `background-blur` vs `background-blur-radius`), update the key for the
   installed version and re-run `+validate-config`.

## Step 5: Configure Starship

1. Create `~/.config/starship.toml` using the template and chosen palette in
   [starship-themes.md](./references/starship-themes.md).
2. Validate the TOML and schema:
   ```bash
   STARSHIP_CONFIG="$HOME/.config/starship.toml" "$BREW_PREFIX/bin/starship" print-config >/dev/null
   ```
   It must exit `0` with no errors.

## Step 6: Back Up and Surgically Update `~/.zshrc`

1. Create a non-overwriting backup first:
   ```bash
   cp -n "$HOME/.zshrc" "$HOME/.zshrc.pre-terminal-setup.bak"
   ```
2. Make minimal, surgical edits to `~/.zshrc`:
   - Disable conflicting prompt themes (e.g., set `ZSH_THEME=""` for Oh My Zsh;
     comment out `POWERLEVEL9K_*`, `gitstatus_start`, and `~/.p10k.zsh` lines).
   - Remove `zsh-autosuggestions` and `zsh-syntax-highlighting` from Oh My Zsh's
     `plugins=(...)` list if present so Homebrew's copies load cleanly once.
   - **Do not** alter unrelated user `PATH` entries, aliases, NVM, pyenv, jenv,
     rbenv, pnpm, or Flutter configurations.
3. Append this block at the **very end** of `~/.zshrc` (replace `<BREW_PREFIX>`
   with `/opt/homebrew` on Apple Silicon or `/usr/local` on Intel):

   ```zsh

   # --- Modern Terminal Setup (Ghostty + Starship + Zsh plugins) ---
   [[ ":$PATH:" != *":<BREW_PREFIX>/bin:"* ]] && export PATH="<BREW_PREFIX>/bin:$PATH"

   if command -v starship >/dev/null 2>&1; then
     eval "$(starship init zsh)"
   fi

   if [[ -f <BREW_PREFIX>/share/zsh-autosuggestions/zsh-autosuggestions.zsh ]]; then
     source <BREW_PREFIX>/share/zsh-autosuggestions/zsh-autosuggestions.zsh
   fi

   # Must be sourced at the very end of ~/.zshrc
   if [[ -f <BREW_PREFIX>/share/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh ]]; then
     source <BREW_PREFIX>/share/zsh-syntax-highlighting/zsh-syntax-highlighting.zsh
   fi
   ```

## Step 7: Verify and Launch

Run all checks:

```bash
/Applications/Ghostty.app/Contents/MacOS/ghostty --version
/Applications/Ghostty.app/Contents/MacOS/ghostty +validate-config
"$BREW_PREFIX/bin/starship" --version
STARSHIP_CONFIG="$HOME/.config/starship.toml" "$BREW_PREFIX/bin/starship" print-config >/dev/null
zsh -n "$HOME/.zshrc"
TERM=xterm-256color zsh -i -c 'command -v starship && typeset -f _zsh_autosuggest_start >/dev/null && typeset -f _zsh_highlight >/dev/null && echo SHELL_OK'
```

Confirm the interactive smoke test prints `<BREW_PREFIX>/bin/starship` and
`SHELL_OK` with no errors or warnings.

Finally, launch Ghostty:

```bash
open -a Ghostty
```

In your summary to the user:
- List the installed versions and link the created/updated config files.
- Note the backup path (`~/.zshrc.pre-terminal-setup.bak`).
- Share the macOS Ghostty shortcuts table from
  [ghostty-config.md](./references/ghostty-config.md#macos-shortcuts-cheat-sheet).
