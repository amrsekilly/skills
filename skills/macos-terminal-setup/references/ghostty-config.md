# Ghostty Configuration & Themes

## Baseline `~/.config/ghostty/config`

```ini
# Appearance
theme = Catppuccin Mocha
font-family = JetBrainsMono Nerd Font Mono
font-size = 14
window-padding-x = 12
window-padding-y = 10
window-padding-balance = true
macos-titlebar-style = tabs
background-opacity = 0.96
background-blur = 20

# Cursor & Splits
cursor-style = bar
cursor-style-blink = true
unfocused-split-opacity = 0.85
split-divider-color = #45475a

# Behavior & macOS Ergonomics
macos-option-as-alt = true
mouse-hide-while-typing = true
scrollback-limit = 25000000
shell-integration = zsh
shell-integration-features = cursor,sudo,title
```

> Always verify the exact `font-family` and `theme` names against the installed
> Ghostty binary using `+list-fonts` and `+list-themes`, then run
> `+validate-config`. If an older Ghostty version rejects `background-blur`, use
> `background-blur-radius = 20` instead.

## Theme Snippets

Replace `theme` and `split-divider-color` in `~/.config/ghostty/config`:

### Catppuccin Mocha (default)

```ini
theme = Catppuccin Mocha
split-divider-color = #45475a
```

### Tokyo Night

Verify the exact built-in name with `ghostty +list-themes | grep -i tokyo`
(typically `TokyoNight`).

```ini
theme = TokyoNight
split-divider-color = #3b4261
```

### Gruvbox Dark

Verify the exact built-in name with `ghostty +list-themes | grep -i gruvbox`
(typically `Gruvbox Dark`).

```ini
theme = Gruvbox Dark
split-divider-color = #504945
```

### Auto Light / Dark (Matches macOS Appearance)

```ini
theme = dark:Catppuccin Mocha,light:Catppuccin Latte
split-divider-color = #45475a
```

## macOS Shortcuts Cheat Sheet

| Shortcut | Action |
|---|---|
| `Cmd+T` | New tab |
| `Cmd+D` | Split pane right |
| `Cmd+Shift+D` | Split pane down |
| `Cmd+Option+Arrow` | Move between splits |
| `Cmd+,` | Open Ghostty config |
| `Cmd+Shift+,` | Reload Ghostty config |

## Alternative Free, Open-Source Terminals

If the user prefers an alternative to Ghostty (all 100% free and open-source):

- **WezTerm** (`brew install --cask wezterm`): Built-in tabs, splits, and
  multiplexer; Lua configuration at `~/.wezterm.lua`.
- **Kitty** (`brew install --cask kitty`): Fast, keyboard-driven, rich image
  protocol support; config at `~/.config/kitty/kitty.conf`.
- **Alacritty** (`brew install --cask alacritty`): Ultra-minimal and fast; no
  built-in tabs/splits (pair with `tmux` or `zellij`); TOML config at
  `~/.config/alacritty/alacritty.toml`.
