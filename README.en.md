<div align="center">
  <img src="docs/assets/icon.png" alt="Agy Powertools LAN Icon" width="132" height="132" />
  <h1>Agy Powertools LAN</h1>
  <p>
    Standalone, strictly read-only desktop floating widget &amp; LAN dashboard for <strong>Agy Powertools</strong><br/>
    Native transparent WebView2 widget for Windows 10/11 · QR-code LAN access &amp; silent completion push
  </p>
  <p>
    <a href="README.md">中文</a> · <strong>English</strong><br/>
    <a href="#overview--status">Overview</a> ·
    <a href="#my-role">My Role</a> ·
    <a href="#features--workflow">Features</a> ·
    <a href="#design-decisions">Design Decisions</a> ·
    <a href="#implementation--quick-start">Implementation</a> ·
    <a href="#status--roadmap">Status</a> ·
    <a href="#license--source-availability">License</a>
  </p>
</div>

---

## Overview & Status

When running multiple long-horizon tasks in Antigravity with Agy Powertools, switching windows or stepping away from the desk makes it hard to keep track of live progress and quota without cluttering the screen.

**Agy Powertools LAN** is built around a **strictly read-only, zero-intrusion** boundary. It relies on locally installed [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) parsers, styles, and Antigravity metadata to deliver two synchronized experiences:

> [!IMPORTANT]
> **Required Prerequisite**: This project is **built directly on top of [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)** and does not collect telemetry independently. You **must install and enable [Agy Powertools](https://github.com/WhiteBr1ck/agy-powertools)** (along with Antigravity and Node.js `>= 20`) on your machine first.

- **Windows Floating Desktop Widget**: a frameless, per-pixel transparent card with magnetic 4-edge/corner snapping, edge-anchored expansion, top-left-to-bottom-right View Transition sweeps, and a 5s frosted-glass Mini Mode;
- **LAN Multi-Device Dashboard**: scan a QR code from a phone or iPad to monitor live task progress, quota resets, and usage overview (automatically switching between English and Chinese with Powertools) with silent lock-screen push notifications.

**Status:** `Released (v1.0.1)` · Verified on Windows 11 desktop and LAN mobile/tablet browsers.

## My Role

Conceived, designed, and iterated independently with **AI-assisted implementation (Vibe Coding)**:

- **Product & Interaction Design**: defined the read-only architecture, two-tab information hierarchy (`Progress` / `Overview`), Mini Mode behavior, split Toast strategy, and unified motion system;
- **Visual System & Iconography**: authored editable native desktop layouts in Figma, aligned typography and tokens 1:1 with Powertools and Antigravity themes, and designed the borderless geometric app icon;
- **AI-Assisted Engineering & Verification**: built the zero-dependency Node.js ESM backend, vanilla frontend, and `.NET 10 + WebView2` desktop host with AI assistance, and verified transparency, edge resizing, DPI scaling, theme sync, and live updates on Windows.

## Features & Workflow

### 1. Frameless Transparent Widget, Magnetic Snapping & Unified Motion
- Per-pixel transparency via `DwmExtendFrameIntoClientArea`, transparent WebView2 composition, and 120Hz host `SetBounds` dragging (`5px` drag-slop threshold) allowing the transparent top perimeter to hug the status bar cleanly without bouncing down;
- **Magnetic 4-Edge / Corner Snapping & Edge-Anchored Alignment**: dragging within `28px` of any screen working-area edge (including bottom taskbar / Start Menu, with a `10px` breathing gap) smoothly snaps into place (`190ms`); expanding or collapsing content stays anchored to the snapped edge (e.g., snapping to bottom pushes content upward on expand and retracts back down on collapse);
- Normal window minimum width dynamically locks to the live top-bar content so none of the four right-side controls (`Alert Bell | Mini | Pin | ×`) ever clip;
- Unified motion tokens (`180ms / 300ms / 380ms`), **Tab Panel Vanish** transitions, **top-left → bottom-right View Transition sweeps** for theme/CSS/language/font changes, and paired open/close tactile audio cues with an independent alert-chime toggle.

### 2. Mini Mode
- One-click toggle from the top bar: snapshots full window bounds & expanded states, shrinks to a compact minimal footprint, hides the top bar, enables always-on-top, and hides from taskbar & `Alt+Tab` via `WS_EX_TOOLWINDOW` without recreating the Win32 HWND;
- Any section can still be clicked to expand (capped at `440px` logical height); after pointer leave or blur, expanded tabs smoothly animate closed after **2s** (returning to their exact pre-expand position), and the widget fades into a **frosted-glass dim state** (~74% effective opacity, desaturated & low-contrast) after **5s** (`380ms` transition);
- Dynamically pops out the "Exit Mini Mode" button on the first unobstructed edge (`top → right → bottom → left`).

### 3. 1:1 Live Sync with Powertools & Antigravity
- **3D Particle Orb & Native Phase States**: 1:1 port of the 128-particle 3D orb and exact phase states (`Waiting for approval`, `Retrying`, `Possible stream stall`, `Error`, `Stopped`, `Completed`, etc.);
- **Live Running Halo & Project Tree**: extracts native sidebar beam CSS directly from `agy-powertools` via `/api/powertools-live.css`, syncs custom project names, deduplicated pinned conversations, and Antigravity light/dark theme in real time;
- **Active Tasks Card**: surfaces all running tasks with 1-second live elapsed ticking, click-to-switch inspection, and sub-second dismissal on completion.

### 4. LAN QR Pairing & Push Notifications
- Localhost-only QR pairing card at the bottom of `Overview` (zero-dependency ISO/IEC 18004 QR generator + 6-digit pair code / cookie auth);
- Supports Bark, ntfy, Feishu, DingTalk, WeCom, and generic Webhooks while running silently in the Windows system tray.

## Design Decisions

1. **Pre-expanding Transparent Canvas Instead of Frame-by-Frame Resizing**: resizing a WebView2 host on every animation frame causes visible layout stutter. Expanding the invisible transparent canvas once at `t = 0` and shrinking only after collapse animations finish yields smooth 60fps transitions with unclipped shadows.
2. **48px Transparent Perimeter & Smart Edge Avoidance in Mini Mode**: keeping a 48px transparent perimeter around the mini card (with host coordinate compensation) allows the floating exit button to slide out cleanly on whichever side has screen clearance without getting clipped.
3. **Split Toast Channels**: only task completion/error alerts use the full-width push-down Toast below the top bar; quick action confirmations (pin, save) appear as single-instance anchored floating pills right beneath the trigger button.

## Implementation & Quick Start

### Stack
- **Backend**: Node.js (`>= 20`, ESM, **zero third-party npm dependencies**) using `node:http`, `node:fs`, read-only `node:sqlite`, and SSE;
- **Frontend**: Vanilla HTML / CSS / ESM JS with no build step;
- **Desktop Host**: `.NET 10 + Microsoft.Web.WebView2` single-file WinForms executable.

### Quick Start

**Option 1: Portable Release (Windows 10/11)**
1. **Required Prerequisite**: install and enable [**Agy Powertools**](https://github.com/WhiteBr1ck/agy-powertools) and Node.js (`>= 20`) first;
2. Download and extract `Powertools-LAN-win-x64.zip` from **Releases**;
3. Launch `Powertools-LAN.exe` (closing hides to the system tray; right-clicking the tray icon opens a centered rounded Exit menu matching the app theme).

**Option 2: CLI (Cross-Platform LAN Server)**
```powershell
node bin/powertools-lan.mjs --port 18900
# Optional interactive path setup:
node bin/powertools-lan.mjs --setup
```

**Build, Sign & Package from Source**
```powershell
powershell -ExecutionPolicy Bypass -File desktop/build-exe.ps1 -Sign -Package
```

### Known Limitations
- The native floating desktop host targets Windows 10/11 (WebView2 Runtime + .NET 10 Desktop Runtime); macOS and Linux users can run the Node.js LAN web server directly;
- Release binaries are signed with a local self-signed SHA-256 certificate (`CN=maozo233`). Importing the included `Powertools-LAN-CodeSigning.cer` marks it trusted on personal machines; public distribution without SmartScreen prompts requires a commercial CA certificate.

## Status & Roadmap

- **Delivered & Verified**: transparent desktop widget, Mini Mode, real-time Antigravity theme/project/pinned sync, 1:1 Powertools halo & 3D orb, LAN QR pairing, silent push notifications, and signed Windows portable builds;
- **Potential Next Steps**: further dark-mode visual polish, iPad layout refinements in Figma, and optional launch-at-login toggle.

## License & Source Availability

- Currently maintained as a private repository; original code and AI-assisted implementation authored for this project are licensed under the **MIT License**;
- Independent read-only companion tool with no official affiliation with Antigravity or Agy Powertools; never modifies third-party plugin files or data directories;
- Local configuration (port, pair code, push URL) is stored exclusively in `powertools-lan.config.json` and excluded from version control.
