# Starship Configuration & Color Palettes

Use this template for `~/.config/starship.toml`. Swap `palette` to match the
selected Ghostty theme (`catppuccin_mocha`, `tokyo_night`, or `gruvbox_dark`).

All icons below use real Nerd Font glyphs, so make sure
`JetBrainsMono Nerd Font Mono` (or another Nerd Font) is configured in your
terminal.

## Baseline `~/.config/starship.toml`

```toml
"$schema" = 'https://starship.rs/config-schema.json'

palette = "catppuccin_mocha"
add_newline = true

format = """
$directory\
$git_branch\
$git_status\
$nodejs\
$python\
$php\
$dart\
$rust\
$golang\
$cmd_duration\
$line_break\
$character"""

[directory]
style = "bold blue"
truncation_length = 3
truncate_to_repo = true

[git_branch]
symbol = " "
style = "bold mauve"
format = "on [$symbol$branch]($style) "

[git_status]
style = "bold peach"
format = '([$all_status$ahead_behind]($style) )'

[nodejs]
symbol = " "
style = "green"
format = "via [$symbol($version )]($style)"

[python]
symbol = " "
style = "yellow"
format = "via [$symbol($version )]($style)"

[php]
symbol = " "
style = "lavender"
format = "via [$symbol($version )]($style)"

[dart]
symbol = " "
style = "sky"
format = "via [$symbol($version )]($style)"

[rust]
symbol = " "
style = "peach"
format = "via [$symbol($version )]($style)"

[golang]
symbol = " "
style = "sapphire"
format = "via [$symbol($version )]($style)"

[cmd_duration]
min_time = 2_000
style = "bold yellow"
format = "took [$duration]($style) "

[character]
success_symbol = "[❯](bold green)"
error_symbol = "[❯](bold red)"
vimcmd_symbol = "[❮](bold mauve)"

[palettes.catppuccin_mocha]
rosewater = "#f5e0dc"
flamingo = "#f2cdcd"
pink = "#f5c2e7"
mauve = "#cba6f7"
red = "#f38ba8"
maroon = "#eba0ac"
peach = "#fab387"
yellow = "#f9e2af"
green = "#a6e3a1"
teal = "#94e2d5"
sky = "#89dceb"
sapphire = "#74c7ec"
blue = "#89b4fa"
lavender = "#b4befe"
text = "#cdd6f4"
subtext1 = "#bac2de"
subtext0 = "#a6adc8"
overlay2 = "#9399b2"
overlay1 = "#7f849c"
overlay0 = "#6c7086"
surface2 = "#585b70"
surface1 = "#45475a"
surface0 = "#313244"
base = "#1e1e2e"
mantle = "#181825"
crust = "#11111b"
```

## Alternative Palettes

To switch palettes, append one of the blocks below to `~/.config/starship.toml`
and set `palette = "tokyo_night"` or `palette = "gruvbox_dark"`. All semantic
color names used by the modules above are mapped for drop-in compatibility.

### Tokyo Night (`palette = "tokyo_night"`)

```toml
[palettes.tokyo_night]
blue = "#7aa2f7"
mauve = "#bb9af7"
peach = "#ff9e64"
green = "#9ece6a"
yellow = "#e0af68"
lavender = "#c0caf5"
sky = "#7dcfff"
sapphire = "#2ac3de"
red = "#f7768e"
teal = "#73daca"
text = "#c0caf5"
subtext1 = "#a9b1d6"
subtext0 = "#9aa5ce"
overlay2 = "#787c99"
overlay1 = "#565f89"
overlay0 = "#414868"
surface2 = "#3b4261"
surface1 = "#292e42"
surface0 = "#24283b"
base = "#1a1b26"
mantle = "#16161e"
crust = "#101014"
```

### Gruvbox Dark (`palette = "gruvbox_dark"`)

```toml
[palettes.gruvbox_dark]
blue = "#83a598"
mauve = "#d3869b"
peach = "#fe8019"
green = "#b8bb26"
yellow = "#fabd2f"
lavender = "#d3869b"
sky = "#8ec07c"
sapphire = "#83a598"
red = "#fb4934"
teal = "#8ec07c"
text = "#ebdbb2"
subtext1 = "#d5c4a1"
subtext0 = "#bdae93"
overlay2 = "#a89984"
overlay1 = "#928374"
overlay0 = "#7c6f64"
surface2 = "#665c54"
surface1 = "#504945"
surface0 = "#3c3836"
base = "#282828"
mantle = "#1d2021"
crust = "#141617"
```

## Validate

```bash
STARSHIP_CONFIG="$HOME/.config/starship.toml" starship print-config >/dev/null
```
