import { closeSync, existsSync, lstatSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const DB_FILE_NAME_RE = /^[\w-]+\.db$/;
const DB_CACHE_VERSION = 4;
const CUSTOM_CSS_MAX_BYTES = 256 * 1024;
const RUNNING_STATUSES = new Set(['running', 'canceling']);

function safeStatStamp(filePath) {
  try {
    const st = statSync(filePath);
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return '';
  }
}

function safeReadJson(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function localDateKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseBucketMeta(rawId = '') {
  const sepIdx = rawId.indexOf('::');
  const email = sepIdx >= 0 ? rawId.slice(0, sepIdx) : '';
  const bucketId = sepIdx >= 0 ? rawId.slice(sepIdx + 2) : rawId;
  const lower = bucketId.toLowerCase();

  let groupKey = 'other';
  let groupLabel = bucketId || 'Quota';
  if (/argon/.test(lower)) {
    groupKey = 'argon';
    groupLabel = 'Argon';
  } else if (/claude|gpt|\b3p\b/.test(lower)) {
    groupKey = 'claude';
    groupLabel = 'Claude / GPT';
  } else if (/gemini/.test(lower)) {
    groupKey = 'gemini';
    groupLabel = 'Gemini';
  }

  let window = 'other';
  let windowLabel = '';
  if (/weekly|7d|week/.test(lower)) {
    window = 'weekly';
    windowLabel = 'Weekly';
  } else if (/5h|five|short/.test(lower)) {
    window = '5h';
    windowLabel = '5h';
  } else if (/daily|24h|1d/.test(lower)) {
    window = 'daily';
    windowLabel = '24h';
  }

  return { email, bucketId, groupKey, groupLabel, window, windowLabel };
}

function buildHeatmap53Weeks(requests, now = Date.now()) {
  const byDay = new Map();
  for (const r of requests) {
    if (!Number.isFinite(r.timestampMs)) continue;
    const key = localDateKey(r.timestampMs);
    let bucket = byDay.get(key);
    if (!bucket) {
      bucket = { date: key, requests: 0, tokens: 0, costUsd: 0 };
      byDay.set(key, bucket);
    }
    bucket.requests += 1;
    bucket.tokens += (r.inputTokens || 0) + (r.cacheReadTokens || 0) + (r.outputTokens || 0);
    if (Number.isFinite(r.costUsd)) bucket.costUsd += r.costUsd;
  }

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  // Align end of grid to Saturday of the current week (Sunday=0 .. Saturday=6)
  const endDay = new Date(today);
  endDay.setDate(endDay.getDate() + (6 - endDay.getDay()));

  const totalDays = 53 * 7;
  const startDay = new Date(endDay);
  startDay.setDate(startDay.getDate() - (totalDays - 1));

  const cells = [];
  const nonZeroTokens = [];
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startDay);
    d.setDate(startDay.getDate() + i);
    const key = localDateKey(d.getTime());
    const isFuture = d.getTime() > today.getTime();
    const stat = byDay.get(key);
    const tokens = stat?.tokens || 0;
    const reqs = stat?.requests || 0;
    const costUsd = stat?.costUsd || 0;
    if (tokens > 0 && !isFuture) nonZeroTokens.push(tokens);
    cells.push({
      date: key,
      requests: reqs,
      tokens,
      costUsd: Number(costUsd.toFixed(4)),
      isFuture,
      level: 0
    });
  }

  if (nonZeroTokens.length > 0) {
    nonZeroTokens.sort((a, b) => a - b);
    const q = p => nonZeroTokens[Math.min(nonZeroTokens.length - 1, Math.floor((nonZeroTokens.length - 1) * p))];
    const t1 = q(0.25);
    const t2 = q(0.5);
    const t3 = q(0.75);
    for (const cell of cells) {
      if (cell.isFuture || cell.tokens <= 0) {
        cell.level = 0;
      } else if (cell.tokens <= t1) {
        cell.level = 1;
      } else if (cell.tokens <= t2) {
        cell.level = 2;
      } else if (cell.tokens <= t3) {
        cell.level = 3;
      } else {
        cell.level = 4;
      }
    }
  }

  const activeDays = cells.filter(c => !c.isFuture && c.requests > 0).length;
  return {
    weeks: 53,
    startDate: cells[0]?.date || '',
    endDate: localDateKey(today.getTime()),
    activeDays,
    cells
  };
}

export async function createPowertoolsBridge(config) {
  const { pluginDir, appDataDir, pluginDataDir } = config;
  const libDir = join(pluginDir, 'lib');

  const requiredFiles = [
    'session-parser.mjs',
    'progress.mjs',
    'analytics.mjs',
    'database.mjs',
    'dashboard.mjs',
    'pricing.mjs',
    'settings.mjs'
  ];
  for (const file of requiredFiles) {
    const full = join(libDir, file);
    if (!existsSync(full)) {
      throw new Error(`找不到 Agy Powertools 模块: ${full}\n请检查 --plugin-dir 或运行 npm run setup 配置路径。`);
    }
  }

  const loadLib = name => import(pathToFileURL(join(libDir, name)).href);
  const [
    sessionParser,
    progressMod,
    analyticsMod,
    databaseMod,
    dashboardMod,
    pricingMod,
    settingsMod,
    protobufMod,
    customCssThemesMod
  ] = await Promise.all([
    loadLib('session-parser.mjs'),
    loadLib('progress.mjs'),
    loadLib('analytics.mjs'),
    loadLib('database.mjs'),
    loadLib('dashboard.mjs'),
    loadLib('pricing.mjs'),
    loadLib('settings.mjs'),
    existsSync(join(libDir, 'protobuf.mjs')) ? loadLib('protobuf.mjs').catch(() => null) : Promise.resolve(null),
    existsSync(join(libDir, 'custom-css-themes.mjs')) ? loadLib('custom-css-themes.mjs').catch(() => null) : Promise.resolve(null)
  ]);

  const resolvedAppDataDir = appDataDir || sessionParser.getAppDataDir();
  const resolvedPluginDataDir = pluginDataDir || join(resolvedAppDataDir, 'plugin_data', 'agy-powertools');

  // Strictly read-only: only call .get() / .getRates(), NEVER .refresh()
  const pricingStore = pricingMod.createPricingStore(resolvedPluginDataDir);
  const fxStore = pricingMod.createExchangeRateStore(resolvedPluginDataDir);

  // In-memory read-only caches (never flushed to Powertools plugin_data)
  const sessionCache = new Map();
  const dbEventsMemCache = new Map();
  const loadedDiskCacheStamp = new Map();
  let usageSnapshotCache = { at: 0, optsKey: '', value: null };
  let settingsCache = { stamp: '', cssStamp: '', appStorageStamp: '', agyConfigStamp: '', value: null };
  let quotaCache = { stamp: '', value: null };

  const agyUserDataDir = process.env.ANTIGRAVITY_USER_DATA_DIR
    ? process.env.ANTIGRAVITY_USER_DATA_DIR
    : process.platform === 'win32'
      ? join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'Antigravity')
      : process.platform === 'darwin'
        ? join(homedir(), 'Library', 'Application Support', 'Antigravity')
        : join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'Antigravity');
  const appStoragePath = join(agyUserDataDir, 'app_storage.json');
  const agyConfigPath = join(homedir(), '.gemini', 'config', 'config.json');

  function detectThemeFromColor(raw) {
    if (typeof raw !== 'string') return 'auto';
    const str = raw.trim();
    const hexMatch = str.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
    if (hexMatch) {
      let h = hexMatch[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return lum < 0.5 ? 'dark' : 'light';
    }
    const rgbMatch = str.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)/i);
    if (rgbMatch) {
      const lum = (0.299 * Number(rgbMatch[1]) + 0.587 * Number(rgbMatch[2]) + 0.114 * Number(rgbMatch[3])) / 255;
      return lum < 0.5 ? 'dark' : 'light';
    }
    return 'auto';
  }

  function sanitizeCssColor(val) {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed || trimmed.length > 64) return '';
    if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return trimmed;
    if (/^(?:rgb|rgba|hsl|hsla|oklch|oklab)\([0-9a-zA-Z.,%\s/+-]+\)$/i.test(trimmed)) return trimmed;
    return '';
  }

  function sanitizeThemeSeed(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const background = sanitizeCssColor(raw.background);
    const primary = sanitizeCssColor(raw.primary);
    const foregroundOverride = sanitizeCssColor(raw.foregroundOverride);
    const preset = typeof raw.preset === 'string' ? raw.preset.trim().slice(0, 64) : '';
    if (!background && !primary && !foregroundOverride && !preset) return null;
    return { background, primary, foregroundOverride, preset };
  }

  let themeCache = { appStorageStamp: '', agyConfigStamp: '', theme: 'auto', seeds: { light: null, dark: null } };
  function readAntigravityThemeInfo() {
    const appStamp = safeStatStamp(appStoragePath);
    const cfgStamp = safeStatStamp(agyConfigPath);
    if (
      appStamp === themeCache.appStorageStamp &&
      cfgStamp === themeCache.agyConfigStamp &&
      (appStamp || cfgStamp)
    ) {
      return { theme: themeCache.theme, seeds: themeCache.seeds };
    }

    let theme = 'auto';
    let seeds = { light: null, dark: null };

    const cfgData = existsSync(agyConfigPath) ? safeReadJson(agyConfigPath) : null;
    const userSettings = cfgData?.userSettings;
    if (userSettings && typeof userSettings === 'object') {
      const mode = String(userSettings.themeMode || '').toUpperCase();
      if (mode.includes('LIGHT')) theme = 'light';
      else if (mode.includes('DARK')) theme = 'dark';
      else if (mode.includes('INHERIT')) theme = 'auto';

      seeds = {
        light: sanitizeThemeSeed(userSettings.customThemeSeedsLight),
        dark: sanitizeThemeSeed(userSettings.customThemeSeedsDark)
      };
    }

    // Fallback to app_storage.json hubSurfaceBackgroundColor when themeMode is absent
    if (theme === 'auto' && !(userSettings && String(userSettings.themeMode || '').toUpperCase().includes('INHERIT'))) {
      if (existsSync(appStoragePath)) {
        const storageData = safeReadJson(appStoragePath);
        const detected = detectThemeFromColor(storageData?.hubSurfaceBackgroundColor);
        if (detected !== 'auto') theme = detected;
      }
    }

    themeCache = { appStorageStamp: appStamp, agyConfigStamp: cfgStamp, theme, seeds };
    return { theme, seeds };
  }

  function getSettingsSnapshot() {
    const settingsPath = join(resolvedPluginDataDir, 'settings.json');
    const customCssPath = join(resolvedPluginDataDir, 'custom.css');
    const stamp = safeStatStamp(settingsPath);
    const appStorageStamp = safeStatStamp(appStoragePath);
    const agyConfigStamp = safeStatStamp(agyConfigPath);
    const rawSettings = stamp === settingsCache.stamp && settingsCache.value
      ? settingsCache.value.settings
      : settingsMod.normalizeSettings(safeReadJson(settingsPath) || {});

    const cssEnabled = Boolean(rawSettings.customCssEnabled);
    const activeCssTheme = typeof rawSettings.customCssTheme === 'string' && rawSettings.customCssTheme
      ? rawSettings.customCssTheme
      : 'default';
    let cssStamp = '';
    if (cssEnabled) {
      if (customCssThemesMod && typeof customCssThemesMod.themeCssFileStamp === 'function') {
        try {
          cssStamp = customCssThemesMod.themeCssFileStamp(resolvedPluginDataDir, activeCssTheme);
        } catch {
          cssStamp = safeStatStamp(customCssPath);
        }
      } else {
        cssStamp = safeStatStamp(customCssPath);
      }
    }

    if (
      stamp === settingsCache.stamp &&
      cssStamp === settingsCache.cssStamp &&
      appStorageStamp === settingsCache.appStorageStamp &&
      agyConfigStamp === settingsCache.agyConfigStamp &&
      settingsCache.value
    ) {
      return settingsCache.value;
    }

    let customCss = '';
    if (cssEnabled) {
      if (customCssThemesMod && typeof customCssThemesMod.loadThemeCss === 'function') {
        try {
          const loaded = customCssThemesMod.loadThemeCss(resolvedPluginDataDir, activeCssTheme, { materialize: false });
          customCss = typeof loaded?.css === 'string' ? loaded.css : '';
        } catch {
          customCss = '';
        }
      } else if (existsSync(customCssPath)) {
        try {
          const st = statSync(customCssPath);
          if (st.isFile() && st.size <= CUSTOM_CSS_MAX_BYTES) {
            customCss = readFileSync(customCssPath, 'utf8');
          }
        } catch {
          customCss = '';
        }
      }
    }

    const themeInfo = readAntigravityThemeInfo();
    const value = {
      settings: rawSettings,
      customCss,
      customCssEnabled: cssEnabled,
      antigravityTheme: themeInfo.theme,
      antigravityThemeSeeds: themeInfo.seeds,
      updatedAtMs: Date.now()
    };
    settingsCache = { stamp, cssStamp, appStorageStamp, agyConfigStamp, value };
    return value;
  }

  function getQuotaSnapshot(now = Date.now()) {
    const quotaPath = join(resolvedPluginDataDir, 'quota-samples.json');
    const stamp = safeStatStamp(quotaPath);
    let rawList;
    if (stamp === quotaCache.stamp && quotaCache.value) {
      rawList = quotaCache.value;
    } else {
      const parsed = safeReadJson(quotaPath);
      rawList = Array.isArray(parsed) ? parsed : [];
      quotaCache = { stamp, value: rawList };
    }

    // Group by id (e.g. email::gemini-weekly, email::gemini-5h)
    const byId = new Map();
    for (const entry of rawList) {
      if (!entry || typeof entry.id !== 'string' || !Number.isFinite(entry.resetTimeMs)) continue;
      const existing = byId.get(entry.id);
      const entryActive = entry.resetTimeMs > now;
      const existingActive = existing ? existing.resetTimeMs > now : false;
      if (!existing) {
        byId.set(entry.id, entry);
      } else if (entryActive && !existingActive) {
        byId.set(entry.id, entry);
      } else if (entryActive === existingActive && (entry.lastAt || 0) >= (existing.lastAt || 0)) {
        byId.set(entry.id, entry);
      }
    }

    const buckets = [];
    const weeklySamples = [];
    for (const entry of byId.values()) {
      const meta = parseBucketMeta(entry.id);
      const checkpoints = Array.isArray(entry.checkpoints) ? entry.checkpoints : [];
      const lastCp = checkpoints.at(-1) || null;
      const pending = entry.pendingCheckpoint || null;
      const latest = (pending && (!lastCp || (pending.atMs || 0) >= (lastCp.atMs || 0))) ? pending : lastCp;

      const remainingFraction = typeof latest?.fraction === 'number' && Number.isFinite(latest.fraction)
        ? Math.max(0, Math.min(1, latest.fraction))
        : null;
      const isExpired = entry.resetTimeMs <= now;
      const remainingMs = Math.max(0, entry.resetTimeMs - now);

      buckets.push({
        id: entry.id,
        email: meta.email,
        bucketId: meta.bucketId,
        groupKey: meta.groupKey,
        groupLabel: meta.groupLabel,
        window: meta.window,
        windowLabel: meta.windowLabel,
        remainingFraction,
        remainingPercent: remainingFraction != null ? Number((remainingFraction * 100).toFixed(1)) : null,
        resetTimeMs: entry.resetTimeMs,
        remainingMs,
        expired: isExpired,
        lastAtMs: latest?.atMs || entry.lastAt || null,
        observedCost: Number.isFinite(latest?.observedCost) ? latest.observedCost : null,
        observedTokens: Number.isFinite(latest?.observedTokens) ? latest.observedTokens : null,
        observedRequests: Number.isFinite(latest?.observedRequests) ? latest.observedRequests : null,
        pricingMode: latest?.pricingMode || null
      });

      if (meta.window === 'weekly' && entry.resetTimeMs > now) {
        weeklySamples.push({
          bucketId: meta.bucketId,
          resetTimeMs: entry.resetTimeMs
        });
      }
    }

    const windowOrder = { weekly: 0, '5h': 1, daily: 2, other: 3 };
    const groupOrder = { gemini: 0, claude: 1, argon: 2, other: 3 };
    buckets.sort((a, b) =>
      (groupOrder[a.groupKey] ?? 9) - (groupOrder[b.groupKey] ?? 9) ||
      (windowOrder[a.window] ?? 9) - (windowOrder[b.window] ?? 9) ||
      a.bucketId.localeCompare(b.bucketId)
    );

    // Group into Antigravity-style model family cards (Weekly + 5-hour side-by-side)
    const familyTitle = key => {
      if (key === 'gemini') return 'Gemini Models';
      if (key === 'claude') return 'Claude and GPT models';
      if (key === 'argon') return 'Argon Models';
      return 'Other Models';
    };
    const groupMap = new Map();
    for (const b of buckets) {
      if (!groupMap.has(b.groupKey)) {
        groupMap.set(b.groupKey, {
          key: b.groupKey,
          title: familyTitle(b.groupKey),
          weekly: null,
          short: null,
          buckets: []
        });
      }
      const g = groupMap.get(b.groupKey);
      g.buckets.push(b);
      if (b.window === 'weekly' && !g.weekly) g.weekly = b;
      else if ((b.window === '5h' || b.window === 'daily') && !g.short) g.short = b;
    }
    // Ensure both core Antigravity quota families (Gemini & Claude/GPT) appear when quota tracking is active
    // (quota-samples.json only persists buckets once consumption occurs; untouched families remain at 100%)
    if (groupMap.size > 0) {
      for (const coreKey of ['gemini', 'claude']) {
        if (!groupMap.has(coreKey)) {
          groupMap.set(coreKey, {
            key: coreKey,
            title: familyTitle(coreKey),
            weekly: {
              id: `${coreKey}-weekly`,
              bucketId: `${coreKey}-weekly`,
              groupKey: coreKey,
              groupLabel: coreKey === 'gemini' ? 'Gemini' : 'Claude / GPT',
              window: 'weekly',
              windowLabel: 'Weekly',
              remainingFraction: 1,
              remainingPercent: 100,
              resetTimeMs: null,
              remainingMs: 0,
              expired: false,
              inferredFull: true
            },
            short: {
              id: `${coreKey}-5h`,
              bucketId: `${coreKey}-5h`,
              groupKey: coreKey,
              groupLabel: coreKey === 'gemini' ? 'Gemini' : 'Claude / GPT',
              window: '5h',
              windowLabel: '5h',
              remainingFraction: 1,
              remainingPercent: 100,
              resetTimeMs: null,
              remainingMs: 0,
              expired: false,
              inferredFull: true
            },
            buckets: []
          });
        }
      }
    }
    const groups = [...groupMap.values()].sort((a, b) => (groupOrder[a.key] ?? 9) - (groupOrder[b.key] ?? 9));

    return {
      buckets,
      groups,
      weeklySamples,
      updatedAtMs: now
    };
  }

  function parseWorkspaceUri(rawUris = '') {
    if (!rawUris) return { name: '', path: '' };
    let uri = '';
    try {
      const arr = JSON.parse(rawUris);
      if (Array.isArray(arr) && arr[0]) uri = String(arr[0]);
    } catch {
      uri = String(rawUris);
    }
    if (!uri) return { name: '', path: '' };
    let decoded = uri.replace(/^file:\/\//i, '');
    try { decoded = decodeURIComponent(decoded); } catch {}
    if (/^\/[a-zA-Z]:/.test(decoded)) decoded = decoded.slice(1);
    decoded = decoded.replace(/\/+$/, '');
    const name = basename(decoded) || decoded;
    return { name, path: decoded };
  }

  function decodeSubagentMeta(rawSummary) {
    if (!protobufMod || !rawSummary) return { role: '', rootConversationId: '' };
    try {
      const top = protobufMod.fields(rawSummary);
      const metaBytes = protobufMod.first(top, 17);
      if (!metaBytes) return { role: '', rootConversationId: '' };
      const meta = protobufMod.fields(metaBytes);
      const rootConversationId = protobufMod.string(meta, 6).trim();
      const subBytes = protobufMod.first(meta, 8);
      let role = '';
      if (subBytes) {
        const sub = protobufMod.fields(subBytes);
        role = protobufMod.string(sub, 2).trim() || protobufMod.string(sub, 1).trim();
      }
      return { role, rootConversationId };
    } catch {
      return { role: '', rootConversationId: '' };
    }
  }

  function readAntigravitySidebarRows() {
    const dbPath = join(resolvedAppDataDir, 'conversation_summaries.db');
    if (!existsSync(dbPath)) return null;
    let db = null;
    try {
      db = new DatabaseSync(dbPath, { readOnly: true });
      const rows = db.prepare(`
        SELECT conversation_id, title, workspace_uris, project_id, status,
               parent_conversation_id, nesting_depth, last_modified_time, not_fully_idle,
               last_user_input_step_index
        FROM conversation_summaries
        WHERE (parent_conversation_id IS NULL OR parent_conversation_id = '')
          AND COALESCE(nesting_depth, 0) = 0
        ORDER BY last_modified_time DESC
        LIMIT 40
      `).all();

      const activeChildren = db.prepare(`
        SELECT conversation_id, title, agent_name, status, parent_conversation_id,
               not_fully_idle, raw_summary, last_modified_time
        FROM conversation_summaries
        WHERE parent_conversation_id IS NOT NULL
          AND parent_conversation_id != ''
          AND COALESCE(killed, 0) = 0
          AND (
            status IN ('CASCADE_RUN_STATUS_RUNNING', 'CASCADE_RUN_STATUS_CANCELING')
            OR UPPER(status) LIKE '%WAIT%'
            OR COALESCE(not_fully_idle, 0) != 0
          )
        ORDER BY last_modified_time DESC
        LIMIT 60
      `).all();

      if (activeChildren.length > 0) {
        const byRoot = new Map();
        for (const child of activeChildren) {
          const decoded = decodeSubagentMeta(child.raw_summary);
          const rootId = decoded.rootConversationId || child.parent_conversation_id;
          if (!rootId) continue;
          const title = (decoded.role || child.title || child.agent_name || '').trim();
          const st = child.status === 'CASCADE_RUN_STATUS_CANCELING' ? 'stopping' : 'running';
          let list = byRoot.get(rootId);
          if (!list) {
            list = [];
            byRoot.set(rootId, list);
          }
          list.push({
            conversationId: child.conversation_id,
            title,
            status: st
          });
        }
        for (const row of rows) {
          const subs = byRoot.get(row.conversation_id);
          if (subs && subs.length > 0) {
            row._activeSubagents = subs;
          }
        }
      }
      return rows;
    } catch {
      return null;
    } finally {
      try { db?.close(); } catch {}
    }
  }

  function safeWalStamp(walPath) {
    if (typeof databaseMod.walFileStamp === 'function') {
      return databaseMod.walFileStamp(walPath);
    }
    return safeStatStamp(walPath);
  }

  function sessionFilesStamp(conversationId) {
    const brainDir = join(resolvedAppDataDir, 'brain', conversationId);
    const transcript = join(brainDir, '.system_generated', 'logs', 'transcript.jsonl');
    const taskMd = join(brainDir, 'task.md');
    const dbPath = join(resolvedAppDataDir, 'conversations', `${conversationId}.db`);
    const walStamp = safeWalStamp(`${dbPath}-wal`);
    return [
      safeStatStamp(transcript),
      safeStatStamp(taskMd),
      safeStatStamp(dbPath),
      walStamp === null ? `err:${Date.now()}` : walStamp
    ].join('|');
  }

  function detectWaitingFromTranscriptTail(conversationId) {
    try {
      const logPath = join(resolvedAppDataDir, 'brain', conversationId, '.system_generated', 'logs', 'transcript.jsonl');
      if (!existsSync(logPath)) return null;
      const st = statSync(logPath);
      if (!st.size) return null;
      const readLen = Math.min(st.size, 12288);
      const buf = Buffer.allocUnsafe(readLen);
      const fd = openSync(logPath, 'r');
      try {
        readSync(fd, buf, 0, readLen, st.size - readLen);
      } finally {
        closeSync(fd);
      }
      const lines = buf.toString('utf8').split(/\r?\n/).filter(l => l.trim().startsWith('{'));
      if (!lines.length) return null;
      const last = JSON.parse(lines[lines.length - 1]);
      const stStr = String(last?.status || '').toUpperCase();
      if (stStr.includes('WAIT') || stStr.includes('APPROV') || stStr === 'PENDING') {
        return { waiting: true, toolName: last?.name || last?.type || 'approval' };
      }
      if (last?.type === 'PLANNER_RESPONSE' && Array.isArray(last?.tool_calls)) {
        const ask = last.tool_calls.find(tc => tc?.name === 'ask_question');
        if (ask) {
          return { waiting: true, toolName: 'ask_question' };
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  function buildSyntheticExecution(conversationId, agyRow) {
    if (!agyRow) return null;
    const rawStatus = String(agyRow.status || '');
    const isWaitingStatus = rawStatus.toUpperCase().includes('WAIT');
    const isRunning = rawStatus === 'CASCADE_RUN_STATUS_RUNNING' || isWaitingStatus;
    const notFullyIdle = Boolean(agyRow.not_fully_idle);
    const activeSubagents = Array.isArray(agyRow._activeSubagents) ? agyRow._activeSubagents : [];
    if (!isRunning && !notFullyIdle && activeSubagents.length === 0) return null;
    const turnStart = Number.isInteger(agyRow.last_user_input_step_index) && agyRow.last_user_input_step_index >= 0
      ? agyRow.last_user_input_step_index
      : 0;
    const tailWait = (isRunning || notFullyIdle) ? detectWaitingFromTranscriptTail(conversationId) : null;
    const waiting = isWaitingStatus || Boolean(tailWait?.waiting);
    return {
      conversationId,
      status: isRunning ? 2 : 1,
      turnStartStepIndex: turnStart,
      userTurnStartStepIndex: turnStart,
      notFullyIdle,
      ...(activeSubagents.length ? { activeSubagents } : {}),
      live: waiting ? { waiting: true, toolName: tailWait?.toolName || 'approval' } : null
    };
  }

  function parseSessionCached(conversationId, agyRow = null) {
    const exec = buildSyntheticExecution(conversationId, agyRow);
    const isLiveRunning = Boolean(exec && (exec.status === 2 || exec.notFullyIdle || exec.activeSubagents?.length));
    const activeSubKey = (exec?.activeSubagents || [])
      .map(s => `${s.conversationId || ''}:${s.title || ''}:${s.status || ''}`)
      .join(',');
    const execKey = exec
      ? `${exec.status}:${exec.turnStartStepIndex}:${exec.notFullyIdle ? 1 : 0}:${exec.live?.waiting ? 1 : 0}:${activeSubKey}`
      : 'idle';
    const stamp = `${sessionFilesStamp(conversationId)}|${execKey}`;
    const cached = sessionCache.get(conversationId);
    const now = Date.now();
    // On Windows, NTFS stat mtime/size for open WAL/transcript files can lag behind live writes.
    // Re-parse running sessions at most every 800ms so phase text, tool timeline, and task steps stay fresh.
    if (cached && cached.stamp === stamp && (!isLiveRunning || (now - (cached.parsedAtMs || 0)) < 800)) {
      if (RUNNING_STATUSES.has(cached.data?.progress?.status)) {
        const latestTurn = cached.data.turns?.at(-1);
        if (latestTurn?.startedAtMs) {
          cached.data.progress.elapsedMs = Math.max(0, now - latestTurn.startedAtMs);
        }
        if (Number.isFinite(cached.phaseAnchorMs)) {
          cached.data.progress.phaseElapsedMs = Math.max(0, now - cached.phaseAnchorMs);
        }
      }
      return cached.data;
    }

    const data = sessionParser.parseSessionData(conversationId, {
      includeSessions: false,
      strict: true,
      execution: exec,
      appDataDir: resolvedAppDataDir
    });

    // If Antigravity reports active running state and parser sees idle/thinking with no active tool,
    // reflect waiting-model / connecting state accurately for the 3D particle orb.
    if (exec && data?.progress) {
      if (exec.status === 2 && !RUNNING_STATUSES.has(data.progress.status)) {
        data.progress.status = 'running';
      }
      if (data.progress.status === 'running') {
        const hasRunningTool = (data.progress.recentActivity || []).some(a => a.status === 'running');
        if (!hasRunningTool && (!data.progress.phase || (data.progress.phase === 'thinking' && !data.progress.phaseDetail))) {
          const modMs = agyRow?.last_modified_time
            ? Date.parse(String(agyRow.last_modified_time).replace(' ', 'T'))
            : NaN;
          const sinceMs = Number.isFinite(modMs) ? modMs : now;
          const silentFor = Math.max(0, now - sinceMs);
          if (silentFor >= 2000) {
            data.progress.phase = 'thinking';
            data.progress.phaseDetail = 'waiting-model';
            if (!Number.isFinite(data.progress.phaseElapsedMs)) {
              data.progress.phaseElapsedMs = silentFor;
            }
          }
        }
      }
    }

    const phaseAnchorMs = Number.isFinite(data?.progress?.phaseStartedAtMs)
      ? data.progress.phaseStartedAtMs
      : (Number.isFinite(data?.progress?.phaseElapsedMs)
          ? now - data.progress.phaseElapsedMs
          : now);

    sessionCache.set(conversationId, { stamp, data, phaseAnchorMs, parsedAtMs: now });
    if (sessionCache.size > 40) {
      sessionCache.delete(sessionCache.keys().next().value);
    }
    return data;
  }

  const projectsConfigDir = join(dirname(resolvedAppDataDir), 'config', 'projects');
  let projectMetaCache = { stamp: '', byId: new Map(), byPath: new Map() };

  function readAntigravityProjectMeta() {
    if (!existsSync(projectsConfigDir)) return projectMetaCache;
    try {
      const files = readdirSync(projectsConfigDir).filter(f => f.endsWith('.json'));
      const stamp = files.map(f => `${f}:${safeStatStamp(join(projectsConfigDir, f))}`).join('|');
      if (stamp === projectMetaCache.stamp) return projectMetaCache;

      const byId = new Map();
      const byPath = new Map();
      for (const f of files) {
        const j = safeReadJson(join(projectsConfigDir, f));
        if (!j || !j.id || !j.name) continue;
        const id = String(j.id).trim();
        const name = String(j.name).trim();
        byId.set(id, name);

        const resources = j.projectResources?.resources || [];
        for (const r of resources) {
          const uri = r?.gitFolder?.folderUri || r?.localFolder?.folderUri || r?.folderUri || '';
          if (!uri) continue;
          const ws = parseWorkspaceUri(uri);
          if (ws.path) {
            const norm = ws.path.toLowerCase();
            // Prefer primary human-named project over lowercase automation slugs if multiple share a folder
            const existing = byPath.get(norm);
            const isSlug = /^[a-z0-9_-]+$/.test(name) && name.includes('-');
            if (!existing || (!isSlug && /^[a-z0-9_-]+$/.test(existing) && existing.includes('-'))) {
              byPath.set(norm, name);
            }
          }
        }
      }
      projectMetaCache = { stamp, byId, byPath };
    } catch {}
    return projectMetaCache;
  }

  let pinnedCache = { stamp: '', ids: [] };
  function readAntigravityPinnedIds() {
    if (!existsSync(appStoragePath)) return [];
    const stamp = safeStatStamp(appStoragePath);
    if (stamp && stamp === pinnedCache.stamp) return pinnedCache.ids;
    try {
      const data = safeReadJson(appStoragePath);
      const raw = data?.pinned_conversations_order;
      let ids = [];
      if (typeof raw === 'string' && raw.trim()) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) ids = parsed.map(x => String(x || '').trim()).filter(Boolean);
      } else if (Array.isArray(raw)) {
        ids = raw.map(x => String(x || '').trim()).filter(Boolean);
      }
      pinnedCache = { stamp, ids };
      return ids;
    } catch {
      return pinnedCache.ids;
    }
  }

  function getSessionsWithProjects() {
    const projectMeta = readAntigravityProjectMeta();
    const pinnedIds = readAntigravityPinnedIds();
    const pinnedSet = new Set(pinnedIds);
    const agyRows = readAntigravitySidebarRows();
    let baseList = [];

    if (Array.isArray(agyRows) && agyRows.length > 0) {
      baseList = agyRows.map(row => {
        const ws = parseWorkspaceUri(row.workspace_uris);
        const modMs = Date.parse(String(row.last_modified_time || '').replace(' ', 'T')) || 0;
        const agyRunning = row.status === 'CASCADE_RUN_STATUS_RUNNING'
          || Boolean(row.not_fully_idle)
          || (Array.isArray(row._activeSubagents) && row._activeSubagents.length > 0);
        const customName = row.project_id ? projectMeta.byId.get(row.project_id) : '';
        const pathAlias = ws.path ? projectMeta.byPath.get(ws.path.toLowerCase()) : '';
        const resolvedName = customName || pathAlias || ws.name || '';
        const isOutside = !resolvedName || row.project_id === 'outside-of-project';
        return {
          conversationId: row.conversation_id,
          title: (row.title || '').trim(),
          updatedAtMs: modMs,
          updatedAtIso: modMs ? new Date(modMs).toISOString() : null,
          projectId: isOutside ? 'outside-of-project' : (row.project_id || ws.path || resolvedName),
          projectName: isOutside ? '' : resolvedName,
          projectPath: isOutside ? '' : ws.path,
          isOutside,
          agyRunning,
          _agyRow: row
        };
      });
    } else {
      const recent = sessionParser.listRecentConversations({ appDataDir: resolvedAppDataDir });
      baseList = recent.map(item => ({
        conversationId: item.conversationId,
        title: item.title,
        updatedAtMs: item.updatedAtMs,
        updatedAtIso: item.updatedAtIso,
        projectId: 'outside-of-project',
        projectName: '',
        projectPath: '',
        isOutside: true,
        agyRunning: false
      }));
    }

    const enriched = baseList.map((item, idx) => {
      // Parse recent or running sessions in full; keep older cold sessions lightweight
      const shouldParse = item.agyRunning || idx < 16;
      if (!shouldParse) {
        return {
          ...item,
          title: item.title || item.conversationId.slice(0, 8),
          status: 'complete',
          isRunning: false,
          phase: '',
          phaseDetail: '',
          completedTasks: 0,
          totalTasks: 0,
          toolCount: 0,
          elapsedMs: null,
          modelName: '',
          workspaceName: item.projectName,
          turnCount: 0,
          totalTokens: 0
        };
      }
      try {
        const parsed = parseSessionCached(item.conversationId, item._agyRow || null);
        const progress = parsed.progress || {};
        const hasAgyStatus = Boolean(item._agyRow);
        let status = progress.status || 'complete';
        if (hasAgyStatus) {
          if (item.agyRunning && !RUNNING_STATUSES.has(status)) {
            status = 'running';
          } else if (!item.agyRunning && RUNNING_STATUSES.has(status)) {
            status = 'complete';
          }
        }
        const isRunning = hasAgyStatus ? Boolean(item.agyRunning) : RUNNING_STATUSES.has(status);
        const wsName = item.projectName || parsed.workspace?.name || '';
        const wsPath = item.projectPath || parsed.workspace?.path || '';
        const isOutside = !wsName;
        return {
          conversationId: item.conversationId,
          title: item.title || parsed.turns?.[0]?.promptTitle || item.conversationId.slice(0, 8),
          updatedAtMs: item.updatedAtMs,
          updatedAtIso: item.updatedAtIso,
          projectId: isOutside ? 'outside-of-project' : (item.projectId !== 'outside-of-project' ? item.projectId : (wsPath || wsName)),
          projectName: wsName,
          projectPath: wsPath,
          isOutside,
          status,
          isRunning,
          phase: progress.phase || '',
          phaseDetail: progress.phaseDetail || '',
          activeSubagentCount: progress.activeSubagentCount || 0,
          completedTasks: progress.completed || 0,
          totalTasks: progress.total || 0,
          toolCount: parsed.telemetry?.toolCount || 0,
          elapsedMs: progress.elapsedMs ?? null,
          modelName: parsed.modelName || '',
          workspaceName: wsName,
          turnCount: parsed.telemetry?.turnCount || 0,
          totalTokens: parsed.telemetry?.totalTokens || 0
        };
      } catch {
        return {
          ...item,
          title: item.title || item.conversationId.slice(0, 8),
          status: item.agyRunning ? 'running' : 'unknown',
          isRunning: item.agyRunning,
          phase: '',
          phaseDetail: '',
          completedTasks: 0,
          totalTasks: 0,
          toolCount: 0,
          elapsedMs: null,
          modelName: '',
          workspaceName: item.projectName,
          turnCount: 0,
          totalTokens: 0
        };
      }
    });

    // Build Antigravity-ordered project tree
    const projectMap = new Map();
    for (const s of enriched) {
      const key = s.isOutside ? 'outside-of-project' : s.projectId;
      let group = projectMap.get(key);
      if (!group) {
        group = {
          id: key,
          name: s.isOutside ? '' : s.projectName,
          path: s.projectPath || '',
          isOutside: s.isOutside,
          lastActiveMs: s.updatedAtMs || 0,
          hasRunning: false,
          chats: []
        };
        projectMap.set(key, group);
      }
      if (s.isRunning) group.hasRunning = true;
      if ((s.updatedAtMs || 0) > group.lastActiveMs) group.lastActiveMs = s.updatedAtMs || 0;
      group.chats.push(s);
    }

    const projects = [...projectMap.values()].sort((a, b) => {
      if (a.isOutside !== b.isOutside) return a.isOutside ? 1 : -1;
      return b.lastActiveMs - a.lastActiveMs;
    });

    const sessions = [...enriched]
      .map(s => ({ ...s, isPinned: pinnedSet.has(s.conversationId) }))
      .sort((a, b) => {
        if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
        return (b.updatedAtMs || 0) - (a.updatedAtMs || 0);
      });

    return { sessions, projects, pinnedIds };
  }

  function getSessions() {
    return getSessionsWithProjects().sessions;
  }

  function getProjects() {
    return getSessionsWithProjects().projects;
  }

  function getSessionDetail(requestedId) {
    const agyRows = readAntigravitySidebarRows() || [];
    const { sessions } = getSessionsWithProjects();
    const targetId = requestedId && sessions.some(s => s.conversationId === requestedId)
      ? requestedId
      : (requestedId || sessions[0]?.conversationId || '');

    if (!targetId) {
      return null;
    }

    const matchedRow = agyRows.find(r => r.conversation_id === targetId) || null;
    let parsed;
    try {
      parsed = parseSessionCached(targetId, matchedRow);
    } catch {
      return null;
    }

    const { settings } = getSettingsSnapshot();
    const pricing = pricingStore.get();
    const rates = pricing.rates || [];
    const pricingMode = settings.pricingMode || 'standard';

    let sessionCostUsd = 0;
    let pricedRequests = 0;
    for (const r of parsed.requests || []) {
      const c = pricingMod.estimateCost(r, rates, { pricingMode });
      if (Number.isFinite(c)) {
        sessionCostUsd += c;
        pricedRequests += 1;
      }
    }

    const listMeta = sessions.find(s => s.conversationId === targetId);
    const latestTurn = parsed.turns?.at(-1) || null;
    const recentTurns = (parsed.turns || []).slice(-6).reverse().map(t => ({
      turnNumber: t.turnNumber,
      promptTitle: t.promptTitle,
      status: t.status,
      startedAtIso: t.startedAtIso,
      durationMs: t.durationMs,
      toolCount: t.toolCalls?.length || 0,
      inputTokens: t.inputTokens || 0,
      cacheReadTokens: t.cacheReadTokens || 0,
      outputTokens: t.outputTokens || 0
    }));

    return {
      conversationId: parsed.conversationId,
      title: listMeta?.title || latestTurn?.promptTitle || parsed.conversationId,
      updatedAtMs: listMeta?.updatedAtMs || null,
      modelName: parsed.modelName,
      workspace: parsed.workspace,
      contextWindow: parsed.contextWindow,
      telemetry: {
        ...parsed.telemetry,
        costUsd: pricedRequests > 0 ? sessionCostUsd : null,
        pricedRequests
      },
      progress: parsed.progress,
      recentTurns,
      errorCount: parsed.telemetry?.errorCount || 0,
      recentErrors: (parsed.errors || []).slice(-3)
    };
  }

  // Strictly read-only equivalent of analytics.usageDashboard()
  function readOnlyUsageDashboard({ maxAgeMs = 15000, settings = null } = {}) {
    const now = Date.now();
    const s = settings || getSettingsSnapshot().settings || {};
    const usageOpts = {
      includeCliUsage: s.includeCliUsage !== false,
      includeSafetyMonitor: Boolean(s.includeSafetyMonitor),
      includeT3Acp: Boolean(s.includeT3Acp),
      includeOrcaAcp: Boolean(s.includeOrcaAcp),
      includeExternalAcp: Boolean(s.includeExternalAcp),
      extraAcpDirs: Array.isArray(s.extraAcpDirs) ? s.extraAcpDirs : [],
      disabledAcpSourceIds: Array.isArray(s.disabledAcpSourceIds) ? s.disabledAcpSourceIds : []
    };
    const optsKey = JSON.stringify(usageOpts);
    if (usageSnapshotCache.value && usageSnapshotCache.optsKey === optsKey && (now - usageSnapshotCache.at) < maxAgeMs) {
      return usageSnapshotCache.value;
    }

    const dataDirs = analyticsMod.resolveUsageDataDirs(resolvedAppDataDir, usageOpts);
    const unique = new Map();
    const parsedConversations = new Set();
    const archivedEvents = [];

    for (const dataDir of dataDirs) {
      const convDir = join(dataDir, 'conversations');
      const diskCachePath = join(dataDir, 'plugin_data', 'agy-powertools', 'db-events-cache.json');
      const diskStamp = safeStatStamp(diskCachePath);
      if (diskStamp && loadedDiskCacheStamp.get(dataDir) !== diskStamp) {
        loadedDiskCacheStamp.set(dataDir, diskStamp);
        const parsedDisk = safeReadJson(diskCachePath);
        if (parsedDisk?.version === DB_CACHE_VERSION && parsedDisk.files && typeof parsedDisk.files === 'object') {
          for (const [name, entry] of Object.entries(parsedDisk.files)) {
            if (!DB_FILE_NAME_RE.test(name)) continue;
            if (typeof entry?.stamp !== 'string' || !Array.isArray(entry?.events)) continue;
            dbEventsMemCache.set(join(convDir, name), { stamp: entry.stamp, events: entry.events });
          }
        }
      }

      let entries = [];
      try { entries = readdirSync(convDir); } catch {}
      const files = entries.filter(name => DB_FILE_NAME_RE.test(name));

      for (const file of files) {
        const dbPath = join(convDir, file);
        const id = file.slice(0, -3);
        const mainStamp = safeStatStamp(dbPath);
        const walStamp = safeWalStamp(`${dbPath}-wal`);
        const stamp = walStamp === null ? null : `${mainStamp}|${walStamp}`;

        let cached = dbEventsMemCache.get(dbPath);
        let events = cached?.events;
        if (stamp === null || !cached || cached.stamp !== stamp) {
          const db = databaseMod.readDatabase(dataDir, id, { force: true, walStamp });
          if (db) {
            events = analyticsMod.requestEvents(db, id);
            if (stamp !== null) {
              cached = { stamp, events };
              dbEventsMemCache.set(dbPath, cached);
            }
          } else if (!events) {
            continue;
          }
        }
        parsedConversations.add(id);
        for (const ev of events) {
          if (!unique.has(ev.id)) unique.set(ev.id, ev);
        }
      }

      // Read-only load of archived usage history
      const archivePath = join(dataDir, 'plugin_data', 'agy-powertools', 'usage-history-cache.json');
      const archiveRecords = safeReadJson(archivePath);
      if (Array.isArray(archiveRecords)) {
        for (const r of archiveRecords) {
          if (r && typeof r.id === 'string' && typeof r.conversationId === 'string') {
            archivedEvents.push(r);
          }
        }
      }
    }

    // Read-only load of external ACP (T3 / Orca / External ACP) archived usage history
    if (usageOpts.includeT3Acp || usageOpts.includeOrcaAcp || usageOpts.includeExternalAcp) {
      const externalRoot = join(resolvedPluginDataDir, 'external');
      let extEntries = [];
      try { extEntries = readdirSync(externalRoot, { withFileTypes: true }); } catch {}
      for (const entry of extEntries) {
        if (!entry.isDirectory()) continue;
        const extArchivePath = join(externalRoot, entry.name, 'usage-history-cache.json');
        const extRecords = safeReadJson(extArchivePath);
        if (!Array.isArray(extRecords)) continue;
        for (const r of extRecords) {
          if (!r || typeof r.id !== 'string' || typeof r.conversationId !== 'string') continue;
          const src = r.source || 't3';
          if (
            (src === 't3' && (usageOpts.includeT3Acp || usageOpts.includeExternalAcp)) ||
            (src === 'orca' && (usageOpts.includeOrcaAcp || usageOpts.includeExternalAcp)) ||
            (src === 'acp' && usageOpts.includeExternalAcp)
          ) {
            archivedEvents.push(r);
          }
        }
      }
    }

    for (const ev of archivedEvents) {
      if (!parsedConversations.has(ev.conversationId) && !unique.has(ev.id)) {
        unique.set(ev.id, ev);
      }
    }

    const requests = [...unique.values()].sort((a, b) => (b.timestampMs || 0) - (a.timestampMs || 0));
    const value = { requests, updatedAtMs: now };
    usageSnapshotCache = { at: now, optsKey, value };
    return value;
  }

  function getOverview(requestedRange = '') {
    const now = Date.now();
    const { settings } = getSettingsSnapshot();
    const pricing = pricingStore.get();
    const rates = pricing.rates || [];
    const pricingMode = settings.pricingMode || 'standard';
    const fxRates = fxStore.getRates();

    const rangePreset = settingsMod.OVERVIEW_RANGE_OPTIONS.includes(requestedRange)
      ? requestedRange
      : (settings.overviewRange || 'weeklyQuota');

    const rawUsage = readOnlyUsageDashboard({ settings });
    const pricedRequests = rawUsage.requests.map(r => {
      const costUsd = pricingMod.estimateCost(r, rates, { pricingMode });
      return costUsd != null ? { ...r, costUsd } : r;
    });

    const quota = getQuotaSnapshot(now);
    const oldestTimestamp = pricedRequests.reduce(
      (min, r) => (Number.isFinite(r.timestampMs) && r.timestampMs < min ? r.timestampMs : min),
      Infinity
    );

    const rangeObj = dashboardMod.dateRange(rangePreset, now, {
      quotaSamples: quota.weeklySamples,
      oldestTimestamp: Number.isFinite(oldestTimestamp) ? oldestTimestamp : 0
    });

    const summary = dashboardMod.summarizeRequests(pricedRequests, rangeObj);
    const projectMeta = readAntigravityProjectMeta();
    const rawProjects = dashboardMod.summarizeProjects(summary.requests);
    const projects = rawProjects.map(p => {
      const alias = p.path ? projectMeta.byPath.get(String(p.path).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()) : '';
      return alias ? { ...p, displayName: alias } : p;
    });
    const modelDist = dashboardMod.distributionModels(summary.models, 6);
    const projectDist = dashboardMod.distributionProjects(projects, { limit: 6, metric: 'tokens' });
    const cacheSavingsUsd = pricingMod.estimateCacheSavingsUsd(summary.requests, rates, { pricingMode });
    const heatmap = buildHeatmap53Weeks(pricedRequests, now);

    // Background / running tasks across all conversations
    const { sessions } = getSessionsWithProjects();
    const backgroundTasks = sessions
      .filter(s => s.isRunning || s.status === 'running' || s.status === 'canceling')
      .map(s => ({
        conversationId: s.conversationId,
        title: s.title,
        projectName: s.projectName || '',
        status: s.status,
        phase: s.phase || '',
        phaseDetail: s.phaseDetail || '',
        toolCount: s.toolCount || 0,
        completedTasks: s.completedTasks || 0,
        totalTasks: s.totalTasks || 0,
        elapsedMs: s.elapsedMs ?? null,
        updatedAtMs: s.updatedAtMs || null
      }));

    return {
      rangePreset,
      range: {
        start: rangeObj.start,
        end: rangeObj.end,
        resetTimeMs: rangeObj.resetTimeMs ?? null,
        status: rangeObj.status ?? null,
        source: rangeObj.source ?? null
      },
      pricingMode,
      currency: settings.currency || 'USD',
      fxRates,
      backgroundTasks,
      totals: {
        requests: summary.requests.length,
        success: summary.success,
        errors: summary.errors,
        recorded: summary.recorded,
        retryErrorCount: summary.retryErrorCount,
        tokens: summary.tokens,
        inputTokens: summary.inputTokens,
        cacheReadTokens: summary.cacheReadTokens,
        outputTokens: summary.outputTokens,
        thinkingTokens: summary.thinkingTokens,
        cacheHitPercent: summary.cacheHitPercent,
        costUsd: summary.cost,
        cacheSavingsUsd,
        avgTtftMs: summary.avgTtftMs,
        p50TtftMs: summary.p50TtftMs,
        p90TtftMs: summary.p90TtftMs
      },
      points: summary.points,
      models: summary.models,
      modelDistribution: modelDist,
      projects: projects.slice(0, 12),
      projectDistribution: projectDist,
      heatmap,
      updatedAtMs: now
    };
  }

  function getBootstrap(requestedSessionId = '', requestedRange = '') {
    const settingsSnap = getSettingsSnapshot();
    const { sessions, projects, pinnedIds } = getSessionsWithProjects();
    const activeSessionId = requestedSessionId || sessions[0]?.conversationId || '';
    const activeSession = activeSessionId ? getSessionDetail(activeSessionId) : null;
    const quota = getQuotaSnapshot();
    const fxRates = fxStore.getRates();
    const pricing = pricingStore.get();
    const overview = getOverview(requestedRange || settingsSnap.settings.overviewRange);

    return {
      settings: settingsSnap.settings,
      customCss: settingsSnap.customCss,
      customCssEnabled: settingsSnap.customCssEnabled,
      antigravityTheme: settingsSnap.antigravityTheme,
      antigravityThemeSeeds: settingsSnap.antigravityThemeSeeds,
      currencyMeta: pricingMod.CURRENCY_META,
      fxRates,
      pricingMeta: {
        status: pricing.status,
        checkedAt: pricing.checkedAt
      },
      sessions,
      projects,
      pinnedIds,
      activeSessionId,
      activeSession,
      quota,
      overview,
      overviewRangeOptions: settingsMod.OVERVIEW_RANGE_OPTIONS,
      serverTimeMs: Date.now()
    };
  }

  function expandPaletteStops(colors) {
    const fallback = ['#4285F4', '#9B72CB', '#EB4335', '#FA8C33', '#FABC05', '#34A853'];
    const list = Array.isArray(colors) && colors.length ? colors : fallback;
    if (list.length === 1) return Array.from({ length: 6 }, () => list[0]);
    return Array.from({ length: 6 }, (_, i) => {
      const pos = (i * (list.length - 1)) / 5;
      const lo = Math.floor(pos);
      const hi = Math.min(list.length - 1, lo + 1);
      const frac = pos - lo;
      if (lo === hi || frac < 0.001) return list[lo];
      if (frac > 0.999) return list[hi];
      const hiPct = Math.round(frac * 100);
      return `color-mix(in srgb,${list[lo]} ${100 - hiPct}%,${list[hi]} ${hiPct}%)`;
    });
  }

  function formatStopVars(colors) {
    return expandPaletteStops(colors).map((c, i) => `--agy-stop-${i}:${c}`).join(';');
  }

  let liveCssCache = { stamp: '', css: '' };

  function getPowertoolsLiveCss() {
    const monitorPath = join(libDir, 'native-sidebar-monitor.js');
    const stamp = safeStatStamp(monitorPath);
    if (stamp && stamp === liveCssCache.stamp && liveCssCache.css) {
      return liveCssCache.css;
    }

    const defaultPalettes = {
      gemini: ['#4285F4', '#9B72CB', '#EB4335', '#FA8C33', '#FABC05', '#34A853'],
      aurora: ['#29E09E', '#26BDFA', '#7561FA', '#DB70FA'],
      colorful: ['#33D170', '#2E94F2', '#AD57F2', '#FA57A3', '#FA9E38'],
      neon: ['#00D6FA', '#4766FF', '#D133FA', '#FA3394'],
      accent: ['var(--primary,#4285F4)', 'color-mix(in srgb,var(--primary,#4285F4) 72%,white)', 'var(--primary,#4285F4)'],
      quota: ['#0D9488', '#10B981', '#34D399', '#34D399', '#10B981', '#0D9488']
    };
    const defaultQuotaTones = {
      ok: ['#0D9488', '#10B981', '#34D399', '#34D399', '#10B981', '#0D9488'],
      warning: ['#D97706', '#F59E0B', '#FBBF24', '#FBBF24', '#F59E0B', '#D97706'],
      critical: ['#DC2626', '#EF4444', '#F87171', '#F87171', '#EF4444', '#DC2626']
    };

    try {
      if (existsSync(monitorPath)) {
        const src = readFileSync(monitorPath, 'utf8');
        const parseMap = (constName, fallback) => {
          const re = new RegExp(`const\\s+${constName}\\s*=\\s*\\{([\\s\\S]*?)\\};`);
          const m = src.match(re);
          if (!m) return fallback;
          const out = {};
          const entryRe = /([a-zA-Z0-9_-]+)\s*:\s*\[([^\]]+)\]/g;
          let em;
          while ((em = entryRe.exec(m[1])) !== null) {
            const vals = [];
            const strRe = /'([^']*)'|"([^"]*)"/g;
            let sm;
            while ((sm = strRe.exec(em[2])) !== null) {
              vals.push(sm[1] ?? sm[2]);
            }
            if (vals.length) out[em[1]] = vals;
          }
          return Object.keys(out).length ? out : fallback;
        };

        const palettes = parseMap('PALETTE_DEFS', defaultPalettes);
        const quotaTones = parseMap('QUOTA_TONE_DEFS', defaultQuotaTones);
        const paletteRules = Object.entries(palettes)
          .map(([k, cols]) => `html[data-agy-sb-palette="${k}"] [data-agy-sb-running="true"]{${formatStopVars(cols)}}`)
          .join('\n');
        const quotaToneRules = Object.entries(quotaTones)
          .map(([tone, cols]) => `html[data-agy-sb-palette="quota"][data-agy-sb-quota-tone="${tone}"] [data-agy-sb-running="true"]{${formatStopVars(cols)}}`)
          .join('\n');

        const fnMatch = src.match(/function\s+buildStylesheet\s*\(\)\s*\{[\s\S]*?return\s*`([\s\S]*?)`;\s*\}/);
        if (fnMatch && fnMatch[1]) {
          const css = fnMatch[1]
            .replace(/\$\{paletteRules\}/g, paletteRules)
            .replace(/\$\{quotaToneRules\}/g, quotaToneRules);
          liveCssCache = { stamp, css };
          return css;
        }
      }
    } catch {}

    // Safe fallback if Powertools source cannot be parsed
    const fallbackPaletteRules = Object.entries(defaultPalettes)
      .map(([k, cols]) => `html[data-agy-sb-palette="${k}"] [data-agy-sb-running="true"]{${formatStopVars(cols)}}`)
      .join('\n');
    const fallbackQuotaRules = Object.entries(defaultQuotaTones)
      .map(([tone, cols]) => `html[data-agy-sb-palette="quota"][data-agy-sb-quota-tone="${tone}"] [data-agy-sb-running="true"]{${formatStopVars(cols)}}`)
      .join('\n');
    return `${fallbackPaletteRules}\n${fallbackQuotaRules}\n`;
  }

  return {
    resolvedPluginDir: pluginDir,
    resolvedAppDataDir,
    resolvedPluginDataDir,
    resolvedAppStoragePath: appStoragePath,
    resolvedAgyConfigPath: agyConfigPath,
    getPowertoolsLiveCss,
    getSettingsSnapshot,
    getQuotaSnapshot,
    getSessions,
    getProjects,
    getSessionsWithProjects,
    getSessionDetail,
    getOverview,
    getBootstrap
  };
}
