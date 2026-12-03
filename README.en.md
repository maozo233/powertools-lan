<p align="center"><img src="docs/assets/icon.png" width="132" height="132" alt="Agy Powertools LAN" /></p>
<h1 align="center">Agy Powertools LAN</h1>
<p align="center">A standalone, strictly read-only floating desktop widget and LAN monitor for <strong>Agy Powertools</strong>.<br />Native transparent WebView2 widget for Windows 10/11 · QR-code LAN access &amp; task completion push.</p>
<p align="center"><a href="README.md">简体中文</a> · <strong>English</strong> &nbsp;·&nbsp; <a href="#interactions">Interactions</a> &nbsp;·&nbsp; <a href="#quick-start--limitations">Quick Start</a></p>
<p align="center">
  <a href="https://github.com/maozo233/powertools-lan/releases/latest"><img src="https://img.shields.io/github/v/release/maozo233/powertools-lan?label=Release&color=4285F4" alt="Release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-4CAF50" alt="License: MIT" /></a>
  <a href="https://github.com/WhiteBr1ck/agy-powertools"><img src="https://img.shields.io/badge/Requires-Agy%20Powertools-18181B" alt="Requires Agy Powertools" /></a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D20-4CAF50" alt="Node.js >= 20" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20LAN-526075" alt="Platform: Windows 10/11 | LAN" />
</p>

<p align="center"><a href="docs/assets/hero-en.png"><picture><source media="(max-width: 600px)" srcset="docs/assets/hero-mobile.png" /><img src="docs/assets/hero-en.png" width="75%" alt="Agy Powertools LAN transparent floating desktop widget and LAN monitor overview" /></picture></a></p>

## Why Agy Powertools LAN?

Running multiple long-horizon tasks in Antigravity means constantly switching windows to check progress—or losing visibility entirely when stepping away from the desk. Agy Powertools LAN stays **strictly read-only and non-intrusive**, pulling live progress, quota, and project state into a lightweight transparent widget on your desktop and a QR-paired dashboard on your phone or iPad.

> [!IMPORTANT]
> **Required Prerequisite**: This project is **built directly on top of [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)** and does not collect telemetry independently. You **must install and enable [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)** (along with Antigravity and Node.js `>= 20`) on your machine first.

**Windows 10/11 & LAN · v1.0.2 · Read-Only**　Select any preview to view it at full resolution.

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

The three loops below illustrate key `v1.0.2` behaviors—magnetic edge snapping, Mini Mode dimming, and View Transition sweeps (static fallbacks are served automatically when `prefers-reduced-motion: reduce` is enabled).

### Magnetic Edge Snapping · Anchor to Any Edge & Expand Cleanly

Drag from any non-interactive area; releasing near a screen edge or corner smoothly snaps the widget into place with a `10px` breathing gap (hugging top status bars without bouncing down while respecting bottom taskbars and the Start Menu). Once snapped, expanding tabs, Toasts, or switching to Mini Mode stays locked to that edge—snapping to the bottom pushes content upward and retracts cleanly back into place.

<p align="center"><a href="docs/assets/demo-snap.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-snap-static.png" /><img src="docs/assets/demo-snap.gif" width="460" alt="Widget drags near bottom-right, snaps 10px above the taskbar, expands upward while keeping the bottom edge locked, and retracts cleanly" /></picture></a></p>

### Mini Mode · 2s Auto-Collapse & 5s Frosted-Glass Dimming

Switching to Mini Mode snapshots the full window size and expanded states, shrinks to a compact always-on-top footprint hidden from the taskbar and `Alt+Tab`, and pops out an edge-avoiding exit button on hover (`top → right → bottom → left`). After pointer leave or blur, expanded tabs smoothly animate closed after **2s**, and after **5s** the card softens into a ~74% frosted-glass state that masks background text without stealing focus.

<p align="center"><a href="docs/assets/demo-mini.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-mini-static.png" /><img src="docs/assets/demo-mini.gif" width="430" alt="Mini Mode smoothly transitions after 5s of inactivity into a ~74% frosted-glass state over background code, waking immediately on hover" /></picture></a></p>

### Unified Sweep Transitions · Smooth Theme & Language Updates

Light/dark mode follows Antigravity automatically, while language, fonts, custom CSS, and halo palettes hot-sync from Powertools. All global visual updates sweep smoothly from the top-left corner to the bottom-right (`520ms` View Transition) instead of snapping abruptly.

<p align="center"><a href="docs/assets/demo-sweep.gif"><picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/demo-sweep-static.png" /><img src="docs/assets/demo-sweep.gif" width="380" alt="Light and dark themes sweep smoothly across the widget from the top-left corner to the bottom-right" /></picture></a></p>

## Design Decisions

- **Pre-expanding transparent canvas instead of per-frame resizing.** Expanding the invisible outer canvas once at `t = 0` and shrinking only after collapse animations finish keeps transitions at 60fps with unclipped shadows.
- **Separate channels for task alerts and quick UI feedback.** Only task completion/error alerts push down below the top bar; pin, mute, and save confirmations appear as single-instance anchored pills right under the trigger button. Tactile open/close UI sounds stay decoupled from the top-bar alert-chime bell toggle.
- **Dynamic top-bar minimum width lock.** Normal window width dynamically measures the live top bar across languages and fonts so resizing never clips the four right-side controls (`Bell | Mini | Pin | ×`), then relaxes to a compact width in Mini Mode.

## Design & Implementation

The designer defined the product scope, information architecture, floating-widget interactions, and editable Figma layouts, verifying every state on Windows 11 and mobile LAN browsers. The backend, vanilla frontend, and native desktop host were built through AI-assisted implementation (Vibe Coding).

The server runs on zero-dependency Node.js ESM (`node:http`, read-only `node:sqlite`, SSE), the UI uses vanilla HTML/CSS/JS with no build step, and the desktop host is a single-file `.NET 10 + Microsoft.Web.WebView2` executable. [HTTP & SSE server](src/server.mjs) · [Read-only bridge](src/powertools-bridge.mjs) · [WebView2 host](desktop/WebViewHost/Program.cs)

## Quick Start & Limitations

**Option 1: Portable Release (Windows 10/11 Recommended)**
1. Install and enable [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) and Node.js (`>= 20`) first;
2. Download and extract `Powertools-LAN-win-x64.zip` from **Releases**;
3. Launch `Powertools-LAN.exe` (closing hides to the system tray; right-clicking the tray icon opens a centered rounded Exit menu).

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
- Release binaries are signed with a local self-signed SHA-256 certificate (`CN=maozo233`); import the included `Powertools-LAN-CodeSigning.cer` to mark it trusted on personal machines.

## License & Boundaries

Original code and AI-assisted contributions authored for this repository are licensed under the **MIT License**. This is an independent read-only companion with no official affiliation with Antigravity or Agy Powertools; it never writes to third-party plugin directories and stores local settings solely in `powertools-lan.config.json`.
