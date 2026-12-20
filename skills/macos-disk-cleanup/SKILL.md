---
name: macos-disk-cleanup
description: >-
  Audit macOS disk usage, safely reclaim gigabytes from caches, logs,
  recordings, old installers, reproducible project dependencies, and legacy
  developer toolchains, or deeply uninstall all remnants of specific apps
  (preferences, LaunchAgents/Daemons, VPN profiles, installer receipts,
  immutable stubs, and SIP-protected System Extensions). Use when freeing up
  disk space on a Mac or completely removing leftover files from uninstalled
  apps.
---

# macOS Disk Cleanup & Deep Uninstall

Safely audit macOS disk usage, reclaim gigabytes of caches, logs, old
installers, reproducible dependencies, and legacy toolchains — or completely
purge every remnant of specific apps — without touching personal data or
breaking active developer environments.

## Hard Safety Rules

1. **Read-only audit first.** Never delete anything before presenting
   categorized findings with exact sizes and receiving explicit user approval.
2. **Protect personal and active directories.** Never delete without explicit
   opt-in: `~/Desktop`, `~/Documents`, `~/Movies`, `~/Pictures`, private
   folders, active workspaces, SSH/GPG keys, active AI/IDE configs and
   conversation histories, or native Homebrew (`/opt/homebrew` on Apple
   Silicon).
3. **Respect macOS SIP and TCC.** Never attempt `rm -rf` inside
   `/Library/SystemExtensions` or bypass System Integrity Protection / TCC.
   Provide the exact System Settings UI path instead.
4. **Never ask for or persist passwords.** Do not write passwords to files,
   scripts, or summaries. For root-owned paths, output a single copy-pasteable
   `sudo rm -rf` command by default. If the user explicitly asks you to run
   `sudo` and supplies credentials in-session, run `sudo -k` immediately
   afterward and never echo the password back.
5. **Empty managed parent folders instead of deleting them.** For app-managed
   cache or recording directories, remove only their contents:
   ```bash
   find "$TARGET_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
   ```

## Choose Mode

Run **Mode A** (full disk cleanup), **Mode B** (deep app uninstall), or both.

---

## Mode A: Full Mac Disk Audit & Cleanup

### Step A1: Capture Baseline (Read-Only)

```bash
df -h / /System/Volumes/Data
uname -m
tmutil listlocalsnapshots /
```

Record **Used**, **Available**, **Capacity %**, and **Inodes used** on
`/System/Volumes/Data` for the before/after report.

### Step A2: Scan Disk Usage (Read-Only)

Run targeted size scans without following symlinks across volumes:

```bash
du -hd 1 /Applications /Library /usr/local /opt 2>/dev/null
mdls -name kMDItemFSName -name kMDItemLastUsedDate /Applications/*
du -hd 1 "$HOME" 2>/dev/null | sort -hr | head -n 40
du -hd 1 "$HOME/Library" "$HOME/Library/Application Support" \
  "$HOME/Library/Caches" "$HOME/Library/Developer" \
  "$HOME/Library/Containers" "$HOME/Library/Group Containers" 2>/dev/null
du -hd 1 "$HOME/Downloads" 2>/dev/null
find "$HOME/Downloads" -maxdepth 1 -type f -size +50M -exec du -h {} +
find "$HOME" -maxdepth 4 -name node_modules -type d -prune -exec du -sh {} + 2>/dev/null
```

For large scans on `~` or `node_modules`, let the command finish cleanly and
sort results by normalized size so the biggest hogs appear first.

### Step A3: Group Findings by Risk Tier

Consult [cleanup-targets.md](./references/cleanup-targets.md) and organize
findings into clear tiers:

1. **Safe caches, logs & recordings** (browser/package-manager caches, large
   `/usr/local/var/log/*.log` files, old IDE/agent browser recordings).
2. **Uninstalled-app remnants** (orphaned `Application Support`, dot-folders,
   temp updater folders, leftover uninstallers).
3. **Reproducible `node_modules`** in older repos (explicitly exclude the
   active workspace, `~/.nvm`, `~/.npm`, `~/.config`, `~/.local`, `~/Library`,
   and IDE extension folders).
4. **Downloads VMs & old installers** (`.vmwarevm`, `.7z`, `.iso`, `.dmg`,
   `.pkg`, `.part` files, and unpacked installer folders — keep personal folders
   and media untouched).
5. **Heavy dev SDKs & legacy Intel `/usr/local` on `arm64`** (Android SDK/AVD,
   Gradle, Xcode/CoreSimulator, stale x86_64 Homebrew/TeXLive/MySQL/dotnet,
   unused runtimes).
6. **Unused apps in `/Applications`** (show sizes and last-used dates).
7. **Optional media & Podcasts cache** (`~/Movies`, Apple Podcasts
   `Data/tmp/StreamedMedia`).

Also flag **TCC-protected blind spots** that macOS blocks from scanning
(Trash, Photos Library, Mail, Messages, and iPhone `MobileSync` backups) and
point the user to **System Settings → General → Storage** to inspect them.

### Step A4: Confirm Before Deleting

Present a concise table showing **Category**, **Estimated Space**, and **Top
Items Found**. Ask the user to select the exact categories/items to delete. Do
not assume consent for optional items (media, active SDKs, or installed apps).

### Step A5: Execute Approved Deletions

1. **Inspect before deleting shared prefixes.** Before removing anything in
   `/usr/local` or `/Library`, check ownership (`ls -ld`) and recent timestamps
   (`ls -lt`) so active tools are preserved.
2. **Clean broken symlinks after removing legacy Homebrew.** Keep unrelated
   tools (`/usr/local/go`, `/usr/local/aws-cli`, etc.) and `/opt/homebrew`
   intact; unlink only dangling symlinks pointing into removed `Cellar` or
   `Homebrew` directories (snippet in
   [cleanup-targets.md](./references/cleanup-targets.md#cleaning-broken-homebrew-symlinks)).
3. **Use resilient batch deletion for `node_modules`.** Many repos contain
   spaces in paths or read-only/root-owned nested files. Use Python's
   `shutil.rmtree` with an `onerror` handler that attempts `chmod` and logs
   unremovable paths without aborting the entire batch.
4. **Batch root-owned leftovers.** Do not loop over failing `rm` calls; collect
   any `Permission denied` / `root:wheel` paths (along with any pre-identified
   root-owned targets) into a single copy-pasteable `sudo rm -rf` command at
   the end.

### Step A6: Verify Reclaimed Space

```bash
df -h /System/Volumes/Data
```

Report a before/after table (**Used**, **Available**, **Capacity %**, **Inodes
used**), confirm protected directories remain intact, and note any stale
`PATH` entries the user may want to prune from `~/.zshrc` if a runtime was
removed.

---

## Mode B: Deep App & Remnant Uninstall

### Step B1: Identify App Names, Bundle IDs & Vendor IDs

Apps routinely store files under vendor or bundle identifiers that differ from
their display name (for example, `com.vendor.AppName` instead of `AppName`).
Gather all aliases first:

```bash
defaults read "/Applications/<App>.app/Contents/Info.plist" CFBundleIdentifier 2>/dev/null || true
pkgutil --pkgs | grep -iE "<name>|<vendor>"
ls "$HOME/Library/Preferences" | grep -iE "<name>|<vendor>"
systemextensionsctl list
```

### Step B2: Run Full Read-Only Discovery

Search every standard macOS location using the app name, vendor name, and
bundle ID (see full matrix in
[cleanup-targets.md](./references/cleanup-targets.md#deep-app-uninstall-path-matrix)):

```bash
find /Applications "$HOME/Applications" /Library "$HOME/Library" -maxdepth 3 \
  \( -iname "*<name>*" -o -iname "*<vendor>*" \) 2>/dev/null
ls -la /Library/LaunchDaemons /Library/LaunchAgents \
  "$HOME/Library/LaunchAgents" /Library/PrivilegedHelperTools 2>/dev/null \
  | grep -iE "<name>|<vendor>" || true
ps aux | grep -iE "<name>|<vendor>" | grep -v grep || true
launchctl list | grep -iE "<name>|<vendor>" || true
scutil --nc list
networksetup -listallnetworkservices
```

If an app bundle or stub refuses to move, inspect its flags:

```bash
ls -ldO "/Applications/<App>.app" "/Applications/<App>.app/Contents"
```

### Step B3: Confirm & Remove Cleanly

After user confirmation of the exact target list:

1. **Stop running processes and unload launch jobs** (`launchctl bootout`) if
   active.
2. **Delete user-owned Library remnants** (`Application Support`, `Caches`,
   `Logs`, `Preferences`, `HTTPStorages`, `WebKit`, `Saved Application State`,
   `Containers`, `Group Containers`).
3. **Clear immutable flags on locked stubs** (`schg` or `uchg` in `ls -ldO`)
   before deleting (requires `sudo` for `schg`):
   ```bash
   sudo chflags -R noschg,nouchg "/Applications/<App>.app"
   sudo rm -rf "/Applications/<App>.app"
   ```
4. **Remove only the target app's VPN/network service** (verify the exact
   display name with `scutil --nc list` so unrelated VPNs stay untouched):
   ```bash
   sudo networksetup -removenetworkservice "<ServiceName>"
   ```
5. **Forget installer package receipts:**
   ```bash
   sudo pkgutil --forget "<pkg-id>"
   ```
6. **Handle SIP-protected System Extensions in System Settings.** For any entry
   in `/Library/SystemExtensions` shown by `systemextensionsctl list`, give the
   user the exact UI path:
   - **System Settings → General → Login Items & Extensions → Network Extensions**
     (or Camera / Endpoint Security Extensions) → click **`i`** → click
     **`...`** next to the extension → **Delete Extension** (or toggle off and
     remove).

### Step B4: Verify Removal

Re-run the discovery commands (`find`, `scutil --nc list`, `pkgutil --pkgs`,
`ls` on LaunchAgents/Daemons/PrivilegedHelperTools). Confirm zero removable
files, receipts, launch jobs, or VPN profiles remain — and note clearly if the
only remaining entry is a SIP-protected System Extension awaiting removal in
System Settings.
