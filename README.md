# RoamVPN — the internet of every country

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> Watch shows from other countries on any device — a **free, open-source VPN client suite** for web, desktop, mobile, and tablet, built on WireGuard + OpenVPN.

- 🖥️ **Desktop** (Electron) — real WireGuard/OpenVPN client: import or build profiles, live status, kill switch, event log
- 📱 **Mobile + tablet** (Expo) — real Android tunnel via a bundled Kotlin WireGuard module, split-view layout on tablets
- 🌐 **Web** — responsive static site with an interactive world map (click a server to see what its IP unlocks) and a step-by-step setup guide
- 💸 **Completely free** — no paid tier, no ads; bring your own server (Oracle Cloud Always Free runs one at $0)

A complete VPN product scaffold: **marketing website**, **desktop client** (Electron), and **mobile client** (Expo/React Native), all built on open standards (WireGuard + OpenVPN). The clients connect to *any* WireGuard or OpenVPN server you configure — including your own VPS in the country you want to watch.

```
roamvpn/
├── shared/servers.json          # one server catalog shared by all three apps
├── website/                     # static marketing site (open index.html)
│                                 #   includes an interactive world map: click a server dot
│                                 #   to see that IP's ping, load, exit address and the
│                                 #   streaming catalogs it unlocks (self-contained SVG, no deps)
├── desktop/                     # Electron VPN client
│   ├── main.js                  #   main process + IPC
│   ├── preload.js
│   ├── lib/
│   │   ├── vpn.js               #   session manager, status polling
│   │   ├── wireguard.js         #   wg-quick / WireGuard.exe driver
│   │   ├── openvpn.js           #   openvpn CLI driver
│   │   ├── killswitch.js        #   iptables / pf firewall rules
│   │   ├── profiles.js          #   profile store (userData/profiles.json)
│   │   └── net.js               #   IP checks, reachability probes
│   └── renderer/                #   the GUI
└── mobile/                      # Expo (React Native) VPN client
    ├── App.tsx
    ├── src/
    │   ├── screens/             #   Home (catalog) + Server (detail/connect)
    │   ├── components/
    │   ├── lib/tunnel.ts        #   native WireGuard bridge (demo mode fallback)
    │   └── lib/store.ts         #   profile store
    └── android-module/          #   Kotlin GoBackend module for real tunnels
```

## Platform coverage

| Device | How it runs | Status |
|---|---|---|
| **Desktop** (Windows / macOS / Linux) | Electron app — full VPN client: import or build profiles, connect via WireGuard/OpenVPN, live status, kill switch, event log | ✅ Working — `desktop/` |
| **Mobile** (iOS / Android) | Expo app — catalog + connect screen with live stats. Real Android tunnel via the bundled Kotlin WireGuard module; iOS tunnel via WireGuardKit (native side to be added) | ✅ Working (demo mode everywhere, real tunnel on Android) — `mobile/` |
| **Tablet** (iPad / Android tablets) | Same Expo app — auto-switches to a split view at ≥760dp: server list on the left, detail/connect pane on the right | ✅ Working — `mobile/` |
| **Web** (any browser, any screen) | Static site — opens from disk or any static host; responsive at 940px / 620px breakpoints (nav, server grid, map, setup stepper all reflow) | ✅ Working — `website/` |

## ⚠️ Read this first (the honest part)

- **The apps don't include servers.** VPN servers are computers with public IPs — they're the only thing that costs money anywhere in the VPN world. The clients work with any WireGuard/OpenVPN server. If you rent a small VPS in the country you want to watch (≈US$4–6/month) you get a server that only you use — but you don't have to spend anything: see **Completely free — how** below.
- **Netflix actively blocks VPNs.** It fingerprints known datacenter IP ranges in real time. Your own VPS has a clean IP, which works far better than a shared provider's IP — but no setup guarantees Netflix, and circumventing geo-restrictions violates streaming services' terms of service. Use at your own discretion.
- **VPNs are legal in most countries.** Streaming-service ToS is a contract matter, not a criminal one. Check your local laws if you're unsure.

## Completely free — how

The software is 100% free and open source (MIT). No paid tier exists. The only thing that can cost money is the *server* your traffic exits from, and there are genuinely $0 options:

1. **Free-tier clouds (best for this use case).** Oracle Cloud **Always Free** gives you two AMD VMs plus up to 4 ARM Ampere cores / 24 GB RAM **free forever** — plenty for a WireGuard server. Google Cloud's $300 / 90-day trial and AWS / Azure free tiers cover shorter stints. The one catch: Oracle asks for a card to verify identity; it never charges the Always Free resources. The server-setup steps below work unchanged on these (pick Ubuntu).
2. **A server you already have.** Any cheap VPS, an old PC at home (DuckDNS + port forwarding — note the exit IP will be your home country), or a spare machine in the country you want to watch.
3. **Nothing at all.** Every app runs in demo mode with no server, so you can build and test the full UI for free.

Optional donations keep development alive — never a paywall, never a feature behind a price.

## Desktop app

Requires [Node.js 18+](https://nodejs.org) and — for real tunnels — WireGuard installed on your OS:

| OS | Install | Tunnel driver used |
|---|---|---|
| Windows | [WireGuard installer](https://www.wireguard.com/install/) | `wireguard.exe /installtunnelservice` (UAC prompt) |
| macOS | `brew install wireguard-tools` | `wg-quick` (password prompt) |
| Linux | `sudo apt install wireguard-tools` | `wg-quick` (pkexec/sudo) |

OpenVPN is optional (add `openvpn` to PATH to use `.ovpn` configs).

```bash
cd desktop
npm install
npm start
```

Flow: **Import config…** (pick a `.conf`/`.ovpn` file) or **＋ Add manual server** (endpoint + keys). Select a server → **Connect**. The event log shows the tunnel lifecycle; the kill switch arms firewall rules (iptables/pf) when enabled.

### Building installers

```bash
npm run dist:win   # or dist:mac / dist:linux   (uses electron-builder)
```

## Mobile app (Expo / React Native)

```bash
cd mobile
npm install
npx expo start          # scan the QR with Expo Go → runs in DEMO mode
```

**Demo mode**: without the native module, the UI runs fully and the tunnel is simulated — great for building and testing screens. 

**Real tunnel on Android:**

1. `npx expo prebuild --platform android`
2. Copy the two files from `android-module/` into `android/app/src/main/java/com/roamvpn/mobile/`
3. In `android/app/build.gradle` add `implementation 'com.wireguard.android:tunnel:1.+'` (and bump `minSdkVersion` to 24 if needed)
4. In `AndroidManifest.xml` inside `<application>`:
   ```xml
   <service
     android:name="com.wireguard.android.backend.GoBackend$VpnService"
     android:permission="android.permission.BIND_VPN_SERVICE"
     android:exported="false" />
   ```
5. `npm run android` — you'll be asked for VPN permission on first connect.

**Real tunnel on iOS** requires a WireGuardKit network extension (NEPacketTunnelProvider). The bridge in `src/lib/tunnel.ts` calls `NativeModules.WireGuardModule` — implement that native side with WireGuardKit and iOS gets the same JS API. This is the standard approach used by the WireGuard iOS app.

Typecheck: `npm run typecheck` (`npx tsc --noEmit`).

## Website

Open `website/index.html` in any browser — no build step. (It's static marketing; the app is real, the service isn't sold.)

## Provisioning your own server (10 minutes)

The most reliable way to get a country's catalog: rent a VPS **in that country** and run WireGuard on it. This gives you a clean IP that nobody else shares.

1. **Get a machine in the target country.** A paid VPS works (Hetzner, DigitalOcean, Vultr, OVH), but so does a **free** one: Oracle Cloud **Always Free** (create an Ubuntu ARM instance and skip the paid shapes — you get 4 free cores / 24 GB RAM) or a Google Cloud trial-credit VM. Cheapest plan is fine — WireGuard uses almost no CPU.
2. **SSH in** and install:

   ```bash
   apt update && apt install -y wireguard
   ```

3. **Generate keys** on the server:

   ```bash
   cd /etc/wireguard
   umask 077
   wg genkey | tee server_private.key | wg pubkey > server_public.key
   ```

4. **Create the server config** `/etc/wireguard/wg0.conf`:

   ```ini
   [Interface]
   Address = 10.66.66.1/24
   ListenPort = 51820
   PrivateKey = <paste server_private.key>
   PostUp = iptables -t nat -A POSTROUTING -o eth0 -j MASQUERADE; sysctl -w net.ipv4.ip_forward=1
   PostDown = iptables -t nat -D POSTROUTING -o eth0 -j MASQUERADE

   [Peer]
   # your client — one block per device
   PublicKey = <client_public_key>
   AllowedIPs = 10.66.66.2/32
   ```

5. **Start it:**

   ```bash
   systemctl enable --now wg-quick@wg0
   ```

6. **On your device**, create a client keypair (`wg genkey | tee c_priv | wg pubkey`), put the client public key in the server config, then in the RoamVPN app add a manual server with:
   - Endpoint: `YOUR_SERVER_IP:51820` (or a domain)
   - Server public key: `server_public.key` contents
   - Client private key: your client private key
   - DNS: `1.1.1.1`

7. Open your streaming app. You're now watching from that country's IP.

### Making it streaming-proof

- Use the **same server for everything** — a clean, unshared IP is the single biggest factor for passing VPN detection.
- Keep the server updated (`apt upgrade`) — residential-country hosting IPs are rarely blocklisted.
- No guarantees: streaming services change detection continuously.

## Security notes

- Client private keys never leave your device (desktop: `userData/configs/`, profiles stored locally).
- Kill switch: Linux uses an iptables chain (`ROAMVPN`), macOS a pf anchor; Windows currently relies on route-level protection — add Windows Firewall rules if you need hard enforcement there.
- Logs: none of the apps transmit telemetry; the desktop log is local-only.

## License

MIT — build on it, fork it, run your own. The WireGuard name and protocol are by Jason A. Donenfeld et al., licensed GPLv2; the `com.wireguard.android:tunnel` library is likewise GPLv2 — if you distribute the Android app, comply with its copyleft terms.
