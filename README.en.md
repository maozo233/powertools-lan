<p align="center"><img src="docs/assets/icon.png" width="132" height="132" alt="Agy Pulse" /></p>
<h1 align="center">Agy Pulse</h1>
<p align="center">A standalone, strictly read-only floating desktop widget and LAN companion for <strong>Agy Powertools</strong>.<br />Native transparent WebView2 widget for Windows 10/11 · QR-code LAN access &amp; task completion push.</p>
<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong> &nbsp;·&nbsp; <a href="#interactions">Interactions</a> &nbsp;·&nbsp; <a href="#quick-start--limitations">Quick Start</a> &nbsp;·&nbsp; <a href="https://github.com/maozo233/powertools-lan/releases">Releases</a> &nbsp;·&nbsp; <a href="https://github.com/maozo233/powertools-lan/issues">Issues</a></p>
<p align="center">
  <a href="https://github.com/maozo233/powertools-lan/releases/latest"><img src="https://img.shields.io/github/v/release/maozo233/powertools-lan?label=Release&color=4285F4" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4CAF50" alt="License: MIT" /></a>
  <a href="https://github.com/WhiteBr1ck/agy-powertools"><img src="https://img.shields.io/badge/Requires-Agy%20Powertools-18181B" alt="Requires Agy Powertools" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20-4CAF50" alt="Node.js >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20LAN-526075" alt="Platform: Windows 10/11 | LAN" />
</p>

<p align="center"><a href="docs/assets/hero-en.png"><picture><source media="(max-width: 600px)" srcset="docs/assets/hero-mobile.png" /><img src="docs/assets/hero-en.png" width="75%" alt="Agy Pulse transparent floating desktop widget and LAN companion overview" /></picture></a></p>

## Why Agy Pulse?

Running multiple long-horizon tasks in Antigravity means constantly switching windows to check progress—or losing visibility entirely when stepping away from the desk and missing an approval prompt. **Agy Pulse** stays **strictly read-only and non-intrusive**, pulling live progress, quota, and project state into a lightweight transparent widget on your desktop and a QR-paired dashboard on your phone or iPad.

> [!IMPORTANT]
> **Required Prerequisite**: This project is **built directly on top of [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)** and does not collect telemetry independently. You **must install and enable [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)** (along with Antigravity and Node.js `>= 20`) on your machine first.

**Windows 10/11 & LAN · v1.0.8 · Read-Only**　Select any preview to view it at full resolution.

<table>
  <tr>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-progress.png"><img src="docs/assets/preview-progress.png" width="75%" alt="Floating Desktop Widget" /></a></div><strong>Floating Desktop Widget</strong><br />128-particle 3D status orb, live step progress, and push-down Toasts.</td>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-mini.png"><img src="docs/assets/preview-mini.png" width="75%" alt="Mini Mode & Idle Dim" /></a></div><strong>Mini Mode &amp; Idle Dim</strong><br />One-click compact always-on-top mode with 5s soft background dimming and crisp text.</td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-dropdown.png"><img src="docs/assets/preview-dropdown.png" width="75%" alt="Project Tree & Live Halo" /></a></div><strong>Project Tree &amp; Live Halo</strong><br />1:1 sync of pinned chats, custom project names, and native running halos.</td>
    <td width="50%" align="center" valign="top"><div><a href="docs/assets/preview-overview.png"><img src="docs/assets/preview-overview.png" width="75%" alt="Overview & LAN Push" /></a></div><strong>Overview &amp; LAN Push</strong><br />Bilingual QR pairing for phones/iPads with Bark, ntfy, and Webhook alerts.</td>
  </tr>
</table>

## Interactions

The three loops below are exported from the project's Figma component instances to illustrate magnetic edge snapping, Mini Mode dimming, and View Transition sweeps; static fallbacks are served automatically when `prefers-reduced-motion: reduce` is enabled.

### Magnetic Edge Snapping · Anchor to Any Edge & Expand Cleanly

Drag from any non-interactive area; releasing near a screen edge or corner smoothly snaps the widget into place with a clean breathing gap, hugging top status bars without bouncing down while respecting bottom taskbars. Once snapped, expanding tabs, Toasts, or switching to Mini Mode stays locked to that edge—snapping to the bottom pushes content upward and retracts cleanly back into place.

<p align="center"><a href="docs/assets/demo-snap.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-snap-static.png" /><img src="docs/assets/demo-snap.gif" width="460" alt="Widget drags near bottom-right, snaps above the taskbar, expands upward while keeping the bottom edge locked, and retracts cleanly" /></picture></a></p>

### Mini Mode · 2s Auto-Collapse & 5s Soft Dimming

Switching to Mini Mode snapshots the full window size and expanded states, shrinks to a compact always-on-top footprint hidden from the taskbar and `Alt+Tab`, and cascades horizontal quick actions on hover (`right → left → top → bottom`). After pointer leave or blur, expanded tabs smoothly animate closed after **2s**, and after **5s** the card fills soften to `90%` opacity while keeping text crisp.

<p align="center"><a href="docs/assets/demo-mini.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-mini-static.png" /><img src="docs/assets/demo-mini.gif" width="430" alt="Mini Mode smoothly softens card fills to 90% opacity after 5s of inactivity while keeping text crisp, waking immediately on hover" /></picture></a></p>

### Unified Sweep Transitions · Smooth Theme & Language Updates

Light/dark mode and theme palettes follow Antigravity automatically, while language, fonts, custom CSS, and halo palettes hot-sync from Powertools. All global visual updates sweep smoothly from the top-left corner to the bottom-right via View Transitions instead of snapping abruptly.

<p align="center"><a href="docs/assets/demo-theme-sweep.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-theme-sweep-static.png" /><img src="docs/assets/demo-theme-sweep.gif" width="380" alt="Light and dark themes sweep smoothly across the widget from the top-left corner to the bottom-right" /></picture></a></p>

## Design & Engineering Decisions

- **Pre-expanding transparent canvas with dynamic click-through.** Expanding the invisible outer canvas once before reveal and shrinking only after collapse animations finish keeps transitions smooth with unclipped shadows, while dynamic hit-region tracking makes surrounding transparent areas and drop shadows click-through to underlying apps.
- **Separate channels for task alerts and lightweight UI feedback.** Task completion, errors, and persistent waiting-for-approval prompts push down below the top bar, while pin, mute, and save confirmations appear as single-instance anchored pills under the trigger button. Tactile open/close UI sounds stay decoupled from the top-bar alert-chime toggle.
- **Dynamic top-bar minimum width lock and conflict-free theming.** Normal window width measures the live top bar across languages and fonts so resizing never clips controls, and default theme variables live in a zero-specificity layer so Powertools `custom.css` overrides cleanly in both light and dark modes.

## Architecture & Implementation

Product architecture, information hierarchy, floating-widget interaction specs, Figma component systems, and end-to-end verification are led by the author, with backend, frontend, and native host implementation accelerated through **AI-Assisted Engineering**.

```mermaid
flowchart LR
  PT["Agy Powertools\nSQLite · Settings · CSS"] -->|Read-Only| Bridge["Read-Only Bridge\nsrc/powertools-bridge.mjs"]
  Bridge --> Server["HTTP & SSE Server\nsrc/server.mjs"]
  Server -->|Localhost SSE| Host["WebView2 Floating Host\nAgy-Pulse.exe"]
  Server -->|QR Pairing & SSE| LAN["LAN Browser\nPhone · iPad · Desktop"]
  Server -->|Task Alerts| Push["Push Notifier\nBark · ntfy · Webhook"]
```

The server runs on zero-dependency Node.js ESM (`node:http`, read-only `node:sqlite`, SSE), the UI uses vanilla HTML/CSS/ESM JS with no build step, and the desktop host is a single-file `.NET 10 + Microsoft.Web.WebView2` executable. [HTTP & SSE server](src/server.mjs) · [Read-only bridge](src/powertools-bridge.mjs) · [Live watcher](src/watcher.mjs) · [WebView2 host](desktop/WebViewHost/Program.cs)

## Quick Start & Limitations

**Option 1: Portable Release (Windows 10/11 Recommended)**
1. Install and enable [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) and Node.js `>= 20` first;
2. Download and extract `Agy-Pulse-win-x64.zip` from [Releases](https://github.com/maozo233/powertools-lan/releases/latest);
3. Launch `Agy-Pulse.exe`; closing hides to the system tray, and right-clicking the tray icon opens a centered rounded Exit menu.

**Option 2: CLI (Windows / macOS / Linux LAN Server)**

```powershell
node bin/powertools-lan.mjs --port 18900
# Optional setup wizard for custom Powertools paths:
node bin/powertools-lan.mjs --setup
```

**Build, Sign & Package from Source**

```powershell
powershell -ExecutionPolicy Bypass -File desktop/build-exe.ps1 -Sign -Package
```

- The native floating widget targets Windows 10/11 (WebView2 Runtime + .NET 10 Desktop Runtime); macOS and Linux users can run the Node.js LAN server directly.
- Release binaries (`Agy-Pulse.exe`) are signed with a local self-signed SHA-256 certificate and accompanied by `SHA256SUMS.txt` for verification, which may trigger Windows SmartScreen on first launch.
- Because the companion is strictly read-only, approving prompts or interacting with sessions still happens in the Antigravity app (accessible via the floating quick-focus button).

<details>
<summary>Troubleshooting</summary>

- **Windows SmartScreen warning**: Verify the archive against `SHA256SUMS.txt` in the release assets, then choose **More info → Run anyway**.
- **Phone / iPad cannot reach the LAN URL**: Ensure both devices are on the same local network and allow inbound private-network traffic for Node.js or port `18900` in Windows Firewall.
- **Port conflict or custom Powertools directory**: Pass a custom port with `node bin/powertools-lan.mjs --port 18901`, or run `node bin/powertools-lan.mjs --setup` to locate your Powertools installation.

</details>

## License & Boundaries

This repository is licensed under the **MIT License** — see [LICENSE](LICENSE). It is an independent read-only companion with no official affiliation with Antigravity or Agy Powertools; it never writes to third-party plugin directories and stores local settings solely in `agy-pulse.config.json`.
