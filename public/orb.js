// 1:1 port of Agy Powertools native 128-particle 3D ProgressOrb

const ORB_SEARCH_RE = /search|read|view|grep|find|list|glob|browse|inspect|resource|fetch|web|doc|wiki|drive|outline|symbol|lookup|query/i;
const ORB_CONNECT_RE = /subagent|swarm|agent|message|mcp|connect|sync|remote|ssh|quota|account|auth|login/i;
const ORB_N = 128;

export function resolveProgressOrbMode({ status = 'idle', phase = '', phaseDetail = '', recentActivity = [] } = {}) {
  if (status === 'error') return 'error';
  if (status === 'complete') return 'complete';
  if (status === 'stopped') return 'stopped';
  if (status === 'canceling') return 'working';
  if (status !== 'running') return 'idle';
  if (phase === 'waiting') return 'breathing';
  if (phase === 'subagent' || phase === 'background' || phase === 'retrying' || phase === 'retry') return 'connecting';
  if (phase === 'streaming') return 'composing';
  if (phase === 'tool') {
    const activeCall = Array.isArray(recentActivity) ? recentActivity.find(c => c && c.status === 'running') : null;
    const hint = `${phaseDetail || ''} ${activeCall?.label || ''} ${activeCall?.groupKey || ''}`;
    if (ORB_CONNECT_RE.test(hint)) return 'connecting';
    if (ORB_SEARCH_RE.test(hint) || activeCall?.groupKey === 'reads' || activeCall?.groupKey === 'searches') return 'searching';
    return 'working';
  }
  if (phaseDetail === 'waiting-model') return 'connecting';
  return 'solving';
}

const ORB_SEEDS = (() => {
  const out = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  const rings = 8;
  const perRing = 16;
  for (let i = 0; i < ORB_N; i++) {
    const fy = 1 - ((i + 0.5) / ORB_N) * 2;
    const fr = Math.sqrt(Math.max(0, 1 - fy * fy));
    const fth = ga * i;
    const row = Math.floor(i / perRing);
    const col = i % perRing;
    const latPhi = ((row + 0.8) / (rings + 0.6)) * Math.PI;
    const latTh = (col / perRing) * Math.PI * 2;
    const h1 = ((i * 37 + 13) % 97) / 97;
    const h2 = ((i * 53 + 29) % 89) / 89;
    const h3 = ((i * 71 + 7) % 83) / 83;
    out.push({
      fx: Math.cos(fth) * fr, fy, fz: Math.sin(fth) * fr, fth,
      row, col, latPhi, latTh, h1, h2, h3,
      nodePhi: Math.acos(1 - 2 * ((i % 26) + 0.5) / 26),
      nodeTh: Math.PI * (1 + Math.sqrt(5)) * (i % 26)
    });
  }
  return out;
})();

function rot3(x, y, z, ax, ay) {
  const ca = Math.cos(ay), sa = Math.sin(ay);
  const x1 = x * ca + z * sa, z1 = -x * sa + z * ca;
  const cb = Math.cos(ax), sb = Math.sin(ax);
  const y2 = y * cb - z1 * sb, z2 = y * sb + z1 * cb;
  return [x1, y2, z2];
}

function orbParticleTarget(mode, i, t) {
  const s = ORB_SEEDS[i];
  if (mode === 'complete' || mode === 'stopped' || mode === 'error') {
    const ang = (i / ORB_N) * Math.PI * 2 - Math.PI / 2;
    const jitter = mode === 'error' ? (((i * 3) % 5) - 2) * 0.045 : 0;
    const visible = i % 3 === 0;
    const rad = 1.02 + jitter;
    const [x, y, z] = rot3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0, 0.12, -0.08);
    return { x, y, z, a: visible ? (mode === 'stopped' ? 0.52 : 0.78) : 0, r: visible ? 0.78 : 0.4 };
  }
  if (mode === 'idle') {
    const ang = (i / ORB_N) * Math.PI * 2;
    const visible = i % 4 === 0;
    return { x: Math.cos(ang) * 0.94, y: Math.sin(ang) * 0.94, z: 0, a: visible ? 0.42 : 0, r: 0.72 };
  }
  if (mode === 'breathing') {
    const b = Math.sin(t * 1.9);
    const outer = i < 84;
    const idx = outer ? i : (i - 84), cnt = outer ? 84 : 44;
    const ang = (idx / cnt) * Math.PI * 2 + (outer ? t * 0.22 : -t * 0.3);
    const rad = outer ? (0.98 + b * 0.07) : (0.66 - b * 0.05);
    const visible = idx % 2 === 0;
    const [x, y, z] = rot3(Math.cos(ang) * rad, Math.sin(ang) * rad, Math.sin(ang * 2) * 0.06, 0.12, Math.sin(t * 0.5) * 0.12);
    return { x, y, z, a: visible ? (outer ? 0.82 : 0.42) : 0, r: outer ? 0.74 : 0.6 };
  }
  if (mode === 'solving') {
    const lock = Math.sin(t * 0.85);
    const rowDir = s.row % 2 === 0 ? 1 : -1;
    const twist = Math.max(0, lock) * 0.55 * rowDir;
    const th = s.latTh + t * 0.42 * rowDir + twist;
    const sp = Math.sin(s.latPhi), cp = Math.cos(s.latPhi);
    const [x, y, z] = rot3(sp * Math.cos(th), cp, sp * Math.sin(th), 0.32, t * 0.38);
    return { x, y, z, a: 0.84, r: 0.72 };
  }
  if (mode === 'searching') {
    const [x, y, z] = rot3(s.fx, s.fy, s.fz, 0.26, t * 0.52);
    const scan = (t * 2.1) % (Math.PI * 2);
    const ang = (Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2);
    let diff = Math.abs(ang - scan);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    const beam = Math.max(0, 1 - diff / 0.52);
    return { x, y, z, a: 0.36 + beam * 0.64, r: 0.62 + beam * 0.44 };
  }
  if (mode === 'composing') {
    const col = i % 16, row = Math.floor(i / 16);
    const u = (col / 16) * Math.PI * 2 + t * 0.42;
    const v = ((row + 0.6) / 8.2) * Math.PI;
    const sp = Math.sin(v), cp = Math.cos(v);
    const ripple = Math.sin(u * 2 - t * 2.8 + row * 0.65) * 0.11 * sp;
    const rad = 0.98 + ripple;
    const [x, y, z] = rot3(sp * Math.cos(u) * rad, cp * rad, sp * Math.sin(u) * rad, 0.26, t * 0.32);
    const crest = 0.5 + 0.5 * Math.sin(u * 2 - t * 2.8 + row * 0.65);
    return { x, y, z, a: 0.32 + crest * 0.66, r: 0.62 + crest * 0.3 };
  }
  if (mode === 'working') {
    const phi0 = Math.acos(Math.max(-1, Math.min(1, s.fy)));
    const flow = t * (0.9 + 0.55 * Math.sin(phi0 * 2 - t * 1.2));
    const th = s.fth + flow;
    const phi = Math.max(0.14, Math.min(Math.PI - 0.14, phi0 + Math.sin(t * 1.7 + s.h1 * 6.283) * 0.16));
    const sp = Math.sin(phi), cp = Math.cos(phi);
    const rad = 0.96 + 0.06 * Math.sin(t * 2.4 + s.h2 * 6.283);
    const [x, y, z] = rot3(sp * Math.cos(th) * rad, cp * rad, sp * Math.sin(th) * rad, 0.24, t * 0.45);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2 + s.h3 * 6.283);
    return { x, y, z, a: 0.34 + pulse * 0.62, r: 0.6 + pulse * 0.34 };
  }
  // connecting: 26 bright constellation nodes + faint atmospheric dust
  if (i < 26) {
    const phi = s.nodePhi + Math.sin(t * (0.24 + s.h1 * 0.3) + s.h2 * 6.283) * 0.22;
    const th = s.nodeTh + t * (0.28 + s.h3 * 0.26);
    const [x, y, z] = rot3(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th), 0.22, t * 0.22);
    return { x, y, z, a: 0.94, r: 0.86 };
  }
  const [x, y, z] = rot3(s.fx * 0.96, s.fy * 0.96, s.fz * 0.96, 0.22, t * 0.26);
  return { x, y, z, a: 0.2, r: 0.52 };
}

function isDarkThemeActive() {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false;
}

function drawMorphOrb(ctx, size, particles, channels, t, isDark, tiltX = 0, tiltY = 0) {
  const cx = size / 2, cy = size / 2, R = size * 0.39, fov = 3.4, unit = size / 44;
  const mono = isDark ? [244, 244, 246] : [24, 24, 27];
  const rgba = a => `rgba(${mono[0]},${mono[1]},${mono[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  ctx.clearRect(0, 0, size, size);

  const proj = (x, y, z) => {
    const [rx, ry, rz] = tiltX || tiltY ? rot3(x, y, z, tiltX, tiltY) : [x, y, z];
    const s = fov / (fov - rz);
    return { sx: cx + rx * R * s, sy: cy + ry * R * s, z: rz, s, d: (rz + 1) * 0.5 };
  };

  const projected = new Array(particles.length);
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    projected[i] = { ...proj(p.x, p.y, p.z), a: p.a, r: p.r, i };
  }

  if (channels.edge > 0.01) {
    ctx.lineWidth = Math.max(0.55, unit * 0.6);
    const nodeCount = Math.min(26, particles.length);
    const activeEdges = [];
    for (let i = 0; i < nodeCount; i++) {
      const a0 = particles[i], pa = projected[i];
      for (let j = i + 1; j < nodeCount; j++) {
        const b0 = particles[j];
        const dist = Math.hypot(a0.x - b0.x, a0.y - b0.y, a0.z - b0.z);
        if (dist < 0.95) {
          const pb = projected[j];
          const fade = (1 - dist / 0.95) * (0.2 + 0.8 * ((pa.d + pb.d) * 0.5)) * channels.edge;
          ctx.strokeStyle = rgba(fade * (isDark ? 0.46 : 0.36));
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();
          if (activeEdges.length < 4 && fade > 0.22) activeEdges.push([pa, pb]);
        }
      }
    }
    for (let k = 0; k < activeEdges.length; k++) {
      const [pa, pb] = activeEdges[k], u = (t * 0.85 + k * 0.33) % 1;
      ctx.fillStyle = rgba(0.9 * channels.edge);
      ctx.beginPath();
      ctx.arc(pa.sx + (pb.sx - pa.sx) * u, pa.sy + (pb.sy - pa.sy) * u, Math.max(0.75, unit * 0.95), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  projected.sort((a, b) => a.z - b.z);
  for (const p of projected) {
    if (p.a < 0.015) continue;
    const depthAlpha = p.a * (0.16 + 0.84 * Math.pow(p.d, 1.15));
    ctx.fillStyle = rgba(depthAlpha * (isDark ? 0.96 : 0.88));
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, Math.max(0.45, p.r * unit * p.s), 0, Math.PI * 2);
    ctx.fill();
  }

  if (channels.check > 0.02 || channels.stop > 0.02 || channels.err > 0.02) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.65, size * 0.042);
    if (channels.check > 0.02) {
      ctx.strokeStyle = rgba(0.88 * channels.check);
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.12, cy + size * 0.01);
      ctx.lineTo(cx - size * 0.03, cy + size * 0.1);
      ctx.lineTo(cx + size * 0.13, cy - size * 0.09);
      ctx.stroke();
    }
    if (channels.stop > 0.02) {
      ctx.fillStyle = rgba(0.68 * channels.stop);
      const sq = size * 0.15;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx - sq / 2, cy - sq / 2, sq, sq, size * 0.032);
      else ctx.rect(cx - sq / 2, cy - sq / 2, sq, sq);
      ctx.fill();
    }
    if (channels.err > 0.02) {
      ctx.strokeStyle = rgba(0.88 * channels.err);
      ctx.fillStyle = rgba(0.88 * channels.err);
      ctx.beginPath();
      ctx.moveTo(cx, cy - size * 0.12);
      ctx.lineTo(cx, cy + size * 0.03);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + size * 0.11, Math.max(1.1, size * 0.026), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function createProgressOrbController(size = 44) {
  let canvas = null;
  let rafId = 0;
  let lastMs = 0;
  const st = {
    mode: 'idle',
    isAnimated: false,
    t: 1.2,
    particles: Array.from({ length: ORB_N }, (_, i) => orbParticleTarget('idle', i, 1.2)),
    channels: { edge: 0, check: 0, stop: 0, err: 0 },
    tiltX: 0, tiltY: 0, targetX: 0, targetY: 0
  };

  function drawNow() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(3, Math.max(2, Number(window.devicePixelRatio) || 2));
    const px = Math.round(size * dpr);
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMorphOrb(ctx, size, st.particles, st.channels, st.t, isDarkThemeActive(), st.tiltX, st.tiltY);
    ctx.restore();
  }

  function step(now) {
    if (!canvas || !canvas.isConnected || document.hidden) {
      rafId = 0;
      lastMs = 0;
      return;
    }
    const dt = lastMs ? Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000)) : 0.016;
    lastMs = now;
    if (st.isAnimated) st.t += dt;
    const k = 1 - Math.exp(-dt * 6.2);
    st.tiltX += (st.targetX - st.tiltX) * Math.min(1, dt * 10);
    st.tiltY += (st.targetY - st.tiltY) * Math.min(1, dt * 10);

    let maxDelta = 0;
    for (let i = 0; i < ORB_N; i++) {
      const p = st.particles[i];
      const tg = orbParticleTarget(st.mode, i, st.t);
      const dx = tg.x - p.x, dy = tg.y - p.y, dz = tg.z - p.z, da = tg.a - p.a, dr = tg.r - p.r;
      p.x += dx * k; p.y += dy * k; p.z += dz * k; p.a += da * k; p.r += dr * k;
      const d = Math.abs(dx) + Math.abs(dy) + Math.abs(dz) + Math.abs(da);
      if (d > maxDelta) maxDelta = d;
    }
    const chTargets = {
      edge: st.mode === 'connecting' ? 1 : 0,
      check: st.mode === 'complete' ? 1 : 0,
      stop: st.mode === 'stopped' ? 1 : 0,
      err: st.mode === 'error' ? 1 : 0
    };
    for (const key of ['edge', 'check', 'stop', 'err']) {
      const diff = chTargets[key] - st.channels[key];
      st.channels[key] += diff * k;
      if (Math.abs(diff) > maxDelta) maxDelta = Math.abs(diff);
    }

    drawNow();

    if (!st.isAnimated && maxDelta < 0.004 && Math.abs(st.tiltX) < 0.002 && Math.abs(st.tiltY) < 0.002) {
      rafId = 0;
      lastMs = 0;
      return;
    }
    rafId = requestAnimationFrame(step);
  }

  function wake() {
    if (!canvas || !canvas.isConnected) return;
    if (!rafId) rafId = requestAnimationFrame(step);
  }

  function attach(el, params = {}) {
    canvas = el;
    const nextMode = resolveProgressOrbMode(params);
    st.mode = nextMode;
    st.isAnimated = ['solving', 'searching', 'working', 'composing', 'connecting', 'breathing'].includes(nextMode);
    if (canvas) {
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      canvas.onpointermove = e => {
        const rect = canvas.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        st.targetY = nx * 0.45;
        st.targetX = -ny * 0.45;
        wake();
      };
      canvas.onpointerleave = () => {
        st.targetX = 0;
        st.targetY = 0;
        wake();
      };
      drawNow();
      wake();
    }
  }

  function redrawTheme() {
    drawNow();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) wake();
  });

  return { attach, redrawTheme };
}
