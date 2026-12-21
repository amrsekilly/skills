---
name: wifi-router-audit-fix
description: >-
  Use when diagnosing and fixing unstable home Wi-Fi, packet loss, random
  macOS/iOS/Apple disconnects, "Weak Security" warnings, wireless channel
  interference, slow ISP DNS, or WAN latency spikes on a local router.
license: MIT
metadata:
  category: technique
  triggers: wifi, router, weak-security, packet-loss, disconnects, wpa2, band-steering, dns, vdsl, channel-interference, apple-wifi
---

# Wi-Fi & Router Audit and Optimization

Diagnose local Wi-Fi instability, security warnings, channel congestion, slow
ISP DNS, and physical WAN line issues from the client first, then safely audit
and harden the router admin panel and verify every improvement with
before/after measurements.

## Hard Safety Rules

1. **Read-only baseline audit first.** Measure client Wi-Fi state, LAN/WAN
   packet loss, and router settings before changing anything. Always confirm
   user preferences (browser automation vs. manual steps, split vs. single
   SSID, DNS provider) before modifying router state.
2. **Never read, print, persist, or pass passwords.** Mask all password,
   pre-shared key, passphrase, and PIN fields in helper scripts as
   `[REDACTED]`. Do not send router or Wi-Fi credentials to subagents, logs,
   or summaries — pause and let the user sign in directly in the visible
   browser window.
3. **Modify the active Wi-Fi band last.** Apply router edits in safe order
   (`DHCP DNS` → `WPS` → `Band Steering` → non-active band → active band last)
   so the admin connection stays alive until the final save.
4. **Leave ISP WAN credentials untouched.** Never alter PPPoE/DHCP WAN
   credentials, VLAN IDs, or ISP remote-management settings (for example,
   `TR-069`).
5. **Isolate temporary browser sessions.** When launching an external Chrome
   instance with remote debugging for a local router, use a dedicated
   temporary `--user-data-dir`, keep it bound to `127.0.0.1` on an ephemeral
   port, and terminate the browser process immediately after auditing/editing.

## Workflow

### Step 1: Identify Router & Capture Client Baseline (Read-Only)

If the user uploaded a router photo (for example, `.heic` on macOS), convert it
to JPEG to read the exact hardware model and default gateway URL (`sips -s format jpeg -Z 1600 input.heic --out router.jpg`).

Collect a clean baseline from the client (see
[diagnostics-and-targets.md](./references/diagnostics-and-targets.md) for Linux
equivalents):

```bash
# macOS Wi-Fi radio, channel, security, RSSI/noise, Tx rate & neighbor scan
system_profiler SPAirPortDataType

# Default gateway, local interface, and active DNS resolvers
netstat -rn | head -n 30
ifconfig en0
scutil --dns

# Separate local Wi-Fi drops (LAN) from ISP/line spikes (WAN)
ping -c 15 -i 0.2 <gateway-ip>
ping -c 15 -i 0.2 1.1.1.1
```

Record **Security**, **Band / Channel / Width**, **Signal / Noise (SNR)**,
**Tx Rate / MCS Index**, **DNS**, **LAN packet loss & max RTT**, and **WAN
packet loss, avg & max RTT**. Check neighboring networks on the same channel
and compare 2.4 GHz vs. 5 GHz signal levels.

### Step 2: Confirm User Preferences

Ask the user to confirm three choices before making changes:

1. **Method:** Audit/configure via browser (with the user logging in) vs.
   providing step-by-step manual instructions.
2. **SSID layout:** Split into `<SSID>` (5 GHz) and `<SSID>_2.4G` (2.4 GHz) for
   best Apple stability *(recommended)* vs. keeping a single combined SSID.
3. **DNS provider:** Cloudflare (`1.1.1.1` / `1.0.0.1`), Google
   (`8.8.8.8` / `8.8.4.4`), Quad9 (`9.9.9.9` / `149.112.112.112`), or keep the
   ISP default.

Preserve the existing Wi-Fi passphrase unless the user asks to rotate it.

### Step 3: Access & Audit Router Admin UI (Read-Only)

1. Open `https://<gateway-ip>` (or `http://<gateway-ip>`).
   - **Self-signed HTTPS fallback:** Many routers redirect HTTP to HTTPS using
     a local self-signed certificate that embedded webviews block. When needed
     and approved by the user, launch an isolated visible Google Chrome window:
     ```bash
     "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
       --user-data-dir=/tmp/chrome-router-audit \
       --remote-debugging-port=9333 \
       --ignore-certificate-errors \
       --no-first-run --no-default-browser-check \
       https://<gateway-ip>
     ```
   - Pause until the user confirms they have signed in manually.
2. Inspect the admin interface with the read-only helper
   [`scripts/router-cdp.mjs`](./scripts/router-cdp.mjs) (automatically scans
   same-origin `iframe`s and redacts sensitive fields):
   ```bash
   node scripts/router-cdp.mjs --port 9333 --host <gateway-ip> inspect
   node scripts/router-cdp.mjs --port 9333 --host <gateway-ip> text
   node scripts/router-cdp.mjs --port 9333 --host <gateway-ip> screenshot /tmp/router.png
   ```
3. Audit these areas before editing:
   - **WLAN Basic & Advanced (both bands):** SSIDs, any secondary/ISP hotspot
     SSIDs, Band Steering / Smart Connect, Authentication & Encryption modes,
     TX Power, 802.11 Mode, Channel Width, current Channel, **exact available
     channel dropdown options** (some ISP firmwares lock out UNII-3 `149–161`),
     and WPS status.
   - **LAN / DHCP Server:** Whether Primary/Secondary DNS fields exist and are
     editable.
   - **Security & Services:** Firewall level (avoid `High` if it blocks
     non-HTTP protocols like FaceTime/SSH/gaming), UPnP, Remote Management.
   - **Device & Physical WAN Line Info:** Firmware version, device uptime vs.
     WAN/DSL uptime, sync/attainable rates, SNR Margin (dB), Attenuation (dB),
     and error counters (or optical power / DOCSIS SNR on Fiber/Cable).

### Step 4: Apply Optimizations in Safe Order

Save each change and confirm it persisted after reload. Keep the active Wi-Fi
band last:

1. **DHCP DNS:** Set Primary & Secondary DNS (for example, `1.1.1.1` /
   `1.0.0.1`). If ISP firmware hides or locks DHCP DNS, skip and apply DNS
   on the client OS instead (`networksetup -setdnsservers Wi-Fi 1.1.1.1 1.0.0.1`).
2. **Disable WPS** on both 2.4 GHz and 5 GHz (and disable UPnP if unneeded).
3. **Disable Band Steering / Smart Connect / Auto-Switch** (when splitting
   SSIDs or troubleshooting Apple client roaming loops).
4. **Non-active band (typically 2.4 GHz):**
   - SSID: `<SSID>_2.4G` (keep existing Wi-Fi passphrase).
   - Security: `WPA2-PSK` with **`AES` only** (remove `WPA/WPA2` and `TKIP`).
   - Channel Width: **`20 MHz`** (avoid `40 MHz` / `Auto 20/40 MHz`).
   - Channel: Fixed cleanest channel among **`1`, `6`, or `11`** (avoid `Auto`).
   - Mode: `802.11b/g/n` (or `g/n` if offered).
   - TX Power: **`100%`**.
5. **Active band last (typically 5 GHz):**
   - Save wireless radio/channel changes first, wait ~10 s for the radio to
     settle, then apply security/encryption last (expect a brief disconnect).
   - SSID: `<SSID>` (keep existing Wi-Fi passphrase).
   - Security: `WPA2-PSK` with **`AES` only** (eliminates Apple's *"Weak
     Security"* warning while avoiding buggy PMF/WPA3 handshakes on older
     ISP router firmwares).
   - Channel: Prefer non-DFS UNII-3 (**`149`**, `153`, `157`, `161`) when
     empty; if locked to `36–64`, pick the least-crowded non-DFS channel (for
     example, **`48`**).
   - Channel Width: **`80 MHz`** if uncontested, or **`40 MHz`** if sharing
     `36–48` with a strong neighbor AP (especially when WAN speed is well below
     40 MHz throughput).
   - Mode: `802.11a/n/ac` (or `a/n/ac/ax` on Wi-Fi 6 routers).
   - TX Power: **`100%`**.

### Step 5: Cleanup, Reconnect & Verify

1. Close/terminate the temporary Chrome debugging process and delete the
   temporary `--user-data-dir` folder.
2. Wait ~15 seconds for the client to reconnect. If macOS/iOS does not
   auto-reconnect after switching from `WPA/WPA2` to `WPA2-AES`, ask the user
   to **Forget This Network** once and reconnect (same password).
3. Re-run client verification:
   ```bash
   system_profiler SPAirPortDataType
   scutil --dns
   ping -c 20 -i 0.2 <gateway-ip>
   ping -c 20 -i 0.2 1.1.1.1
   ```
4. Present a concise **Before vs. After** table covering Security, Band
   Steering, SSIDs, 5 GHz & 2.4 GHz Channel/Width, Signal/Noise (SNR), DNS,
   LAN ping, and WAN ping.
5. Flag any **hardware or ISP findings** clearly (see
   [diagnostics-and-targets.md](./references/diagnostics-and-targets.md)):
   - Large 2.4 GHz vs. 5 GHz signal gap (>15–20 dB right next to the router)
     suggests heavy wall attenuation or an aging 5 GHz radio/antenna.
   - Low VDSL SNR Margin (<6–8 dB), high attenuation, or `DSL uptime` much
     shorter than `Device uptime` indicates copper line instability/resyncs
     (check RJ11 cable/splitter or contact the ISP).
6. Remind the user to **Forget & Reconnect** on other Apple devices if they
   still show *"Weak Security"*, and to **change the router's default admin
   password** from the back sticker.
