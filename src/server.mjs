import { createServer } from 'node:http';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { PROJECT_ROOT, getLanAddresses, saveConfig } from './config.mjs';
import { createRealtimeHub } from './watcher.mjs';
import { generateQrMatrix, renderQrSvg } from './qr.mjs';
import { sendPushNotification } from './notify.mjs';

const PUBLIC_DIR = join(PROJECT_ROOT, 'public');
const COOKIE_NAME = 'pt_lan_session';
const GITHUB_REPO = 'maozo233/powertools-lan';

function readAppVersion() {
  try {
    const pkg = JSON.parse(readFileSync(join(PROJECT_ROOT, 'package.json'), 'utf8'));
    return String(pkg?.version || '0.0.0').replace(/^v/i, '');
  } catch {
    return '0.0.0';
  }
}

function compareSemver(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da !== db) return da - db;
  }
  return 0;
}

let cachedUpdateResult = null;
let cachedUpdateAt = 0;

async function checkGithubUpdate({ force = false } = {}) {
  const currentVersion = readAppVersion();
  const now = Date.now();
  if (!force && cachedUpdateResult && now - cachedUpdateAt < 30 * 60 * 1000) {
    return { ...cachedUpdateResult, currentVersion };
  }
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 6500);
  try {
    const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `powertools-lan/${currentVersion}`
      },
      signal: ac.signal
    });
    if (!resp.ok) {
      return { ok: false, currentVersion, hasUpdate: false, error: `HTTP ${resp.status}` };
    }
    const rel = await resp.json();
    const rawTag = String(rel?.tag_name || '').trim();
    const latestVersion = rawTag.replace(/^v/i, '');
    const assets = Array.isArray(rel?.assets) ? rel.assets : [];
    const zipAsset = assets.find(a => /Powertools-LAN-win-x64\.zip$/i.test(String(a?.name || '')));
    const shaAsset = assets.find(a => /^SHA256SUMS\.txt$/i.test(String(a?.name || '')));
    const hasUpdate = Boolean(latestVersion && compareSemver(latestVersion, currentVersion) > 0);
    const result = {
      ok: true,
      currentVersion,
      latestVersion,
      tagName: rawTag || (latestVersion ? `v${latestVersion}` : ''),
      hasUpdate,
      releaseUrl: String(rel?.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`),
      downloadUrl: String(zipAsset?.browser_download_url || ''),
      sha256Url: String(shaAsset?.browser_download_url || ''),
      publishedAt: String(rel?.published_at || '')
    };
    cachedUpdateResult = result;
    cachedUpdateAt = now;
    return result;
  } catch (err) {
    return { ok: false, currentVersion, hasUpdate: false, error: err?.message || 'network_error' };
  } finally {
    clearTimeout(timer);
  }
}

const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
});

function isLoopbackAddress(remoteAddress = '') {
  const addr = String(remoteAddress || '').trim();
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

function parseCookies(req) {
  const raw = String(req.headers.cookie || '');
  const out = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { out[k] = decodeURIComponent(v); } catch { out[k] = v; }
  }
  return out;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function sendStatic(req, res, pathname) {
  const relPath = pathname === '/' ? '/index.html' : pathname;
  const safePath = normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = resolve(PUBLIC_DIR, '.' + safePath);
  if (!fullPath.startsWith(PUBLIC_DIR) || !existsSync(fullPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const st = statSync(fullPath);
  if (!st.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = readFileSync(fullPath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store'
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(content);
}

function listenWithFallback(server, host, startPort, maxAttempts = 30) {
  return new Promise((resolveListen, rejectListen) => {
    let port = startPort;
    let attempts = 0;

    const tryListen = () => {
      attempts += 1;
      const onError = err => {
        server.off('listening', onListening);
        if (err && err.code === 'EADDRINUSE' && attempts < maxAttempts) {
          port += 1;
          tryListen();
        } else {
          rejectListen(err);
        }
      };
      const onListening = () => {
        server.off('error', onError);
        const addr = server.address();
        resolveListen({
          host,
          port: typeof addr === 'object' && addr ? addr.port : port
        });
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, host);
    };

    tryListen();
  });
}

function renderLocalConsoleHtml() {
  return `<!doctype html>
<html lang="zh-CN" data-theme="auto">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Powertools LAN · 本机控制台</title>
  <link rel="stylesheet" href="/styles.css" />
  <style>
    body { padding: 24px 18px; overflow-y: auto; }
    .console-wrap { max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .qr-panel { display: flex; gap: 20px; align-items: center; flex-wrap: wrap; }
    .qr-box { width: 200px; height: 200px; background: #fff; padding: 10px; border-radius: 12px; border: 1px solid var(--border); flex: 0 0 200px; }
    .qr-box img { width: 100%; height: 100%; display: block; }
    .pair-code { font-size: 32px; font-weight: 800; letter-spacing: 0.18em; font-variant-numeric: tabular-nums; color: var(--primary); margin: 4px 0 8px; }
    .url-box { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; padding: 8px 10px; border-radius: 8px; background: var(--secondary); word-break: break-all; margin: 8px 0; }
    .btn-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .btn { border: 1px solid var(--border); background: var(--secondary); color: var(--foreground); border-radius: 8px; padding: 7px 13px; font: inherit; font-size: 12.5px; font-weight: 600; cursor: pointer; text-decoration: none; }
    .btn.primary { background: var(--primary); color: var(--primary-foreground); border-color: transparent; }
    .iface-select { padding: 6px 10px; border-radius: 8px; border: 1px solid var(--border); background: var(--secondary); color: var(--foreground); font: inherit; font-size: 12.5px; }
  </style>
</head>
<body>
  <div class="console-wrap">
    <div class="agy-card">
      <div class="card-header">
        <div class="card-title-group">
          <h2 id="c-title" class="card-title" style="font-size:16px;">Agy Powertools LAN · Local Console</h2>
          <div id="c-sub" class="card-title-sub">Scan the QR code on your phone or iPad to connect without entering the code</div>
        </div>
        <a id="c-open-btn" class="btn primary" href="/">Open Dashboard</a>
      </div>

      <div class="qr-panel">
        <div class="qr-box"><img id="qr-img" alt="QR Code" /></div>
        <div style="flex:1;min-width:220px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span id="c-code-label" class="card-sub">6-Digit Pair Code</span>
            <select id="iface-select" class="iface-select"></select>
          </div>
          <div id="pair-code" class="pair-code">------</div>
          <div id="qr-url" class="url-box"></div>
          <div class="btn-row">
            <button id="copy-btn" class="btn primary" type="button">Copy QR Link</button>
            <button id="rotate-btn" class="btn" type="button">Rotate Code</button>
            <button id="toggle-auth-btn" class="btn" type="button"></button>
          </div>
        </div>
      </div>
    </div>
  </div>
  <script type="module">
    let info = null;
    let selectedIdx = 0;
    function isZh() {
      return /^zh/i.test(String(info?.language || ''));
    }
    async function load() {
      const res = await fetch('/api/local/info', { cache: 'no-store' });
      info = await res.json();
      render();
    }
    function render() {
      if (!info) return;
      const zh = isZh();
      document.documentElement.lang = zh ? 'zh-CN' : 'en';
      if (info.antigravityTheme) document.documentElement.setAttribute('data-theme', info.antigravityTheme);
      document.title = zh ? 'Powertools LAN · 本机控制台' : 'Powertools LAN · Local Console';
      document.getElementById('c-title').textContent = zh ? 'Agy Powertools LAN · 本机控制台' : 'Agy Powertools LAN · Local Console';
      document.getElementById('c-sub').textContent = zh
        ? '使用手机 / iPad / 副屏扫描二维码即可直接免输配对码进入看板'
        : 'Scan the QR code on your phone or iPad to connect without entering the code';
      document.getElementById('c-open-btn').textContent = zh ? '打开看板' : 'Open Dashboard';
      document.getElementById('c-code-label').textContent = zh ? '6 位配对码' : '6-Digit Pair Code';
      document.getElementById('copy-btn').textContent = zh ? '复制扫码链接' : 'Copy QR Link';
      document.getElementById('rotate-btn').textContent = zh ? '刷新配对码' : 'Rotate Code';

      const list = info.lanUrls.length ? info.lanUrls : [{ name: 'Local', ip: '127.0.0.1', url: info.localUrl, qrUrl: info.localUrl }];
      if (selectedIdx >= list.length) selectedIdx = 0;
      const cur = list[selectedIdx];
      document.getElementById('pair-code').textContent = info.authEnabled ? info.pairCode : (zh ? '免密模式' : 'Open Access');
      document.getElementById('qr-url').textContent = cur.qrUrl;
      document.getElementById('qr-img').src = '/api/local/qr.svg?url=' + encodeURIComponent(cur.qrUrl);
      document.getElementById('toggle-auth-btn').textContent = info.authEnabled
        ? (zh ? '关闭配对保护' : 'Disable Auth')
        : (zh ? '开启配对保护' : 'Enable Auth');
      const sel = document.getElementById('iface-select');
      sel.innerHTML = list.map((x, i) => '<option value="' + i + '"' + (i === selectedIdx ? ' selected' : '') + '>' + x.name + ' (' + x.ip + ')</option>').join('');
    }
    document.getElementById('iface-select').addEventListener('change', e => { selectedIdx = Number(e.target.value) || 0; render(); });
    document.getElementById('copy-btn').addEventListener('click', async () => {
      const text = document.getElementById('qr-url').textContent;
      const zh = isZh();
      try {
        await navigator.clipboard.writeText(text);
        document.getElementById('copy-btn').textContent = zh ? '已复制 ✓' : 'Copied ✓';
        setTimeout(() => document.getElementById('copy-btn').textContent = zh ? '复制扫码链接' : 'Copy QR Link', 1500);
      } catch {}
    });
    document.getElementById('rotate-btn').addEventListener('click', async () => {
      await fetch('/api/local/rotate-pair', { cache: 'no-store' });
      await load();
    });
    document.getElementById('toggle-auth-btn').addEventListener('click', async () => {
      await fetch('/api/local/toggle-auth?enabled=' + (!info.authEnabled), { cache: 'no-store' });
      await load();
    });
    load();
  </script>
</body>
</html>`;
}

export async function startLanServer(bridge, config) {
  let authEnabled = config.authEnabled !== false;
  let pushUrl = String(config.pushUrl || '').trim();
  const hub = createRealtimeHub(bridge, {
    pollIntervalMs: config.pollIntervalMs,
    getPushUrl: () => pushUrl
  });

  const recentAlerts = [];
  let alertSeq = 0;
  hub.onTaskCompleted(evt => {
    alertSeq += 1;
    recentAlerts.push({ seq: alertSeq, ...evt });
    if (recentAlerts.length > 20) recentAlerts.shift();
  });

  let pairCode = String(randomInt(100000, 1000000));
  let pairToken = randomBytes(12).toString('hex');
  const validSessions = new Set();

  function rotatePairCredentials() {
    pairCode = String(randomInt(100000, 1000000));
    pairToken = randomBytes(12).toString('hex');
    validSessions.clear();
  }

  function issueSessionCookie() {
    const sid = randomBytes(20).toString('hex');
    validSessions.add(sid);
    if (validSessions.size > 64) {
      validSessions.delete(validSessions.values().next().value);
    }
    return `${COOKIE_NAME}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`;
  }

  function isAuthorized(req) {
    if (!authEnabled) return true;
    if (isLoopbackAddress(req.socket?.remoteAddress)) return true;
    const cookies = parseCookies(req);
    return Boolean(cookies[COOKIE_NAME] && validSessions.has(cookies[COOKIE_NAME]));
  }

  function buildLocalInfo(port) {
    const lanList = getLanAddresses();
    const lanUrls = lanList.map(item => {
      const base = `http://${item.address}:${port}`;
      const qrUrl = authEnabled ? `${base}/?token=${pairToken}` : base;
      return {
        name: item.name,
        ip: item.address,
        url: base,
        qrUrl,
        qrMatrix: generateQrMatrix(qrUrl)
      };
    });
    const settingsSnap = bridge.getSettingsSnapshot();
    return {
      port,
      host: config.host,
      authEnabled,
      pushUrl,
      pairCode,
      pairToken,
      language: settingsSnap?.settings?.language || '',
      antigravityTheme: settingsSnap?.antigravityTheme || 'auto',
      localUrl: `http://127.0.0.1:${port}`,
      consoleUrl: `http://127.0.0.1:${port}/console`,
      lanUrls
    };
  }

  let boundPort = config.port;

  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Read-only service: only GET/HEAD requests are allowed.' });
      return;
    }

    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      sendJson(res, 400, { error: 'Invalid URL' });
      return;
    }

    const { pathname, searchParams } = urlObj;
    const isLocal = isLoopbackAddress(req.socket?.remoteAddress);

    try {
      // QR auto-pair entry: GET /?token=<pairToken>
      if (pathname === '/' && searchParams.has('token')) {
        const token = searchParams.get('token') || '';
        if (!authEnabled || safeEqual(token, pairToken)) {
          res.writeHead(302, {
            Location: '/',
            'Set-Cookie': issueSessionCookie(),
            'Cache-Control': 'no-store'
          });
          res.end();
          return;
        }
      }

      // Pairing code endpoint
      if (pathname === '/api/auth/pair') {
        const code = (searchParams.get('code') || '').trim();
        if (!authEnabled || safeEqual(code, pairCode) || safeEqual(code, pairToken)) {
          sendJson(res, 200, { ok: true }, { 'Set-Cookie': issueSessionCookie() });
          return;
        }
        const isZh = /^zh/i.test(String(bridge.getSettingsSnapshot()?.settings?.language || ''));
        sendJson(res, 401, {
          ok: false,
          error: isZh ? '配对码不正确，请核对电脑端显示的 6 位数字。' : 'Invalid pair code. Check the 6-digit code on your PC.'
        });
        return;
      }

      // Localhost-only console & control endpoints
      if (pathname === '/console' || pathname.startsWith('/api/local/')) {
        if (!isLocal) {
          sendJson(res, 403, { error: 'Localhost access only' });
          return;
        }
        if (pathname === '/console') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(renderLocalConsoleHtml());
          return;
        }
        if (pathname === '/api/local/info') {
          sendJson(res, 200, buildLocalInfo(boundPort));
          return;
        }
        if (pathname === '/api/local/rotate-pair') {
          rotatePairCredentials();
          sendJson(res, 200, buildLocalInfo(boundPort));
          return;
        }
        if (pathname === '/api/local/toggle-auth') {
          const enabled = searchParams.get('enabled');
          if (enabled === 'true' || enabled === '1') authEnabled = true;
          else if (enabled === 'false' || enabled === '0') authEnabled = false;
          else authEnabled = !authEnabled;
          sendJson(res, 200, buildLocalInfo(boundPort));
          return;
        }
        if (pathname === '/api/local/alerts') {
          const since = Number(searchParams.get('since') || 0);
          sendJson(res, 200, {
            seq: alertSeq,
            alerts: recentAlerts.filter(a => a.seq > since)
          });
          return;
        }
        if (pathname === '/api/local/set-push') {
          pushUrl = (searchParams.get('url') || '').trim();
          try { saveConfig(config.configPath, { pushUrl }); } catch {}
          sendJson(res, 200, buildLocalInfo(boundPort));
          return;
        }
        if (pathname === '/api/local/test-push') {
          const targetUrl = (searchParams.get('url') || pushUrl || '').trim();
          sendPushNotification(targetUrl, {
            title: 'Antigravity Powertools 测试推送',
            body: '推送通道配置成功！任务完成时将自动发送提醒。',
            kind: 'complete'
          }).then(result => {
            sendJson(res, result.ok ? 200 : 400, result);
          }).catch(err => {
            sendJson(res, 500, { ok: false, error: err?.message || '推送测试失败' });
          });
          return;
        }
        if (pathname === '/api/local/qr.svg') {
          const target = searchParams.get('url') || `http://127.0.0.1:${boundPort}`;
          const svg = renderQrSvg(target);
          res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(svg);
          return;
        }
        if (pathname === '/api/local/check-update') {
          const force = searchParams.get('force') === '1';
          checkGithubUpdate({ force }).then(result => {
            sendJson(res, 200, result);
          }).catch(() => {
            sendJson(res, 200, { ok: false, currentVersion: readAppVersion(), hasUpdate: false });
          });
          return;
        }
      }

      if (pathname === '/api/powertools-live.css') {
        const css = bridge.getPowertoolsLiveCss();
        res.writeHead(200, {
          'Content-Type': 'text/css; charset=utf-8',
          'Cache-Control': 'no-cache'
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        res.end(css);
        return;
      }

      if (pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          readonly: true,
          authEnabled,
          language: bridge.getSettingsSnapshot()?.settings?.language || '',
          clients: hub.getClientCount(),
          serverTimeMs: Date.now()
        });
        return;
      }

      // Protect data APIs for LAN clients
      if (pathname.startsWith('/api/')) {
        if (!isAuthorized(req)) {
          sendJson(res, 401, { error: 'PAIRING_REQUIRED' });
          return;
        }

        if (pathname === '/api/bootstrap') {
          const sessionId = searchParams.get('sessionId') || '';
          const range = searchParams.get('range') || '';
          sendJson(res, 200, {
            ...bridge.getBootstrap(sessionId, range),
            isLocal
          });
          return;
        }

        if (pathname === '/api/sessions') {
          const { sessions, projects, pinnedIds } = bridge.getSessionsWithProjects();
          sendJson(res, 200, {
            sessions,
            projects,
            pinnedIds,
            serverTimeMs: Date.now()
          });
          return;
        }

        if (pathname.startsWith('/api/session/')) {
          const id = decodeURIComponent(pathname.slice('/api/session/'.length)).trim();
          const detail = bridge.getSessionDetail(id);
          if (!detail) {
            sendJson(res, 404, { error: 'Session not found' });
            return;
          }
          sendJson(res, 200, { session: detail, serverTimeMs: Date.now() });
          return;
        }

        if (pathname === '/api/overview') {
          const range = searchParams.get('range') || '';
          sendJson(res, 200, bridge.getOverview(range));
          return;
        }

        if (pathname === '/api/quota') {
          sendJson(res, 200, bridge.getQuotaSnapshot());
          return;
        }

        if (pathname === '/api/settings') {
          sendJson(res, 200, bridge.getSettingsSnapshot());
          return;
        }

        if (pathname === '/api/events') {
          const sessionId = searchParams.get('sessionId') || '';
          const range = searchParams.get('range') || '';
          hub.addClient(req, res, { sessionId, range });
          return;
        }

        sendJson(res, 404, { error: 'Unknown API endpoint' });
        return;
      }

      sendStatic(req, res, pathname);
    } catch (err) {
      sendJson(res, 500, {
        error: err?.message || 'Internal Server Error'
      });
    }
  });

  const bound = await listenWithFallback(server, config.host, config.port);
  boundPort = bound.port;

  const close = () => new Promise(resolveClose => {
    hub.close();
    server.close(() => resolveClose());
  });

  return {
    server,
    hub,
    host: bound.host,
    port: bound.port,
    getLocalInfo: () => buildLocalInfo(bound.port),
    close
  };
}
