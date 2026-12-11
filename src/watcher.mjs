import { createHash } from 'node:crypto';
import { existsSync, watch } from 'node:fs';
import { dirname, join } from 'node:path';
import { PROJECT_ROOT } from './config.mjs';
import { sendPushNotification } from './notify.mjs';

function hashPayload(obj) {
  return createHash('sha1').update(JSON.stringify(obj)).digest('hex');
}

function writeSse(res, event, data) {
  if (res.writableEnded || res.destroyed) return false;
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch {
    return false;
  }
}

export function createRealtimeHub(bridge, { pollIntervalMs = 700, getPushUrl = () => '' } = {}) {
  const clients = new Set();
  const completionListeners = new Set();
  const watchers = [];
  const prevSessionStatuses = new Map();
  let initializedStatuses = false;

  let lastSettingsHash = '';
  let lastQuotaHash = '';
  let lastSessionsHash = '';
  let overviewTickCounter = 0;
  let settingsDebounce = null;
  let cssDebounce = null;
  let ptLiveCssDebounce = null;
  let pollTimer = null;
  let pingTimer = null;

  function broadcastSettings(force = false) {
    if (clients.size === 0) return;
    try {
      const snap = bridge.getSettingsSnapshot();
      const sig = hashPayload({
        settings: snap.settings,
        customCss: snap.customCss,
        antigravityTheme: snap.antigravityTheme,
        antigravityThemeSeeds: snap.antigravityThemeSeeds
      });
      if (!force && sig === lastSettingsHash) return;
      lastSettingsHash = sig;
      for (const client of clients) {
        writeSse(client.res, 'settings', {
          settings: snap.settings,
          customCss: snap.customCss,
          customCssEnabled: snap.customCssEnabled,
          antigravityTheme: snap.antigravityTheme,
          antigravityThemeSeeds: snap.antigravityThemeSeeds,
          updatedAtMs: snap.updatedAtMs
        });
      }
    } catch {}
  }

  function broadcastQuota(force = false) {
    if (clients.size === 0) return;
    try {
      const quota = bridge.getQuotaSnapshot();
      const sig = hashPayload(quota.buckets.map(b => [b.id, b.remainingFraction, b.resetTimeMs, b.lastAtMs]));
      if (!force && sig === lastQuotaHash) return;
      lastQuotaHash = sig;
      for (const client of clients) {
        writeSse(client.res, 'quota', quota);
      }
    } catch {}
  }

  function pollOnce() {
    const pushUrl = typeof getPushUrl === 'function' ? getPushUrl() : '';
    if (clients.size === 0 && completionListeners.size === 0 && !pushUrl) return;

    let sessionsChanged = false;
    try {
      const { sessions, projects, pinnedIds } = bridge.getSessionsWithProjects();

      // Server-side completion detection (drives Bark/ntfy push + Windows tray notifications even when UI is closed)
      for (const s of sessions) {
        const prev = prevSessionStatuses.get(s.conversationId);
        const cur = s.status;
        if (initializedStatuses && (prev === 'running' || prev === 'canceling') && (cur === 'complete' || cur === 'error')) {
          const title = cur === 'error' ? 'Antigravity 任务出错' : 'Antigravity 任务已完成';
          const body = [s.projectName, s.title].filter(Boolean).join(' · ');
          const payload = { title, body, kind: cur, conversationId: s.conversationId, timestampMs: Date.now() };
          if (pushUrl) {
            sendPushNotification(pushUrl, payload).catch(() => {});
          }
          for (const listener of completionListeners) {
            try { listener(payload); } catch {}
          }
        }
        prevSessionStatuses.set(s.conversationId, cur);
      }
      initializedStatuses = true;

      if (clients.size === 0) return;

      const sig = hashPayload({
        pinnedIds,
        sessions: sessions.map(s => [
          s.conversationId, s.title, s.status, s.phase, s.phaseDetail,
          s.completedTasks, s.totalTasks, s.updatedAtMs, s.totalTokens, s.projectId
        ])
      });
      if (sig !== lastSessionsHash) {
        lastSessionsHash = sig;
        sessionsChanged = true;
        for (const client of clients) {
          writeSse(client.res, 'sessions', { sessions, projects, pinnedIds, serverTimeMs: Date.now() });
        }
      }
    } catch {}

    // Push per-client active session updates only when changed
    const detailCache = new Map();
    for (const client of clients) {
      const targetId = client.sessionId;
      if (!targetId) continue;
      try {
        let detail = detailCache.get(targetId);
        if (detail === undefined) {
          detail = bridge.getSessionDetail(targetId);
          detailCache.set(targetId, detail);
        }
        if (!detail) continue;
        const sig = hashPayload({
          status: detail.progress?.status,
          phase: detail.progress?.phase,
          phaseDetail: detail.progress?.phaseDetail,
          tasks: detail.progress?.tasks,
          toolCount: detail.telemetry?.toolCount,
          recentActivity: detail.progress?.recentActivity,
          ctx: detail.contextWindow?.usedTokens,
          reqCount: detail.telemetry?.requestCount,
          totTok: detail.telemetry?.totalTokens,
          tps: detail.telemetry?.tps,
          err: detail.errorCount
        });
        if (sig !== client.lastSessionHash) {
          client.lastSessionHash = sig;
          writeSse(client.res, 'session', { session: detail, serverTimeMs: Date.now() });
        }
      } catch {}
    }

    broadcastSettings(false);
    broadcastQuota(false);

    overviewTickCounter += 1;
    if (sessionsChanged || overviewTickCounter >= 5) {
      overviewTickCounter = 0;
      const overviewCache = new Map();
      for (const client of clients) {
        const range = client.range || '';
        try {
          let ov = overviewCache.get(range);
          if (!ov) {
            ov = bridge.getOverview(range);
            overviewCache.set(range, ov);
          }
          const sig = hashPayload({
            rangePreset: ov.rangePreset,
            requests: ov.totals.requests,
            tokens: ov.totals.tokens,
            costUsd: ov.totals.costUsd,
            currency: ov.currency,
            pricingMode: ov.pricingMode
          });
          if (sig !== client.lastOverviewHash) {
            client.lastOverviewHash = sig;
            writeSse(client.res, 'overview', ov);
          }
        } catch {}
      }
    }
  }

  function startWatching() {
    if (existsSync(bridge.resolvedPluginDataDir)) {
      try {
        const w = watch(bridge.resolvedPluginDataDir, { persistent: false }, (_eventType, filename) => {
          const name = String(filename || '');
          if (!name || name === 'settings.json' || name === 'custom.css' || name === 'quota-samples.json' || name === 'themes') {
            clearTimeout(settingsDebounce);
            settingsDebounce = setTimeout(() => {
              broadcastSettings(false);
              broadcastQuota(false);
            }, 180);
          }
        });
        w.on('error', () => {});
        watchers.push(w);
      } catch {}

      const themesDir = join(bridge.resolvedPluginDataDir, 'themes');
      if (existsSync(themesDir)) {
        try {
          const wThemes = watch(themesDir, { persistent: false }, (_eventType, filename) => {
            const name = String(filename || '');
            if (!name || name.endsWith('.css') || name === 'index.json') {
              clearTimeout(settingsDebounce);
              settingsDebounce = setTimeout(() => {
                broadcastSettings(false);
              }, 180);
            }
          });
          wThemes.on('error', () => {});
          watchers.push(wThemes);
        } catch {}
      }
    }

    const appStorageDir = bridge.resolvedAppStoragePath ? dirname(bridge.resolvedAppStoragePath) : '';
    if (appStorageDir && existsSync(appStorageDir)) {
      try {
        const wAgy = watch(appStorageDir, { persistent: false }, (_eventType, filename) => {
          const name = String(filename || '');
          if (!name || name === 'app_storage.json') {
            clearTimeout(settingsDebounce);
            settingsDebounce = setTimeout(() => {
              broadcastSettings(false);
            }, 180);
          }
        });
        wAgy.on('error', () => {});
        watchers.push(wAgy);
      } catch {}
    }

    const agyConfigDir = bridge.resolvedAgyConfigPath ? dirname(bridge.resolvedAgyConfigPath) : '';
    if (agyConfigDir && existsSync(agyConfigDir)) {
      try {
        const wCfg = watch(agyConfigDir, { persistent: false }, (_eventType, filename) => {
          const name = String(filename || '');
          if (!name || name === 'config.json') {
            clearTimeout(settingsDebounce);
            settingsDebounce = setTimeout(() => {
              broadcastSettings(false);
            }, 180);
          }
        });
        wCfg.on('error', () => {});
        watchers.push(wCfg);
      } catch {}
    }

    const ptLibDir = bridge.resolvedPluginDir ? join(bridge.resolvedPluginDir, 'lib') : '';
    if (ptLibDir && existsSync(ptLibDir)) {
      try {
        const wPt = watch(ptLibDir, { persistent: false }, (_eventType, filename) => {
          const name = String(filename || '');
          if (!name || name === 'native-sidebar-monitor.js' || name === 'native-ui.js') {
            clearTimeout(ptLiveCssDebounce);
            ptLiveCssDebounce = setTimeout(() => {
              const v = Date.now();
              for (const client of clients) {
                writeSse(client.res, 'pt-live-css', { v });
              }
            }, 180);
          }
        });
        wPt.on('error', () => {});
        watchers.push(wPt);
      } catch {}
    }

    const publicDir = join(PROJECT_ROOT, 'public');
    if (existsSync(publicDir)) {
      try {
        const wPub = watch(publicDir, { persistent: false }, (_eventType, filename) => {
          const name = String(filename || '');
          if (!name || name.endsWith('.css')) {
            clearTimeout(cssDebounce);
            cssDebounce = setTimeout(() => {
              const v = Date.now();
              for (const client of clients) {
                writeSse(client.res, 'css-reload', { v });
              }
            }, 120);
          }
        });
        wPub.on('error', () => {});
        watchers.push(wPub);
      } catch {}
    }

    pollTimer = setInterval(pollOnce, pollIntervalMs);
    pollTimer.unref?.();

    pingTimer = setInterval(() => {
      for (const client of clients) {
        if (client.res.writableEnded || client.res.destroyed) {
          clients.delete(client);
          continue;
        }
        try {
          client.res.write(': ping\n\n');
        } catch {
          clients.delete(client);
        }
      }
    }, 20000);
    pingTimer.unref?.();
  }

  function addClient(req, res, { sessionId = '', range = '' } = {}) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write(': connected\n\n');

    const client = {
      res,
      sessionId,
      range,
      lastSessionHash: '',
      lastOverviewHash: ''
    };
    clients.add(client);

    req.on('close', () => {
      clients.delete(client);
    });

    return client;
  }

  function close() {
    clearTimeout(settingsDebounce);
    clearTimeout(cssDebounce);
    clearTimeout(ptLiveCssDebounce);
    clearInterval(pollTimer);
    clearInterval(pingTimer);
    for (const w of watchers) {
      try { w.close(); } catch {}
    }
    for (const client of clients) {
      try { client.res.end(); } catch {}
    }
    clients.clear();
  }

  function onTaskCompleted(fn) {
    completionListeners.add(fn);
    return () => completionListeners.delete(fn);
  }

  startWatching();

  return {
    addClient,
    onTaskCompleted,
    getClientCount: () => clients.size,
    close
  };
}
