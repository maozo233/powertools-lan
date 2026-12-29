# Security Policy & Commit Boundaries

## Repository Visibility
This repository (`maozo233/powertools-lan`) is **public**. Treat every committed file and Git history entry as publicly visible.

## Commit Boundaries (Never Commit)
- Local runtime configuration containing pair codes or webhook URLs: `agy-pulse.config.json`, `powertools-lan.config.json`.
- Environment files and private keys: `.env`, `.env.*` (only `.env.example` with empty placeholders may be committed), `*.pem`, `*.key`.
- Personal design workspace names, private Figma file keys, personal email addresses, or local machine paths/IPs.
- Local build artifacts (`dist/`, `*.exe`, `desktop/WebViewHost/bin/`, `desktop/WebViewHost/obj/`).

## Network & Runtime Boundaries
- The bridge reads Antigravity SQLite/JSON files strictly in **read-only** mode.
- The LAN server defaults to `0.0.0.0` for local-network dashboard access and protects endpoints with a 6-digit pairing code and HttpOnly cookie auth (local-only `/api/local/*` endpoints remain restricted to loopback). Pass `--host 127.0.0.1` when LAN access is not needed; never expose the server directly to the public internet without a reverse proxy and TLS.
- Require explicit user confirmation before destructive commands (`rm -rf`, `git reset --hard`, force-push to `main`/`master`).

## Reporting a Vulnerability
Please report security issues privately to the maintainer via GitHub Security Advisories instead of opening a public issue.
