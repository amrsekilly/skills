# Wi-Fi & Router Diagnostics Reference

Generic reference thresholds and platform equivalents for
`wifi-router-audit-fix`.

## Wi-Fi Signal (RSSI) & SNR Thresholds

| Metric | Excellent | Good | Fair / Marginal | Poor / Unstable |
| --- | --- | --- | --- | --- |
| **RSSI (Signal)** | `>= -50 dBm` | `-51` to `-65 dBm` | `-66` to `-72 dBm` | `< -72 dBm` |
| **Noise Floor** | `<= -93 dBm` | `-92` to `-88 dBm` | `-87` to `-83 dBm` | `> -83 dBm` |
| **SNR (`Signal - Noise`)** | `>= 35 dB` | `25` to `34 dB` | `18` to `24 dB` | `< 18 dB` |

### Interpreting a 2.4 GHz vs. 5 GHz Signal Gap

- **Normal gap (free space / 1 light wall):** 5 GHz is ~`6–10 dB` weaker than
  2.4 GHz at the same location.
- **Large gap (`> 15–20 dB`) with TX Power at `100%`:**
  - *Through concrete/brick walls:* Normal physics — 5 GHz attenuates sharply.
    Prefer the clean `20 MHz` 2.4 GHz network if its SNR is far higher and
    exceeds your ISP line speed.
  - *In direct line of sight next to the router:* Points to a **weak, failed, or
    detached 5 GHz radio/antenna** on the router hardware.

## Wireless Security & Apple Device Compatibility

| Setting | Apple Status | Recommendation |
| --- | --- | --- |
| `Open` / `WEP` | Severe warning / blocked | Never use on a home network. |
| `WPA` / `WPA/WPA2` + `TKIP` or `TKIP&AES` | **"Weak Security"** warning + key-refresh drops | Replace with `WPA2-PSK` (`AES` only). |
| `WPA2-PSK` + `AES` (`CCMP`) | No warning, highest compatibility | **Best default** for mixed & ISP routers. |
| `WPA2/WPA3 Transitional` | No warning | Good on modern/updated APs; test older IoT and ISP firmwares (buggy PMF handshakes can cause drops). |
| `WPA3-Personal` | Strongest | Use only if every device on the SSID supports WPA3 cleanly. |

Also check:
- **WPS:** Always disable (PIN brute-force risk).
- **UPnP:** Keep disabled unless specifically needed for console gaming.
- **Firewall Level:** Keep standard inbound SPI (`Low`/`Medium`). Avoid `High`
  if it blocks non-HTTP outbound protocols (FaceTime, iMessage, SSH, VoIP,
  video calls).

## Channel & Channel Width Rules

### 2.4 GHz
- **Width:** Always **`20 MHz`**. Using `40 MHz` overlaps neighbors, increases
  noise, and triggers Apple fallback/disconnect behavior.
- **Channels:** Choose only non-overlapping channels **`1`**, **`6`**, or
  **`11`** — pick the one furthest from the strongest neighbor APs. Avoid
  intermediate channels (`2–5`, `7–10`) and `Auto` when it lands on them.

### 5 GHz
- **UNII-1 (`36, 40, 44, 48`):** Non-DFS, universally allowed, but heavily
  crowded by default routers. Note that `36–48` all bond together in **`80 MHz`**
  mode — switching primary channel from `36` to `48` at `80 MHz` still overlaps
  the same spectrum.
- **UNII-2 / DFS (`52–144`):** Often quieter, but radar detection can force
  sudden channel switches or temporary disconnects.
- **UNII-3 (`149, 153, 157, 161`):** Non-DFS and typically clearest where
  regulatory/ISP firmware allows them.
- **When `40 MHz` beats `80 MHz`:** If UNII-3 is locked out and a strong
  neighbor uses `36 (80 MHz)`, setting **`48` at `40 MHz`** avoids primary
  Channel `36` collisions and lowers the noise floor while still delivering
  ~200–400 Mbps real-world throughput (far above sub-100 Mbps WAN plans).

## Physical WAN Line Health Thresholds

Separating LAN ping (`<gateway-ip>`) from WAN ping (`1.1.1.1`) prevents blaming
Wi-Fi for ISP problems:
- **LAN loss > 0%:** Local Wi-Fi interference, weak signal, TKIP/band-steering
  bug, or failing router radio.
- **LAN loss = 0%, WAN loss > 0% or huge RTT spikes:** Physical WAN line noise,
  bufferbloat, or ISP congestion.

### VDSL / ADSL
| Metric | Healthy | Borderline | Unstable / Fault Likely |
| --- | --- | --- | --- |
| **SNR Margin (Down/Up)** | `>= 10 dB` | `7–9 dB` | `<= 6 dB` (frequent resyncs) |
| **Attenuation** | `< 20 dB` | `20–35 dB` | `> 35 dB` (long/degraded copper) |
| **DSL Uptime vs. Device Uptime** | Equal | Occasional night drop | Repeatedly much shorter |

If borderline/unstable, inspect RJ11 cables, wall sockets, and DSL splitters,
or contact the ISP for a line noise test / port reset.

### Fiber (PON) & Cable (DOCSIS)
- **Fiber Rx Optical Power:** Healthy typically `-8` to `-25 dBm`; weaker than
  `-27 dBm` indicates dirty/bent fiber or connector loss.
- **DOCSIS Downstream SNR:** Healthy `>= 33 dB` (64/256-QAM); power `-7` to
  `+7 dBmV`.

## Client Diagnostic Command Equivalents

| Check | macOS | Linux |
| --- | --- | --- |
| **Wi-Fi details & scan** | `system_profiler SPAirPortDataType` | `nmcli -f IN-USE,SSID,BSSID,CHAN,RATE,SIGNAL,SECURITY dev wifi list` or `iw dev <iface> link` |
| **Default gateway** | `netstat -rn` | `ip route` |
| **Interface IP / MTU** | `ifconfig en0` | `ip addr show <iface>` |
| **Active DNS** | `scutil --dns` | `resolvectl status` |
| **LAN / WAN ping** | `ping -c 20 -i 0.2 <ip>` | `ping -c 20 -i 0.2 <ip>` |
| **Client DNS override** | `networksetup -setdnsservers Wi-Fi 1.1.1.1 1.0.0.1` | `nmcli con mod "<conn>" ipv4.dns "1.1.1.1 1.0.0.1"` |

## Common Router Admin UI Quirks

- **Iframe-based UIs:** Many ISP gateways load settings inside a content
  `iframe` (`menuIframe`, `content`, etc.). Inspect both `document` and
  same-origin child frames (handled automatically by `scripts/router-cdp.mjs`).
- **Locked DHCP DNS:** If the router hides or freezes DNS fields, configure DNS
  on each client OS (macOS `networksetup`, iOS Settings → Wi-Fi → `i` →
  Configure DNS → Manual).
- **ISP-managed hotspot SSIDs:** Some carrier firmwares broadcast hidden or
  public secondary SSIDs that cannot be edited by the standard admin user; note
  them in the audit and leave them untouched.
- **Self-signed local HTTPS certs:** Use an isolated Chrome profile with
  `--ignore-certificate-errors` only for the local gateway IP during the audit,
  never on general browsing profiles.
