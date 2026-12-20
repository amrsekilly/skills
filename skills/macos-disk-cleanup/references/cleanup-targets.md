# macOS Cleanup Targets & Reference

Generic reference for `macos-disk-cleanup`. Always verify sizes, ownership, and
last-used dates before deleting anything, and substitute `$HOME` for the user's
home directory.

## Common macOS Disk Hogs

| Category | Typical Paths | Notes / Safety |
|---|---|---|
| **AI / IDE recordings & caches** | `~/.gemini/antigravity/browser_recordings`, `~/.gemini/antigravity-ide/browser_recordings`, `~/.cursor` | Empty recording directories rather than removing them. Never touch active config, brain, or conversation history folders. |
| **Browser caches** | `~/Library/Caches/Google`, `~/Library/Caches/Comet`, `~/Library/Application Support/Google/Chrome/Default/Cache` | Safe to clear; browsers rebuild caches automatically. |
| **Package-manager & test caches** | `~/.npm`, `~/.composer`, `~/.gradle`, `~/Library/Caches/Homebrew`, `~/Library/Caches/Cypress`, `~/Library/Application Support/Cypress` | Reproducible on next install/run. |
| **Local service logs** | `/usr/local/var/log/postgres.log`, `/usr/local/var/log/redis.log`, `/opt/homebrew/var/log/*.log` | Check if the service is running before deleting; safe to clear stale multi-GB logs. |
| **Project `node_modules`** | `find "$HOME" -maxdepth 4 -name node_modules -type d -prune` | Exclude active workspaces, `~/.nvm`, `~/.npm`, `~/.config`, `~/.local`, `~/Library`, and IDE extension directories. |
| **Downloads VMs & installers** | `~/Downloads/*.vmwarevm`, `*.7z`, `*.iso`, `*.dmg`, `*.pkg`, `*.part` | Inspect individually so personal archives, photos, and project zips are preserved. |
| **Android SDK & emulators** | `~/Library/Android`, `~/.android/avd`, `~/.gradle` | Only remove if Android/Flutter development is no longer needed. |
| **Xcode & Simulators** | `/Library/Developer/CoreSimulator`, `~/Library/Developer/CoreSimulator`, `/Applications/Xcode.app` | Deleting Simulator runtimes alone saves space while keeping Xcode installed. |
| **Apple Podcasts stream cache** | `~/Library/Containers/com.apple.podcasts/Data/tmp/StreamedMedia` | Delete only the contents inside `StreamedMedia`. Do not wipe the parent container. |
| **Time Machine local snapshots** | `tmutil listlocalsnapshots /` | Local snapshots can temporarily hold deleted disk blocks until purged or thinned. |

## Apple Silicon (`arm64`) vs. Legacy Intel (`/usr/local`)

Macs migrated from Intel often carry gigabytes of stale `x86_64` tooling under
`/usr/local` alongside active `arm64` Homebrew under `/opt/homebrew`:

1. Confirm CPU architecture with `uname -m` (`arm64` = Apple Silicon).
2. Compare package timestamps before removing anything:
   ```bash
   ls -lt /usr/local/Cellar | head -n 15
   ls -lt /opt/homebrew/Cellar | head -n 15
   ```
3. Typical legacy `/usr/local` targets (verify none are actively used):
   - `/usr/local/Cellar`, `/usr/local/Homebrew`, `/usr/local/Caskroom`
   - `/usr/local/lib/python3.*` (old Intel site-packages)
   - `/usr/local/texlive` and `/Applications/TeX`
   - `/usr/local/mysql-*-x86_64`
   - `/usr/local/share/dotnet`
4. **Preserve** `/opt/homebrew` and unrelated standalone tools under `/usr/local`
   (for example, `/usr/local/go`, `/usr/local/aws-cli`, `/usr/local/MacGPG2`).

### Cleaning Broken Homebrew Symlinks

After removing `/usr/local/Cellar` and `/usr/local/Homebrew`, remove only
dangling symlinks that pointed into those removed directories:

```bash
python3 -c '
import os
for d in ["/usr/local/bin", "/usr/local/opt", "/usr/local/lib", "/usr/local/include"]:
    if not os.path.isdir(d):
        continue
    for name in os.listdir(d):
        p = os.path.join(d, name)
        if os.path.islink(p) and not os.path.exists(p):
            try:
                target = os.readlink(p)
            except OSError:
                continue
            if "Cellar" in target or "Homebrew" in target:
                os.unlink(p)
'
```

## Deep App Uninstall Path Matrix

Search using the app display name, vendor name, and reverse-DNS bundle ID:

| Location | What Lives There |
|---|---|
| `/Applications`, `~/Applications` | Main `.app` bundles and leftover uninstaller stubs |
| `~/Library/Application Support`, `/Library/Application Support` | App data, profiles, databases, helper binaries |
| `~/Library/Preferences`, `/Library/Preferences` | `.plist` preference files |
| `~/Library/Caches`, `/Library/Caches` | Cached assets and updaters |
| `~/Library/Logs`, `/Library/Logs` | Diagnostic and crash logs |
| `~/Library/HTTPStorages` | HTTP storage directories and `.binarycookies` |
| `~/Library/WebKit` | Embedded WebView data |
| `~/Library/Saved Application State` | `.savedState` window restoration folders |
| `~/Library/Containers`, `~/Library/Group Containers` | Sandboxed app data and shared group containers |
| `~/Library/LaunchAgents`, `/Library/LaunchAgents`, `/Library/LaunchDaemons` | Background login items and daemons |
| `/Library/PrivilegedHelperTools` | Elevated helper binaries |
| `pkgutil --pkgs` | Installer receipts (remove with `sudo pkgutil --forget <id>`) |
| `scutil --nc list`, `networksetup -listallnetworkservices` | VPN / network services (remove with `sudo networksetup -removenetworkservice "<Name>"`) |
| `/Library/SystemExtensions` | SIP-protected Network / Camera / Endpoint Security extensions |

## Common macOS Pitfalls & Fixes

| Symptom | Cause | Fix |
|---|---|---|
| `Operation not permitted` even with `sudo rm -rf` on an app or stub | System immutable flag (`schg`) or user immutable flag (`uchg`) | Inspect with `ls -ldO <path>`. Clear flags with `sudo chflags -R noschg,nouchg <path>`, then run `sudo rm -rf <path>`. |
| `Operation not permitted` on `/Library/SystemExtensions/...` | Protected by System Integrity Protection (SIP) | Do not bypass SIP. Remove in **System Settings → General → Login Items & Extensions → Network Extensions** (or relevant extension category) → **`i`** → **`...`** → **Delete Extension**. |
| `Operation not permitted` when scanning Trash, Photos, Mail, Messages, or `MobileSync` | macOS TCC privacy protection | Inform the user to empty Trash and check **System Settings → General → Storage**. |
| `Permission denied` inside `node_modules` or `~/.rvm` | Nested files owned by `root:wheel` | Delete all user-owned files first, then collect the leftover root-owned directories into the final `sudo rm -rf` command. |
| Free space jumps less than expected after deletion | APFS local snapshots or purgeable space | Check `tmutil listlocalsnapshots /` and re-check `df -h /System/Volumes/Data` after macOS finishes reclaiming blocks. |
| `networksetup -removenetworkservice` refuses to delete a VPN | Managed app-extension VPN profile on newer macOS versions | Remove it manually in **System Settings → Network → VPN**. |
