import {
  escapeHtml,
  formatDuration,
  formatMoney,
  formatRelativeTime,
  formatTokens,
  resolveLang,
  t
} from './i18n.js';
import { createProgressOrbController } from './orb.js';

const CHART_COLORS = ['#4285f4', '#34a853', '#a142f4', '#fbbc04', '#ea4335', '#24c1e0', '#9aa0a6'];

const ICON_STACKS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3L3 8l9 5 9-5-9-5z"/><path d="M3 13l9 5 9-5"/><path d="M3 18l9 5 9-5"/></svg>`;
const ICON_RECEIPT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3z"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>`;
const ICON_PIN_WIN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
const ICON_BELL_ON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`;
const ICON_BELL_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`;
const ICON_MINI_ENTER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/></svg>`;
const ICON_MINI_EXIT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/></svg>`;
const ICON_FOCUS_AGY = `<span class="agy-logo-glyph" aria-hidden="true"></span>`;

const orbCtrl = createProgressOrbController(44);

const COLLAPSE_STORAGE_KEY = 'pt-lan-collapse-v1';

function loadSavedCollapseState() {
  try {
    const raw = localStorage.getItem(COLLAPSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

const savedCollapse = loadSavedCollapseState();

const state = {
  view: 'progress',
  isLocal: false,
  localInfo: null,
  lanIfaceIdx: 0,
  toolsExpanded: typeof savedCollapse?.toolsExpanded === 'boolean' ? savedCollapse.toolsExpanded : false,
  progressExpanded: typeof savedCollapse?.progressExpanded === 'boolean' ? savedCollapse.progressExpanded : true,
  quotaExpanded: typeof savedCollapse?.quotaExpanded === 'boolean' ? savedCollapse.quotaExpanded : true,
  activeTasksExpanded: typeof savedCollapse?.activeTasksExpanded === 'boolean' ? savedCollapse.activeTasksExpanded : true,
  topMost: false,
  miniMode: false,
  prevTopMostBeforeMini: false,
  pointerInsideWindow: false,
  screenMargins: { top: 200, right: 200, bottom: 200, left: 200 },
  settings: {},
  customCss: '',
  currencyMeta: {},
  fxRates: {},
  sessions: [],
  projects: [],
  pinnedIds: [],
  collapsedProjects: new Set(Array.isArray(savedCollapse?.collapsedProjects) ? savedCollapse.collapsedProjects.map(String) : []),
  activeSessionId: '',
  activeSession: null,
  quota: { buckets: [], groups: [] },
  overview: null,
  overviewRange: '',
  overviewRangeOptions: ['weeklyQuota', 'today', '24h', 'yesterday', 'week', 'month', '30d', 'all'],
  sse: null,
  sseState: 'connecting',
  theme: 'auto',
  themeSeeds: null,
  alertsEnabled: localStorage.getItem('pt-lan-alerts') !== '0',
  prevSessionStatus: new Map(),
  prevSessionPhase: new Map(),
  audioCtx: null,
  authRequired: false
};

const $ = id => document.getElementById(id);

function saveCollapseState() {
  if (state.miniMode) return;
  const ui = {
    alertsEnabled: Boolean(state.alertsEnabled),
    toolsExpanded: Boolean(state.toolsExpanded),
    progressExpanded: Boolean(state.progressExpanded),
    quotaExpanded: Boolean(state.quotaExpanded),
    activeTasksExpanded: Boolean(state.activeTasksExpanded),
    collapsedProjects: Array.from(state.collapsedProjects)
  };
  try {
    localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(ui));
  } catch {}
  try {
    window.chrome?.webview?.postMessage({ type: 'saveUiState', ui });
  } catch {}
}

function lang() {
  return resolveLang(state.settings?.language || 'zh-CN');
}

function fmtTok(n) {
  return formatTokens(n, state.settings?.tokenUnit || 'compact', lang());
}

function fmtUsd(usd) {
  return formatMoney(usd, state.settings?.currency || 'USD', state.fxRates, state.currencyMeta);
}

function formatClock(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '0:00';
  const sec = Math.floor(ms / 1000);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

function formatResetDate(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${mo}/${da}, ${hh}:${mm}`;
}

function formatResetIn(ms, isEn = true) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const diffMs = ms - Date.now();
  if (diffMs <= 0) return isEn ? 'resetting' : '即将重置';
  const totalMin = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  let span = '';
  if (days > 0) span = hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  else if (hours > 0) span = mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  else span = `${Math.max(1, mins)}m`;
  return isEn ? `resets in ${span}` : `${span} 后重置`;
}

function unlockAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!state.audioCtx) state.audioCtx = new AudioCtx();
    if (state.audioCtx.state === 'suspended') state.audioCtx.resume().catch(() => {});
    return state.audioCtx;
  } catch {
    return null;
  }
}

function playClickSound() {
  const ctx = unlockAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // Crisp tactile click (independent of alert sounds)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.022);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  } catch {}
}

function playCloseSound() {
  const ctx = unlockAudio();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // 1) Gentle light muted "tong" body (softer, less heavy bass)
    const osc = ctx.createOscillator();
    const bodyFilter = ctx.createBiquadFilter();
    const bodyGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(255, now);
    osc.frequency.exponentialRampToValueAtTime(132, now + 0.075);

    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(320, now);
    bodyFilter.Q.setValueAtTime(0.7, now);

    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(0.13, now + 0.007);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);

    osc.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.125);

    // 2) Soft airy breath puff ("气声") blended smoothly over the muted body
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.085));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'bandpass';
    airFilter.frequency.setValueAtTime(720, now);
    airFilter.Q.setValueAtTime(0.85, now);

    const airGain = ctx.createGain();
    airGain.gain.setValueAtTime(0.0001, now);
    airGain.gain.linearRampToValueAtTime(0.065, now + 0.01);
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    noise.connect(airFilter);
    airFilter.connect(airGain);
    airGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.09);
  } catch {}
}

// Task alert chimes: controlled by the topbar bell toggle (never affects button click / close sounds)
function playAlertTone(kind = 'complete', { forceTest = false } = {}) {
  if (!forceTest && !state.alertsEnabled) return;
  const ctx = unlockAudio();
  if (!ctx) return;
  const scheduleNotes = () => {
    try {
      const now = ctx.currentTime + 0.015;
      const notes = kind === 'error'
        ? [{ f: 392, t: 0, d: 0.16 }, { f: 311, t: 0.18, d: 0.24 }]
        : kind === 'waiting'
          ? [{ f: 587.33, t: 0, d: 0.15 }, { f: 880, t: 0.14, d: 0.24 }]
          : kind === 'start'
            ? [{ f: 659.25, t: 0, d: 0.13 }]
            : kind === 'test'
              ? [{ f: 587.33, t: 0, d: 0.12 }]
              : [{ f: 523.25, t: 0, d: 0.14 }, { f: 659.25, t: 0.12, d: 0.14 }, { f: 783.99, t: 0.24, d: 0.28 }];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.0001, now + n.t);
        gain.gain.exponentialRampToValueAtTime(kind === 'start' ? 0.11 : 0.14, now + n.t + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
      }
    } catch {}
  };
  if (ctx.state === 'suspended') {
    ctx.resume().then(scheduleNotes).catch(() => {});
  } else {
    scheduleNotes();
  }
}

function triggerHaptics(kind = 'complete') {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (kind === 'error') navigator.vibrate([180, 70, 180]);
      else if (kind === 'test') navigator.vibrate(45);
      else navigator.vibrate([110, 60, 160]);
    }
  } catch {}
}

let cornerToastTimer = null;
let cornerToastRemoveTimer = null;

function showCornerToast(title, body = '', kind = 'info', anchorEl = null) {
  const host = $('toast-corner');
  if (!host) return;
  clearTimeout(cornerToastTimer);
  clearTimeout(cornerToastRemoveTimer);
  host.innerHTML = '';

  const pill = document.createElement('div');
  pill.className = `toast-corner-pill ${kind === 'error' ? 'error' : ''}`;
  pill.innerHTML = `<span class="toast-title">${escapeHtml(title)}</span>${body ? `<span class="toast-sep">·</span><span class="toast-body">${escapeHtml(body)}</span>` : ''}`;
  host.appendChild(pill);

  if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
    const r = anchorEl.getBoundingClientRect();
    const pillW = pill.offsetWidth || 100;
    const minX = 24 + pillW / 2;
    const maxX = Math.max(minX, window.innerWidth - 24 - pillW / 2);
    const cx = Math.min(maxX, Math.max(minX, r.left + r.width / 2));
    host.classList.add('anchored');
    host.style.left = `${Math.round(cx)}px`;
    host.style.top = `${Math.round(r.bottom + 14)}px`;
  } else {
    host.classList.remove('anchored');
    host.style.left = '';
    host.style.top = '';
  }

  requestAnimationFrame(() => pill.classList.add('visible'));
  cornerToastTimer = setTimeout(() => {
    pill.classList.remove('visible');
    pill.classList.add('leaving');
    cornerToastRemoveTimer = setTimeout(() => {
      if (pill.parentNode === host) pill.remove();
    }, 310);
  }, 2200);
}

const activeWaitingToasts = new Map();

function dismissWaitingToast(conversationId) {
  const slot = activeWaitingToasts.get(conversationId);
  if (!slot) return;
  activeWaitingToasts.delete(conversationId);
  slot.classList.remove('visible');
  slot.classList.add('leaving');
  setTimeout(() => {
    slot.remove();
    scheduleFitHeight(40);
  }, 390);
}

// Push-down Toast (reserved for task completion / error / persistent waiting-for-input alerts)
function showToast(title, body = '', kind = 'complete', { persistent = false, conversationId = '' } = {}) {
  const stack = $('toast-stack');
  if (!stack) return null;
  const slot = document.createElement('div');
  slot.className = 'toast-slot';
  const cls = kind === 'error' ? 'error' : (kind === 'waiting' ? 'waiting' : '');
  const dotHtml = kind === 'waiting' ? '<span class="toast-dot-waiting" aria-hidden="true"></span>' : '';
  slot.innerHTML = `<div class="toast-slot-inner"><div class="toast-item ${cls}" ${conversationId ? `style="cursor:pointer"` : ''}>${dotHtml}<span class="toast-title">${escapeHtml(title)}</span>${body ? `<span class="toast-sep">·</span><span class="toast-body">${escapeHtml(body)}</span>` : ''}</div></div>`;
  if (conversationId) {
    slot.querySelector('.toast-item')?.addEventListener('click', () => {
      selectSession(conversationId);
    });
  }
  if (persistent) {
    stack.prepend(slot);
  } else {
    stack.appendChild(slot);
  }
  void slot.offsetHeight;
  requestAnimationFrame(() => {
    slot.classList.add('visible');
    scheduleFitHeight(0);
  });
  if (!persistent) {
    setTimeout(() => {
      slot.classList.remove('visible');
      slot.classList.add('leaving');
      setTimeout(() => {
        slot.remove();
        scheduleFitHeight(40);
      }, 390);
    }, 3800);
  }
  return slot;
}

function notifyTaskWaiting(session) {
  const id = session?.conversationId || '';
  if (id && activeWaitingToasts.has(id)) return;
  const isEn = lang() === 'en';
  const title = isEn ? 'Needs Your Input' : '等待你的确认';
  const body = session?.title || id;
  const slot = showToast(title, body, 'waiting', { persistent: true, conversationId: id });
  if (id && slot) activeWaitingToasts.set(id, slot);
  playAlertTone('waiting');
  triggerHaptics('waiting');
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
      new Notification(title, {
        body,
        silent: true,
        vibrate: [90, 50, 90]
      });
    }
  } catch {}
}

function notifyTaskFinished(session, kind = 'complete') {
  const isEn = lang() === 'en';
  const title = kind === 'error'
    ? (isEn ? 'Task Ended with Error' : '任务执行出错')
    : (isEn ? 'Task Completed' : '任务已完成');
  const body = session?.title || session?.conversationId || '';
  showToast(title, body, kind);
  playAlertTone(kind);
  triggerHaptics(kind);
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.hidden) {
      new Notification(title, {
        body,
        silent: true,
        vibrate: kind === 'error' ? [180, 70, 180] : [110, 60, 160]
      });
    }
  } catch {}
}

function trackSessionTransitions(sessions, allowAlert = true) {
  const started = [];
  const finished = [];
  const isRunStatus = st => st === 'running' || st === 'canceling';

  for (const s of sessions || []) {
    const prev = state.prevSessionStatus.get(s.conversationId);
    const prevPhase = state.prevSessionPhase.get(s.conversationId);
    const cur = s.isRunning ? 'running' : s.status;
    const curPhase = String(s.phase || '').toLowerCase();
    if (allowAlert && prev !== undefined) {
      if (!isRunStatus(prev) && isRunStatus(cur)) {
        started.push(s);
      } else if (isRunStatus(prev) && (cur === 'complete' || cur === 'error')) {
        finished.push(s);
        notifyTaskFinished(s, cur);
      }
      if (prevPhase !== undefined && prevPhase !== 'waiting' && curPhase === 'waiting') {
        notifyTaskWaiting(s);
      } else if (curPhase !== 'waiting' && activeWaitingToasts.has(s.conversationId)) {
        dismissWaitingToast(s.conversationId);
      }
    } else if (curPhase !== 'waiting' && activeWaitingToasts.has(s.conversationId)) {
      dismissWaitingToast(s.conversationId);
    }
    state.prevSessionStatus.set(s.conversationId, cur);
    state.prevSessionPhase.set(s.conversationId, curPhase);
  }

  if (allowAlert && started.length > 0) {
    playAlertTone('start');
  }

  return { started, finished };
}

function getVisibleQuotaGroups() {
  const groups = state.quota?.groups || [];
  if (state.settings?.hideClaudeQuota) {
    return groups.filter(g => g?.key !== 'claude');
  }
  return groups;
}

function computeQuotaTone() {
  const hideClaude = Boolean(state.settings?.hideClaudeQuota);
  const buckets = state.quota?.buckets || [];
  let minPct = 100;
  for (const b of buckets) {
    if (hideClaude && b?.groupKey === 'claude') continue;
    if (Number.isFinite(b?.remainingPercent)) {
      minPct = Math.min(minPct, b.remainingPercent);
    }
  }
  if (minPct <= 15) return 'critical';
  if (minPct <= 35) return 'warning';
  return 'ok';
}

function syncQuotaToneAttr() {
  document.documentElement.setAttribute('data-agy-sb-quota-tone', computeQuotaTone());
}

let lastAppliedDark = null;
let lastAppliedCustomCssKey = null;
let lastAppliedThemeSeedsKey = null;
let colorTransitionTimer = null;

function contrastForegroundForColor(rawColor) {
  if (typeof rawColor !== 'string') return '#ffffff';
  const m = rawColor.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return '#ffffff';
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0b1220' : '#ffffff';
}

function buildSeedVarsBlock(seed, isDark) {
  if (!seed || typeof seed !== 'object') return '';
  const bg = seed.background || '';
  const primary = seed.primary || '';
  const fg = seed.foregroundOverride || '';
  const lines = [];
  if (bg) {
    lines.push(`--background:${bg};`);
    if (isDark) {
      lines.push(`--card:color-mix(in srgb,${bg} 94%,#ffffff);`);
      lines.push(`--sidebar-bg:var(--sidebar,color-mix(in srgb,${bg} 97%,#ffffff));`);
      lines.push(`--secondary:color-mix(in srgb,${bg} 88%,#ffffff);`);
    } else {
      lines.push(`--card:color-mix(in srgb,${bg} 18%,#ffffff);`);
      lines.push(`--sidebar-bg:var(--sidebar,color-mix(in srgb,${bg} 96%,#000000));`);
      lines.push(`--secondary:color-mix(in srgb,${bg} 94%,${fg || '#18181b'});`);
    }
  }
  if (fg) {
    const baseBg = bg || (isDark ? '#121316' : '#f8f9fb');
    lines.push(`--foreground:${fg};`);
    lines.push(`--secondary-foreground:color-mix(in srgb,${fg} ${isDark ? 74 : 72}%,${baseBg});`);
    lines.push(`--muted-foreground:color-mix(in srgb,${fg} ${isDark ? 56 : 54}%,${baseBg});`);
    lines.push(`--border:color-mix(in srgb,${fg} ${isDark ? 11 : 10}%,transparent);`);
    lines.push(`--border-strong:color-mix(in srgb,${fg} ${isDark ? 20 : 18}%,transparent);`);
    lines.push(`--hover-bg:color-mix(in srgb,${fg} ${isDark ? 6.5 : 5}%,transparent);`);
    lines.push(`--active-bg:color-mix(in srgb,${fg} ${isDark ? 11 : 8.5}%,transparent);`);
    lines.push(`--quota-bar-bg:color-mix(in srgb,${fg} ${isDark ? 11 : 9}%,transparent);`);
  }
  if (primary) {
    lines.push(`--primary:${primary};`);
    lines.push(`--primary-foreground:${contrastForegroundForColor(primary)};`);
  }
  return lines.join('');
}

function buildAntigravityThemeCss(seeds) {
  if (!seeds || typeof seeds !== 'object') return '';
  const blocks = [];
  const lightVars = buildSeedVarsBlock(seeds.light, false);
  if (lightVars) blocks.push(`:where(:root){${lightVars}}`);
  const darkVars = buildSeedVarsBlock(seeds.dark, true);
  if (darkVars) {
    blocks.push(`@media (prefers-color-scheme:dark){:where(:root[data-theme="auto"]){${darkVars}}}`);
    blocks.push(`:where(:root[data-theme="dark"]),:where(html.dark){${darkVars}}`);
  }
  return blocks.join('\n');
}

function runTopLeftColorSweep(applyDomFn) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (!reduced && typeof document.startViewTransition === 'function') {
    try {
      const vt = document.startViewTransition(() => {
        applyDomFn();
      });
      vt.ready.then(() => {
        const endR = Math.hypot(window.innerWidth, window.innerHeight);
        document.documentElement.animate(
          {
            clipPath: [
              'circle(0px at 0px 0px)',
              `circle(${Math.ceil(endR)}px at 0px 0px)`
            ]
          },
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)'
          }
        );
      }).catch(() => {});
      return;
    } catch {}
  }
  // Smooth CSS color easing fallback
  document.documentElement.classList.add('pt-color-transition');
  applyDomFn();
  clearTimeout(colorTransitionTimer);
  colorTransitionTimer = setTimeout(() => {
    document.documentElement.classList.remove('pt-color-transition');
  }, 420);
}

function commitThemeDom(isDark) {
  document.documentElement.setAttribute('data-theme', state.theme);
  document.documentElement.classList.toggle('dark', Boolean(isDark));
  const metaTheme = $('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? '#121316' : '#f8f9fb');
  }
  try {
    window.chrome?.webview?.postMessage({ type: 'theme', isDark: Boolean(isDark) });
  } catch {}
  orbCtrl.redrawTheme();
}

function applyTheme() {
  const isDark = Boolean(
    state.theme === 'dark' ||
    (state.theme === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches)
  );
  if (lastAppliedDark !== null && lastAppliedDark !== isDark) {
    lastAppliedDark = isDark;
    runTopLeftColorSweep(() => commitThemeDom(isDark));
    return;
  }
  lastAppliedDark = isDark;
  commitThemeDom(isDark);
}

function renderNotifyBtn() {
  const btn = $('notify-btn');
  if (!btn) return;
  const isZh = /^zh/i.test(String(state.settings?.language || ''));
  btn.classList.toggle('active', Boolean(state.alertsEnabled));
  btn.setAttribute('aria-pressed', state.alertsEnabled ? 'true' : 'false');
  btn.title = state.alertsEnabled
    ? (isZh ? '静音任务提醒' : 'Mute task alerts')
    : (isZh ? '开启任务提醒' : 'Enable task alerts');
  btn.innerHTML = state.alertsEnabled ? ICON_BELL_ON : ICON_BELL_OFF;
}

function renderPinBtn() {
  const btn = $('pin-btn');
  if (!btn) return;
  btn.classList.toggle('active', Boolean(state.topMost));
  btn.setAttribute('aria-pressed', state.topMost ? 'true' : 'false');
  btn.title = state.topMost ? '取消窗口置顶' : '窗口置顶';
  btn.innerHTML = ICON_PIN_WIN;
}

function renderMiniBtn() {
  const isZh = /^zh/i.test(String(state.settings?.language || ''));
  const btn = $('mini-btn');
  if (btn) {
    btn.classList.toggle('active', Boolean(state.miniMode));
    btn.setAttribute('aria-pressed', state.miniMode ? 'true' : 'false');
    btn.title = state.miniMode
      ? (isZh ? '退出小窗模式' : 'Exit mini mode')
      : (isZh ? '切换小窗模式' : 'Mini mode');
    btn.innerHTML = ICON_MINI_ENTER;
  }
  const exitBtn = $('mini-exit-btn');
  if (exitBtn) {
    if (!exitBtn.innerHTML) exitBtn.innerHTML = ICON_MINI_EXIT;
    exitBtn.title = isZh ? '退出小窗模式' : 'Exit mini mode';
  }
  const focusBtn = $('mini-focus-agy-btn');
  if (focusBtn) {
    if (!focusBtn.innerHTML) focusBtn.innerHTML = ICON_FOCUS_AGY;
    focusBtn.title = isZh ? '切换至 Antigravity' : 'Bring Antigravity to front';
  }
}

let miniAutoCollapseTimer = null;
let miniIdleDimTimer = null;

function chooseMiniExitPosition() {
  const m = state.screenMargins || {};
  const NEED_SIDE = state.miniMode ? 90 : 48;
  const NEED_VERT = 48;
  // Priority: right -> left -> top -> bottom (prefer horizontal sides so top/bottom status bars never crowd the card)
  if ((m.right ?? 200) >= NEED_SIDE) return 'right';
  if ((m.left ?? 200) >= NEED_SIDE) return 'left';
  if ((m.top ?? 200) >= NEED_VERT) return 'top';
  if ((m.bottom ?? 200) >= NEED_VERT) return 'bottom';
  return 'left';
}

function updateMiniExitBtn() {
  const wrap = $('mini-float-actions');
  const exitBtn = $('mini-exit-btn');
  if (!state.miniMode) {
    document.body.classList.remove('pt-mini-inactive');
  }
  if (!wrap) return;
  const isWidget = Boolean(window.chrome?.webview);
  if (!isWidget) {
    wrap.classList.remove('visible');
    wrap.hidden = true;
    return;
  }
  // In normal widget mode, hide Exit Mini button and show only Antigravity focus button on hover
  if (exitBtn) exitBtn.hidden = !state.miniMode;

  // Assign dynamic cascade indices (--btn-idx: 0, 1, 2...) across all visible floating buttons
  let visIdx = 0;
  wrap.querySelectorAll('.mini-float-btn').forEach(b => {
    if (b.hidden) return;
    b.style.setProperty('--btn-idx', String(visIdx));
    b.setAttribute('data-cascade', visIdx > 0 ? '1' : '0');
    visIdx += 1;
  });

  if (state.miniMode) {
    if (wrap.parentElement !== document.body) {
      document.body.appendChild(wrap);
    }
    // Always align to the topmost visible element (Toast -> Active Tasks -> Task progress)
    let topmostTop = Infinity;
    const ts = $('toast-stack');
    if (ts) {
      ts.querySelectorAll('.toast-slot.visible .toast-item').forEach(node => {
        const r = node.getBoundingClientRect();
        if (r.height > 4 && r.top < topmostTop) topmostTop = r.top;
      });
    }
    const vp = $('view-progress');
    if (vp) {
      vp.querySelectorAll('.agy-card').forEach(node => {
        if (node.hidden || node.offsetParent === null) return;
        const r = node.getBoundingClientRect();
        if (r.height > 4 && r.top < topmostTop) topmostTop = r.top;
      });
    }
    if (Number.isFinite(topmostTop)) {
      wrap.style.setProperty('--mini-exit-top', `${Math.max(8, Math.round(topmostTop - 42))}px`);
      wrap.style.setProperty('--mini-exit-side-top', `${Math.max(48, Math.round(topmostTop))}px`);
    } else {
      wrap.style.removeProperty('--mini-exit-top');
      wrap.style.removeProperty('--mini-exit-side-top');
    }
  } else {
    // Normal widget mode: mount directly inside .topbar so it always moves in 1:1 lockstep with topbar
    const tb = document.querySelector('.topbar');
    if (tb && wrap.parentElement !== tb) {
      tb.appendChild(wrap);
    }
    wrap.style.removeProperty('--mini-exit-top');
    wrap.style.removeProperty('--mini-exit-side-top');
  }
  wrap.hidden = false;
  wrap.setAttribute('data-pos', chooseMiniExitPosition());
  wrap.classList.toggle('visible', Boolean(state.pointerInsideWindow));
  scheduleReportHitRects();
}

function cancelMiniAutoCollapse() {
  clearTimeout(miniAutoCollapseTimer);
  miniAutoCollapseTimer = null;
  clearTimeout(miniIdleDimTimer);
  miniIdleDimTimer = null;
  document.body.classList.remove('pt-mini-inactive');
}

function collapseAllMiniTabs() {
  if (!state.miniMode) return;
  const anyOpen = state.progressExpanded || state.quotaExpanded || state.activeTasksExpanded || state.toolsExpanded;
  if (!anyOpen) return;
  state.progressExpanded = false;
  state.quotaExpanded = false;
  state.activeTasksExpanded = false;
  state.toolsExpanded = false;

  // Toggle classes in place without rebuilding innerHTML so the 380ms CSS grid collapse animation plays smoothly
  const bgBtn = $('bg-tasks-toggle');
  const bgWrap = $('bg-tasks-collapse');
  const bgTag = $('bg-tasks-tag');
  if (bgBtn) {
    bgBtn.classList.add('collapsed');
    bgBtn.setAttribute('aria-expanded', 'false');
  }
  if (bgWrap) bgWrap.classList.add('collapsed');
  if (bgTag) bgTag.hidden = false;

  const progBtn = $('tp-progress-toggle');
  const progWrap = $('tp-main-collapse');
  const headElapsed = $('tp-head-elapsed');
  if (progBtn) {
    progBtn.classList.add('collapsed');
    progBtn.setAttribute('aria-expanded', 'false');
  }
  if (progWrap) progWrap.classList.add('collapsed');
  if (headElapsed) headElapsed.hidden = false;

  const toolsBtn = $('tp-tools-toggle');
  const tlWrap = $('tp-timeline-wrap');
  if (toolsBtn) {
    toolsBtn.classList.add('collapsed');
    toolsBtn.setAttribute('aria-expanded', 'false');
  }
  if (tlWrap) tlWrap.classList.add('collapsed');

  const qBtn = $('tp-quota-toggle');
  const qWrap = $('tp-quota-collapse');
  const qCount = $('tp-quota-count');
  const qPill = $('tp-quota-pill');
  const qReset = $('tp-quota-reset');
  if (qBtn) {
    qBtn.classList.add('collapsed');
    qBtn.setAttribute('aria-expanded', 'false');
  }
  if (qWrap) qWrap.classList.add('collapsed');
  if (qCount) qCount.hidden = true;
  if (qPill) qPill.hidden = false;
  if (qReset) qReset.hidden = !qReset.textContent;

  scheduleFitHeight(390, { forceAuto: true });
}

function scheduleMiniAutoCollapse() {
  if (!state.miniMode) return;
  clearTimeout(miniAutoCollapseTimer);
  clearTimeout(miniIdleDimTimer);
  // 2s: smoothly collapse expanded tabs
  miniAutoCollapseTimer = setTimeout(() => {
    if (!state.miniMode) return;
    collapseAllMiniTabs();
  }, 2000);
  // 5s: smoothly dim & frost mini window (380ms transition)
  miniIdleDimTimer = setTimeout(() => {
    if (!state.miniMode) return;
    document.body.classList.add('pt-mini-inactive');
  }, 5000);
}

let modeMorphBusy = false;
let modeMorphOutTimer = null;
let modeMorphInTimer = null;
let modeMorphCleanTimer = null;

function runModeMorphTransition(toMini, commitFn) {
  const shell = document.querySelector('.app-shell');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (!shell || reduced) {
    commitFn();
    return;
  }
  if (modeMorphBusy) return;
  modeMorphBusy = true;
  clearTimeout(modeMorphOutTimer);
  clearTimeout(modeMorphInTimer);
  clearTimeout(modeMorphCleanTimer);

  // Hide floating action buttons immediately so they never linger during morph
  const wrap = $('mini-float-actions');
  if (wrap) wrap.classList.remove('visible');

  const outCls = toMini ? 'pt-morph-to-mini-out' : 'pt-morph-to-normal-out';
  const inStartCls = toMini ? 'pt-morph-to-mini-in-start' : 'pt-morph-to-normal-in-start';

  shell.classList.remove('pt-morph-to-mini-out', 'pt-morph-to-normal-out', 'pt-morph-to-mini-in-start', 'pt-morph-to-normal-in-start', 'pt-morph-entering');
  void shell.offsetHeight;
  shell.classList.add(outCls);

  modeMorphOutTimer = setTimeout(() => {
    // Swap DOM & host geometry while completely transparent
    shell.classList.remove(outCls);
    shell.classList.add(inStartCls);
    commitFn();

    // Wait briefly for host SetBounds + ZoomFactor swap, then glide into focus
    modeMorphInTimer = setTimeout(() => {
      void shell.offsetHeight;
      requestAnimationFrame(() => {
        shell.classList.remove(inStartCls);
        shell.classList.add('pt-morph-entering');
        modeMorphCleanTimer = setTimeout(() => {
          shell.classList.remove('pt-morph-entering');
          modeMorphBusy = false;
          scheduleReportHitRects(true);
        }, 340);
      });
    }, 50);
  }, 170);
}

function enterMiniMode() {
  if (state.miniMode || modeMorphBusy) return;
  runModeMorphTransition(true, () => {
    closeMobileSidebar();
    state.prevTopMostBeforeMini = Boolean(state.topMost);
    state.prevExpandedBeforeMini = {
      progressExpanded: Boolean(state.progressExpanded),
      quotaExpanded: Boolean(state.quotaExpanded),
      activeTasksExpanded: Boolean(state.activeTasksExpanded),
      toolsExpanded: Boolean(state.toolsExpanded)
    };
    state.miniMode = true;
    state.view = 'progress';
    $('view-progress').hidden = false;
    $('view-overview').hidden = true;
    $('tab-progress')?.classList.add('active');
    $('tab-overview')?.classList.remove('active');

    // Default: collapse all tabs to minimal size unless manually clicked
    state.progressExpanded = false;
    state.quotaExpanded = false;
    state.activeTasksExpanded = false;
    state.toolsExpanded = false;

    document.body.classList.add('pt-mini-mode');
    renderMiniBtn();
    renderBackgroundTasks();
    renderTaskProgressCard();

    // Auto-enable always-on-top in mini mode
    if (!state.topMost) {
      state.topMost = true;
      renderPinBtn();
      try { window.chrome?.webview?.postMessage({ type: 'setTopMost', value: true }); } catch {}
    }
    try { window.chrome?.webview?.postMessage({ type: 'setMiniMode', value: true }); } catch {}
    state.pointerInsideWindow = false;
    updateMiniExitBtn();
    scheduleMiniAutoCollapse();
    scheduleFitHeight(0, { forceAuto: true });
  });
}

function syncTopbarMinWidth() {
  if (!window.chrome?.webview || state.miniMode) return;
  requestAnimationFrame(() => {
    try {
      const tbLeft = document.querySelector('.topbar-left');
      const tbRight = document.querySelector('.topbar-right');
      if (!tbLeft || !tbRight) return;
      const leftW = Math.ceil(tbLeft.scrollWidth);
      const rightW = Math.ceil(tbRight.scrollWidth);
      // 96px app-shell horiz padding + 22px topbar padding/border + 16px breathing gap between left & right
      const minW = Math.max(472, leftW + rightW + 134);
      window.chrome.webview.postMessage({ type: 'setMinWidth', width: minW });
    } catch {}
  });
}

function exitMiniMode() {
  if (!state.miniMode || modeMorphBusy) return;
  runModeMorphTransition(false, () => {
    cancelMiniAutoCollapse();
    state.miniMode = false;
    document.body.classList.remove('pt-mini-mode');

    if (state.prevExpandedBeforeMini) {
      state.progressExpanded = state.prevExpandedBeforeMini.progressExpanded;
      state.quotaExpanded = state.prevExpandedBeforeMini.quotaExpanded;
      state.activeTasksExpanded = state.prevExpandedBeforeMini.activeTasksExpanded;
      state.toolsExpanded = state.prevExpandedBeforeMini.toolsExpanded;
    }

    renderMiniBtn();
    updateMiniExitBtn();
    renderBackgroundTasks();
    renderTaskProgressCard();

    // Restore previous TopMost state
    state.topMost = Boolean(state.prevTopMostBeforeMini);
    renderPinBtn();
    try { window.chrome?.webview?.postMessage({ type: 'setTopMost', value: state.topMost }); } catch {}
    try { window.chrome?.webview?.postMessage({ type: 'setMiniMode', value: false }); } catch {}
    syncTopbarMinWidth();
    scheduleFitHeight(0, { forceAuto: true });
  });
}

function applyPowertoolsSettings({ skipSweep = false } = {}) {
  const s = state.settings || {};
  const l = lang();
  const root = document.documentElement;
  root.lang = l;

  document.body.classList.toggle('pt-compact', Boolean(s.compact));
  document.body.classList.toggle('pt-sidebar-beam', s.sidebarRunningBeam !== false);

  const paletteChoice = s.sidebarRunningBeamPalette || 'sync';
  const palette = paletteChoice === 'sync'
    ? (s.composerWorkingBeamPalette || 'gemini')
    : paletteChoice;
  const beamStyle = ['sweep', 'pulse-inner', 'pulse-outside'].includes(s.sidebarRunningBeamStyle)
    ? s.sidebarRunningBeamStyle
    : 'pulse-outside';
  const speedPct = Math.max(25, Math.min(200, Number(s.sidebarRunningBeamSpeed) || 100));
  const hideSpinner = s.sidebarHideNativeSpinner !== false;

  // Exact Powertools native-sidebar-monitor attributes & CSS variables
  root.setAttribute('data-agy-sb-palette', palette);
  root.setAttribute('data-agy-sb-style', beamStyle);
  root.setAttribute('data-agy-sb-hide-spinner', hideSpinner ? 'true' : 'false');
  root.style.setProperty('--agy-sb-beam-speed', (speedPct / 100).toFixed(2));
  syncQuotaToneAttr();

  if (s.customFont && String(s.customFont).trim()) {
    root.style.setProperty(
      '--font-family',
      `"${String(s.customFont).replaceAll('"', '')}", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
    );
  } else {
    root.style.removeProperty('--font-family');
  }
  if (Number(s.customFontWeight) > 0) {
    root.style.setProperty('--font-weight', String(s.customFontWeight));
  } else {
    root.style.removeProperty('--font-weight');
  }

  const agyThemeStyleEl = $('pt-agy-theme');
  const nextAgyThemeCss = buildAntigravityThemeCss(state.themeSeeds);
  const themeSeedsChanged = lastAppliedThemeSeedsKey !== null && lastAppliedThemeSeedsKey !== nextAgyThemeCss;
  lastAppliedThemeSeedsKey = nextAgyThemeCss;

  const styleEl = $('pt-custom-css');
  const nextCustomCss = s.customCssEnabled ? (state.customCss || '') : '';
  const customCssChanged = lastAppliedCustomCssKey !== null && lastAppliedCustomCssKey !== nextCustomCss;
  lastAppliedCustomCssKey = nextCustomCss;

  const isDarkNow = Boolean(
    state.theme === 'dark' ||
    (state.theme === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches)
  );
  const themeChanged = lastAppliedDark !== null && lastAppliedDark !== isDarkNow;

  if (skipSweep) {
    if (agyThemeStyleEl) agyThemeStyleEl.textContent = nextAgyThemeCss;
    if (styleEl) styleEl.textContent = nextCustomCss;
    lastAppliedDark = isDarkNow;
    commitThemeDom(isDarkNow);
  } else if ((customCssChanged || themeSeedsChanged) && !themeChanged) {
    runTopLeftColorSweep(() => {
      if (agyThemeStyleEl) agyThemeStyleEl.textContent = nextAgyThemeCss;
      if (styleEl) styleEl.textContent = nextCustomCss;
      commitThemeDom(isDarkNow);
    });
  } else {
    if (agyThemeStyleEl) agyThemeStyleEl.textContent = nextAgyThemeCss;
    if (styleEl) styleEl.textContent = nextCustomCss;
    applyTheme();
  }

  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(l, key);
  });

  renderNotifyBtn();
  renderPinBtn();
  renderMiniBtn();
  renderSseStatus();
  syncTopbarMinWidth();
}

function renderSseStatus() {
  const pill = $('sse-status');
  const text = $('sse-status-text');
  if (!pill || !text) return;
  pill.className = `sse-pill ${state.sseState}`;
  const map = {
    connected: t(lang(), 'connected'),
    connecting: t(lang(), 'connecting'),
    error: t(lang(), 'reconnecting')
  };
  text.textContent = map[state.sseState] || '';
}

const PT_BEAM_LAYER_HTML = `<span class="agy-sb-beam-layer" aria-hidden="true"><span class="agy-sb-beam-glow"><span class="agy-sb-fade"><span class="agy-sb-slide"><span class="agy-sb-plume"><span class="agy-sb-p1"></span><span class="agy-sb-p2"></span><span class="agy-sb-p3"></span></span></span></span></span><span class="agy-sb-beam-border"><span class="agy-sb-fade"><span class="agy-sb-slide"><span class="agy-sb-edge"><span class="agy-sb-p1"></span><span class="agy-sb-p2"></span><span class="agy-sb-p3"></span></span></span></span></span></span>`;

function renderChatRowHtml(c, beamEnabled, hideSpinner, { showProjectSub = false } = {}) {
  const active = c.conversationId === state.activeSessionId ? 'active' : '';
  const isRun = Boolean(c.isRunning);
  const runCls = isRun ? 'running' : (c.status === 'error' ? 'error' : '');
  const runAttrs = isRun && beamEnabled
    ? ` data-agy-sb-running="true"${c.phase === 'waiting' ? ' data-agy-sb-state="waiting"' : ''}`
    : '';
  const showDot = (isRun && (!beamEnabled || !hideSpinner)) || c.status === 'error';
  const dotHtml = showDot ? `<span class="chat-dot" data-agy-sb-native-spinner="true"></span>` : '';
  const beamHtml = isRun && beamEnabled ? PT_BEAM_LAYER_HTML : '';
  const subProjHtml = showProjectSub && c.projectName
    ? `<span class="chat-sub-proj"><span class="chat-sub-icon">${ICON_FOLDER}</span><span>${escapeHtml(c.projectName)}</span></span>`
    : '';
  return `
    <button class="chat-item agy-sidebar-row ${showProjectSub ? 'pinned-row' : ''} ${active} ${runCls}"${runAttrs} data-id="${escapeHtml(c.conversationId)}" type="button" title="${escapeHtml(c.title)}">
      ${beamHtml}
      ${dotHtml}
      <span class="chat-main-col">
        <span class="chat-top-line">
          <span class="chat-title">${escapeHtml(c.title)}</span>
          <span class="chat-time">${escapeHtml(formatRelativeTime(c.updatedAtMs, lang()))}</span>
        </span>
        ${subProjHtml}
      </span>
    </button>
  `;
}

// Antigravity-identical Project & Chat Sidebar Tree
function renderSidebarProjects() {
  const listEl = $('session-list');
  if (!listEl) return;
  const projects = state.projects || [];
  if (!projects.length) {
    listEl.innerHTML = `<div class="empty-hint">${escapeHtml(t(lang(), 'noSessions'))}</div>`;
    return;
  }

  const isEn = lang() === 'en';
  const beamEnabled = state.settings?.sidebarRunningBeam !== false;
  const hideSpinner = state.settings?.sidebarHideNativeSpinner !== false;

  // Pinned Conversations section at top (synced from Antigravity app_storage.json)
  let pinnedGroupHtml = '';
  const byId = new Map((state.sessions || []).map(s => [s.conversationId, s]));
  const pinnedList = (state.pinnedIds || []).map(id => byId.get(id)).filter(Boolean);
  if (pinnedList.length) {
    const collapsed = state.collapsedProjects.has('__agy_pinned__') ? 'collapsed' : '';
    pinnedGroupHtml = `
      <div class="proj-group pinned-group ${collapsed}" data-proj-id="__agy_pinned__">
        <button class="proj-header" type="button">
          <span class="proj-chevron">${ICON_CHEVRON}</span>
          <span class="proj-icon">${ICON_PIN}</span>
          <span class="proj-name">${isEn ? 'Pinned' : '已置顶'}</span>
        </button>
        <div class="proj-chats-wrap">
          <div class="proj-chats">
            ${pinnedList.map(c => renderChatRowHtml(c, beamEnabled, hideSpinner, { showProjectSub: true })).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // Optional Powertools "Running" top group when sidebarRunningGroup is enabled
  let runningGroupHtml = '';
  if (state.settings?.sidebarRunningGroup) {
    const runningChats = (state.sessions || []).filter(s => s.isRunning);
    if (runningChats.length) {
      const collapsed = state.collapsedProjects.has('__pt_running__') ? 'collapsed' : '';
      runningGroupHtml = `
        <div class="proj-group pt-run-group ${collapsed}" data-proj-id="__pt_running__">
          <button class="proj-header" type="button">
            <span class="proj-chevron">${ICON_CHEVRON}</span>
            <span class="proj-name">${isEn ? 'Running' : '运行中'}</span>
            <span class="proj-count">${runningChats.length}</span>
          </button>
          <div class="proj-chats-wrap">
            <div class="proj-chats pt-run-list">
              ${runningChats.map(c => renderChatRowHtml(c, beamEnabled, hideSpinner)).join('')}
            </div>
          </div>
        </div>
      `;
    }
  }

  const pinnedSet = new Set(pinnedList.map(c => c.conversationId));
  const html = pinnedGroupHtml + runningGroupHtml + projects.map(proj => {
    const visibleChats = (proj.chats || []).filter(c => !pinnedSet.has(c.conversationId));
    if (!visibleChats.length) return '';
    const collapsed = state.collapsedProjects.has(proj.id) ? 'collapsed' : '';
    const projLabel = proj.isOutside ? (isEn ? 'Other' : '其他对话') : proj.name;
    const chatsHtml = visibleChats.map(c => renderChatRowHtml(c, beamEnabled, hideSpinner)).join('');

    return `
      <div class="proj-group ${collapsed}" data-proj-id="${escapeHtml(proj.id)}">
        <button class="proj-header" type="button">
          <span class="proj-chevron">${ICON_CHEVRON}</span>
          <span class="proj-icon">${ICON_FOLDER}</span>
          <span class="proj-name">${escapeHtml(projLabel)}</span>
        </button>
        <div class="proj-chats-wrap">
          <div class="proj-chats">${chatsHtml}</div>
        </div>
      </div>
    `;
  }).join('');

  listEl.innerHTML = html;

  listEl.querySelectorAll('.proj-header').forEach(btn => {
    btn.addEventListener('click', () => {
      const group = btn.closest('.proj-group');
      const pid = group?.getAttribute('data-proj-id');
      if (!pid) return;
      const willCollapse = !state.collapsedProjects.has(pid);
      if (willCollapse) {
        state.collapsedProjects.add(pid);
        playCloseSound();
      } else {
        state.collapsedProjects.delete(pid);
        playClickSound();
      }
      saveCollapseState();
      group.classList.toggle('collapsed');
    });
  });

  listEl.querySelectorAll('.chat-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      if (id) selectSession(id);
    });
  });
}

// 1:1 aligned with Powertools native-panels.js orb headline, warning & collapsed badge logic
function resolvePowertoolsProgressState(prog = {}, tasks = []) {
  const isEn = lang() === 'en';
  const text = (zh, en) => (isEn ? en : zh);
  const status = prog.status || 'idle';
  const isLive = status === 'running' || status === 'canceling';
  const nowMs = Date.now();
  const phaseElapsedMs = isLive && Number.isFinite(prog.phaseStartedAtMs)
    ? Math.max(prog.phaseElapsedMs || 0, nowMs - prog.phaseStartedAtMs)
    : prog.phaseElapsedMs;
  const waitSec = Number.isFinite(phaseElapsedMs) ? Math.max(0, Math.floor(phaseElapsedMs / 1000)) : 0;
  const waitSuffix = waitSec >= 3 ? ` (${waitSec}s)` : '';

  const stateLabel = status === 'canceling'
    ? text('正在停止', 'Stopping')
    : status === 'running'
      ? text('进行中', 'Running')
      : status === 'error'
        ? text('错误', 'Error')
        : status === 'stopped'
          ? text('已停止', 'Stopped')
          : status === 'complete'
            ? text('已完成', 'Completed')
            : text('等待任务', 'Idle');

  let phaseText = '';
  if (status === 'running' && prog.phase) {
    if (prog.phase === 'subagent') {
      phaseText = (prog.activeSubagentCount || 0) > 1
        ? text(`子智能体运行中（${prog.activeSubagentCount} 个）`, `Subagents running (${prog.activeSubagentCount})`)
        : text(`子智能体运行中${prog.phaseDetail ? `：${prog.phaseDetail}` : ''}`, `Subagent running${prog.phaseDetail ? `: ${prog.phaseDetail}` : ''}`);
    } else if (prog.phase === 'background') {
      phaseText = text('等待后台任务完成', 'Waiting for background tasks');
    } else if (prog.phase === 'waiting') {
      phaseText = text(`等待操作确认${prog.phaseDetail ? `：${prog.phaseDetail}` : ''}`, `Waiting for approval${prog.phaseDetail ? `: ${prog.phaseDetail}` : ''}`);
    } else if (prog.phase === 'retrying' || prog.phase === 'retry') {
      const cnt = Number(prog.retryCount) || 0;
      phaseText = text(`正在重试${cnt > 0 ? `（第 ${cnt} 次）` : ''}`, `Retrying${cnt > 0 ? ` (#${cnt})` : ''}`);
    } else if (prog.phase === 'tool') {
      const activeCall = Array.isArray(prog.recentActivity)
        ? prog.recentActivity.find(a => a && a.status === 'running')
        : null;
      const detail = prog.phaseDetail || activeCall?.label || text('工具', 'tool');
      phaseText = text(`正在执行：${detail}`, `Running: ${detail}`);
    } else if (prog.phase === 'streaming') {
      phaseText = text('正在生成回复', 'Generating response');
    } else if (prog.phaseDetail === 'thinking') {
      phaseText = text(`正在思考${waitSuffix}`, `Thinking${waitSuffix}`);
    } else if (prog.phaseDetail === 'waiting-model') {
      phaseText = text(`等待模型响应${waitSuffix}`, `Waiting for model${waitSuffix}`);
    } else {
      phaseText = text(`思考与响应中${waitSuffix}`, `Thinking${waitSuffix}`);
    }
  }

  const liveSilentMs = isLive && (prog.phase === 'streaming' || prog.phase === 'thinking') && Number.isFinite(prog.silentSinceMs)
    ? Math.max(prog.silentMs || 0, nowMs - prog.silentSinceMs)
    : (isLive && (prog.phase === 'streaming' || prog.phase === 'thinking') && Number.isFinite(prog.silentMs) ? prog.silentMs : null);
  const isStallSuspected = status === 'running' && prog.phase !== 'retrying' && prog.phase !== 'retry' && Number.isFinite(liveSilentMs) && liveSilentMs >= 90000;
  const isWarning = status === 'running' && (prog.phase === 'waiting' || prog.phase === 'retrying' || prog.phase === 'retry' || isStallSuspected);

  const current = (!prog.stale && (prog.current || prog.title))
    || tasks.find(x => x.status === 'running')?.title
    || tasks.find(x => x.status !== 'complete')?.title
    || '';
  const headline = phaseText || current || stateLabel;

  const retryReason = prog.retrySummary
    ? text(prog.retrySummary.zh, prog.retrySummary.en)
    : (typeof prog.retryError === 'string' ? prog.retryError.trim() : '');
  const stallSubText = isStallSuspected ? `${text('疑似静默断流', 'Possible stream stall')} (${formatClock(liveSilentMs)})` : '';
  const focusText = status === 'running' && !prog.stale && typeof prog.focus === 'string' ? prog.focus.trim() : '';
  const showFocusSub = Boolean(focusText && focusText !== String(headline || '').trim());
  const subText = status === 'running' && (prog.phase === 'retrying' || prog.phase === 'retry') && retryReason
    ? retryReason
    : (stallSubText || (showFocusSub ? focusText : ''));

  const shortLive = prog.phase === 'waiting'
    ? text('等待确认', 'Approval')
    : (prog.phase === 'retrying' || prog.phase === 'retry')
      ? text('重试中', 'Retrying')
      : isStallSuspected
        ? text('疑似断流', 'Possible stall')
        : prog.phase === 'subagent'
          ? text('子智能体', 'Subagent')
          : prog.phase === 'background'
            ? text('后台任务', 'Background')
            : stateLabel;

  const pillTone = isWarning ? 'warn' : (status === 'error' ? 'danger' : (isLive ? 'running' : ''));
  const headingTone = status === 'error' ? 'error' : (isWarning ? 'warning' : '');

  return { headline, subText, shortLive, pillTone, headingTone, isWarning, isLive, isStallSuspected };
}

function buildPhaseHeading(prog) {
  return resolvePowertoolsProgressState(prog).headline;
}

const ICON_CHEVRON = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 6.25L8 9.75l3.5-3.5"/></svg>`;
const ICON_FOLDER = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6a1 1 0 0 1 .76.35l.88 1.05a1 1 0 0 0 .76.35h4A1.5 1.5 0 0 1 14 6.25v5.25A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5v-7z"/></svg>`;
const ICON_PIN = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9.8 2.6l3.6 3.6-1.1 1.1-1-.2-2.2 2.2.3 2.1-1 1-2.5-2.5-3.2 3.2-.6-.6 3.2-3.2-2.5-2.5 1-1 2.1.3 2.2-2.2-.2-1 1.1-1.1z"/></svg>`;
const STEP_ICON_DONE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.3 2.3 4.8-5.2"/></svg>`;
const STEP_ICON_RUN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.22-8.56"/></svg>`;
const STEP_ICON_PAUSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="9" y1="7" x2="9" y2="17"/><line x1="15" y1="7" x2="15" y2="17"/></svg>`;
const STEP_ICON_FAIL = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12.5"/><circle cx="12" cy="16" r="0.8" fill="currentColor"/></svg>`;
const STEP_ICON_SKIP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="8.5" opacity="0.55"/><line x1="6.5" y1="17.5" x2="17.5" y2="6.5" opacity="0.65"/></svg>`;
const STEP_ICON_PEND = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5" opacity="0.55"/></svg>`;

// Strictly aligned with Powertools native Overview panel layout
function renderTaskProgressCard() {
  const el = $('card-task-progress');
  if (!el) return;
  const s = state.activeSession;
  if (!s) {
    el.innerHTML = `<div class="empty-hint">${escapeHtml(t(lang(), 'noSessions'))}</div>`;
    return;
  }

  const prog = s.progress || {};
  const isEn = lang() === 'en';
  const acts = Array.isArray(prog.recentActivity) ? prog.recentActivity : [];
  const tasks = !prog.stale && Array.isArray(prog.tasks) ? prog.tasks : [];
  const toolCalls = prog.toolCount ?? acts.length;
  const showOrb = state.settings?.progressOrb !== false;
  const showToolDetails = state.settings?.toolDetails !== false;
  const showTiming = state.settings?.timing !== false;
  const showOverviewQuota = state.settings?.overviewQuota !== false;

  const hasTasks = tasks.length > 0;
  const completedCount = tasks.filter(x => x.status === 'complete').length;
  const pct = hasTasks ? Math.round((completedCount / tasks.length) * 100) : null;
  const badgeCount = hasTasks ? `${completedCount}/${tasks.length}` : '';
  const ptState = resolvePowertoolsProgressState(prog, tasks);
  const heading = ptState.headline;

  const railDots = 16;
  const dotRailHtml = hasTasks ? `
    <div class="tp-dot-rail">
      <div class="tp-dot-rail-fill" style="width:${pct}%"></div>
      <div class="tp-dot-rail-dots">
        ${Array.from({ length: railDots }, (_, i) => {
          const isDone = ((i + 0.5) / railDots) * 100 <= pct;
          return `<span class="tp-dot-rail-dot ${isDone ? 'done' : ''}"></span>`;
        }).join('')}
      </div>
    </div>
  ` : '';

  const stepsHtml = hasTasks ? `
    <div class="tp-steps">
      ${tasks.map(item => {
        const isPausedTask = item.status === 'running' && !ptState.isLive;
        const icon = item.status === 'complete'
          ? STEP_ICON_DONE
          : item.status === 'running'
            ? (isPausedTask ? STEP_ICON_PAUSE : STEP_ICON_RUN)
            : item.status === 'failed'
              ? STEP_ICON_FAIL
              : item.status === 'skipped'
                ? STEP_ICON_SKIP
                : STEP_ICON_PEND;
        return `
          <div class="tp-step-row ${escapeHtml(item.status)} ${isPausedTask ? 'paused' : ''}">
            <span class="tp-step-icon">${icon}</span>
            <span>${escapeHtml(item.title)}</span>
          </div>
        `;
      }).join('')}
    </div>
  ` : '';

  const fmtToolDur = ms => {
    if (!Number.isFinite(ms) || ms < 0) return '—';
    if (ms >= 60000) return formatDuration(ms);
    return `${(Math.max(100, ms) / 1000).toFixed(1)}s`;
  };

  const timelineHtml = (showToolDetails && acts.length > 0) ? `
    <div class="tp-timeline">
      ${acts.map(a => {
        const isErr = a.status === 'error' || Boolean(a.isError);
        const dotCls = a.status === 'running' ? 'running' : (isErr ? 'error' : '');
        const runText = isEn ? 'Running' : '执行中';
        return `
        <div class="tp-tl-row ${isErr ? 'error' : ''}" title="${escapeHtml(a.detail || a.label)}">
          <span class="tp-tl-dot ${dotCls}"></span>
          <span class="tp-tl-label">${escapeHtml(a.label)}</span>
          <span class="tp-tl-dur">${showTiming ? (a.status === 'running' ? runText : escapeHtml(fmtToolDur(a.durationMs))) : ''}</span>
        </div>`;
      }).join('')}
    </div>
  ` : '';

  // Compact Quota section inside card footer (collapsed: 1st pill = Gemini weekly, 2nd pill = Claude weekly)
  const qGroups = showOverviewQuota ? getVisibleQuotaGroups() : [];
  let minWeeklyPct = null;
  let minWeeklyBucket = null;
  for (const g of qGroups) {
    const wb = g.weekly || g.short;
    if (wb?.remainingPercent != null && Number.isFinite(wb.remainingPercent)) {
      if (minWeeklyPct == null || wb.remainingPercent < minWeeklyPct) {
        minWeeklyPct = wb.remainingPercent;
        minWeeklyBucket = wb;
      }
    }
  }
  const renderCollapsedQuotaPill = (group, fallbackLabel) => {
    const wb = group?.weekly || group?.short || null;
    const pct = wb?.remainingPercent != null && Number.isFinite(wb.remainingPercent)
      ? Math.round(wb.remainingPercent)
      : 100;
    const cls = pct <= 15 ? 'danger' : (pct <= 35 ? 'warn' : '');
    const resetIn = wb?.resetTimeMs ? formatResetIn(wb.resetTimeMs, isEn) : '';
    const tip = `${fallbackLabel} 7d · ${pct}%${resetIn ? ` · ${resetIn}` : ''}`;
    return `<span class="tp-collapsed-pill ${cls}" title="${escapeHtml(tip)}">${pct}%</span>`;
  };
  const geminiGroup = qGroups.find(g => g?.key === 'gemini') || qGroups[0] || null;
  const claudeGroup = qGroups.find(g => g?.key === 'claude') || null;
  const collapsedQuotaPills = [];
  if (geminiGroup) collapsedQuotaPills.push(renderCollapsedQuotaPill(geminiGroup, 'Gemini'));
  if (claudeGroup && claudeGroup !== geminiGroup) collapsedQuotaPills.push(renderCollapsedQuotaPill(claudeGroup, 'Claude/GPT'));
  const quotaCollapsedReset = minWeeklyBucket?.resetTimeMs ? formatResetIn(minWeeklyBucket.resetTimeMs, isEn) : '';

  const compactQuotaHtml = qGroups.length ? `
    <div class="tp-quota-section">
      <button id="tp-quota-toggle" class="tp-quota-bar ${state.quotaExpanded ? '' : 'collapsed'}" type="button" aria-expanded="${state.quotaExpanded ? 'true' : 'false'}">
        <span class="tp-quota-head">
          <span class="tp-title">${isEn ? 'Quota' : '额度'}</span>
          <span id="tp-quota-count" class="tp-quota-count" ${state.quotaExpanded ? '' : 'hidden'}>${qGroups.length}</span>
          <span id="tp-quota-pill" class="tp-collapsed-quota-pills" ${state.quotaExpanded ? 'hidden' : ''}>${collapsedQuotaPills.join('')}</span>
        </span>
        <span id="tp-quota-reset" class="tp-quota-collapsed-reset" ${state.quotaExpanded || !quotaCollapsedReset ? 'hidden' : ''}>${escapeHtml(quotaCollapsedReset)}</span>
      </button>
      <div id="tp-quota-collapse" class="tp-collapse-wrap ${state.quotaExpanded ? '' : 'collapsed'}">
        <div class="tp-collapse-inner tp-quota-body">
          ${qGroups.map(g => {
            const shortName = g.key === 'gemini' ? 'Gemini' : (g.key === 'claude' ? 'Claude/GPT' : (g.key === 'argon' ? 'Argon' : g.title));
            const renderPill = (winLabel, b) => {
              const v = b?.remainingPercent != null ? Math.round(b.remainingPercent) : 100;
              const cls = v <= 15 ? 'danger' : (v <= 35 ? 'warn' : '');
              const resetIn = b?.resetTimeMs ? formatResetIn(b.resetTimeMs, isEn) : '';
              const resetTitle = b?.resetTimeMs ? `${winLabel} · ${v}% · ${resetIn || formatResetDate(b.resetTimeMs)}` : `${winLabel} · ${v}%`;
              return `
                <span class="tp-qpill" title="${escapeHtml(resetTitle)}">
                  <span class="tp-qpill-win">${winLabel}</span>
                  <span class="tp-qpill-val ${cls}">${v}%</span>
                  <span class="tp-qpill-bar"><span class="tp-qpill-bar-fill ${cls}" style="width:${Math.max(0, Math.min(100, v))}%"></span></span>
                </span>
              `;
            };
            const pills = [];
            if (g.short) pills.push(renderPill('5h', g.short));
            if (g.weekly) pills.push(renderPill('7d', g.weekly));
            if (!pills.length && Array.isArray(g.buckets)) {
              for (const b of g.buckets) {
                pills.push(renderPill(b.windowLabel || b.window || '100%', b));
              }
            }
            return `
              <div class="tp-quota-row">
                <span class="tp-quota-name">${escapeHtml(shortName)}</span>
                <div class="tp-quota-pills">
                  ${pills.join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  ` : '';

  const collapsedProgText = showTiming && Number.isFinite(prog.elapsedMs)
    ? `${ptState.shortLive} ${formatClock(prog.elapsedMs)}`
    : ptState.shortLive;
  const collapsedProgTone = ptState.pillTone;

  if (!el.querySelector('#tp-body-slot')) {
    el.innerHTML = `
      <div class="tp-head" id="tp-progress-toggle" role="button" tabindex="0" aria-expanded="true">
        <div class="tp-head-left">
          <span class="tp-title" id="tp-title-label"></span>
          <span class="tp-count-badge" id="tp-count-badge"></span>
          <span class="tp-collapsed-pill" id="tp-head-elapsed" hidden></span>
        </div>
        <span class="tp-session-tag" id="tp-session-tag"></span>
      </div>
      <div id="tp-main-collapse" class="tp-collapse-wrap">
        <div class="tp-collapse-inner">
          <div class="tp-orb-row">
            <canvas id="pt-orb-canvas" class="tp-orb-canvas" width="84" height="84"></canvas>
            <div class="tp-orb-text-col">
              <div class="tp-phase-text" id="tp-phase-heading"></div>
              <div class="tp-phase-sub" id="tp-phase-sub" hidden></div>
            </div>
            <div class="tp-pct-text" id="tp-pct-text"></div>
          </div>
          <div id="tp-body-slot"></div>
          <div class="tp-foot">
            <button id="tp-tools-toggle" class="tp-tools-toggle" type="button" aria-expanded="true">
              <span id="tp-tool-calls"></span>
              <span class="tp-tools-chevron">${ICON_CHEVRON}</span>
            </button>
            <span id="live-elapsed"></span>
          </div>
          <div id="tp-timeline-wrap" class="tp-collapse-wrap">
            <div id="tp-timeline-slot" class="tp-collapse-inner"></div>
          </div>
        </div>
      </div>
      <div id="tp-quota-slot"></div>
    `;
    const onToggleProg = () => {
      state.progressExpanded = !state.progressExpanded;
      saveCollapseState();
      if (state.progressExpanded) playClickSound(); else playCloseSound();
      const head = $('tp-progress-toggle');
      const wrap = $('tp-main-collapse');
      const badge = $('tp-count-badge');
      const pill = $('tp-head-elapsed');
      if (head) {
        head.classList.toggle('collapsed', !state.progressExpanded);
        head.setAttribute('aria-expanded', state.progressExpanded ? 'true' : 'false');
      }
      if (wrap) wrap.classList.toggle('collapsed', !state.progressExpanded);
      if (badge) badge.hidden = !state.progressExpanded || !badge.textContent;
      if (pill) pill.hidden = state.progressExpanded;
      scheduleFitHeight(state.progressExpanded ? 0 : 390);
    };
    $('tp-progress-toggle')?.addEventListener('click', onToggleProg);
    $('tp-tools-toggle')?.addEventListener('click', () => {
      state.toolsExpanded = !state.toolsExpanded;
      saveCollapseState();
      if (state.toolsExpanded) playClickSound(); else playCloseSound();
      const btn = $('tp-tools-toggle');
      const wrap = $('tp-timeline-wrap');
      if (btn) {
        btn.classList.toggle('collapsed', !state.toolsExpanded);
        btn.setAttribute('aria-expanded', state.toolsExpanded ? 'true' : 'false');
      }
      if (wrap) wrap.classList.toggle('collapsed', !state.toolsExpanded);
      scheduleFitHeight(state.toolsExpanded ? 0 : 390);
    });
  }

  $('tp-title-label').textContent = isEn ? 'Task progress' : '任务进度';
  const badgeEl = $('tp-count-badge');
  if (badgeEl) {
    badgeEl.textContent = badgeCount;
    badgeEl.hidden = !state.progressExpanded || !badgeCount;
  }
  const tagEl = $('tp-session-tag');
  tagEl.textContent = s.title || '';
  tagEl.title = s.title || '';
  const phaseEl = $('tp-phase-heading');
  if (phaseEl) {
    phaseEl.textContent = heading;
    phaseEl.className = `tp-phase-text ${ptState.headingTone}`;
  }
  const subEl = $('tp-phase-sub');
  if (subEl) {
    subEl.textContent = ptState.subText || '';
    subEl.title = ptState.subText || '';
    subEl.style.color = ptState.isStallSuspected ? 'var(--warn)' : '';
    subEl.hidden = !ptState.subText;
  }
  $('tp-pct-text').textContent = pct != null ? `${pct}%` : '';
  $('tp-body-slot').innerHTML = hasTasks ? (dotRailHtml + stepsHtml) : '';
  $('tp-tool-calls').textContent = `${isEn ? 'Tool calls' : '工具调用'} ${toolCalls}`;
  const progBtn = $('tp-progress-toggle');
  const progWrap = $('tp-main-collapse');
  if (progBtn) {
    progBtn.classList.toggle('collapsed', !state.progressExpanded);
    progBtn.setAttribute('aria-expanded', state.progressExpanded ? 'true' : 'false');
  }
  if (progWrap) progWrap.classList.toggle('collapsed', !state.progressExpanded);
  const canToggleTools = Boolean(timelineHtml);
  const toggleBtn = $('tp-tools-toggle');
  if (toggleBtn) {
    toggleBtn.classList.toggle('collapsed', !state.toolsExpanded);
    toggleBtn.classList.toggle('plain-label', !canToggleTools);
    toggleBtn.disabled = !canToggleTools;
    toggleBtn.setAttribute('aria-expanded', (canToggleTools && state.toolsExpanded) ? 'true' : 'false');
  }
  const tlWrap = $('tp-timeline-wrap');
  if (tlWrap) {
    tlWrap.classList.toggle('collapsed', !state.toolsExpanded || !canToggleTools);
  }
  const liveElapsedMs = ptState.isLive && Number.isFinite(prog.startedAtMs)
    ? Math.max(prog.elapsedMs || 0, Date.now() - prog.startedAtMs)
    : prog.elapsedMs;
  $('live-elapsed').textContent = showTiming ? `${isEn ? 'Elapsed' : '用时'} ${formatClock(liveElapsedMs)}` : '';
  const headElapsedEl = $('tp-head-elapsed');
  if (headElapsedEl) {
    headElapsedEl.textContent = collapsedProgText;
    headElapsedEl.className = `tp-collapsed-pill ${collapsedProgTone}`;
    headElapsedEl.hidden = state.progressExpanded;
  }
  $('tp-timeline-slot').innerHTML = timelineHtml;
  $('tp-quota-slot').innerHTML = compactQuotaHtml;
  $('tp-quota-toggle')?.addEventListener('click', () => {
    state.quotaExpanded = !state.quotaExpanded;
    saveCollapseState();
    if (state.quotaExpanded) playClickSound(); else playCloseSound();
    const btn = $('tp-quota-toggle');
    const wrap = $('tp-quota-collapse');
    const countEl = $('tp-quota-count');
    const pill = $('tp-quota-pill');
    const resetEl = $('tp-quota-reset');
    if (btn) {
      btn.classList.toggle('collapsed', !state.quotaExpanded);
      btn.setAttribute('aria-expanded', state.quotaExpanded ? 'true' : 'false');
    }
    if (wrap) wrap.classList.toggle('collapsed', !state.quotaExpanded);
    if (countEl) countEl.hidden = !state.quotaExpanded;
    if (pill) pill.hidden = state.quotaExpanded;
    if (resetEl) resetEl.hidden = state.quotaExpanded || !resetEl.textContent;
    scheduleFitHeight(state.quotaExpanded ? 0 : 390);
  });
  scheduleFitHeight();

  const canvas = $('pt-orb-canvas');
  if (canvas) {
    canvas.hidden = !showOrb;
    if (showOrb) {
      orbCtrl.attach(canvas, {
        status: prog.status || 'idle',
        phase: prog.phase || '',
        phaseDetail: prog.phaseDetail || '',
        recentActivity: acts
      });
    }
  }
}

// Screenshot 2: Quota Cards (Model family cards with Weekly + 5-hour side-by-side)
function renderQuotaCards() {
  const wrap = $('quota-cards-wrap');
  if (!wrap) return;
  if (state.settings?.overviewQuota === false) {
    wrap.hidden = true;
    wrap.innerHTML = '';
    return;
  }
  wrap.hidden = false;
  const groups = getVisibleQuotaGroups();
  const isEn = lang() === 'en';

  if (!groups.length) {
    wrap.innerHTML = `<div class="agy-card"><div class="empty-hint">${escapeHtml(t(lang(), 'noQuota'))}</div></div>`;
    return;
  }

  const renderCol = (label, bucket) => {
    const pct = bucket?.remainingPercent;
    const hasPct = pct != null && Number.isFinite(pct);
    const barPct = hasPct ? Math.max(0, Math.min(100, pct)) : 100;
    const barCls = hasPct && pct <= 15 ? 'danger' : (hasPct && pct <= 35 ? 'warn' : '');
    const tokText = bucket?.observedTokens != null ? fmtTok(bucket.observedTokens) : '-';
    const costText = bucket?.observedCost != null ? fmtUsd(bucket.observedCost) : '-';
    const resetStr = bucket?.resetTimeMs ? formatResetDate(bucket.resetTimeMs) : '';

    return `
      <div class="quota-col">
        <div class="quota-col-head">
          <span class="quota-col-label">${escapeHtml(label)}</span>
          <span class="quota-col-pct">${hasPct ? `${pct.toFixed(1)}%` : '100.0%'}</span>
        </div>
        <div class="quota-track">
          <div class="quota-fill ${barCls}" style="width:${barPct}%"></div>
        </div>
        <div class="quota-col-foot">
          <span class="quota-metrics">
            <span class="quota-metric">${ICON_STACKS}<span>${escapeHtml(tokText)}</span></span>
            <span class="quota-metric">${ICON_RECEIPT}<span>${escapeHtml(costText)}</span></span>
          </span>
          <span>${escapeHtml(resetStr)}</span>
        </div>
      </div>
    `;
  };

  wrap.innerHTML = groups.map(g => `
    <div class="agy-card">
      <h3 class="quota-family-title">${escapeHtml(g.title)}</h3>
      <div class="quota-pair-grid">
        ${renderCol(isEn ? 'Weekly limit' : '每周额度', g.weekly)}
        ${renderCol(isEn ? '5-hour limit' : '5 小时额度', g.short)}
      </div>
    </div>
  `).join('');
}

function renderBackgroundTasks() {
  const bgEl = $('card-bg-tasks');
  if (!bgEl) return;
  const isEn = lang() === 'en';
  const bgList = (state.sessions || []).filter(
    s => s && (s.isRunning || s.status === 'running' || s.status === 'canceling')
  );

  if (!bgList.length) {
    bgEl.hidden = true;
    bgEl.innerHTML = '';
    return;
  }

  bgEl.hidden = false;
  const firstActive = bgList.find(b => b.conversationId === state.activeSessionId) || bgList[0];
  bgEl.innerHTML = `
    <div id="bg-tasks-toggle" class="tp-head ${state.activeTasksExpanded ? '' : 'collapsed'}" role="button" tabindex="0" aria-expanded="${state.activeTasksExpanded ? 'true' : 'false'}">
      <div class="tp-head-left">
        <span class="tp-title">${isEn ? 'Active Tasks' : '进行中任务'}</span>
        <span class="tp-count-badge">${bgList.length}</span>
      </div>
      <span id="bg-tasks-tag" class="tp-session-tag" ${state.activeTasksExpanded ? 'hidden' : ''}>${escapeHtml(firstActive?.title || '')}</span>
    </div>
    <div id="bg-tasks-collapse" class="tp-collapse-wrap ${state.activeTasksExpanded ? '' : 'collapsed'}">
      <div class="tp-collapse-inner">
        <div class="bg-task-list">
          ${bgList.map(b => {
            const isActive = b.conversationId === state.activeSessionId;
            const phaseLabel = b.phase === 'subagent'
              ? ((b.activeSubagentCount || 0) > 1
                  ? (isEn ? `Subagents (${b.activeSubagentCount})` : `子智能体（${b.activeSubagentCount} 个）`)
                  : (isEn ? `Subagent${b.phaseDetail ? `: ${b.phaseDetail}` : ''}` : `子智能体${b.phaseDetail ? `：${b.phaseDetail}` : ''}`))
              : (b.phase === 'background'
                  ? (isEn ? 'Background' : '后台任务')
                  : (b.phase === 'waiting'
                      ? (isEn ? 'Waiting' : '等待确认')
                      : (b.phase || (isEn ? 'Running' : '运行中'))));
            const sub = [
              b.projectName,
              phaseLabel,
              b.totalTasks > 0 ? `${b.completedTasks}/${b.totalTasks}` : ''
            ].filter(Boolean).join(' · ');
            const elapsedText = Number.isFinite(b.elapsedMs) ? formatClock(b.elapsedMs) : '';
            return `
              <button class="bg-task-row ${isActive ? 'active' : ''}" data-bg-id="${escapeHtml(b.conversationId)}" type="button">
                <div class="bg-task-left">
                  <span class="tp-tl-dot running"></span>
                  <div class="bg-task-info">
                    <span class="bg-task-title">${escapeHtml(b.title)}</span>
                    <span class="bg-task-sub">${escapeHtml(sub)}</span>
                  </div>
                </div>
                ${elapsedText ? `<span class="bg-task-right">${escapeHtml(elapsedText)}</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  $('bg-tasks-toggle')?.addEventListener('click', () => {
    state.activeTasksExpanded = !state.activeTasksExpanded;
    saveCollapseState();
    if (state.activeTasksExpanded) playClickSound(); else playCloseSound();
    const btn = $('bg-tasks-toggle');
    const wrap = $('bg-tasks-collapse');
    const tag = $('bg-tasks-tag');
    if (btn) {
      btn.classList.toggle('collapsed', !state.activeTasksExpanded);
      btn.setAttribute('aria-expanded', state.activeTasksExpanded ? 'true' : 'false');
    }
    if (wrap) wrap.classList.toggle('collapsed', !state.activeTasksExpanded);
    if (tag) tag.hidden = state.activeTasksExpanded;
    scheduleFitHeight(state.activeTasksExpanded ? 0 : 390);
  });

  bgEl.querySelectorAll('.bg-task-row').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-bg-id');
      if (id) selectSession(id);
    });
  });
  scheduleFitHeight();
}

function renderOverviewView() {
  const ov = state.overview;
  const pillsEl = $('range-pills');
  const metaEl = $('overview-meta');
  const kpiEl = $('overview-kpis');
  const trendEl = $('card-trend');
  const modelsEl = $('card-models');
  const projectsEl = $('card-projects');

  if (pillsEl && !pillsEl.dataset.wheelBound) {
    pillsEl.dataset.wheelBound = '1';
    pillsEl.setAttribute('data-no-drag', 'true');
    pillsEl.addEventListener('wheel', e => {
      if (pillsEl.scrollWidth <= pillsEl.clientWidth) return;
      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX) && e.deltaY !== 0) {
        e.preventDefault();
        e.stopPropagation();
        pillsEl.scrollLeft += e.deltaY * 0.5;
      }
    }, { passive: false });

    // Press-and-drag horizontal scrolling on range-pills (with 5px threshold so click still switches range)
    let pillDrag = null;
    let suppressPillClickUntil = 0;
    pillsEl.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      pillDrag = { x: e.clientX, startScroll: pillsEl.scrollLeft, moved: false };
    });
    window.addEventListener('pointermove', e => {
      if (!pillDrag) return;
      if ((e.buttons & 1) === 0) {
        pillsEl.classList.remove('dragging');
        pillDrag = null;
        return;
      }
      const dx = e.clientX - pillDrag.x;
      if (!pillDrag.moved && Math.abs(dx) >= 5) {
        pillDrag.moved = true;
        pillsEl.classList.add('dragging');
      }
      if (pillDrag.moved) {
        pillsEl.scrollLeft = pillDrag.startScroll - dx;
      }
    });
    const endPillDrag = () => {
      if (pillDrag?.moved) suppressPillClickUntil = Date.now() + 260;
      pillsEl.classList.remove('dragging');
      pillDrag = null;
    };
    window.addEventListener('pointerup', endPillDrag);
    window.addEventListener('pointercancel', endPillDrag);
    pillsEl.addEventListener('click', e => {
      if (Date.now() < suppressPillClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }

  const activeRange = state.overviewRange || ov?.rangePreset || state.settings?.overviewRange || 'weeklyQuota';
  pillsEl.innerHTML = (state.overviewRangeOptions || []).map(r => `
    <button class="range-pill ${r === activeRange ? 'active' : ''}" data-range="${escapeHtml(r)}" type="button">
      ${escapeHtml(t(lang(), `ranges.${r}`))}
    </button>
  `).join('');
  pillsEl.querySelectorAll('.range-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      const r = btn.getAttribute('data-range');
      if (r && r !== state.overviewRange) selectOverviewRange(r);
    });
  });

  if (!ov) return;

  const tot = ov.totals || {};
  metaEl.innerHTML = `<span>${escapeHtml(ov.pricingMode === 'promo' ? t(lang(), 'pricingPromo') : t(lang(), 'pricingStandard'))} · ${escapeHtml(state.settings?.currency || 'USD')}</span>`;

  kpiEl.innerHTML = `
    <div class="kpi-card">
      <span class="kpi-label">${escapeHtml(t(lang(), 'kpiRequests'))}</span>
      <span class="kpi-value">${(tot.requests || 0).toLocaleString('en-US')}</span>
      <span class="kpi-sub">${escapeHtml(t(lang(), 'successCount'))} ${tot.success || 0} · ${escapeHtml(t(lang(), 'errorCount'))} ${tot.errors || 0}</span>
    </div>
    <div class="kpi-card">
      <span class="kpi-label">${escapeHtml(t(lang(), 'kpiTokens'))}</span>
      <span class="kpi-value">${fmtTok(tot.tokens || 0)}</span>
      <span class="kpi-sub">${fmtTok(tot.inputTokens || 0)} in · ${fmtTok(tot.outputTokens || 0)} out</span>
    </div>
    <div class="kpi-card">
      <span class="kpi-label">${escapeHtml(t(lang(), 'kpiCacheHit'))}</span>
      <span class="kpi-value">${tot.cacheHitPercent != null ? `${tot.cacheHitPercent}%` : '—'}</span>
      <span class="kpi-sub">${escapeHtml(t(lang(), 'cacheSaved'))} ${escapeHtml(fmtUsd(tot.cacheSavingsUsd || 0))}</span>
    </div>
    <div class="kpi-card">
      <span class="kpi-label">${escapeHtml(t(lang(), 'kpiCost'))}</span>
      <span class="kpi-value">${escapeHtml(fmtUsd(tot.costUsd))}</span>
      <span class="kpi-sub">${escapeHtml(t(lang(), 'ttftAvg'))} ${formatDuration(tot.avgTtftMs)}</span>
    </div>
  `;

  const pts = ov.points || [];
  const maxTok = Math.max(1, ...pts.map(p => p.tokens || 0));
  const barW = 100 / Math.max(1, pts.length);
  trendEl.innerHTML = `
    <div class="card-header"><h3 class="card-title">${escapeHtml(t(lang(), 'trendTitle'))}</h3><span class="card-sub">${fmtTok(tot.tokens || 0)}</span></div>
    <svg class="trend-svg" viewBox="0 0 100 40" preserveAspectRatio="none">
      ${pts.map((p, i) => {
        const h = Math.max(1.5, ((p.tokens || 0) / maxTok) * 36);
        return `<rect x="${(i * barW + barW * 0.14).toFixed(2)}" y="${(39 - h).toFixed(2)}" width="${Math.max(0.5, barW * 0.72).toFixed(2)}" height="${h.toFixed(2)}" rx="0.8" fill="var(--primary)" opacity="${p.tokens > 0 ? '0.85' : '0.16'}"></rect>`;
      }).join('')}
    </svg>
  `;

  const mDist = ov.modelDistribution || [];
  const mTotal = Math.max(1, mDist.reduce((s, m) => s + (m.tokens || 0), 0));
  modelsEl.innerHTML = `
    <div class="card-header"><h3 class="card-title">${escapeHtml(t(lang(), 'modelsTitle'))}</h3><span class="card-sub">${(ov.models || []).length}</span></div>
    ${mDist.length ? `
      <div class="dist-stack">${mDist.map((m, i) => `<div class="dist-seg" style="width:${((m.tokens || 0) / mTotal * 100).toFixed(2)}%;background:${CHART_COLORS[i % CHART_COLORS.length]}"></div>`).join('')}</div>
      <div class="dist-list">${mDist.map((m, i) => `
        <div class="dist-row">
          <div class="dist-left"><span class="dist-dot" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span><span class="dist-name">${escapeHtml(m.id === '__other__' ? t(lang(), 'other') : m.id)}</span></div>
          <div class="dist-right"><strong>${fmtTok(m.tokens)}</strong><span>${((m.tokens || 0) / mTotal * 100).toFixed(1)}%</span><span>${escapeHtml(fmtUsd(m.cost))}</span></div>
        </div>`).join('')}</div>
    ` : `<div class="empty-hint">${escapeHtml(t(lang(), 'noData'))}</div>`}
  `;

  const pDist = ov.projectDistribution || [];
  const pTotal = Math.max(1, pDist.reduce((s, p) => s + (p.tokens || 0), 0));
  projectsEl.innerHTML = `
    <div class="card-header"><h3 class="card-title">${escapeHtml(t(lang(), 'projectsTitle'))}</h3><span class="card-sub">${(ov.projects || []).length}</span></div>
    ${pDist.length ? `
      <div class="dist-stack">${pDist.map((p, i) => `<div class="dist-seg" style="width:${((p.tokens || 0) / pTotal * 100).toFixed(2)}%;background:${CHART_COLORS[i % CHART_COLORS.length]}"></div>`).join('')}</div>
      <div class="dist-list">${pDist.map((p, i) => {
        const name = p.isOther ? t(lang(), 'other') : (p.unassigned ? t(lang(), 'unassigned') : (p.displayName || p.name));
        return `<div class="dist-row">
          <div class="dist-left"><span class="dist-dot" style="background:${CHART_COLORS[i % CHART_COLORS.length]}"></span><span class="dist-name">${escapeHtml(name)}</span></div>
          <div class="dist-right"><strong>${fmtTok(p.tokens)}</strong><span>${((p.tokens || 0) / pTotal * 100).toFixed(1)}%</span><span>${escapeHtml(fmtUsd(p.cost))}</span></div>
        </div>`;
      }).join('')}</div>
    ` : `<div class="empty-hint">${escapeHtml(t(lang(), 'noData'))}</div>`}
  `;
}

async function loadLocalLanInfo() {
  if (!state.isLocal) return;
  try {
    state.localInfo = await apiGet('/api/local/info');
    renderLanView();
  } catch {}
}

function renderLanView() {
  const shareEl = $('card-lan-share');
  const pushEl = $('card-lan-push');
  if (!shareEl || !pushEl) return;
  const info = state.localInfo;
  // Use Chinese only when Powertools language is explicitly Chinese; English for all other languages
  const isZh = /^zh/i.test(String(state.settings?.language || ''));
  if (!info) {
    shareEl.innerHTML = `<div class="empty-hint">${escapeHtml(isZh ? '加载中…' : 'Loading…')}</div>`;
    return;
  }
  const list = info.lanUrls?.length
    ? info.lanUrls
    : [{ name: 'Local', ip: '127.0.0.1', url: info.localUrl, qrUrl: info.localUrl }];
  if (state.lanIfaceIdx >= list.length) state.lanIfaceIdx = 0;
  const cur = list[state.lanIfaceIdx];

  const fwCmd = `netsh advfirewall firewall add rule name="Agy Pulse" dir=in action=allow protocol=TCP localport=${info.port}`;
  const ICON_COPY = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  const ICON_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;

  shareEl.innerHTML = `
    <div class="card-header">
      <h3 class="card-title">${isZh ? '局域网扫码访问' : 'LAN QR Access'}</h3>
      <span class="tp-count-badge">:${info.port}</span>
    </div>
    <div class="lan-grid">
      <div class="lan-qr-box">
        <img src="/api/local/qr.svg?url=${encodeURIComponent(cur.qrUrl)}" alt="LAN QR Code" />
      </div>
      <div class="lan-info">
        <span class="lan-field-label">${isZh ? '局域网网卡（手机请连接同一 Wi-Fi）' : 'Network Interface (connect phone to the same Wi-Fi)'}</span>
        <select id="lan-iface-sel" class="lan-select">
          ${list.map((x, i) => `<option value="${i}" ${i === state.lanIfaceIdx ? 'selected' : ''}>${escapeHtml(x.name)} (${escapeHtml(x.ip)})</option>`).join('')}
        </select>
        <span class="lan-field-label">${isZh ? '6 位配对码（扫码直连自动免输）' : '6-Digit Pair Code (auto-paired via QR scan)'}</span>
        <div class="lan-code">${info.authEnabled ? escapeHtml(info.pairCode) : (isZh ? '免密模式' : 'Open Access')}</div>
        <div class="lan-url-box">${escapeHtml(cur.qrUrl)}</div>
        <div class="lan-actions">
          <button id="lan-copy-btn" class="agy-btn primary" type="button">${isZh ? '复制扫码链接' : 'Copy QR Link'}</button>
          <button id="lan-rotate-btn" class="agy-btn" type="button">${isZh ? '刷新配对码' : 'Rotate Code'}</button>
          <button id="lan-auth-btn" class="agy-btn" type="button">${info.authEnabled ? (isZh ? '关闭配对保护' : 'Disable Auth') : (isZh ? '开启配对保护' : 'Enable Auth')}</button>
        </div>
      </div>
    </div>
  `;

  pushEl.innerHTML = `
    <div class="card-header">
      <div class="card-title-group">
        <h3 class="card-title">${isZh ? '任务完成推送' : 'Task Completion Push'}</h3>
        <span class="card-title-sub">${isZh ? '锁屏 / 静音提醒' : 'Lock-screen / Silent Alerts'}</span>
      </div>
      <span class="card-sub nowrap">${isZh ? 'Bark · ntfy · 飞书 · 钉钉 · 企微' : 'Bark · ntfy · Webhook'}</span>
    </div>
    <div class="lan-info">
      <div class="lan-push-row">
        <input id="lan-push-input" class="lan-input" type="url" value="${escapeHtml(info.pushUrl || '')}" placeholder="${isZh ? 'https://api.day.app/你的BarkKey 或 https://ntfy.sh/你的主题' : 'https://api.day.app/YourBarkKey or https://ntfy.sh/topic'}" />
        <button id="lan-push-save" class="agy-btn primary" type="button">${isZh ? '保存' : 'Save'}</button>
        <button id="lan-push-test" class="agy-btn" type="button">${isZh ? '测试推送' : 'Test Push'}</button>
      </div>
      <div class="lan-hint">
        <div>${isZh
          ? '配置后，即使关闭本窗口或手机锁屏静音，只要任务栏托盘仍在运行，任务完成时就会自动推送通知到手机。<br/>若手机扫码打不开网页，请在管理员 PowerShell 中放行端口：'
          : 'Once configured, completion alerts are pushed automatically while the system tray stays running.<br/>If your phone cannot reach the page, allow the port in an elevated PowerShell:'}</div>
        <div class="lan-cmd-box" data-no-drag="true">
          <code class="lan-cmd-code">${escapeHtml(fwCmd)}</code>
          <button id="lan-fw-copy" class="lan-cmd-copy" type="button" title="${isZh ? '复制命令' : 'Copy command'}" aria-label="Copy command">${ICON_COPY}</button>
        </div>
      </div>
    </div>
  `;

  $('lan-iface-sel')?.addEventListener('change', e => {
    state.lanIfaceIdx = Number(e.target.value) || 0;
    renderLanView();
  });
  $('lan-copy-btn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(cur.qrUrl);
      const btn = $('lan-copy-btn');
      if (btn) {
        btn.textContent = isZh ? '已复制 ✓' : 'Copied ✓';
        setTimeout(() => { btn.textContent = isZh ? '复制扫码链接' : 'Copy QR Link'; }, 1400);
      }
    } catch {}
  });
  $('lan-fw-copy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(fwCmd);
      const btn = $('lan-fw-copy');
      if (btn) {
        btn.classList.add('copied');
        btn.innerHTML = ICON_CHECK;
        showCornerToast(isZh ? '已复制放行命令' : 'Command copied', '', 'info', btn);
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.innerHTML = ICON_COPY;
        }, 1500);
      }
    } catch {}
  });
  $('lan-rotate-btn')?.addEventListener('click', async () => {
    state.localInfo = await apiGet('/api/local/rotate-pair');
    renderLanView();
  });
  $('lan-auth-btn')?.addEventListener('click', async () => {
    state.localInfo = await apiGet(`/api/local/toggle-auth?enabled=${!info.authEnabled}`);
    renderLanView();
  });
  $('lan-push-save')?.addEventListener('click', async () => {
    const val = ($('lan-push-input')?.value || '').trim();
    state.localInfo = await apiGet(`/api/local/set-push?url=${encodeURIComponent(val)}`);
    showCornerToast(
      isZh ? '已保存推送配置' : 'Push settings saved',
      val || (isZh ? '已清空' : 'Cleared'),
      'info',
      $('lan-push-save')
    );
  });
  $('lan-push-test')?.addEventListener('click', async () => {
    const val = ($('lan-push-input')?.value || '').trim();
    if (!val) {
      showCornerToast(isZh ? '请先填写推送地址' : 'Enter a webhook URL first', '', 'error', $('lan-push-test'));
      return;
    }
    await apiGet(`/api/local/set-push?url=${encodeURIComponent(val)}`);
    const res = await fetch(`/api/local/test-push?url=${encodeURIComponent(val)}`, { cache: 'no-store' });
    const body = await res.json();
    if (body.ok) showCornerToast(isZh ? '测试推送已发送' : 'Test push sent', '', 'info', $('lan-push-test'));
    else showCornerToast(isZh ? '测试推送失败' : 'Test push failed', body.error || '', 'error', $('lan-push-test'));
  });
}

let fitHeightTimer = null;
let lastFitHeight = 0;
let hitRectsRaf = 0;
let lastHitRectsKey = '';

function collectInteractiveHitRects() {
  if (!window.chrome?.webview) return [];
  const vw = window.innerWidth || 0;
  const vh = window.innerHeight || 0;
  if (vw <= 0 || vh <= 0) return [];

  // Full-screen modal backdrop takes all input while open
  const pairModal = $('pair-modal');
  if (pairModal && !pairModal.hidden) {
    return [[0, 0, vw, vh]];
  }

  const colRects = [];
  const pushClipped = (r, clip) => {
    if (!r || r.width < 2 || r.height < 2) return;
    let l = r.left;
    let t = r.top;
    let ri = r.right;
    let b = r.bottom;
    if (clip) {
      l = Math.max(l, clip.left);
      t = Math.max(t, clip.top);
      ri = Math.min(ri, clip.right);
      b = Math.min(b, clip.bottom);
    }
    l = Math.max(0, l);
    t = Math.max(0, t);
    ri = Math.min(vw, ri);
    b = Math.min(vh, b);
    if (ri - l >= 2 && b - t >= 2) {
      colRects.push({ l, t, r: ri, b });
    }
  };

  if (!state.miniMode) {
    const tb = document.querySelector('.topbar');
    if (tb && tb.offsetParent !== null) {
      pushClipped(tb.getBoundingClientRect(), null);
    }
  }

  const ts = $('toast-stack');
  if (ts) {
    ts.querySelectorAll('.toast-slot.visible .toast-item').forEach(node => {
      pushClipped(node.getBoundingClientRect(), null);
    });
  }

  const sb = $('sidebar');
  if (sb && sb.classList.contains('open')) {
    pushClipped(sb.getBoundingClientRect(), null);
  } else {
    const sc = $('content-scroll');
    const scRect = sc ? sc.getBoundingClientRect() : null;
    const activeSec = state.view === 'overview' ? $('view-overview') : $('view-progress');
    if (activeSec && !activeSec.hidden && !sc?.classList.contains('pt-panel-vanished')) {
      activeSec.querySelectorAll('.agy-card, .kpi-card, .overview-toolbar').forEach(node => {
        if (node.hidden || node.offsetParent === null) return;
        pushClipped(node.getBoundingClientRect(), scRect);
      });
    }
  }

  const out = [];
  const padX = state.miniMode ? 4 : 5;
  const padY = state.miniMode ? 0 : 5;

  colRects.sort((a, b) => a.t - b.t);
  let colL = Infinity;
  let colR = -Infinity;
  let colT = Infinity;
  let colB = -Infinity;

  for (let i = 0; i < colRects.length; i++) {
    const c = colRects[i];
    colL = Math.min(colL, c.l);
    colR = Math.max(colR, c.r);
    colT = Math.min(colT, c.t);
    colB = Math.max(colB, c.b);
    out.push([
      Math.max(0, Math.round(c.l - padX)),
      Math.max(0, Math.round(c.t - padY)),
      Math.min(vw, Math.round(c.r + padX)),
      Math.min(vh, Math.round(c.b + padY))
    ]);
    // Bridge narrow vertical gap between stacked cards so hover never flickers while moving between cards
    if (i > 0) {
      const prev = colRects[i - 1];
      if (c.t > prev.b && c.t - prev.b <= 18) {
        out.push([
          Math.max(0, Math.round(Math.min(prev.l, c.l))),
          Math.max(0, Math.round(prev.b)),
          Math.min(vw, Math.round(Math.max(prev.r, c.r))),
          Math.min(vh, Math.round(c.t))
        ]);
      }
    }
  }

  // Floating action buttons: interactive ONLY while visible on hover (+ tight hover bridge to card)
  // Measure wrapper container directly so the full button group is immediately clickable even mid-cascade animation
  const wrap = $('mini-float-actions');
  if (wrap && !wrap.hidden && wrap.classList.contains('visible')) {
    const wr = wrap.getBoundingClientRect();
    if (wr.width >= 2 && wr.height >= 2) {
      const fl = wr.left;
      const ft = wr.top;
      const fr = wr.right;
      const fb = wr.bottom;
      out.push([
        Math.max(0, Math.round(fl - 2)),
        Math.max(0, Math.round(ft - 2)),
        Math.min(vw, Math.round(fr + 2)),
        Math.min(vh, Math.round(fb + 2))
      ]);
      if (Number.isFinite(colL)) {
        const pos = wrap.getAttribute('data-pos') || 'right';
        if (pos === 'right' && fl > colR - 2) {
          out.push([Math.round(colR - 2), Math.round(ft - 2), Math.round(fl + 2), Math.round(fb + 2)]);
        } else if (pos === 'left' && fr < colL + 2) {
          out.push([Math.round(fr - 2), Math.round(ft - 2), Math.round(colL + 2), Math.round(fb + 2)]);
        } else if (pos === 'top' && fb < colT + 2) {
          out.push([Math.round(fl - 2), Math.round(fb - 2), Math.round(fr + 2), Math.round(colT + 2)]);
        } else if (pos === 'bottom' && ft > colB - 2) {
          out.push([Math.round(fl - 2), Math.round(colB - 2), Math.round(fr + 2), Math.round(ft + 2)]);
        }
      }
    }
  }

  const cornerToast = $('corner-toast');
  if (cornerToast && cornerToast.classList.contains('visible')) {
    const r = cornerToast.getBoundingClientRect();
    if (r.width >= 2 && r.height >= 2) {
      out.push([Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]);
    }
  }

  return out;
}

function scheduleReportHitRects(force = false) {
  if (!window.chrome?.webview) return;
  if (force) lastHitRectsKey = '';
  if (hitRectsRaf) return;
  hitRectsRaf = requestAnimationFrame(() => {
    hitRectsRaf = 0;
    const rects = collectInteractiveHitRects();
    const key = rects.map(r => r.join(',')).join(';');
    if (key === lastHitRectsKey) return;
    lastHitRectsKey = key;
    try {
      window.chrome.webview.postMessage({ type: 'hitRects', rects });
    } catch {}
  });
}
let userManualHeightCap = null;
let manualResizeActive = false;
let manualResizeEndTimer = null;
const WIDGET_DEFAULT_MAX_CSS_HEIGHT = 636;
const WIDGET_MAX_CSS_HEIGHT = 776;
const MINI_MAX_CSS_HEIGHT = 440;

function syncSnapBottomCapCss() {
  const cap = userManualHeightCap != null
    ? Math.max(160, Math.min(WIDGET_MAX_CSS_HEIGHT, userManualHeightCap))
    : WIDGET_DEFAULT_MAX_CSS_HEIGHT;
  document.documentElement.style.setProperty('--pt-cap-h', `${Math.round(cap)}px`);
}

function resetManualHeightCap() {
  userManualHeightCap = null;
  syncSnapBottomCapCss();
}

function computeUnclampedContentHeight() {
  const sb = $('sidebar');
  if (state.miniMode) {
    const toastStack = $('toast-stack');
    const toastH = toastStack ? toastStack.scrollHeight : 0;
    const activeSec = $('view-progress');
    let contentH = 0;
    if (activeSec) {
      let pendingExpandDelta = 0;
      activeSec.querySelectorAll('.tp-collapse-wrap:not(.collapsed)').forEach(wrap => {
        const inner = wrap.querySelector('.tp-collapse-inner');
        if (inner) {
          const curH = wrap.getBoundingClientRect().height;
          const fullH = inner.scrollHeight;
          if (fullH > curH) pendingExpandDelta += (fullH - curH);
        }
      });
      contentH = toastH + activeSec.scrollHeight + pendingExpandDelta;
    }
    return Math.ceil(96 + contentH);
  }
  if (sb && sb.classList.contains('open')) {
    const listEl = $('session-list');
    const footEl = sb.querySelector('.sidebar-footer');
    const listH = listEl ? listEl.scrollHeight : 240;
    const footH = footEl ? footEl.offsetHeight : 36;
    return Math.max(276, Math.ceil(154 + listH + footH));
  }
  const topbar = document.querySelector('.topbar');
  const topbarH = topbar ? topbar.getBoundingClientRect().height : 46;
  let desired = topbarH + 107;
  const toastStack = $('toast-stack');
  const toastH = toastStack ? toastStack.scrollHeight : 0;
  const activeSec = state.view === 'overview' ? $('view-overview') : $('view-progress');
  if (activeSec && !activeSec.hidden) {
    let pendingExpandDelta = 0;
    if (state.view === 'progress') {
      activeSec.querySelectorAll('.tp-collapse-wrap:not(.collapsed)').forEach(wrap => {
        const inner = wrap.querySelector('.tp-collapse-inner');
        if (inner) {
          const curH = wrap.getBoundingClientRect().height;
          const fullH = inner.scrollHeight;
          if (fullH > curH) pendingExpandDelta += (fullH - curH);
        }
      });
    }
    desired += toastH + activeSec.scrollHeight + pendingExpandDelta + 2;
  }
  return Math.max(160, Math.ceil(desired));
}

function computeDesiredWidgetHeight() {
  const unclamped = computeUnclampedContentHeight();
  if (state.miniMode) {
    return Math.min(MINI_MAX_CSS_HEIGHT, unclamped);
  }
  const cap = userManualHeightCap != null
    ? Math.max(160, Math.min(WIDGET_MAX_CSS_HEIGHT, userManualHeightCap))
    : WIDGET_DEFAULT_MAX_CSS_HEIGHT;
  return Math.min(cap, unclamped);
}

function isMiniAnyExpanded() {
  return Boolean(
    state.miniMode &&
    (state.progressExpanded || state.quotaExpanded || state.activeTasksExpanded || state.toolsExpanded)
  );
}

let holdShrinkUntil = 0;

function scheduleFitHeight(delayMs = 30, { forceAuto = false } = {}) {
  if (!window.chrome?.webview) return;
  if (forceAuto) userManualHeightCap = null;
  if (manualResizeActive) return;
  if (delayMs >= 300) {
    holdShrinkUntil = Math.max(holdShrinkUntil, Date.now() + delayMs);
  }
  clearTimeout(fitHeightTimer);
  const runFit = () => {
    if (manualResizeActive) return;
    requestAnimationFrame(() => {
      try {
        const unclamped = computeUnclampedContentHeight();
        const desired = computeDesiredWidgetHeight();
        if (Math.abs(desired - lastFitHeight) <= 3 && !forceAuto) return;
        lastFitHeight = desired;
        window.chrome.webview.postMessage({
          type: 'fitHeight',
          height: desired,
          maxHeight: unclamped,
          miniExpanded: isMiniAnyExpanded()
        });
      } catch {}
    });
  };
  if (delayMs <= 0) {
    // Immediate single-shot fit: hold intermediate ResizeObserver ticks until the 380ms CSS animation finishes
    holdShrinkUntil = Math.max(holdShrinkUntil, Date.now() + 420);
    runFit();
    return;
  }
  // Peek immediately: if target height is meaningfully larger than current (and not mid-vanish/closing), expand once and hold
  if (Date.now() >= holdShrinkUntil) {
    try {
      const unclamped = computeUnclampedContentHeight();
      const peek = computeDesiredWidgetHeight();
      if (peek > lastFitHeight + 4) {
        holdShrinkUntil = Math.max(holdShrinkUntil, Date.now() + 420);
        lastFitHeight = peek;
        window.chrome.webview.postMessage({
          type: 'fitHeight',
          height: peek,
          maxHeight: unclamped,
          miniExpanded: isMiniAnyExpanded()
        });
        return;
      }
    } catch {}
  }
  const remainingHold = Math.max(0, holdShrinkUntil - Date.now());
  const effectiveDelay = Math.max(delayMs, remainingHold);
  fitHeightTimer = setTimeout(() => {
    runFit();
    scheduleReportHitRects();
  }, effectiveDelay);
  scheduleReportHitRects();
}

let topbarFlipAnim = null;
function glideTopbarByDelta(dy) {
  if (!document.body.classList.contains('pt-snap-bottom')) return;
  if (!Number.isFinite(dy) || Math.abs(dy) < 2) return;
  const tb = document.querySelector('.topbar');
  if (!tb || typeof tb.animate !== 'function') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  try {
    if (topbarFlipAnim) topbarFlipAnim.cancel();
    topbarFlipAnim = tb.animate(
      [
        { transform: `translateY(${Math.round(dy)}px)` },
        { transform: 'translateY(0px)' }
      ],
      {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
      }
    );
    topbarFlipAnim.onfinish = () => { topbarFlipAnim = null; };
    topbarFlipAnim.oncancel = () => { topbarFlipAnim = null; };
  } catch {}
}

let viewSwitchTimer = null;
function setView(viewName) {
  const next = viewName === 'overview' ? 'overview' : 'progress';
  const changed = state.view !== next;
  if ($('sidebar')?.classList.contains('open')) {
    closeMobileSidebar();
  }
  const vp = $('view-progress');
  const vo = $('view-overview');
  $('tab-progress').classList.toggle('active', next === 'progress');
  $('tab-overview').classList.toggle('active', next === 'overview');

  if (!changed) {
    vp.hidden = next !== 'progress';
    vo.hidden = next !== 'overview';
    if (next === 'overview' && state.isLocal) loadLocalLanInfo();
    return;
  }

  clearTimeout(viewSwitchTimer);
  const fromEl = state.view === 'overview' ? vo : vp;
  const toEl = next === 'overview' ? vo : vp;
  state.view = next;
  if (next === 'overview' && state.isLocal) loadLocalLanInfo();

  fromEl.classList.remove('pt-view-enter', 'pt-view-vanish');
  void fromEl.offsetWidth;
  fromEl.classList.add('pt-view-vanish');
  holdShrinkUntil = Math.max(holdShrinkUntil, Date.now() + 260);

  // When bottom-snapped and switching to a potentially taller tab (e.g. Progress -> Overview),
  // pre-expand the transparent top canvas during the 240ms vanish so topbar stays put (0px jump) until FLIP glide runs
  const isSnapBottom = document.body.classList.contains('pt-snap-bottom') && !state.miniMode;
  if (isSnapBottom && window.chrome?.webview && next === 'overview') {
    const cap = userManualHeightCap != null
      ? Math.max(160, Math.min(WIDGET_MAX_CSS_HEIGHT, userManualHeightCap))
      : WIDGET_DEFAULT_MAX_CSS_HEIGHT;
    if (lastFitHeight < cap - 4) {
      lastFitHeight = cap;
      try {
        window.chrome.webview.postMessage({
          type: 'fitHeight',
          height: cap,
          maxHeight: WIDGET_MAX_CSS_HEIGHT,
          miniExpanded: false
        });
      } catch {}
    }
  }

  viewSwitchTimer = setTimeout(() => {
    const tb = document.querySelector('.topbar');
    const oldTop = (isSnapBottom && tb) ? tb.getBoundingClientRect().top : 0;

    fromEl.hidden = true;
    fromEl.classList.remove('pt-view-vanish');
    toEl.hidden = false;
    toEl.classList.remove('pt-view-enter', 'pt-view-vanish');
    void toEl.offsetWidth;
    toEl.classList.add('pt-view-enter');

    if (isSnapBottom && tb) {
      const newTop = tb.getBoundingClientRect().top;
      const dy = oldTop - newTop;
      glideTopbarByDelta(dy);
      const desiredNow = computeDesiredWidgetHeight();
      if (desiredNow > lastFitHeight + 4) {
        scheduleFitHeight(0);
      } else if (newTop > oldTop + 2 || desiredNow < lastFitHeight - 4) {
        scheduleFitHeight(340);
      } else {
        scheduleFitHeight(0);
      }
    } else {
      scheduleFitHeight(0);
      scheduleReportHitRects(true);
    }
  }, 240);
}

let sidebarCloseTimer = null;
function closeMobileSidebar() {
  const sb = $('sidebar');
  if (!sb) return;
  const isWidget = document.body.classList.contains('pt-desktop-widget');
  const wasOpen = sb.classList.contains('open');
  $('sidebar-open-btn')?.classList.remove('active');
  const bd = $('sidebar-backdrop');
  if (bd) bd.hidden = true;
  $('content-scroll')?.classList.remove('pt-panel-vanished');

  if (isWidget && wasOpen) {
    clearTimeout(sidebarCloseTimer);
    holdShrinkUntil = Math.max(holdShrinkUntil, Date.now() + 330);
    sb.classList.remove('open');
    sb.classList.add('closing');
    sidebarCloseTimer = setTimeout(() => {
      const isSnapBottom = document.body.classList.contains('pt-snap-bottom') && !state.miniMode;
      const tb = document.querySelector('.topbar');
      const oldTop = (isSnapBottom && tb) ? tb.getBoundingClientRect().top : 0;

      sb.classList.remove('closing');
      document.body.classList.remove('pt-sidebar-open');

      if (isSnapBottom && tb) {
        const newTop = tb.getBoundingClientRect().top;
        glideTopbarByDelta(oldTop - newTop);
        scheduleFitHeight(340);
      } else {
        scheduleFitHeight(0);
      }
    }, 310);
  } else {
    sb.classList.remove('open', 'closing');
    document.body.classList.remove('pt-sidebar-open');
  }
}

function openMobileSidebar() {
  const sb = $('sidebar');
  if (!sb) return;
  const isOpen = sb.classList.contains('open');
  if (isOpen) {
    closeMobileSidebar();
    return;
  }
  clearTimeout(sidebarCloseTimer);
  sb.classList.remove('closing');
  const isWidget = document.body.classList.contains('pt-desktop-widget');
  const isSnapBottom = isWidget && document.body.classList.contains('pt-snap-bottom') && !state.miniMode;
  const tb = document.querySelector('.topbar');
  if (topbarFlipAnim) { try { topbarFlipAnim.cancel(); } catch {} topbarFlipAnim = null; }
  const oldTop = (isSnapBottom && tb) ? tb.getBoundingClientRect().top : 0;

  sb.classList.add('open');
  $('sidebar-open-btn')?.classList.add('active');
  if (isWidget) {
    if (isSnapBottom) {
      const desiredH = computeDesiredWidgetHeight();
      document.documentElement.style.setProperty('--pt-sidebar-body-h', `${Math.max(120, desiredH - 104)}px`);
    }
    document.body.classList.add('pt-sidebar-open');
    $('content-scroll')?.classList.add('pt-panel-vanished');
    if (isSnapBottom && tb) {
      // Measure true final layout bottom of topbar before FLIP transform so gap is always exact 10px
      const tbRect = tb.getBoundingClientRect();
      document.documentElement.style.setProperty('--pt-sidebar-top', `${Math.round(tbRect.bottom + 10)}px`);
      glideTopbarByDelta(oldTop - tbRect.top);
    }
  }
  const bd = $('sidebar-backdrop');
  if (bd && !isWidget) {
    bd.hidden = false;
  }
  if (isWidget) {
    scheduleFitHeight(0);
    updateMiniExitBtn();
  }
}

async function apiGet(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (res.status === 401) {
    showPairModal();
    throw new Error('AUTH_REQUIRED');
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function selectSession(conversationId, { keepView = false } = {}) {
  state.activeSessionId = conversationId;
  if (!keepView) setView('progress');
  closeMobileSidebar();
  renderSidebarProjects();
  renderBackgroundTasks();
  try {
    const res = await apiGet(`/api/session/${encodeURIComponent(conversationId)}`);
    state.activeSession = res.session;
    renderTaskProgressCard();
    connectSse();
  } catch {}
}

async function selectOverviewRange(range) {
  state.overviewRange = range;
  renderOverviewView();
  try {
    state.overview = await apiGet(`/api/overview?range=${encodeURIComponent(range)}`);
    renderOverviewView();
    connectSse();
  } catch {}
}

function connectSse() {
  if (state.authRequired) return;
  if (state.sse) { state.sse.close(); state.sse = null; }
  const params = new URLSearchParams();
  if (state.activeSessionId) params.set('sessionId', state.activeSessionId);
  if (state.overviewRange) params.set('range', state.overviewRange);

  state.sseState = 'connecting';
  renderSseStatus();

  const es = new EventSource(`/api/events?${params.toString()}`);
  state.sse = es;
  es.onopen = () => { state.sseState = 'connected'; renderSseStatus(); };
  es.onerror = () => { state.sseState = 'error'; renderSseStatus(); };

  es.addEventListener('sessions', ev => {
    try {
      const data = JSON.parse(ev.data);
      let autoTargetId = '';
      if (Array.isArray(data.sessions)) {
        const { started, finished } = trackSessionTransitions(data.sessions, true);
        state.sessions = data.sessions;
        const activeMeta = data.sessions.find(x => x.conversationId === state.activeSessionId);
        const curIsRunning = Boolean(activeMeta && (activeMeta.isRunning || activeMeta.status === 'running' || activeMeta.status === 'canceling'));
        const runningList = data.sessions.filter(x => x && (x.isRunning || x.status === 'running' || x.status === 'canceling'));

        // Auto-switch to active task when:
        // 1) A new task starts and current viewed task is not running
        // 2) Currently viewed task just finished and another active task is running
        if (started.length > 0 && !curIsRunning) {
          autoTargetId = started[0].conversationId;
        } else if (finished.some(x => x.conversationId === state.activeSessionId) && runningList.length > 0) {
          autoTargetId = runningList[0].conversationId;
        }

        if (activeMeta && state.activeSession?.progress) {
          const p = state.activeSession.progress;
          if (p.status !== activeMeta.status || p.phase !== activeMeta.phase || p.phaseDetail !== activeMeta.phaseDetail) {
            p.status = activeMeta.status;
            p.phase = activeMeta.phase || '';
            p.phaseDetail = activeMeta.phaseDetail || '';
            renderTaskProgressCard();
          }
        }
      }
      if (Array.isArray(data.projects)) {
        state.projects = data.projects;
      }
      if (Array.isArray(data.pinnedIds)) {
        state.pinnedIds = data.pinnedIds;
      }
      renderSidebarProjects();
      renderBackgroundTasks();
      if (autoTargetId && autoTargetId !== state.activeSessionId) {
        selectSession(autoTargetId, { keepView: state.view !== 'progress' });
      }
    } catch {}
  });

  es.addEventListener('session', ev => {
    try {
      const data = JSON.parse(ev.data);
      if (data.session && data.session.conversationId === state.activeSessionId) {
        state.activeSession = data.session;
        // Mirror live active session phase/tasks/elapsed into state.sessions so Active Tasks stays 100% real-time
        const prog = data.session.progress;
        const match = (state.sessions || []).find(x => x.conversationId === data.session.conversationId);
        if (match && prog) {
          const prevPhase = state.prevSessionPhase.get(data.session.conversationId);
          const nextPhase = String(prog.phase || '').toLowerCase();
          if (prevPhase !== undefined && prevPhase !== 'waiting' && nextPhase === 'waiting') {
            notifyTaskWaiting(match);
          } else if (nextPhase !== 'waiting' && activeWaitingToasts.has(data.session.conversationId)) {
            dismissWaitingToast(data.session.conversationId);
          }
          state.prevSessionPhase.set(data.session.conversationId, nextPhase);
          match.status = prog.status || match.status;
          match.isRunning = prog.status === 'running' || prog.status === 'canceling';
          match.phase = prog.phase || '';
          match.phaseDetail = prog.phaseDetail || '';
          if (Number.isFinite(prog.elapsedMs)) match.elapsedMs = prog.elapsedMs;
          if (!prog.stale && Array.isArray(prog.tasks)) {
            match.totalTasks = prog.tasks.length;
            match.completedTasks = prog.tasks.filter(t => t.status === 'complete').length;
          }
          renderBackgroundTasks();
        }
        renderTaskProgressCard();
      }
    } catch {}
  });

  es.addEventListener('quota', ev => {
    try {
      state.quota = JSON.parse(ev.data);
      syncQuotaToneAttr();
      renderTaskProgressCard();
      renderQuotaCards();
    } catch {}
  });

  es.addEventListener('pt-live-css', ev => {
    try {
      const data = JSON.parse(ev.data);
      const link = $('pt-live-css-link');
      if (link) {
        link.href = `/api/powertools-live.css?v=${data.v || Date.now()}`;
      }
    } catch {}
  });

  es.addEventListener('settings', ev => {
    try {
      const data = JSON.parse(ev.data);
      const prevSettings = state.settings || {};
      const prevCustomCss = state.customCss || '';
      const prevThemeSeedsKey = JSON.stringify(state.themeSeeds || null);
      const prevTheme = state.theme;
      const prevLang = lang();
      const prevDark = Boolean(
        prevTheme === 'dark' ||
        (prevTheme === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches)
      );

      state.settings = data.settings || state.settings;
      state.customCss = data.customCss || '';
      if (data.antigravityTheme) state.theme = data.antigravityTheme;
      if ('antigravityThemeSeeds' in data) state.themeSeeds = data.antigravityThemeSeeds || null;

      const nextSettings = state.settings || {};
      const nextLang = lang();
      const nextDark = Boolean(
        state.theme === 'dark' ||
        (state.theme === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches)
      );
      const visualChanged =
        prevDark !== nextDark ||
        prevThemeSeedsKey !== JSON.stringify(state.themeSeeds || null) ||
        prevLang !== nextLang ||
        (prevSettings.customCssEnabled ? prevCustomCss : '') !== (nextSettings.customCssEnabled ? state.customCss : '') ||
        prevSettings.customCssTheme !== nextSettings.customCssTheme ||
        prevSettings.compact !== nextSettings.compact ||
        prevSettings.customFont !== nextSettings.customFont ||
        prevSettings.customFontWeight !== nextSettings.customFontWeight ||
        prevSettings.currency !== nextSettings.currency ||
        prevSettings.tokenUnit !== nextSettings.tokenUnit ||
        prevSettings.sidebarRunningBeamPalette !== nextSettings.sidebarRunningBeamPalette ||
        prevSettings.sidebarRunningBeamStyle !== nextSettings.sidebarRunningBeamStyle ||
        prevSettings.composerWorkingBeamPalette !== nextSettings.composerWorkingBeamPalette ||
        prevSettings.hideClaudeQuota !== nextSettings.hideClaudeQuota ||
        prevSettings.overviewQuota !== nextSettings.overviewQuota ||
        prevSettings.progressOrb !== nextSettings.progressOrb ||
        prevSettings.toolDetails !== nextSettings.toolDetails ||
        prevSettings.timing !== nextSettings.timing;

      const nextDefaultRange = nextSettings.overviewRange || 'weeklyQuota';
      const prevDefaultRange = prevSettings.overviewRange || 'weeklyQuota';
      if (nextDefaultRange !== prevDefaultRange && (!state.overviewRange || state.overviewRange === prevDefaultRange)) {
        state.overviewRange = nextDefaultRange;
        selectOverviewRange(nextDefaultRange);
      }

      const commitAll = () => {
        applyPowertoolsSettings({ skipSweep: true });
        renderSidebarProjects();
        renderBackgroundTasks();
        renderTaskProgressCard();
        renderQuotaCards();
        renderOverviewView();
        if (state.isLocal && state.localInfo) renderLanView();
        scheduleFitHeight();
      };

      if (visualChanged) {
        runTopLeftColorSweep(commitAll);
      } else {
        commitAll();
      }
    } catch {}
  });

  es.addEventListener('overview', ev => {
    try {
      const data = JSON.parse(ev.data);
      if (!state.overviewRange || data.rangePreset === state.overviewRange) {
        state.overview = data;
        renderOverviewView();
      }
    } catch {}
  });

  es.addEventListener('css-reload', ev => {
    try {
      const data = JSON.parse(ev.data);
      const link = document.querySelector('link[rel="stylesheet"][href^="/styles.css"]');
      if (link) {
        link.href = `/styles.css?v=${data.v || Date.now()}`;
      }
    } catch {}
  });
}

async function showPairModal() {
  state.authRequired = true;
  if (state.sse) { state.sse.close(); state.sse = null; }
  if ($('pair-overlay')) return;
  let ptLang = state.settings?.language || '';
  if (!ptLang) {
    try {
      const h = await fetch('/api/health', { cache: 'no-store' }).then(r => r.json());
      if (h?.language) ptLang = h.language;
    } catch {}
  }
  const isZh = /^zh/i.test(String(ptLang));
  const overlay = document.createElement('div');
  overlay.id = 'pair-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(10,12,16,0.68);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;';
  overlay.innerHTML = `
    <div style="width:100%;max-width:360px;background:var(--card);border:1px solid var(--border-strong);border-radius:16px;padding:22px;box-shadow:0 16px 48px rgba(0,0,0,0.3);">
      <h3 style="margin:0 0 6px;font-size:16px;">${isZh ? '设备配对验证' : 'Pair Device'}</h3>
      <p style="margin:0 0 14px;font-size:12.5px;color:var(--muted-foreground);">${isZh ? '请输入电脑端 Agy Pulse 显示的 6 位配对码，或直接扫码免密进入。' : 'Enter the 6-digit pair code shown in Agy Pulse on your PC, or scan the QR code to connect directly.'}</p>
      <form id="pair-form" style="display:flex;flex-direction:column;gap:10px;">
        <input id="pair-code-input" type="text" inputmode="numeric" maxlength="64" autocomplete="one-time-code" placeholder="${isZh ? '6 位配对码' : '6-digit pair code'}"
          style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--secondary);color:var(--foreground);font-size:18px;letter-spacing:0.2em;text-align:center;font-weight:700;" />
        <div id="pair-error" style="font-size:12px;color:var(--danger);min-height:16px;"></div>
        <button type="submit" style="padding:10px;border-radius:10px;border:none;background:var(--primary);color:#fff;font-weight:600;font-size:14px;cursor:pointer;">${isZh ? '验证并连接' : 'Verify & Connect'}</button>
      </form>
    </div>
  `;
  document.body.appendChild(overlay);
  const input = $('pair-code-input');
  input?.focus();
  $('pair-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const code = (input?.value || '').trim();
    if (!code) return;
    try {
      const res = await fetch(`/api/auth/pair?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok || !body.ok) {
        $('pair-error').textContent = body.error || (isZh ? '配对码无效' : 'Invalid pair code');
        return;
      }
      overlay.remove();
      state.authRequired = false;
      await bootstrap();
    } catch {
      $('pair-error').textContent = isZh ? '网络请求失败' : 'Network request failed';
    }
  });
}

const SKIPPED_UPDATE_KEY = 'pt-lan-skipped-update';
let activeUpdateInfo = null;
let updateModalBusy = false;

function closeUpdateModal() {
  if (updateModalBusy) return;
  const slot = $('update-toast-slot');
  if (!slot) return;
  playCloseSound();
  slot.classList.remove('visible');
  slot.classList.add('leaving');
  setTimeout(() => {
    slot.remove();
    scheduleFitHeight(40);
  }, 390);
}

function handleUpdateHostStatus(msg) {
  const slot = $('update-toast-slot');
  if (!slot) return;
  const wrap = $('update-progress-wrap');
  const textEl = $('update-progress-text');
  const pctEl = $('update-progress-pct');
  const fillEl = $('update-progress-fill');
  const rowEl = $('update-progress-row');
  const nowBtn = $('update-now-btn');
  const laterBtn = $('update-later-btn');
  const skipBtn = $('update-skip-btn');
  const isZh = /^zh/i.test(String(state.settings?.language || ''));

  if (wrap) wrap.hidden = false;
  if (rowEl) rowEl.classList.remove('error');

  const stage = String(msg?.stage || '');
  const pct = Math.max(0, Math.min(100, Number(msg?.progress) || 0));

  if (stage === 'downloading') {
    if (textEl) textEl.textContent = isZh ? '正在下载更新包…' : 'Downloading update…';
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (fillEl) fillEl.style.width = `${pct}%`;
  } else if (stage === 'verifying') {
    if (textEl) textEl.textContent = isZh ? '正在校验 SHA-256…' : 'Verifying SHA-256…';
    if (pctEl) pctEl.textContent = '100%';
    if (fillEl) fillEl.style.width = '100%';
  } else if (stage === 'extracting') {
    if (textEl) textEl.textContent = isZh ? '正在解压更新文件…' : 'Extracting files…';
    if (pctEl) pctEl.textContent = '100%';
    if (fillEl) fillEl.style.width = '100%';
  } else if (stage === 'restarting') {
    if (textEl) textEl.textContent = isZh ? '正在替换文件并重启…' : 'Applying update & restarting…';
    if (pctEl) pctEl.textContent = '100%';
    if (fillEl) fillEl.style.width = '100%';
  } else if (stage === 'error') {
    updateModalBusy = false;
    if (rowEl) rowEl.classList.add('error');
    if (textEl) {
      textEl.textContent = isZh
        ? `更新失败：${msg?.message || '请前往 GitHub 手动下载'}`
        : `Update failed: ${msg?.message || 'Please download from GitHub'}`;
    }
    if (pctEl) pctEl.textContent = '';
    if (nowBtn) {
      nowBtn.disabled = false;
      nowBtn.textContent = isZh ? '重试更新' : 'Retry';
    }
    if (laterBtn) laterBtn.disabled = false;
    if (skipBtn) skipBtn.disabled = false;
  }
  scheduleFitHeight(0);
}

function showUpdateModal(info) {
  if (!info || !info.latestVersion) return;
  const stack = $('toast-stack');
  if (!stack || $('update-toast-slot')) return;
  activeUpdateInfo = info;
  updateModalBusy = false;
  const isZh = /^zh/i.test(String(state.settings?.language || ''));
  const curVer = String(info.currentVersion || '').replace(/^v/i, '');
  const nextVer = String(info.latestVersion || '').replace(/^v/i, '');
  const releaseUrl = info.releaseUrl || `https://github.com/maozo233/powertools-lan/releases/tag/v${nextVer}`;

  const slot = document.createElement('div');
  slot.id = 'update-toast-slot';
  slot.className = 'toast-slot';
  slot.innerHTML = `
    <div class="toast-slot-inner">
      <div class="toast-item update" role="dialog" aria-labelledby="update-modal-title">
        <div class="update-head">
          <div class="update-icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>
          </div>
          <div class="update-title-row">
            <h3 id="update-modal-title" class="update-title">${isZh ? '发现新版本' : 'Update Available'}</h3>
            <span class="update-ver-pill">v${escapeHtml(curVer)} → v${escapeHtml(nextVer)}</span>
          </div>
        </div>
        <p class="update-body">
          ${isZh
            ? `Agy Pulse v${escapeHtml(nextVer)} 已发布，前往 <a id="update-gh-link" class="update-gh-link" href="${escapeHtml(releaseUrl)}">GitHub ↗</a> 查看更新说明。`
            : `Agy Pulse v${escapeHtml(nextVer)} is ready. View release notes on <a id="update-gh-link" class="update-gh-link" href="${escapeHtml(releaseUrl)}">GitHub ↗</a>.`}
        </p>
        <div id="update-progress-wrap" class="update-progress-wrap" hidden>
          <div id="update-progress-row" class="update-progress-row">
            <span id="update-progress-text"></span>
            <span id="update-progress-pct">0%</span>
          </div>
          <div class="update-progress-track">
            <div id="update-progress-fill" class="update-progress-fill"></div>
          </div>
        </div>
        <div class="update-actions">
          <button id="update-skip-btn" class="update-skip-btn" type="button">${isZh ? '跳过此版本' : `Skip v${escapeHtml(nextVer)}`}</button>
          <div class="update-spacer"></div>
          <button id="update-later-btn" class="update-later-btn" type="button">${isZh ? '稍后提醒' : 'Later'}</button>
          <button id="update-now-btn" class="update-now-btn" type="button">${isZh ? '立即更新' : 'Update Now'}</button>
        </div>
      </div>
    </div>
  `;
  stack.prepend(slot);
  void slot.offsetHeight;
  requestAnimationFrame(() => {
    slot.classList.add('visible');
    scheduleFitHeight(0);
  });

  $('update-gh-link')?.addEventListener('click', e => {
    e.preventDefault();
    playClickSound();
    if (window.chrome?.webview) {
      try { window.chrome.webview.postMessage({ type: 'openExternalUrl', url: releaseUrl }); } catch {}
    } else {
      window.open(releaseUrl, '_blank', 'noopener');
    }
  });
  $('update-later-btn')?.addEventListener('click', closeUpdateModal);
  $('update-skip-btn')?.addEventListener('click', () => {
    try { localStorage.setItem(SKIPPED_UPDATE_KEY, nextVer); } catch {}
    closeUpdateModal();
  });
  $('update-now-btn')?.addEventListener('click', () => {
    if (updateModalBusy) return;
    playClickSound();
    if (window.chrome?.webview && info.downloadUrl) {
      updateModalBusy = true;
      const nowBtn = $('update-now-btn');
      const laterBtn = $('update-later-btn');
      const skipBtn = $('update-skip-btn');
      if (nowBtn) {
        nowBtn.disabled = true;
        nowBtn.textContent = isZh ? '更新中…' : 'Updating…';
      }
      if (laterBtn) laterBtn.disabled = true;
      if (skipBtn) skipBtn.disabled = true;
      handleUpdateHostStatus({ stage: 'downloading', progress: 0 });
      try {
        window.chrome.webview.postMessage({
          type: 'installUpdate',
          downloadUrl: info.downloadUrl,
          sha256Url: info.sha256Url || '',
          version: nextVer
        });
      } catch {
        handleUpdateHostStatus({ stage: 'error', message: 'Host IPC error' });
      }
    } else if (window.chrome?.webview) {
      try { window.chrome.webview.postMessage({ type: 'openExternalUrl', url: releaseUrl }); } catch {}
    } else {
      window.open(releaseUrl, '_blank', 'noopener');
    }
  });
}

let updateCheckScheduled = false;
function checkUpstreamUpdateOnce() {
  if (updateCheckScheduled || !window.chrome?.webview) return;
  updateCheckScheduled = true;
  setTimeout(() => {
    try {
      if (state.authRequired) return;
      window.chrome.webview.postMessage({ type: 'checkUpdate' });
    } catch {}
  }, 3500);
}

function handleUpdateCheckResult(info) {
  if (!info?.ok || !info.hasUpdate || !info.latestVersion) return;
  if (state.authRequired) return;
  const skipped = localStorage.getItem(SKIPPED_UPDATE_KEY) || '';
  if (skipped === String(info.latestVersion).replace(/^v/i, '')) return;
  showUpdateModal(info);
}

// Allow quick local visual preview in DevTools if needed
window.__previewUpdateModal = (ver = '1.0.3') => showUpdateModal({
  currentVersion: '1.0.2',
  latestVersion: ver,
  hasUpdate: true,
  releaseUrl: `https://github.com/maozo233/powertools-lan/releases/tag/v${ver}`,
  downloadUrl: ''
});

async function bootstrap() {
  try {
    const params = new URLSearchParams();
    if (state.activeSessionId) params.set('sessionId', state.activeSessionId);
    if (state.overviewRange) params.set('range', state.overviewRange);
    const data = await apiGet(`/api/bootstrap?${params.toString()}`);
    state.isLocal = Boolean(data.isLocal);
    const lanWrap = $('lan-overview-wrap');
    if (lanWrap) lanWrap.hidden = !state.isLocal;
    state.settings = data.settings || {};
    state.customCss = data.customCss || '';
    if (data.antigravityTheme) state.theme = data.antigravityTheme;
    state.themeSeeds = data.antigravityThemeSeeds || null;
    state.currencyMeta = data.currencyMeta || {};
    state.fxRates = data.fxRates || {};
    if (state.isLocal) loadLocalLanInfo();
    state.sessions = data.sessions || [];
    state.projects = data.projects || [];
    state.pinnedIds = data.pinnedIds || [];
    trackSessionTransitions(state.sessions, false);
    state.activeSessionId = data.activeSessionId || state.sessions[0]?.conversationId || '';
    state.activeSession = data.activeSession || null;
    state.quota = data.quota || { buckets: [], groups: [] };
    state.overview = data.overview || null;
    state.overviewRangeOptions = data.overviewRangeOptions || state.overviewRangeOptions;
    if (!state.overviewRange) state.overviewRange = state.settings.overviewRange || 'weeklyQuota';

    applyPowertoolsSettings();
    renderSidebarProjects();
    renderBackgroundTasks();
    renderTaskProgressCard();
    renderQuotaCards();
    renderOverviewView();
    connectSse();
    scheduleFitHeight(0);
    checkUpstreamUpdateOnce();
  } catch (err) {
    if (err.message !== 'AUTH_REQUIRED') {
      state.sseState = 'error';
      renderSseStatus();
    }
  }
}

// Local 1s smooth ticker for running elapsed, phase seconds, and Active Tasks rows
setInterval(() => {
  const prog = state.activeSession?.progress;
  if (prog && ['running', 'canceling'].includes(prog.status)) {
    const isEn = lang() === 'en';
    if (Number.isFinite(prog.elapsedMs)) {
      prog.elapsedMs += 1000;
      const clock = formatClock(prog.elapsedMs);
      const el = $('live-elapsed');
      if (el && state.settings?.timing !== false) {
        el.textContent = `${isEn ? 'Elapsed' : '用时'} ${clock}`;
      }
      const headEl = $('tp-head-elapsed');
      if (headEl && state.settings?.timing !== false) {
        const ptSt = resolvePowertoolsProgressState(prog);
        headEl.textContent = `${ptSt.shortLive} ${clock}`;
      }
    }
    if (Number.isFinite(prog.phaseElapsedMs)) {
      prog.phaseElapsedMs += 1000;
      const ptSt = resolvePowertoolsProgressState(prog);
      const hd = $('tp-phase-heading');
      if (hd) {
        hd.textContent = ptSt.headline;
        hd.className = `tp-phase-text ${ptSt.headingTone}`;
      }
      const sub = $('tp-phase-sub');
      if (sub) {
        sub.textContent = ptSt.subText || '';
        sub.style.color = ptSt.isStallSuspected ? 'var(--warn)' : '';
        sub.hidden = !ptSt.subText;
      }
    }
  }
  const bgEl = $('card-bg-tasks');
  if (bgEl && !bgEl.hidden) {
    for (const s of state.sessions || []) {
      if (s && (s.isRunning || s.status === 'running' || s.status === 'canceling') && Number.isFinite(s.elapsedMs)) {
        s.elapsedMs += 1000;
        const row = bgEl.querySelector(`.bg-task-row[data-bg-id="${CSS.escape(s.conversationId)}"] .bg-task-right`);
        if (row) row.textContent = formatClock(s.elapsedMs);
      }
    }
  }
}, 1000);

$('tab-progress')?.addEventListener('click', () => setView('progress'));
$('tab-overview')?.addEventListener('click', () => setView('overview'));
$('sidebar-open-btn')?.addEventListener('click', () => {
  const willClose = $('sidebar')?.classList.contains('open');
  if (willClose) playCloseSound(); else playClickSound();
  openMobileSidebar();
});
$('sidebar-close-btn')?.addEventListener('click', () => {
  playCloseSound();
  closeMobileSidebar();
});
$('sidebar-backdrop')?.addEventListener('click', () => {
  playCloseSound();
  closeMobileSidebar();
});
let windowCloseTimer = null;
$('window-close-btn')?.addEventListener('click', () => {
  playCloseSound();
  cancelMiniAutoCollapse();
  clearTimeout(windowCloseTimer);
  const shell = document.querySelector('.app-shell');
  if (shell) {
    shell.classList.remove('pt-app-entering');
    shell.classList.add('pt-app-closing');
  }
  windowCloseTimer = setTimeout(() => {
    windowCloseTimer = null;
    try { window.chrome?.webview?.postMessage({ type: 'close' }); } catch {}
  }, 300);
});
$('notify-btn')?.addEventListener('click', () => {
  state.alertsEnabled = !state.alertsEnabled;
  localStorage.setItem('pt-lan-alerts', state.alertsEnabled ? '1' : '0');
  saveCollapseState();
  renderNotifyBtn();
  const isZh = /^zh/i.test(String(state.settings?.language || ''));
  showCornerToast(
    state.alertsEnabled ? (isZh ? '已开启提醒' : 'Alerts enabled') : (isZh ? '已静音提醒' : 'Alerts muted'),
    '',
    'info',
    $('notify-btn')
  );
  if (state.alertsEnabled) {
    playAlertTone('test', { forceTest: true });
    triggerHaptics('test');
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } else {
    playCloseSound();
  }
});
$('pin-btn')?.addEventListener('click', () => {
  state.topMost = !state.topMost;
  if (state.topMost) playClickSound(); else playCloseSound();
  renderPinBtn();
  try { window.chrome?.webview?.postMessage({ type: 'setTopMost', value: state.topMost }); } catch {}
  const isEn = lang() === 'en';
  showCornerToast(
    state.topMost ? (isEn ? 'Pinned on top' : '已置顶窗口') : (isEn ? 'Unpinned' : '已取消置顶'),
    '',
    'info',
    $('pin-btn')
  );
});
$('mini-btn')?.addEventListener('click', () => {
  if (state.miniMode) {
    playCloseSound();
    exitMiniMode();
  } else {
    playClickSound();
    enterMiniMode();
  }
});
$('mini-exit-btn')?.addEventListener('click', () => {
  playCloseSound();
  exitMiniMode();
});
$('mini-focus-agy-btn')?.addEventListener('click', () => {
  playClickSound();
  const isZh = /^zh/i.test(String(state.settings?.language || ''));
  try {
    window.chrome?.webview?.postMessage({ type: 'focusAntigravity', isZh });
  } catch {}
});

// Tactile click sound: dedicated open/close controls handle their own click vs muffled "tong" sound
const SELF_SOUND_SELECTOR = '#window-close-btn, #sidebar-open-btn, #sidebar-close-btn, #pin-btn, #mini-btn, #mini-exit-btn, #mini-focus-agy-btn, #notify-btn, #tp-progress-toggle, #tp-quota-toggle, #tp-tools-toggle, #bg-tasks-toggle, .proj-header, #update-close-btn, #update-later-btn, #update-skip-btn, #update-now-btn';
document.addEventListener('pointerdown', e => {
  unlockAudio();
  const btn = e.target?.closest?.('button:not([disabled]), [role="button"]');
  if (btn && !btn.matches(SELF_SOUND_SELECTOR) && !btn.closest('.agy-card')) {
    playClickSound();
  }
});
document.addEventListener('click', e => {
  const btn = e.target?.closest?.('.agy-card button:not([disabled]), .agy-card [role="button"]');
  if (btn && !btn.matches(SELF_SOUND_SELECTOR)) {
    playClickSound();
  }
});

// Close dropdown sidebar on Escape
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if ($('update-toast-slot')) closeUpdateModal();
    else if (state.miniMode) exitMiniMode();
    else closeMobileSidebar();
  }
});

// Frameless transparent floating desktop widget mode (WebView2 host)
if (typeof window !== 'undefined' && window.chrome?.webview) {
  document.documentElement.classList.add('pt-desktop-widget');
  document.body.classList.add('pt-desktop-widget');

  // Disable browser right-click context menu on widget surface
  document.addEventListener('contextmenu', e => {
    if (!e.target?.closest?.('input, textarea, .lan-url-box')) {
      e.preventDefault();
    }
  });

  // Sync TopMost state, screen margins, and window restore animation from host
  window.chrome.webview.addEventListener('message', ev => {
    const msg = ev?.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'topMost') {
      state.topMost = Boolean(msg.value);
      renderPinBtn();
    } else if (msg.type === 'uiState' && msg.ui && typeof msg.ui === 'object') {
      const u = msg.ui;
      if (typeof u.alertsEnabled === 'boolean') {
        state.alertsEnabled = u.alertsEnabled;
        try { localStorage.setItem('pt-lan-alerts', u.alertsEnabled ? '1' : '0'); } catch {}
        renderNotifyBtn();
      }
      if (!state.miniMode) {
        if (typeof u.toolsExpanded === 'boolean') state.toolsExpanded = u.toolsExpanded;
        if (typeof u.progressExpanded === 'boolean') state.progressExpanded = u.progressExpanded;
        if (typeof u.quotaExpanded === 'boolean') state.quotaExpanded = u.quotaExpanded;
        if (typeof u.activeTasksExpanded === 'boolean') state.activeTasksExpanded = u.activeTasksExpanded;
        if (Array.isArray(u.collapsedProjects)) state.collapsedProjects = new Set(u.collapsedProjects.map(String));
        renderSidebarProjects();
        renderBackgroundTasks();
        renderTaskProgressCard();
        scheduleFitHeight(0);
      }
    } else if (msg.type === 'screenMargins') {
      state.screenMargins = {
        top: Number(msg.top) || 0,
        right: Number(msg.right) || 0,
        bottom: Number(msg.bottom) || 0,
        left: Number(msg.left) || 0
      };
      updateMiniExitBtn();
    } else if (msg.type === 'snapEdge') {
      document.body.classList.toggle('pt-snap-bottom', msg.v === 'bottom');
      syncSnapBottomCapCss();
      scheduleReportHitRects();
    } else if (msg.type === 'pointerOutside') {
      document.body.style.cursor = '';
      onPointerAbsent();
    } else if (msg.type === 'resizeEnd') {
      clearTimeout(manualResizeEndTimer);
      if (manualResizeActive && Number.isFinite(Number(msg.height)) && Number(msg.height) >= 160) {
        userManualHeightCap = Number(msg.height);
        syncSnapBottomCapCss();
      }
      manualResizeActive = false;
      updateScrollFadeMasks();
      // Immediately trim any excess transparent height if window is taller than real visible content
      scheduleFitHeight(0);
      scheduleReportHitRects(true);
    } else if (msg.type === 'dragEnd') {
      isHostDragging = false;
      suppressClickUntil = Date.now() + 260;
    } else if (msg.type === 'updateCheckResult') {
      handleUpdateCheckResult(msg);
    } else if (msg.type === 'updateStatus') {
      handleUpdateHostStatus(msg);
    } else if (msg.type === 'windowShown') {
      clearTimeout(windowCloseTimer);
      windowCloseTimer = null;
      const shell = document.querySelector('.app-shell');
      if (shell) {
        shell.classList.remove('pt-app-closing');
        if (msg.fromHidden !== false) {
          shell.classList.remove('pt-app-entering');
          void shell.offsetWidth;
          shell.classList.add('pt-app-entering');
        }
      }
      if (state.miniMode) {
        cancelMiniAutoCollapse();
        if (!state.pointerInsideWindow) scheduleMiniAutoCollapse();
      }
      scheduleFitHeight(0);
      scheduleReportHitRects(true);
    }
  });
  try {
    window.chrome.webview.postMessage({ type: 'getTopMost' });
    window.chrome.webview.postMessage({ type: 'getScreenMargins' });
  } catch {}

  // Mini mode hover presence & 2s auto-collapse on mouse leave / window blur
  const onPointerPresent = () => {
    if (!state.pointerInsideWindow) {
      state.pointerInsideWindow = true;
      updateMiniExitBtn();
    }
    cancelMiniAutoCollapse();
  };
  const onPointerAbsent = () => {
    if (state.pointerInsideWindow) {
      state.pointerInsideWindow = false;
      updateMiniExitBtn();
    }
    scheduleMiniAutoCollapse();
  };
  document.documentElement.addEventListener('mouseenter', onPointerPresent);
  document.addEventListener('pointermove', onPointerPresent, { passive: true });
  document.documentElement.addEventListener('mouseleave', onPointerAbsent);
  window.addEventListener('blur', onPointerAbsent);
  window.addEventListener('focus', () => cancelMiniAutoCollapse());

  // Edge resize aligned directly to the visible card bounds (+ drag-anywhere on non-interactive areas)
  const GRIP_OUT = 7;
  const GRIP_IN = 5;
  function getVisibleCardBounds() {
    if (state.miniMode) {
      let left = Infinity;
      let right = -Infinity;
      let top = Infinity;
      let bottom = -Infinity;
      const vp = $('view-progress');
      if (vp) {
        vp.querySelectorAll('.agy-card').forEach(node => {
          if (node.hidden || node.offsetParent === null) return;
          const r = node.getBoundingClientRect();
          if (r.height > 0) {
            left = Math.min(left, r.left);
            right = Math.max(right, r.right);
            top = Math.min(top, r.top);
            bottom = Math.max(bottom, r.bottom);
          }
        });
      }
      if (!Number.isFinite(left)) {
        return { left: 48, right: window.innerWidth - 48, top: 48, bottom: window.innerHeight - 48 };
      }
      bottom = Math.min(bottom, window.innerHeight - 4);
      return { left, right, top, bottom };
    }
    const topbar = document.querySelector('.topbar');
    if (!topbar) {
      return { left: 20, right: window.innerWidth - 20, top: 18, bottom: window.innerHeight - 22 };
    }
    const tb = topbar.getBoundingClientRect();
    let left = tb.left;
    let right = tb.right;
    let top = tb.top;
    let bottom = tb.bottom;

    const sb = $('sidebar');
    if (sb && sb.classList.contains('open')) {
      const r = sb.getBoundingClientRect();
      bottom = Math.max(bottom, r.bottom);
    } else {
      const activeSec = state.view === 'overview' ? $('view-overview') : $('view-progress');
      if (activeSec && !activeSec.hidden) {
        activeSec.querySelectorAll('.agy-card, .kpi-card, .overview-toolbar').forEach(node => {
          if (node.hidden || node.offsetParent === null) return;
          const r = node.getBoundingClientRect();
          if (r.height > 0 && r.bottom > bottom) bottom = r.bottom;
        });
      }
    }
    bottom = Math.min(bottom, window.innerHeight - 4);
    return { left, right, top, bottom };
  }

  function hitTestEdge(e) {
    const { left, right, top, bottom } = getVisibleCardBounds();
    const x = e.clientX;
    const y = e.clientY;
    const inX = x >= left - GRIP_OUT && x <= right + GRIP_OUT;
    const inY = y >= top - GRIP_OUT && y <= bottom + GRIP_OUT;
    if (!inX || !inY) return null;

    const l = x >= left - GRIP_OUT && x <= left + GRIP_IN;
    const r = x >= right - GRIP_IN && x <= right + GRIP_OUT;
    // Mini mode disallows vertical manual resizing (scrolls internally up to MINI_MAX_CSS_HEIGHT)
    const t = !state.miniMode && y >= top - GRIP_OUT && y <= top + GRIP_IN;
    const b = !state.miniMode && y >= bottom - GRIP_IN && y <= bottom + GRIP_OUT;

    if (t && l) return { dir: 13, cur: 'nwse-resize' };
    if (t && r) return { dir: 14, cur: 'nesw-resize' };
    if (b && l) return { dir: 16, cur: 'nesw-resize' };
    if (b && r) return { dir: 17, cur: 'nwse-resize' };
    if (l) return { dir: 10, cur: 'ew-resize' };
    if (r) return { dir: 11, cur: 'ew-resize' };
    if (t) return { dir: 12, cur: 'ns-resize' };
    if (b) return { dir: 15, cur: 'ns-resize' };
    return null;
  }
  // Unified drag-vs-click threshold (5px drag slop) so pressing & dragging even on collapsible headers moves the window cleanly
  const DRAG_SLOP_PX = 5;
  let dragCandidate = null;
  let isHostDragging = false;
  let suppressClickUntil = 0;

  document.addEventListener('click', e => {
    if (isHostDragging || Date.now() < suppressClickUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  window.addEventListener('pointermove', e => {
    if (dragCandidate && !dragCandidate.dragged) {
      if ((e.buttons & 1) === 0) {
        dragCandidate = null;
      } else {
        const dist = Math.hypot(e.clientX - dragCandidate.x, e.clientY - dragCandidate.y);
        if (dist >= (dragCandidate.slop || DRAG_SLOP_PX)) {
          dragCandidate.dragged = true;
          isHostDragging = true;
          suppressClickUntil = Date.now() + 400;
          try { window.chrome.webview.postMessage({ type: 'drag' }); } catch {}
          dragCandidate = null;
          return;
        }
      }
    }
    const hit = hitTestEdge(e);
    document.body.style.cursor = hit ? hit.cur : '';
  });

  window.addEventListener('pointerup', () => {
    dragCandidate = null;
    if (isHostDragging) {
      isHostDragging = false;
      suppressClickUntil = Date.now() + 260;
    }
  });
  window.addEventListener('pointercancel', () => {
    dragCandidate = null;
    isHostDragging = false;
  });

  window.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const hit = hitTestEdge(e);
    if (hit) {
      e.preventDefault();
      if ([12, 13, 14, 15, 16, 17].includes(hit.dir)) {
        manualResizeActive = true;
        clearTimeout(fitHeightTimer);
        clearTimeout(manualResizeEndTimer);
        manualResizeEndTimer = setTimeout(() => {
          manualResizeActive = false;
        }, 600);
      }
      try {
        window.chrome.webview.postMessage({
          type: 'resize',
          dir: hit.dir,
          maxHeight: computeUnclampedContentHeight()
        });
      } catch {}
      return;
    }
    // Allow drag-after-threshold anywhere except text inputs, selects, links, floating action buttons, and explicit no-drag controls
    if (e.target?.closest?.('input, select, textarea, a, .lan-url-box, .mini-float-btn, [data-no-drag]')) return;
    const isInteractiveToggle = Boolean(e.target?.closest?.('.tp-head, .proj-header, button, [role="button"]'));
    dragCandidate = { x: e.clientX, y: e.clientY, dragged: false, slop: isInteractiveToggle ? 9 : DRAG_SLOP_PX };
  });

  // Dynamic top/bottom alpha fade mask when content is clipped by a smaller window height
  function updateScrollFadeMasks() {
    const sc = $('content-scroll');
    if (!sc) return;
    const hasTop = sc.scrollTop > 2;
    const hasBottom = (sc.scrollHeight - sc.clientHeight - sc.scrollTop) > 4;
    sc.classList.toggle('fade-top', hasTop);
    sc.classList.toggle('fade-bottom', hasBottom);
  }
  $('content-scroll')?.addEventListener('scroll', updateScrollFadeMasks, { passive: true });
  window.addEventListener('resize', () => {
    updateScrollFadeMasks();
    scheduleReportHitRects();
    if (manualResizeActive && !document.body.classList.contains('pt-snap-bottom')) {
      clearTimeout(manualResizeEndTimer);
      userManualHeightCap = window.innerHeight;
      lastFitHeight = window.innerHeight;
      manualResizeEndTimer = setTimeout(() => {
        manualResizeActive = false;
      }, 260);
    }
  }, { passive: true });

  // Auto-fit window height dynamically as content changes (do NOT observe content-scroll here)
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      scheduleFitHeight(80);
      updateScrollFadeMasks();
      if (window.chrome?.webview) {
        updateMiniExitBtn();
        scheduleReportHitRects();
      }
    });
    const vp = $('view-progress');
    const vo = $('view-overview');
    const ts = $('toast-stack');
    const sl = $('session-list');
    if (vp) ro.observe(vp);
    if (vo) ro.observe(vo);
    if (ts) ro.observe(ts);
    if (sl) ro.observe(sl);
  }
  requestAnimationFrame(() => {
    updateScrollFadeMasks();
    scheduleReportHitRects();
  });
  document.querySelector('.app-shell')?.addEventListener('transitionend', () => scheduleReportHitRects(), true);
  document.querySelector('.app-shell')?.addEventListener('animationend', () => scheduleReportHitRects(), true);
}

window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
  if (state.theme === 'auto') applyTheme();
});

// Half-distance eased smooth vertical wheel scrolling across the app
(() => {
  const smoothers = new WeakMap();
  function attachSmoothWheel(el) {
    if (!el || smoothers.has(el)) return;
    const st = { target: el.scrollTop, current: el.scrollTop, raf: 0 };
    smoothers.set(el, st);
    const step = () => {
      const diff = st.target - st.current;
      if (Math.abs(diff) < 0.75) {
        st.current = st.target;
        el.scrollTop = st.target;
        st.raf = 0;
        return;
      }
      const delta = Math.sign(diff) * Math.max(1, Math.abs(diff) * 0.16);
      st.current = Math.abs(delta) >= Math.abs(diff) ? st.target : (st.current + delta);
      el.scrollTop = st.current;
      st.raf = requestAnimationFrame(step);
    };
    el.addEventListener('wheel', e => {
      if (e.ctrlKey || e.deltaY === 0) return;
      if (e.target?.closest?.('#range-pills')) return;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 0) return;
      e.preventDefault();
      if (!st.raf) {
        st.current = el.scrollTop;
        st.target = el.scrollTop;
      }
      const deltaPx = e.deltaMode === 1 ? e.deltaY * 16 : (e.deltaMode === 2 ? e.deltaY * el.clientHeight : e.deltaY);
      st.target = Math.max(0, Math.min(maxScroll, st.target + deltaPx * 0.5));
      if (!st.raf) st.raf = requestAnimationFrame(step);
    }, { passive: false });
  }
  attachSmoothWheel($('content-scroll'));
  attachSmoothWheel($('sidebar'));
  attachSmoothWheel($('session-list'));
})();

applyTheme();
renderNotifyBtn();
renderPinBtn();
renderMiniBtn();
bootstrap();
