// 16:9 (1920x1080) English episode «10 record-breaking cities»: an original code-drawn illustration per scene
// (no photos, no logos: generic skylines, towers and diagrams) + the toj character + word-timed captions.
// Deterministic: renderAt(t) depends only on t (seconds). Episode: episodes/record-cities-en.json
// Based on web/records.js; captions support "828{4}" (one word on screen = 4 spoken words).
(() => {
  const W = 1920, H = 1080;
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const FONT = 'Inter, "DejaVu Sans", sans-serif';
  const CX = 1130, CY = 450;
  const AV = { x: 40, y: 735, w: 300 };
  const CAP = { x: 380, w: 1500, bottom: 1046 };

  let EP = null, TL = null, AVIMG = null;
  let I = 0, P = 0, T = 0;

  // ---------- Yordamchilar ----------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const back = k => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const seg = (p, a, b) => clamp((p - a) / Math.max(0.0001, b - a));
  const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function circle(x, y, r, fill, stroke, lw = 6) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function ell(x, y, rx, ry, rot, fill, stroke, lw = 6) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = lw; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function line(pts, color, lw = 6, dash) {
    ctx.beginPath(); pts.forEach(([x, y], k) => k ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
  }
  function text(s, x, y, size, color, { weight = 900, align = 'center', stroke, lw, base = 'middle', shadow } = {}) {
    ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = base;
    if (stroke) { ctx.lineWidth = lw ?? size * 0.16; ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.strokeText(s, x, y); }
    if (shadow) { ctx.shadowColor = shadow; ctx.shadowBlur = 20; }
    ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.shadowBlur = 0;
  }
  // Pop-in masshtabi
  function popIn(k) { return k <= 0 ? 0 : k >= 1 ? 1 : back(k); }
  function withT(x, y, s, rot, fn) { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (s !== 1) ctx.scale(s, s); fn(); ctx.restore(); }


  // ---------- Vaqt ----------
  function sceneAt(t) {
    const sc = TL.scenes;
    for (let i = 0; i < sc.length; i++) if (t < sc[i].end || i === sc.length - 1)
      return { i, p: clamp((t - sc[i].start) / Math.max(0.001, sc[i].end - sc[i].start)) };
  }
  function ampAt(t) {
    const a = TL.amp; if (!a || !a.length) return 0;
    const f = t * TL.ampFps, i = Math.floor(f);
    return lerp(a[clamp(i, 0, a.length - 1)], a[clamp(i + 1, 0, a.length - 1)], f - i);
  }
  // k-so'z (aytilgan so'zlar bo'yicha indeks) aytilgan payt: sahna ulushi
  function wp(k, i = I) {
    const s = TL.scenes[i], w = s.words && s.words[clamp(k, 0, s.words.length - 1)];
    if (!w) return clamp(k / 20);
    return clamp((w.s - s.start) / Math.max(0.001, s.end - s.start));
  }
  function wEnd(k, i = I) {
    const s = TL.scenes[i], w = s.words && s.words[clamp(k, 0, s.words.length - 1)];
    if (!w) return clamp((k + 1) / 20);
    return clamp((w.e - s.start) / Math.max(0.001, s.end - s.start));
  }
  const secs = () => TL.scenes[I].end - TL.scenes[I].start;

  // Subtitr so'zlari. "251{4}": ekranda bitta so'z, ovozda 4 ta ("ikki yuz ellik bir").
  const SUBS = [];
  function subOf(i) {
    if (SUBS[i]) return SUBS[i];
    const sc = EP.scenes[i], toks = (sc.subtitle || sc.text).split(/\s+/);
    // timeline.json dagi so'z vaqtlari allaqachon subtitr so'zlari bo'yicha (audio.mjs "{n}" ni hisobga oladi)
    const words = toks.map(t => t.replace(/\{\d+\}$/, ''));
    return (SUBS[i] = { words, starts: words.map((_, k) => k), total: words.length });
  }
  // Subtitrdagi so'z (aniq yoki qismi) -> aytilgan so'z indeksi
  function wa(str, i = I) {
    const s = subOf(i);
    let n = s.words.indexOf(str);
    if (n < 0) n = s.words.findIndex(w => w.toLowerCase().includes(str.toLowerCase()));
    return n < 0 ? 0 : s.starts[n];
  }
  const at = (str, d = 0.06) => seg(P, wp(wa(str)), wp(wa(str)) + d);   // so'zdan boshlanadigan 0..1
  const after = str => P >= wp(wa(str));

  // ---------- Background ----------
  const THEME = [
    ['#5c3a12', '#1c0f04', '#ffd23f'],   // 1 Dubai (desert gold)
    ['#3a4a5c', '#0e141c', '#f2f6fa'],   // 2 Ashgabat (white marble)
    ['#123f5c', '#06182a', '#7fd8ff'],   // 3 New York
    ['#4a1838', '#1a0814', '#ff8fc7'],   // 4 Tokyo (neon)
    ['#0f3d2e', '#071a14', '#5be37d'],   // 5 Jakarta
    ['#5c1a1a', '#200808', '#ffb3b3'],   // 6 Vienna
    ['#2a1e5c', '#0d0a22', '#b8a6ff'],   // 7 Paris
    ['#1b3a5c', '#07121f', '#cfe6ff'],   // 8 Oymyakon (ice)
    ['#4a3a10', '#1c1406', '#ffe08a'],   // 9 Vatican
    ['#5c3410', '#201004', '#ffb35c'],   // 10 Manila
  ];
  const INTRO_THEME = ['#7a0d16', '#1a0306', '#ffd23f'];
  const themeOf = i => { const c = EP.scenes[i].chapter; return c >= 0 ? THEME[c] : INTRO_THEME; };
  const ACC = () => themeOf(I)[2];
  const INK = '#0a1222';

  function drawBackground() {
    const th = themeOf(I);
    const g = ctx.createRadialGradient(CX, CY, 80, CX, CY, 1300);
    g.addColorStop(0, th[0]); g.addColorStop(1, th[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = 0.07;
    for (let k = 0; k < 14; k++) {
      const x = (hash(k) * W + T * (12 + hash(k + 5) * 20)) % (W + 200) - 100;
      const y = hash(k + 9) * H + Math.sin(T * 0.5 + k) * 20;
      circle(x, y, 20 + hash(k + 3) * 70, th[2]);
    }
    ctx.restore();
    const v = ctx.createRadialGradient(W / 2, H / 2, 500, W / 2, H / 2, 1150);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  // ---------- Shared elements ----------
  const fmt = (v, dec) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  // counts up from 0 to val
  function counter(x, y, val, dec, unit, k, size = 110, color = '#ffd23f', from = 0) {
    if (k <= 0) return;
    const v = lerp(from, val, ease(clamp(k)));
    withT(x, y, 1 + (k >= 1 ? Math.sin(T * 4) * 0.015 : 0), 0, () => {
      text(fmt(v, dec) + (unit ? ' ' + unit : ''), 0, 0, size, color, { stroke: INK, lw: size * 0.16, shadow: k >= 1 ? color : null });
    });
  }
  function label(s, x, y, size = 36, bg = '#ffd23f', fg = INK, k = 1) {
    if (k <= 0) return;
    withT(x, y, popIn(k), 0, () => {
      ctx.font = `900 ${size}px ${FONT}`; const w = ctx.measureText(s).width + size * 1.2;
      rr(-w / 2, -size * 0.8, w, size * 1.6, size * 0.8); ctx.fillStyle = bg; ctx.fill();
      text(s, 0, 2, size, fg);
    });
  }
  function dimLine(x1, y1, x2, y2, k, color = '#ffd23f', lw = 6) {
    if (k <= 0) return;
    const xe = lerp(x1, x2, k), ye = lerp(y1, y2, k);
    const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a) * 22, ny = Math.cos(a) * 22;
    line([[x1, y1], [xe, ye]], color, lw);
    line([[x1 - nx, y1 - ny], [x1 + nx, y1 + ny]], color, lw);
    if (k >= 1) line([[x2 - nx, y2 - ny], [x2 + nx, y2 + ny]], color, lw);
  }
  function stamp(s, x, y, k, color = '#5be37d', rot = -0.12, size = 54) {
    if (k <= 0) return;
    withT(x, y, lerp(2.2, 1, ease(k)), rot, () => {
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.font = `900 ${size}px ${FONT}`; const w = ctx.measureText(s).width + 70;
      rr(-w / 2, -size * 0.93, w, size * 1.85, 14); ctx.lineWidth = 10; ctx.strokeStyle = color; ctx.stroke();
      text(s, 0, 4, size, color); ctx.globalAlpha = 1;
    });
  }
  function checkMark(x, y, s, k = 1, ok = true) {
    withT(x, y, s * popIn(k), 0, () => {
      circle(0, 0, 60, ok ? '#2fbf5b' : '#e63946', '#fff', 8);
      if (ok) line([[-28, 2], [-6, 24], [30, -22]], '#fff', 14);
      else { line([[-24, -24], [24, 24]], '#fff', 14); line([[24, -24], [-24, 24]], '#fff', 14); }
    });
  }
  function card(x, y, w, h, k, fill = 'rgba(6,10,20,0.78)', stroke) {
    if (k <= 0) return false;
    ctx.save(); ctx.translate(x, y); const s = popIn(k); ctx.scale(s, s);
    rr(-w / 2, -h / 2, w, h, 26); ctx.fillStyle = fill; ctx.fill();
    if (stroke) { ctx.lineWidth = 5; ctx.strokeStyle = stroke; ctx.stroke(); }
    ctx.restore(); return true;
  }
  // tiny person icon (feet at y)
  function pip(x, y, s, color) {
    circle(x, y - 34 * s, 9 * s, color);
    rr(x - 10 * s, y - 24 * s, 20 * s, 24 * s, 8 * s); ctx.fillStyle = color; ctx.fill();
  }
  // generic skyline with lit windows (deterministic)
  function skyline(x0, x1, base, o = {}) {
    const seed = o.seed || 1, maxH = o.maxH || 300, col = o.color || 'rgba(10,18,34,0.92)', win = o.win || 'rgba(255,210,63,0.55)';
    let x = x0, n = 0;
    while (x < x1) {
      const w = 50 + hash(seed + n) * 70, h = maxH * (0.25 + 0.75 * hash(seed + n + 50)) * (o.k ?? 1);
      ctx.fillStyle = col; ctx.fillRect(x, base - h, w - 6, h);
      if (o.windows !== false) for (let yy = base - h + 14; yy < base - 14; yy += 22) for (let xx = x + 8; xx < x + w - 18; xx += 16)
        if (hash(xx * 0.37 + yy * 1.7 + seed) > 0.55) { ctx.fillStyle = hash(xx + yy + Math.floor(T * 0.5)) > 0.97 ? 'rgba(255,255,255,0.2)' : win; ctx.fillRect(xx, yy, 7, 10); }
      x += w; n++;
    }
  }
  // stepped needle skyscraper (generic, not a logo), base centre x, ground y, height px
  function needle(x, y, h, k = 1, color = '#dfe8f2') {
    const hh = h * k;
    if (hh <= 2) return;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 200, y - hh, 400, hh + 2); ctx.clip();
    ctx.fillStyle = color;
    const steps = [[1.0, 18], [0.86, 30], [0.72, 44], [0.56, 60], [0.4, 78], [0.24, 96], [0.1, 112]];
    for (const [f, w] of steps) { ctx.fillRect(x - w / 2, y - h * f, w, h * f); }
    line([[x, y - h], [x, y - h * 1.0 - 4]], color, 4);
    ctx.fillStyle = 'rgba(120,170,220,0.35)';
    for (let yy = y - h * 0.95; yy < y - 6; yy += 14) ctx.fillRect(x - 3, yy, 6, 7);
    ctx.restore();
  }
  // lattice A-frame tower (generic outline)
  function latticeTower(x, y, h, color, lw = 6) {
    const w = h * 0.36;
    const L = u => [x - w / 2 * Math.pow(1 - u, 1.8) - 6, y - h * u], R = u => [x + w / 2 * Math.pow(1 - u, 1.8) + 6, y - h * u];
    line(Array.from({ length: 20 }, (_, j) => L(j / 19)), color, lw); line(Array.from({ length: 20 }, (_, j) => R(j / 19)), color, lw);
    for (const u of [0.18, 0.42, 0.7]) line([L(u), R(u)], color, lw);
    for (let j = 0; j < 9; j++) { const u = j / 10, v = (j + 1) / 10; line([L(u), R(v)], color, lw * 0.4); line([R(u), L(v)], color, lw * 0.4); }
    ctx.beginPath(); ctx.arc(x, y, w * 0.28, Math.PI, 0); ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.stroke();
    line([[x, y - h], [x, y - h - h * 0.06]], color, lw * 0.7);
  }
  function dome(x, y, r, color = '#ffe08a', o = {}) {
    rr(x - r * 1.05, y - r * 0.5, r * 2.1, r * 0.5, 6); ctx.fillStyle = o.drum || '#d9c48a'; ctx.fill();
    for (let j = -3; j <= 3; j++) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + j * r * 0.28 - 4, y - r * 0.44, 8, r * 0.36); }
    ctx.beginPath(); ctx.arc(x, y - r * 0.5, r, Math.PI, 0); ctx.fillStyle = color; ctx.fill();
    for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.ellipse(x, y - r * 0.5, Math.abs(j) * r * 0.34 + 1, r, 0, Math.PI, Math.PI * 1.5); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.stroke(); }
    rr(x - r * 0.12, y - r * 1.75, r * 0.24, r * 0.3, 4); ctx.fillStyle = color; ctx.fill();
    line([[x, y - r * 1.75], [x, y - r * 2.05]], color, 5); line([[x - 12, y - r * 1.95], [x + 12, y - r * 1.95]], color, 5);
  }
  function snowflake(x, y, r, color = '#fff', lw = 5) {
    for (let a = 0; a < 6; a++) {
      const c = Math.cos(a * Math.PI / 3), s = Math.sin(a * Math.PI / 3);
      line([[x, y], [x + c * r, y + s * r]], color, lw);
      const bx = x + c * r * 0.6, by = y + s * r * 0.6;
      for (const d of [-1, 1]) { const a2 = a * Math.PI / 3 + d * 0.6; line([[bx, by], [bx + Math.cos(a2) * r * 0.3, by + Math.sin(a2) * r * 0.3]], color, lw * 0.8); }
    }
  }
  function star8(x, y, r, fill, stroke) {
    ctx.beginPath();
    for (let j = 0; j < 16; j++) { const a = j * Math.PI / 8 - Math.PI / 2, rad = j % 2 ? r * 0.62 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.lineWidth = 5; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function wheel(x, y, r, rot, color = '#fff', cabins = 16) {
    circle(x, y, r, null, color, 6); circle(x, y, r * 0.15, color);
    for (let j = 0; j < cabins; j++) {
      const a = rot + j * Math.PI * 2 / cabins, cx = x + Math.cos(a) * r, cy = y + Math.sin(a) * r;
      line([[x, y], [cx, cy]], color, 2);
      rr(cx - 12, cy, 24, 22, 6); ctx.fillStyle = ['#ff8fc7', '#7fd8ff', '#ffd23f', '#5be37d'][j % 4]; ctx.fill();
    }
    line([[x, y], [x - r * 0.55, y + r * 1.2]], color, 8); line([[x, y], [x + r * 0.55, y + r * 1.2]], color, 8);
  }
  function train(x, y, len, color = '#e6eef7', stripe = '#5be37d', cars = 4) {
    const cw = len / cars;
    for (let c = 0; c < cars; c++) {
      const cx = x + c * cw;
      rr(cx, y - 70, cw - 8, 70, c === cars - 1 ? 30 : 10); ctx.fillStyle = color; ctx.fill();
      ctx.fillStyle = stripe; ctx.fillRect(cx, y - 30, cw - 8, 10);
      for (let w = 0; w < 4; w++) { rr(cx + 14 + w * (cw - 30) / 4, y - 60, (cw - 40) / 4 - 6, 22, 4); ctx.fillStyle = '#2b3550'; ctx.fill(); }
    }
  }
  function thermo(x, top, bottom, k, color = '#4dabff') {
    rr(x - 34, top - 20, 68, bottom - top + 40, 34); ctx.fillStyle = '#f4f8fc'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#9fb3c8'; ctx.stroke();
    circle(x, bottom + 50, 62, '#f4f8fc', '#9fb3c8', 6); circle(x, bottom + 50, 46, color);
    const lvl = lerp(top + 20, bottom - 10, k);
    rr(x - 16, lvl, 32, bottom + 20 - lvl, 14); ctx.fillStyle = color; ctx.fill();
    return lvl;
  }

  // ---------- City icons ----------
  function icon(k, x, y, s, t) {
    withT(x, y, s, 0, () => {
      circle(0, 0, 90, THEME[k][0], THEME[k][2], 8);
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.clip();
      const c = THEME[k][2];
      if (k === 0) { ctx.fillStyle = 'rgba(255,210,63,0.25)'; ctx.fillRect(-90, 50, 180, 40); needle(0, 70, 140, 1, '#fff'); }
      if (k === 1) { for (let j = 0; j < 5; j++) { rr(-74 + j * 30, 10 - hash(j + 3) * 60, 26, 80, 4); ctx.fillStyle = '#fff'; ctx.fill(); } star8(0, -45, 24 + Math.sin(t * 3) * 2, '#7fd8ff'); }
      if (k === 2) { skyline(-90, 90, 60, { seed: 9, maxH: 120 }); ctx.fillStyle = c; ctx.fillRect(-90, 58, 180, 6); }
      if (k === 3) { train(-110 + ((t * 40) % 40), 34, 240, '#fff', c, 2); line([[-90, 40], [90, 40]], '#fff', 5); }
      if (k === 4) { for (let j = 0; j < 12; j++) pip(-60 + (j % 4) * 40, -10 + Math.floor(j / 4) * 40, 0.9, j % 3 ? '#fff' : c); }
      if (k === 5) { ctx.beginPath(); ctx.moveTo(0, 50); ctx.bezierCurveTo(-90, -10, -40, -80, 0, -36); ctx.bezierCurveTo(40, -80, 90, -10, 0, 50); ctx.fillStyle = '#ff6b81'; ctx.fill(); text('99.1', 0, -6, 34, '#fff', { stroke: INK, lw: 6 }); }
      if (k === 6) latticeTower(0, 70, 140, '#fff', 5);
      if (k === 7) { snowflake(0, 0, 60 + Math.sin(t * 2) * 3, '#fff', 7); }
      if (k === 8) dome(0, 60, 50, '#ffe08a');
      if (k === 9) { for (let j = 0; j < 64; j++) { const xx = -70 + (j % 8) * 20, yy = -70 + Math.floor(j / 8) * 20; rr(xx, yy, 16, 16, 3); ctx.fillStyle = hash(j) > 0.5 ? c : '#fff'; ctx.fill(); } }
      ctx.restore();
    });
  }

  // ---------- Illustrations (scene.art) ----------
  const GROUND = 820;
  function ground(color = 'rgba(0,0,0,0.35)') { ctx.fillStyle = color; ctx.fillRect(380, GROUND, W - 380, H - GROUND); }
  const wordK = (w, d = 0.06) => (after(w) ? at(w, d) : 0);

  const ART = {
    intro(p) {
      ctx.save(); ctx.translate(CX, CY - 60); ctx.rotate(T * 0.15);
      for (let k = 0; k < 16; k++) { ctx.rotate(Math.PI / 8); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60, -1100); ctx.lineTo(60, -1100); ctx.closePath(); ctx.fillStyle = k % 2 ? 'rgba(255,210,63,0.07)' : 'rgba(255,255,255,0.03)'; ctx.fill(); }
      ctx.restore();
      for (let k = 0; k < 60; k++) {
        const x = 380 + hash(k) * 1500, y = ((hash(k + 1) * 1200 + T * (80 + hash(k + 2) * 120)) % 1200) - 100;
        withT(x, y, 1, T * 3 + k, () => { ctx.fillStyle = ['#ffd23f', '#e63946', '#5be37d', '#7fd8ff', '#ff8fc7'][k % 5]; ctx.fillRect(-8, -4, 16, 8); });
      }
      const k1 = seg(p, 0.0, 0.08);
      withT(CX, 200, popIn(k1) * (1 + Math.sin(T * 3) * 0.015), -0.03, () => {
        text('WELCOME TO', 0, -60, 100, '#ffffff', { stroke: INK, lw: 18 });
        text('THE CHANNEL!', 0, 55, 124, '#ffd23f', { stroke: INK, lw: 20, shadow: '#ffd23f' });
      });
      const k2 = at('counting', 0.08);
      if (k2 > 0) { ctx.save(); ctx.globalAlpha = k2; ctx.font = `900 50px ${FONT}`; const w = ctx.measureText(EP.title).width + 80; rr(CX - w / 2, 340, w, 84, 42); ctx.fillStyle = '#e63946'; ctx.fill(); text(EP.title, CX, 384, 50, '#fff'); ctx.restore(); }
      const a0 = wp(wa('10'));
      for (let k = 0; k < 10; k++) { const a = seg(p, a0 + k * 0.03, a0 + k * 0.03 + 0.08); if (a > 0) icon(k, CX - 600 + (k % 5) * 300, 560 + Math.floor(k / 5) * 200 + Math.sin(T * 3 + k) * 6, 0.8 * popIn(a), T); }
    },

    dubai_tower(p) {
      // dusk sun + dunes + small generic skyline
      circle(CX + 500, 330, 90, 'rgba(255,180,60,0.35)');
      ctx.fillStyle = '#7a4f1d'; ctx.beginPath(); ctx.moveTo(380, GROUND); for (let x = 380; x <= W; x += 40) ctx.lineTo(x, GROUND - 20 - Math.sin(x * 0.01) * 14); ctx.lineTo(W, H); ctx.lineTo(380, H); ctx.closePath(); ctx.fill();
      skyline(420, 1860, GROUND - 10, { seed: 3, maxH: 170, color: 'rgba(25,14,6,0.85)' });
      const px = 0.72, x = CX + 120;           // 1 m = 0.72 px
      // record collector pile
      const rc = at('collects', 0.1);
      if (rc > 0 && !after('Burj')) { for (let j = 0; j < 7; j++) { const kk = seg(rc, j * 0.1, j * 0.1 + 0.4); if (kk > 0) withT(CX - 380 + j * 120, 360 + Math.sin(T * 3 + j) * 8, popIn(kk), 0, () => { rr(-34, -10, 68, 70, 10); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.beginPath(); ctx.arc(0, -10, 34, 0, Math.PI); ctx.fill(); text('★', 0, 26, 30, '#7a5a00'); }); } label('WORLD RECORDS, ON PURPOSE', CX, 500, 44, '#ffd23f', INK, rc); }
      const k = seg(p, wp(wa('Burj')), wEnd(wa('828')) + 0.02);
      // ruler
      if (k > 0) {
        for (let m = 0; m <= 800; m += 100) { const y = GROUND - 20 - m * px; line([[CX - 470, y], [CX - 440, y]], 'rgba(255,255,255,0.7)', 3); text(m + ' m', CX - 480, y, 22, 'rgba(255,255,255,0.8)', { align: 'right', weight: 800 }); }
        line([[CX - 440, GROUND - 20], [CX - 440, GROUND - 20 - 828 * px]], 'rgba(255,255,255,0.4)', 3);
        // 330 m lattice tower for scale
        latticeTower(CX - 200, GROUND - 20, 330 * px, 'rgba(255,255,255,0.55)', 4);
        text('330 M', CX - 200, GROUND + 20, 26, 'rgba(255,255,255,0.8)', { weight: 800 });
        needle(x, GROUND - 20, 828 * px, ease(k), '#e8eef5');
        const yTop = GROUND - 20 - 828 * px * ease(k);
        line([[CX - 440, yTop], [x - 20, yTop]], '#ffd23f', 4, [14, 10]);
        counter(x + 260, Math.max(yTop + 40, 140), 828, 0, 'M', k, 90);
        label('TALLEST BUILDING', x + 260, Math.max(yTop + 40, 140) + 90, 34, '#ffd23f', INK, at('tallest'));
      }
    },

    dubai_hotel_pool(p) {
      ground();
      // left: tallest hotel
      const hx = CX - 360, px = 1.25, hk = ease(seg(p, 0.02, 0.2));
      const hh = 377 * px * hk;
      rr(hx - 55, GROUND - hh, 110, hh, 8); ctx.fillStyle = '#cfd9e6'; ctx.fill();
      ctx.fillStyle = '#5a6b85'; for (let yy = GROUND - hh + 16; yy < GROUND - 10; yy += 16) ctx.fillRect(hx - 44, yy, 88, 6);
      if (hk > 0.95) { ctx.fillStyle = '#4dabff'; ctx.fillRect(hx - 55, GROUND - hh - 14, 110, 14); }
      const hkc = at('377', 0.1);
      if (hkc > 0) { dimLine(hx + 90, GROUND, hx + 90, GROUND - 377 * px, hkc); counter(hx, GROUND - 377 * px - 70, 377, 0, 'M', hkc, 70); }
      label('TALLEST HOTEL', hx, GROUND + 40, 30, '#ffd23f', INK, at('tallest'));
      // right: deepest pool (cross-section)
      const dk = at('Deep', 0.06);
      if (dk > 0) {
        ctx.save(); ctx.globalAlpha = dk;
        const x0 = CX + 30, x1 = CX + 600, top = 190, dpx = 9.6;   // 1 m = 9.6 px -> 60 m = 576 px
        const g = ctx.createLinearGradient(0, top, 0, top + 60.02 * dpx); g.addColorStop(0, '#4dd0ff'); g.addColorStop(1, '#03274a');
        ctx.fillStyle = g; ctx.fillRect(x0, top, x1 - x0, 60.02 * dpx);
        ctx.lineWidth = 8; ctx.strokeStyle = '#e6eef7'; ctx.strokeRect(x0, top, x1 - x0, 60.02 * dpx);
        for (let m = 0; m <= 60; m += 10) { const y = top + m * dpx; line([[x1, y], [x1 + 24, y]], '#fff', 3); text(m + ' m', x1 + 34, y, 22, '#fff', { align: 'left', weight: 800 }); }
        // sunken-city blocks at the bottom
        for (let j = 0; j < 6; j++) { const bh = 30 + hash(j + 40) * 60; ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x0 + 20 + j * 92, top + 60.02 * dpx - bh, 70, bh); }
        const sk = seg(p, wp(wa('Deep')), wEnd(wa('60.02')) + 0.02), dy = top + 30 + (60.02 * dpx - 70) * ease(sk), dxp = lerp(x0 + 120, x0 + 300, ease(sk));
        // diver
        withT(dxp, dy, 1, 0.6, () => { rr(-40, -12, 80, 24, 12); ctx.fillStyle = '#222'; ctx.fill(); circle(46, 0, 14, '#f1c27d'); rr(-30, -24, 40, 14, 6); ctx.fillStyle = '#ffd23f'; ctx.fill(); line([[-40, 0], [-70, Math.sin(T * 8) * 12]], '#222', 10); });
        for (let b = 0; b < 10; b++) { const ph = (T * 0.6 + b / 10) % 1; circle(dxp + 40 + Math.sin(ph * 12 + b) * 10, dy - ph * (dy - top), 5 + b % 3 * 2, null, 'rgba(255,255,255,0.7)', 3); }
        ctx.restore();
        const ck = at('60.02', 0.1);
        if (ck > 0) counter((x0 + x1) / 2, top + 60.02 * dpx + 0 - 300, 60.02, 2, 'M DEEP', ck, 70);
        label('DEEPEST POOL FOR DIVING', (x0 + x1) / 2, 140, 32, '#4dd0ff', INK, at('deepest'));
      }
    },

    marble_city(p) {
      const bx = CX - 560, by = 170, S = 560, n = 24, cs = S / n;
      const mk = seg(p, wp(wa('22')) - 0.02, wp(wa('22')) + 0.06);
      const showMap = after('white');
      // map square = 22 km²
      ctx.save(); ctx.globalAlpha = showMap ? 1 : 0.35;
      rr(bx - 10, by - 10, S + 20, S + 20, 14); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
      ctx.restore();
      const bk = seg(p, wp(wa('counted')), wEnd(wa('543')) + 0.05);
      const cells = [];
      for (let j = 0; j < n * n; j++) cells.push([hash(j * 3.1 + 7), j]);
      cells.sort((a, b) => a[0] - b[0]);
      const shown = Math.round(543 * ease(bk));
      for (let q = 0; q < shown; q++) { const j = cells[q][1], cx = bx + (j % n) * cs, cy = by + Math.floor(j / n) * cs; rr(cx + 2, cy + 2, cs - 4, cs - 4, 3); ctx.fillStyle = hash(j) > 0.85 ? '#ffd23f' : '#f4f6fa'; ctx.fill(); }
      if (mk > 0) { ctx.save(); ctx.globalAlpha = mk; ctx.lineWidth = 8; ctx.strokeStyle = '#7fd8ff'; ctx.setLineDash([20, 12]); ctx.strokeRect(bx - 10, by - 10, S + 20, S + 20); ctx.setLineDash([]); ctx.restore(); label('22 KM²', bx + S / 2, by + S + 50, 40, '#7fd8ff', INK, mk); }
      const rx = CX + 380;
      if (bk > 0) { counter(rx, 250, 543, 0, '', bk, 130, '#ffffff'); text('BUILDINGS', rx, 350, 44, '#fff', { stroke: INK, lw: 8 }); }
      const ak = at('4.5', 0.12);
      if (ak > 0) { counter(rx, 500, 4.5, 1, 'MILLION M²', ak, 70, '#ffd23f'); text('OF WHITE MARBLE', rx, 570, 38, '#fff', { stroke: INK, lw: 7 }); }
      if (!after('counted')) withT(rx, 420, popIn(at('white', 0.08)), -0.04, () => { text('THE WHITE', 0, -50, 90, '#fff', { stroke: INK, lw: 14 }); text('MARBLE CITY', 0, 50, 90, '#f2f6fa', { stroke: INK, lw: 14, shadow: '#fff' }); });
    },

    star_wheel(p) {
      ground();
      // TV tower with an 8-pointed star
      const tx = CX - 330;
      line([[tx, GROUND], [tx, 170]], '#e6eef7', 26); line([[tx - 60, GROUND], [tx, 520]], '#e6eef7', 12); line([[tx + 60, GROUND], [tx, 520]], '#e6eef7', 12);
      line([[tx, 170], [tx, 110]], '#e6eef7', 8);
      const sk = at('star', 0.1);
      const glow = sk > 0 ? 0.5 + Math.sin(T * 4) * 0.2 : 0.15;
      ctx.save(); ctx.globalAlpha = glow; circle(tx, 560, 170, '#7fd8ff'); ctx.restore();
      withT(tx, 560, 1, T * 0.2, () => star8(0, 0, 140, sk > 0 ? '#3aa0ff' : '#2b5c8a', '#e6eef7'));
      if (sk > 0) label('LARGEST ARCHITECTURAL STAR', tx, 140, 30, '#7fd8ff', INK, sk);
      const ck = at('3,240', 0.12);
      if (ck > 0) counter(tx, 760, 3240, 0, 'M²', ck, 64, '#ffd23f');
      // Alem: wheel inside a glass enclosure
      const ak = at('Alem', 0.1);
      if (ak > 0) {
        ctx.save(); ctx.globalAlpha = ak;
        const wx = CX + 330, wy = 470, r = 230;
        wheel(wx, wy, r, T * 0.25, '#fff', 20);
        ctx.beginPath(); ctx.arc(wx, wy + 20, r + 60, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(wx + r + 60, GROUND); ctx.lineTo(wx - r - 60, GROUND); ctx.closePath();
        ctx.fillStyle = 'rgba(127,216,255,0.15)'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(230,240,250,0.9)'; ctx.stroke();
        for (let j = 1; j < 6; j++) line([[wx - r - 60 + j * (2 * r + 120) / 6, 230], [wx - r - 60 + j * (2 * r + 120) / 6, GROUND]], 'rgba(230,240,250,0.3)', 3);
        ctx.restore();
        label('LARGEST ENCLOSED FERRIS WHEEL', wx, 150, 30, '#ffd23f', INK, at('Ferris'));
      }
    },

    ny_area(p) {
      // street grid
      ctx.save(); ctx.globalAlpha = 0.18;
      for (let x = 420; x < W; x += 60) line([[x, 140], [x, 860]], '#7fd8ff', 2);
      for (let y = 140; y < 870; y += 60) line([[420, y], [W - 20, y]], '#7fd8ff', 2);
      ctx.restore();
      const ak = seg(p, wp(wa('largest')), wEnd(wa('11,344')) + 0.04);
      // irregular metro blob
      const cx = CX - 170, cy = CY + 60;
      if (ak > 0) {
        ctx.beginPath();
        for (let j = 0; j <= 48; j++) { const a = j / 48 * Math.PI * 2, r = (90 + 200 * ease(ak)) * (0.8 + 0.25 * Math.sin(a * 3 + 1) + 0.12 * Math.sin(a * 7)); ctx.lineTo(cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 0.85); }
        ctx.closePath(); ctx.fillStyle = 'rgba(127,216,255,0.28)'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#7fd8ff'; ctx.stroke();
      }
      skyline(cx - 160, cx + 160, cy + 60, { seed: 21, maxH: 240 });
      label('GREATER NEW YORK', cx, cy + 110, 32, '#fff', INK, at('Greater'));
      const ck = at('11,344', 0.12);
      if (ck > 0) counter(CX + 470, 230, 11344, 0, 'KM²', ck, 84, '#7fd8ff');
      label('LARGEST CITY BY AREA', CX + 470, 330, 32, '#ffd23f', INK, at('largest'));
      const pk = at('21', 0.1);
      if (pk > 0) { for (let j = 0; j < 21; j++) pip(CX + 300 + (j % 7) * 50, 690 + Math.floor(j / 7) * 56, 1.1 * popIn(seg(pk, j * 0.03, j * 0.03 + 0.3)), '#fff'); text('≈21 MILLION PEOPLE', CX + 450, 640, 38, '#fff', { stroke: INK, lw: 7 }); }
    },

    grand_central(p) {
      // facade
      const fx = CX, fy = 330;
      ctx.save(); ctx.translate(fx, fy); ctx.scale(0.62, 0.62); ctx.translate(-fx, -fy + 80);
      rr(fx - 380, fy - 150, 760, 170, 8); ctx.fillStyle = '#d9c9a6'; ctx.fill();
      for (let j = 0; j < 3; j++) { const ax = fx - 230 + j * 230; ctx.beginPath(); ctx.moveTo(ax - 70, fy + 20); ctx.lineTo(ax - 70, fy - 70); ctx.arc(ax, fy - 70, 70, Math.PI, 0); ctx.lineTo(ax + 70, fy + 20); ctx.closePath(); ctx.fillStyle = '#5a6b85'; ctx.fill(); for (let q = 1; q < 4; q++) line([[ax - 70 + q * 35, fy - 120], [ax - 70 + q * 35, fy + 20]], '#d9c9a6', 4); }
      rr(fx - 50, fy - 200, 100, 56, 10); ctx.fillStyle = '#d9c9a6'; ctx.fill(); circle(fx, fy - 172, 22, '#fff', '#8a7a5a', 4);
      line([[fx, fy - 172], [fx, fy - 186]], '#333', 3); line([[fx, fy - 172], [fx + 10 + Math.sin(T) * 2, fy - 168]], '#333', 3);
      ctx.restore();
      // two underground levels
      const lv = [[440, 41, 'UPPER LEVEL · 41 TRACKS'], [640, 26, 'LOWER LEVEL · 26 TRACKS']];
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(420, 380, W - 440, 470);
      const tk = seg(p, wp(wa('platforms:')), wEnd(wa('67')) + 0.04);
      let drawn = Math.round(67 * ease(tk)), idx = 0;
      for (const [y, n, lab] of lv) {
        const x0 = 470, x1 = W - 80;
        for (let j = 0; j < n; j++, idx++) { if (idx >= drawn) break; const xx = lerp(x0, x1, (j + 0.5) / n); line([[xx, y], [xx, y + 150]], '#ffd23f', 4); }
        text(lab, x0, y - 24, 26, 'rgba(255,255,255,0.85)', { align: 'left', weight: 800 });
      }
      ctx.save(); ctx.beginPath(); ctx.rect(420, 380, W - 440, 470); ctx.clip();
      if (tk > 0) for (let q = 0; q < 2; q++) { const ph = ((T * 0.18 + q * 0.5) % 1); train(lerp(-300, W, ph), 440 + 160 + q * 200 - 4, 300, '#e6eef7', '#4dabff', 3); }
      ctx.restore();
      const pk = at('44', 0.1), k67 = at('67', 0.1);
      if (pk > 0) { card(CX - 480, 260, 400, 130, pk, '#ffd23f'); if (pk >= 0.3) { text('44', CX - 590, 262, 84, INK); text('PLATFORMS', CX - 520, 264, 36, INK, { align: 'left' }); } }
      if (k67 > 0) { card(CX + 480, 260, 400, 130, k67, '#7fd8ff'); if (k67 >= 0.3) { text('67', CX + 370, 262, 84, INK); text('TRACKS', CX + 440, 264, 36, INK, { align: 'left' }); } }
    },

    tokyo_crowd(p) {
      // neon blocks
      skyline(400, 1880, GROUND, { seed: 44, maxH: 130, win: 'rgba(255,143,199,0.6)' });
      for (let j = 0; j < 6; j++) { const x = 480 + j * 240, y = GROUND - 100 - hash(j + 5) * 20; ctx.save(); ctx.globalAlpha = 0.6 + Math.sin(T * 5 + j) * 0.3; rr(x, y, 26, 90, 6); ctx.fillStyle = ['#ff8fc7', '#7fd8ff', '#ffd23f'][j % 3]; ctx.fill(); ctx.restore(); }
      const k = seg(p, wp(wa('populous')), wEnd(wa('37')) + 0.05);
      const cols = 30, rows = 9, n = Math.round(cols * rows * ease(k));
      for (let j = 0; j < n; j++) pip(CX - 600 + (j % cols) * 41, 230 + Math.floor(j / cols) * 50, 0.9, j % 9 === 0 ? '#ff8fc7' : '#fff');
      if (n > 0) text('EACH ICON ≈ 137,000 PEOPLE', CX, 715, 26, 'rgba(255,255,255,0.75)', { weight: 800 });
      label('No.1 FOR DECADES', CX - 400, 160, 34, '#ff8fc7', INK, at('decades,'));
      const ck = at('37', 0.1);
      if (ck > 0) counter(CX + 380, 160, 37, 0, 'MILLION', ck, 74, '#ff8fc7');
    },

    shinjuku(p) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(400, 160, W - 420, 700);
      // platforms and trains
      ctx.save(); ctx.beginPath(); ctx.rect(400, 160, W - 420, 700); ctx.clip();
      for (let q = 0; q < 4; q++) {
        const y = 260 + q * 150;
        ctx.fillStyle = '#3a3f55'; ctx.fillRect(420, y + 6, W - 460, 14);
        const ph = (T * (0.08 + q * 0.025) + hash(q) ) % 1.4 - 0.2;
        train(lerp(W + 100, -700, ph), y, 640, '#e6eef7', ['#5be37d', '#ff8fc7', '#ffd23f', '#4dabff'][q], 4);
      }
      ctx.restore();
      // passenger streams
      const fk = seg(p, 0.05, 0.3);
      for (let j = 0; j < 90 * fk; j++) { const ph = (T * 0.25 + hash(j)) % 1; const lane = j % 4; circle(lerp(440, W - 60, ph), 300 + lane * 150 + Math.sin(ph * 20 + j) * 6, 7, 'rgba(255,255,255,0.9)'); }
      label('BUSIEST RAILWAY STATION', CX, 140, 38, '#ff8fc7', INK, at('busiest'));
      const yk = at('2018', 0.08);
      if (yk > 0) label('2018', CX - 420, 820, 34, '#fff', INK, yk);
      const ck = at('3.6', 0.12);
      if (ck > 0) { card(CX + 200, 520, 760, 230, ck, 'rgba(6,10,20,0.88)', '#ffd23f'); if (ck > 0.3) { counter(CX + 200, 480, 3.6, 1, 'MILLION', ck, 96, '#ffd23f'); text('PASSENGERS EVERY DAY', CX + 200, 580, 40, '#fff'); } }
    },

    jakarta_growth(p) {
      const cx = CX - 140, cy = CY + 40;
      // sea at the top
      ctx.fillStyle = 'rgba(77,171,255,0.25)'; ctx.fillRect(400, 140, 980, 120);
      text('JAVA SEA', 520, 200, 26, 'rgba(255,255,255,0.6)', { align: 'left', weight: 800 });
      const g = seg(p, 0.05, wEnd(wa('Earth,')));
      const towns = [[0, 0, 1.0], [-300, 60, 0.6], [280, 80, 0.65], [-160, 260, 0.55], [180, 280, 0.6], [-420, 240, 0.45], [420, 260, 0.45], [0, 350, 0.5]];
      for (const [dx, dy, s] of towns) { const r = (dx === 0 && dy === 0 ? 120 : 40) + 150 * s * ease(g); ctx.save(); ctx.globalAlpha = 0.55; circle(cx + dx, cy + dy * 0.75, r, '#5be37d'); ctx.restore(); }
      for (const [dx, dy] of towns) circle(cx + dx, cy + dy * 0.75, 10, '#fff');
      text('JAKARTA', cx, cy - 6, 40, '#fff', { stroke: INK, lw: 8 });
      const dk = at('United', 0.1);
      if (dk > 0) withT(CX + 470, 330, popIn(dk), 0.05, () => { rr(-170, -190, 340, 380, 16); ctx.fillStyle = '#f7f1e3'; ctx.fill(); text('UN', 0, -120, 60, '#2b5c8a'); for (let j = 0; j < 6; j++) line([[-120, -50 + j * 36], [120 - (j % 3) * 30, -50 + j * 36]], 'rgba(0,0,0,0.2)', 8); text('2025', 0, 150, 40, INK); });
      const ck = at('42', 0.1);
      if (ck > 0) { counter(CX + 470, 640, 42, 0, 'MILLION', ck, 72, '#5be37d'); text('≈ PEOPLE', CX + 470, 710, 34, '#fff', { stroke: INK, lw: 6 }); }
    },

    jakarta_ranking(p) {
      const swap = ease(at('overtook', 0.12));
      const bars = [['JAKARTA', 42, '#5be37d', lerp(1, 0, swap)], ['TOKYO', 33, '#ff8fc7', lerp(0, 1, swap)]];
      const note = after('Note:');
      const nk = at('Note:', 0.1);
      ctx.save(); ctx.globalAlpha = 1 - nk * 0.6;
      for (const [name, v, col, slot] of bars) {
        const y = 260 + slot * 170, w = 900 * v / 42 * (name === 'TOKYO' ? 1 : lerp(0.75, 1, swap));
        rr(560, y - 55, w, 110, 20); ctx.fillStyle = col; ctx.fill();
        text(name, 590, y, 48, INK, { align: 'left' });
        text(name === 'TOKYO' ? '≈33 M' : (swap > 0.5 ? '≈42 M' : ''), 560 + w + 30, y, 48, '#fff', { align: 'left', stroke: INK, lw: 8 });
        text(slot < 0.5 ? '1' : '2', 500, y, 60, '#fff', { stroke: INK, lw: 10 });
      }
      ctx.restore();
      if (!note) { const mk = at('grew', 0.12); if (mk > 0) label('TOWNS MERGED INTO ONE URBAN AREA', CX, 640, 34, '#fff', INK, mk); }
      if (nk > 0) {
        card(CX, 480, 1100, 300, nk, 'rgba(6,10,20,0.92)', '#ffd23f');
        if (nk > 0.3) { text('SOURCE: UN WORLD URBANIZATION', CX, 420, 44, '#fff'); text('PROSPECTS 2025', CX, 478, 44, '#fff'); text('NOT A GUINNESS TITLE', CX, 560, 50, '#ffd23f'); }
      }
    },

    vienna_score(p) {
      // classical facade
      const fx = CX, base = GROUND;
      ctx.save(); ctx.translate(fx, base); ctx.scale(0.62, 0.62); ctx.translate(-fx, -base);
      ctx.fillStyle = '#e9dcc4';
      ctx.beginPath(); ctx.moveTo(fx - 460, base - 300); ctx.lineTo(fx, base - 400); ctx.lineTo(fx + 460, base - 300); ctx.closePath(); ctx.fill();
      ctx.fillRect(fx - 460, base - 300, 920, 30); ctx.fillRect(fx - 480, base - 30, 960, 30);
      for (let j = 0; j < 8; j++) { rr(fx - 420 + j * 116, base - 268, 44, 240, 8); ctx.fill(); }
      ctx.restore();
      // gauge
      const gx = CX, gy = 440, r = 220;
      ctx.beginPath(); ctx.arc(gx, gy, r, Math.PI, 0); ctx.lineWidth = 46; ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      const gk = seg(p, wp(wa('scored')), wEnd(wa('99.1')) + 0.02);
      if (gk > 0) { ctx.beginPath(); ctx.arc(gx, gy, r, Math.PI, Math.PI + Math.PI * 0.991 * ease(gk)); ctx.lineWidth = 46; ctx.strokeStyle = '#ffd23f'; ctx.stroke(); counter(gx, gy - 70, 99.1, 1, '', gk, 110, '#ffd23f'); text('/ 100', gx, gy + 10, 44, '#fff', { stroke: INK, lw: 7 }); }
      label('EIU LIVEABILITY RANKING', gx, 120, 36, '#ffb3b3', INK, at('Economist'));
      label('2018', gx - 380, 440, 40, '#fff', INK, at('2018'));
      label('2019', gx + 380, 440, 40, '#fff', INK, at('2019.'));
    },

    vienna_categories(p) {
      const cats = [['STABILITY', 'Stability,'], ['HEALTHCARE', 'healthcare,'], ['CULTURE', 'culture,'], ['ENVIRONMENT', 'environment,'], ['EDUCATION', 'education'], ['INFRASTRUCTURE', 'infrastructure']];
      const pod = at('Copenhagen', 0.12);
      ctx.save(); ctx.globalAlpha = 1 - pod;
      cats.forEach(([name, w], j) => {
        const k = at(w, 0.06); if (k <= 0) return;
        const x = CX - 450 + (j % 3) * 450, y = 300 + Math.floor(j / 3) * 220;
        card(x, y, 400, 170, k, 'rgba(6,10,20,0.8)', '#ffb3b3');
        if (k > 0.3) { text(name, x, y + 40, 34, '#fff'); checkMark(x, y - 30, 0.55, k, true); }
      });
      const tk = at('again', 0.1);
      if (tk > 0) label('No.1: 2018 · 2019 · 2022 · 2023 · 2024', CX, 730, 36, '#ffd23f', INK, tk);
      ctx.restore();
      if (pod > 0) {
        ctx.save(); ctx.globalAlpha = pod;
        const steps = [['COPENHAGEN', 1, CX - 220, 330, '#ffd23f'], ['VIENNA', 2, CX + 220, 230, '#ffb3b3']];
        for (const [name, n, x, h, col] of steps) { rr(x - 190, GROUND - h, 380, h, 14); ctx.fillStyle = col; ctx.fill(); text(String(n), x, GROUND - h + 70, 90, INK); text(name, x, GROUND - h - 50, 48, '#fff', { stroke: INK, lw: 8 }); }
        text('EIU 2025 & 2026', CX, 220, 52, '#fff', { stroke: INK, lw: 9 });
        ctx.restore();
      }
    },

    paris_elegant(p) {
      for (let j = 0; j < 50; j++) { ctx.save(); ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(T * 2 + j)); circle(400 + hash(j) * 1480, 140 + hash(j + 9) * 400, 2 + hash(j + 3) * 3, '#fff'); ctx.restore(); }
      skyline(400, 1880, GROUND, { seed: 70, maxH: 120, color: 'rgba(15,10,35,0.95)', win: 'rgba(255,220,150,0.5)' });
      latticeTower(CX, GROUND, 560, '#d9c79a', 7);
      // sparkle lights on the tower
      for (let j = 0; j < 24; j++) { const u = hash(j + 2) * 0.95, side = hash(j + 7) - 0.5; const w = 560 * 0.36 / 2 * Math.pow(1 - u, 1.8); if (Math.sin(T * 9 + j * 2.3) > 0.4) circle(CX + side * 2 * w, GROUND - 560 * u, 5, '#fff'); }
      const rk = at('real', 0.1);
      if (rk > 0) stamp('REAL RECORD', CX - 480, 330, rk, '#5be37d', -0.12);
      const ek = at('elegant', 0.1);
      if (ek > 0) { withT(CX + 470, 330, popIn(ek), 0.05, () => { text('MOST', 0, -60, 70, '#fff', { stroke: INK, lw: 12 }); text('ELEGANT', 0, 20, 90, '#b8a6ff', { stroke: INK, lw: 14, shadow: '#b8a6ff' }); text('CITY', 0, 100, 70, '#fff', { stroke: INK, lw: 12 }); }); }
    },

    paris_ranking(p) {
      const dk = at('400', 0.1), pk = at('Paris', 0.12);
      if (dk > 0 && pk < 1) {
        ctx.save(); ctx.globalAlpha = dk * (1 - pk);
        for (let j = 0; j < 400; j++) { const x = 470 + (j % 40) * 34, y = 200 + Math.floor(j / 40) * 34; circle(lerp(x, CX, pk), lerp(y, 400, pk), 9, j < 3 ? '#ffd23f' : 'rgba(255,255,255,0.6)'); }
        ctx.restore();
        if (pk <= 0) label('400 CITIES · 2017', CX, 140, 36, '#b8a6ff', INK, dk);
      }
      if (pk <= 0) {
        const chips = [['FASHION', 'fashion,'], ['URBAN STYLE', 'urban'], ['ACCESSIBILITY', 'accessibility.']];
        chips.forEach(([s, w], j) => label(s, CX - 440 + j * 440, 620, 36, '#fff', INK, at(w)));
      } else {
        ctx.save(); ctx.globalAlpha = pk;
        const pod = [['LONDON', '4.16', CX - 400, 220, '#cfd9e6'], ['PARIS', '4.37', CX, 330, '#ffd23f'], ['VIENNA', '4.13', CX + 400, 160, '#e0a96d']];
        for (const [name, sc, x, h, col] of pod) { rr(x - 170, GROUND - h, 340, h, 14); ctx.fillStyle = col; ctx.fill(); text(sc, x, GROUND - h + 64, 64, INK); text(name, x, GROUND - h - 46, 48, '#fff', { stroke: INK, lw: 8 }); }
        text('SCORE OUT OF 5', CX, 230, 40, '#fff', { stroke: INK, lw: 7 });
        ctx.restore();
      }
    },

    oymyakon_village(p) {
      // snow ground and houses
      ctx.fillStyle = '#e8f1fa'; ctx.beginPath(); ctx.moveTo(380, GROUND - 40); for (let x = 380; x <= W; x += 30) ctx.lineTo(x, GROUND - 40 - Math.sin(x * 0.008) * 18); ctx.lineTo(W, H); ctx.lineTo(380, H); ctx.closePath(); ctx.fill();
      for (let j = 0; j < 6; j++) {
        const x = 520 + j * 230, y = GROUND - 40 - Math.sin(x * 0.008) * 18, s = 0.8 + hash(j) * 0.4;
        rr(x - 70 * s, y - 100 * s, 140 * s, 100 * s, 6); ctx.fillStyle = '#7a4f2d'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(x - 90 * s, y - 95 * s); ctx.lineTo(x, y - 170 * s); ctx.lineTo(x + 90 * s, y - 95 * s); ctx.closePath(); ctx.fillStyle = '#f4f8fc'; ctx.fill();
        rr(x - 20 * s, y - 70 * s, 40 * s, 34 * s, 4); ctx.fillStyle = Math.sin(T * 2 + j) > -0.8 ? '#ffd23f' : '#c99a2a'; ctx.fill();
        for (let q = 0; q < 6; q++) { const ph = (T * 0.3 + q / 6 + j * 0.13) % 1; ctx.save(); ctx.globalAlpha = 0.5 * (1 - ph); circle(x + 40 * s + Math.sin(ph * 6 + j) * 20, y - 170 * s - ph * 200, 14 + ph * 30, '#cfd9e6'); ctx.restore(); }
      }
      // snowfall
      for (let j = 0; j < 120; j++) { const x = 400 + hash(j) * 1500 + Math.sin(T + j) * 20, y = (hash(j + 3) * 900 + T * (40 + hash(j + 5) * 60)) % 900; circle(x, y, 2 + hash(j + 8) * 3, 'rgba(255,255,255,0.85)'); }
      label('SIBERIA', CX - 430, 180, 40, '#cfe6ff', INK, at('Siberia,'));
      const ck = at('coldest', 0.1);
      if (ck > 0) { withT(CX + 200, 300, popIn(ck), -0.03, () => { text('COLDEST', 0, -55, 96, '#cfe6ff', { stroke: INK, lw: 14, shadow: '#7fd8ff' }); text('INHABITED PLACE', 0, 45, 64, '#fff', { stroke: INK, lw: 11 }); }); }
      // frost on the frame edges
      const fr = seg(p, 0.3, 1);
      if (fr > 0) { ctx.save(); ctx.globalAlpha = 0.5 * fr; for (let j = 0; j < 14; j++) snowflake(400 + hash(j + 60) * 1500, j % 2 ? 150 : 880, 24 + hash(j) * 20, '#fff', 3); ctx.restore(); }
    },

    thermometer(p) {
      const x = CX - 380, top = 170, bottom = 720;   // scale +10 .. -70
      const yOf = c => lerp(top + 20, bottom - 10, (10 - c) / 80);
      const k = seg(p, wp(wa('minus')), wEnd(wa('67.7')) + 0.03);
      const temp = lerp(-20, -67.7, ease(k));
      ctx.save();
      rr(x - 34, top - 20, 68, bottom - top + 40, 34); ctx.fillStyle = '#f4f8fc'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#9fb3c8'; ctx.stroke();
      circle(x, bottom + 50, 62, '#f4f8fc', '#9fb3c8', 6); circle(x, bottom + 50, 46, '#4dabff');
      const lvl = yOf(temp); rr(x - 16, lvl, 32, bottom + 20 - lvl, 14); ctx.fillStyle = '#4dabff'; ctx.fill();
      for (let c = 10; c >= -70; c -= 10) { const y = yOf(c); line([[x + 40, y], [x + 70, y]], '#fff', 3); text((c > 0 ? '+' : '') + c + '°', x + 80, y, 24, '#fff', { align: 'left', weight: 800 }); }
      ctx.restore();
      if (k > 0) { line([[x + 40, lvl], [x + 260, lvl]], '#7fd8ff', 4, [12, 8]); }
      const dk = at('6', 0.1);
      if (dk > 0 && !after('About')) label('6 FEBRUARY 1933', CX + 300, 220, 42, '#fff', INK, dk);
      const ck = at('67.7', 0.1);
      if (ck > 0 && !after('About')) { counter(CX + 300, 420, -67.7, 1, '°C', ck, 120, '#7fd8ff', -20); text('WEATHER STATION RECORD', CX + 300, 520, 34, '#fff', { stroke: INK, lw: 6 }); }
      const pk = at('About', 0.15);
      if (pk > 0) {
        const n = Math.round(500 * ease(pk));
        for (let j = 0; j < n; j++) pip(CX - 140 + (j % 25) * 34, 260 + Math.floor(j / 25) * 29, 0.62, j % 7 ? '#cfe6ff' : '#ffd23f');
        label('≈500 PEOPLE, ALL YEAR', CX + 270, 170, 40, '#ffd23f', INK, pk);
      }
    },

    vatican_map(p) {
      // left: big city blob with streets
      const rx = CX - 300, ry = CY;
      ctx.beginPath(); for (let j = 0; j <= 40; j++) { const a = j / 40 * Math.PI * 2, r = 300 * (0.85 + 0.12 * Math.sin(a * 4 + 2)); ctx.lineTo(rx + Math.cos(a) * r, ry + Math.sin(a) * r * 0.85); } ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
      ctx.save(); ctx.clip(); ctx.globalAlpha = 0.25; for (let j = 0; j < 14; j++) { line([[rx - 320 + j * 50, ry - 300], [rx - 280 + j * 46, ry + 300]], '#fff', 3); line([[rx - 320, ry - 300 + j * 46], [rx + 320, ry - 280 + j * 44]], '#fff', 3); } ctx.restore();
      ctx.beginPath(); ctx.moveTo(rx - 330, ry + 60); ctx.bezierCurveTo(rx - 120, ry - 40, rx - 40, ry + 140, rx + 330, ry + 40); ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(77,171,255,0.6)'; ctx.stroke();
      text('ROME', rx, ry + 210, 40, '#fff', { stroke: INK, lw: 7 });
      const vx = rx - 120, vy = ry - 40;
      circle(vx, vy, 10 + Math.sin(T * 5) * 3, '#ffd23f');
      // right: zoomed inset
      const zk = at('covers', 0.12);
      if (zk > 0) {
        const ix = CX + 380, iy = CY - 30;
        ctx.save(); ctx.globalAlpha = zk;
        line([[vx, vy], [ix - 260, iy - 220]], 'rgba(255,210,63,0.6)', 3); line([[vx, vy], [ix - 260, iy + 220]], 'rgba(255,210,63,0.6)', 3);
        rr(ix - 260, iy - 220, 520, 440, 20); ctx.fillStyle = 'rgba(6,10,20,0.85)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#ffd23f'; ctx.stroke();
        ctx.beginPath(); const poly = [[-170, -60], [-90, -150], [60, -160], [170, -90], [190, 40], [120, 150], [-60, 160], [-180, 80]]; poly.forEach(([x, y], j) => j ? ctx.lineTo(ix + x, iy + y) : ctx.moveTo(ix + x, iy + y)); ctx.closePath();
        ctx.fillStyle = 'rgba(255,224,138,0.25)'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = '#d9c48a'; ctx.stroke();
        dome(ix - 10, iy + 60, 70, '#ffe08a');
        ctx.restore();
        const ck = at('0.44', 0.1);
        if (ck > 0) counter(ix, iy + 280, 0.44, 2, 'KM²', ck, 84, '#ffd23f');
      }
      label('SMALLEST COUNTRY', CX + 380, 140, 38, '#ffe08a', INK, at('smallest'));
    },

    vatican_people(p) {
      const tk = seg(p, 0, 0.06);
      const pk = at('fewer', 0.12);
      if (tk > 0) {
        ctx.save(); ctx.globalAlpha = 1 - pk;
        withT(CX - 300, 420, popIn(tk), -0.04, () => {
          rr(-230, -260, 460, 520, 12); ctx.fillStyle = '#f7f1e3'; ctx.fill();
          circle(0, -260, 34, '#d9c9a6'); circle(0, 260, 34, '#d9c9a6');
          text('LATERAN', 0, -170, 50, '#5a3a10'); text('TREATY', 0, -110, 50, '#5a3a10');
          for (let j = 0; j < 6; j++) line([[-170, -40 + j * 40], [170 - (j % 2) * 50, -40 + j * 40]], 'rgba(0,0,0,0.2)', 8);
        });
        ctx.restore();
        if (pk <= 0) stamp('1929', CX - 220, 640, at('1929.'), '#e63946', -0.15, 70);
        if (pk <= 0) label('INDEPENDENT STATE', CX + 330, 300, 40, '#ffe08a', INK, at('independent'));
      }
      if (pk > 0) {
        const n = Math.round(80 * ease(pk));
        for (let j = 0; j < n; j++) pip(CX - 520 + (j % 20) * 54, 330 + Math.floor(j / 20) * 72, 1.3, j % 9 ? '#ffe08a' : '#fff');
        text('EACH ICON ≈ 10 PEOPLE', CX - 0, 680, 28, 'rgba(255,255,255,0.8)', { weight: 800 });
        label('FEWER THAN 1,000 RESIDENTS', CX, 200, 44, '#ffd23f', INK, pk);
        label('LOWEST POPULATION OF ANY COUNTRY', CX, 770, 36, '#fff', INK, at('lowest'));
      }
    },

    manila_dense(p) {
      // bay on the left
      ctx.fillStyle = 'rgba(77,171,255,0.3)'; ctx.beginPath(); ctx.moveTo(400, 140); ctx.lineTo(740, 140); ctx.bezierCurveTo(680, 380, 780, 600, 700, 860); ctx.lineTo(400, 860); ctx.closePath(); ctx.fill();
      text('MANILA BAY', 540, 500, 28, 'rgba(255,255,255,0.7)', { weight: 800 });
      const poly = [[780, 220], [1180, 170], [1560, 240], [1640, 520], [1500, 800], [1020, 830], [760, 640], [730, 400]];
      const bk = at('official', 0.15);
      // boundary drawn progressively
      if (bk > 0) { const pts = poly.concat([poly[0]]), m = (pts.length - 1) * ease(bk); const sub = pts.slice(0, Math.floor(m) + 1); const f = m - Math.floor(m); if (f > 0 && Math.floor(m) + 1 < pts.length) { const a = pts[Math.floor(m)], b = pts[Math.floor(m) + 1]; sub.push([lerp(a[0], b[0], f), lerp(a[1], b[1], f)]); } line(sub, '#ffb35c', 8, [22, 12]); }
      // houses packing in
      const dk = seg(p, 0.1, 1), n = Math.round(30 + 520 * ease(dk));
      ctx.save(); ctx.beginPath(); poly.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.clip();
      for (let j = 0; j < n; j++) { const x = 740 + hash(j * 1.7) * 920, y = 170 + hash(j * 2.3 + 1) * 680, s = 14 + hash(j + 5) * 10; rr(x, y, s, s, 3); ctx.fillStyle = ['#ffb35c', '#fff', '#e0a96d', '#ff8f6b'][j % 4]; ctx.fill(); }
      ctx.restore();
      label('CITY PROPER', 1190, 120, 36, '#ffb35c', INK, at('limits,'));
      const ck = at('densely', 0.1);
      if (ck > 0) withT(1190, 500, popIn(ck), -0.03, () => { text('MOST DENSELY', 0, -45, 70, '#fff', { stroke: INK, lw: 12 }); text('POPULATED CITY', 0, 45, 70, '#ffb35c', { stroke: INK, lw: 12, shadow: '#ffb35c' }); });
    },

    manila_density(p) {
      const note = at('Measured', 0.12);
      ctx.save(); ctx.globalAlpha = 1 - note * 0.85;
      // 1 km² tile
      const sx = CX + 120, sy = 170, S = 560;
      rr(sx, sy, S, S, 12); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#ffb35c'; ctx.stroke();
      text('1 KM²', sx + S / 2, sy + S + 40, 34, '#ffb35c', { stroke: INK, lw: 6 });
      const dk = seg(p, wp(wa('That\'s')), wEnd(wa('74,000')) + 0.02);
      const n = Math.round(2400 * ease(dk));
      for (let j = 0; j < n; j++) { const x = sx + 6 + hash(j * 1.31) * (S - 12), y = sy + 6 + hash(j * 2.71 + 4) * (S - 12); ctx.fillStyle = j % 5 ? '#fff' : '#ffb35c'; ctx.fillRect(x, y, 5, 5); }
      if (dk > 0) counter(sx + S / 2, sy + S / 2, 74000, 0, '', dk, 110, '#ffd23f');
      if (dk > 0) text('PEOPLE PER KM²', sx + S / 2, sy + S / 2 + 90, 40, '#fff', { stroke: INK, lw: 7 });
      const lx = CX - 380;
      label('2020 CENSUS', lx, 220, 40, '#fff', INK, at('2020'));
      const mk = at('1.85', 0.1);
      if (mk > 0) { counter(lx, 360, 1.85, 2, 'MILLION', mk, 76, '#ffb35c'); text('PEOPLE', lx, 430, 38, '#fff', { stroke: INK, lw: 6 }); }
      const ak = at('25', 0.1);
      if (ak > 0) { text('< 25 KM²', lx, 560, 76, '#ffb35c', { stroke: INK, lw: 12 }); text('OF LAND', lx, 630, 38, '#fff', { stroke: INK, lw: 6 }); }
      ctx.restore();
      if (note > 0) {
        card(CX, 450, 1150, 320, note, 'rgba(6,10,20,0.92)', '#ffd23f');
        if (note > 0.3) { text('WHOLE METRO AREA?', CX, 370, 50, '#fff'); text('GUINNESS LISTS DHAKA', CX, 450, 64, '#ffd23f'); text('(2017 DEMOGRAPHIA DATA)', CX, 525, 34, 'rgba(255,255,255,0.8)'); }
      }
    },

    subscribe(p) {
      for (let k = 0; k < 10; k++) { const a = seg(p, 0.02 + k * 0.025, 0.08 + k * 0.025); if (a > 0) icon(k, CX - 650 + k * 144, 170 + Math.sin(T * 3 + k) * 8, 0.62 * popIn(a), T); }
      const k1 = at('subscribe', 0.08);
      if (k1 <= 0) { text('WHICH ONE', CX, CY - 60, 90, '#fff', { stroke: INK, lw: 14 }); text('WOULD YOU VISIT?', CX, CY + 50, 96, '#ffd23f', { stroke: INK, lw: 14, shadow: '#ffd23f' }); return; }
      withT(CX, CY - 40, popIn(k1), -0.02, () => { text('SEE YOU IN', 0, -40, 80, '#fff', { stroke: INK, lw: 14 }); text('THE NEXT TOP 10!', 0, 50, 90, '#ffd23f', { stroke: INK, lw: 14, shadow: '#ffd23f' }); });
    },
  };

  // ---------- Title card and record chip ----------
  function drawTitleCard() {
    const sc = EP.scenes[I]; if (sc.chapter < 0 || sc.title == null) return false;
    const ch = sc.chapter, c = EP.chapters[ch], th = THEME[ch];
    const S = subOf(I), end = wEnd((S.starts[sc.title] ?? S.total) - 1) + 0.06;
    if (P > end + 0.06) return false;
    const kin = seg(P, 0, 0.06), kout = seg(P, end, end + 0.06);
    ctx.save(); ctx.globalAlpha = 1 - kout;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
    withT(CX, CY - 80, popIn(kin) * (1 - kout * 0.3), 0, () => {
      label(`#${ch + 1} OF 10`, 0, -230, 54, th[2], INK, 1);
      const size = c.name.length > 18 ? 84 : 100;
      text(c.name, 0, -100, size, '#fff', { stroke: INK, lw: 16 });
      text(c.record, 0, 10, 54, th[2], { stroke: INK, lw: 10 });
      label(c.country, 0, 100, 34, 'rgba(255,255,255,0.9)', INK, 1);
      icon(ch, 0, 270, 0.9, T);
    });
    ctx.restore();
    return P < end;
  }

  function drawChip() {
    const sc = EP.scenes[I]; if (sc.chapter < 0) return;
    const ch = sc.chapter, c = EP.chapters[ch], th = THEME[ch];
    ctx.save();
    ctx.font = `900 32px ${FONT}`;
    const lb = `${c.short || c.name} · ${c.record}`, tw = ctx.measureText(lb).width;
    rr(30, 28, 120 + tw + 30, 72, 36); ctx.fillStyle = 'rgba(6,10,20,0.78)'; ctx.fill();
    circle(66, 64, 30, th[2]); text(String(ch + 1), 66, 66, 34, INK);
    text(lb, 112, 66, 32, '#fff', { align: 'left' });
    for (let k = 0; k < 10; k++) circle(56 + k * 26, 122, 8, k <= ch ? th[2] : 'rgba(255,255,255,0.25)');
    ctx.restore();
  }

  // ---------- Kalit so'zlar ----------
  function drawPops() {
    for (const e of EP.scenes[I].pops || []) {
      const a = wp(e.word), d = e.dur ?? Math.min(0.35, 2.2 / secs());
      if (P < a || P > a + d) continue;
      const k = (P - a) / d;
      const sc = k < 0.12 ? lerp(1.8, 1, ease(k / 0.12)) : 1 + 0.02 * Math.sin(T * 10);
      const al = k > 0.85 ? (1 - k) / 0.15 : 1;
      const size = e.size ?? (e.text.length > 10 ? 84 : 110);
      ctx.font = `900 ${size}px ${FONT}`; const half = ctx.measureText(e.text).width / 2 + size * 0.2;
      const px = clamp(e.x ?? CX + 420, 400 + half, W - 20 - half);
      ctx.save(); ctx.globalAlpha = al; ctx.translate(px, e.y ?? 215); ctx.scale(sc, sc); ctx.rotate(e.rot ?? -0.05);
      text(e.text, 0, 0, size, e.color || '#ffd23f', { stroke: '#0a1222', lw: size * 0.18, shadow: e.color || '#ffd23f' });
      ctx.restore();
    }
  }

  function drawBell(x, y) {
    ctx.save(); ctx.translate(x, y - 30); ctx.rotate(Math.sin(T * 12) * 0.3);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(-30, 40); ctx.quadraticCurveTo(-28, -8, 0, -12); ctx.quadraticCurveTo(28, -8, 30, 40); ctx.lineTo(38, 50); ctx.lineTo(-38, 50); ctx.closePath(); ctx.fill();
    circle(0, 58, 9, '#ffd23f'); circle(0, -16, 6, '#ffd23f');
    ctx.restore();
  }
  function drawBadge() {
    const b = EP.scenes[I].badge; if (!b) return;
    const a = wp(b.word ?? 0); if (P < a) return;
    const k = ease(clamp((P - a) / 0.06));
    ctx.save(); ctx.globalAlpha = k;
    ctx.translate(CX, CY + 230); const s = 1.25 * (1 + 0.03 * Math.sin(T * 8)); ctx.scale(s, s);
    ctx.font = `900 58px ${FONT}`;
    const tw = ctx.measureText(b.text).width + 80;
    rr(-tw / 2, -52, tw, 104, 52); ctx.fillStyle = '#e63946'; ctx.fill();
    text(b.text, 0, 3, 58, '#fff');
    drawBell(-tw / 2 - 72, -2);
    const tp = (T * 0.9) % 1, down = tp > 0.45 && tp < 0.6;
    const hx = tw / 2 - 40, hy = 20 + (down ? 0 : 30 * Math.min(1, Math.abs(tp - 0.52) * 5));
    if (down) { rr(-tw / 2, -52, tw, 104, 52); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill(); }
    if (tp > 0.45) circle(hx, 10, (tp - 0.45) * 260, null, `rgba(255,255,255,${Math.max(0, 1 - (tp - 0.45) * 2)})`, 6);
    circle(hx, hy + 10, 22, 'rgba(255,255,255,0.9)', '#0a1222', 4);
    ctx.restore();
  }


  // ---------- Subtitr ("251{4}" kabi so'zlar ovozdagi bir nechta so'zga mos keladi) ----------
  function drawCaption() {
    const tw = TL.scenes[I].words, S = subOf(I), words = S.words;
    const CH = 8;
    let wi;
    if (tw && tw.length === S.total) { wi = 0; for (let k = 0; k < words.length; k++) if (T >= tw[S.starts[k]].s - 0.03) wi = k; }
    else wi = Math.min(words.length - 1, Math.floor(P * 1.06 * words.length));
    const c0 = Math.floor(wi / CH) * CH, chunk = words.slice(c0, c0 + CH);
    ctx.save();
    ctx.font = `900 46px ${FONT}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const maxW = CAP.w - 60, sp = ctx.measureText(' ').width;
    const lines = [[]]; let lw = 0;
    chunk.forEach((w, n) => {
      const ww = ctx.measureText(w).width;
      if (lw + ww > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
      lines[lines.length - 1].push({ w, n: c0 + n, ww }); lw += ww + sp;
    });
    const lh = 58, boxH = lines.length * lh + 36, top = CAP.bottom - boxH;
    const widest = Math.max(...lines.map(l => l.reduce((a, o) => a + o.ww + sp, -sp)));
    const bw = widest + 60, bx = CAP.x + (CAP.w - bw) / 2;
    rr(bx, top, bw, boxH, 24); ctx.fillStyle = 'rgba(6,10,20,0.86)'; ctx.fill();
    lines.forEach((ln, li) => {
      const lwid = ln.reduce((a, o) => a + o.ww + sp, -sp);
      let x = CAP.x + (CAP.w - lwid) / 2;
      for (const o of ln) {
        ctx.fillStyle = o.n === wi ? '#ffd23f' : o.n < wi ? '#ffffff' : 'rgba(255,255,255,0.55)';
        ctx.fillText(o.w, x, top + 18 + 44 + li * lh); x += o.ww + sp;
      }
    });
    ctx.restore();
  }

  // ---------- Personaj (bitta PNG, holatlar transform animatsiyalar bilan) ----------
  function drawAvatar() {
    const state = EP.scenes[I].avatar || 'talking', amp = ampAt(T), cfg = EP.avatar || {};
    const img = AVIMG; if (!img) return;
    const w = AV.w, h = w * img.height / img.width;
    const cx = AV.x + w / 2, base = AV.y + h;
    // holatga ko'ra transform
    let dy = -Math.sin(T * 2.2) * 4 - amp * 10, rot = Math.sin(T * 1.3) * 0.03, sx = 1 - amp * 0.03, sy = 1 + amp * 0.06;
    // sahna boshida holat almashinuvi: kichik "sakrash"
    const enter = clamp(P * secs() / 0.35);
    if (enter < 1) { dy -= Math.sin(enter * Math.PI) * 30; }
    if (state === 'surprised') { const j = Math.abs(Math.sin(T * 4.2)); dy -= j * 18 * (0.4 + amp); sx *= 1.05; sy *= 1.05 + j * 0.03; }
    if (state === 'laughing') { rot += Math.sin(T * 18) * 0.06 * (0.4 + amp); dy -= Math.abs(Math.sin(T * 9)) * 10; }
    if (state === 'pointing') { rot += 0.1 + Math.sin(T * 3) * 0.03; }
    // fon nuri
    ctx.save();
    circle(cx, base - h * 0.5, w * 0.55 + amp * 16, `rgba(255,210,63,${0.12 + amp * 0.3})`);
    ell(cx, base + 4, w * 0.42, 16, 0, 'rgba(0,0,0,0.35)');
    ctx.translate(cx, base + dy); ctx.rotate(rot); ctx.scale(sx, sy);
    ctx.drawImage(img, -w / 2, -h, w, h);
    // og'iz: ovozga qarab ochiladi
    const m = cfg.mouth;
    if (m) {
      const open = clamp(amp * 1.3);
      if (open > 0.04) {
        const mx = -w / 2 + m[0] * w, my = -h + m[1] * h, mw = m[2] * w;
        ctx.save(); ctx.translate(mx, my); ctx.rotate(-0.35);
        ell(0, 0, mw * (0.42 + open * 0.08), mw * (0.12 + open * 0.32), 0, '#3a0a0a', '#111', 4);
        ell(0, mw * (0.06 + open * 0.18), mw * 0.22, mw * 0.08 * open, 0, '#d9485f');
        ctx.restore();
      }
    }
    ctx.restore();
    // holat belgilari
    if (state === 'surprised') text('!', cx + w * 0.42, AV.y - 10 + Math.sin(T * 6) * 6, 70, '#ffd23f', { stroke: '#0a1222', lw: 10 });
    if (state === 'laughing') text('HA-HA', cx + w * 0.3, AV.y - 10 + Math.sin(T * 9) * 6, 34, '#ffd23f', { stroke: '#0a1222', lw: 7 });
    if (state === 'pointing') { const k = Math.sin(T * 5) * 10; withT(cx + w * 0.62 + k, AV.y + 40, 1, 0, () => { ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(46, 0); ctx.lineTo(0, 22); ctx.closePath(); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#0a1222'; ctx.stroke(); }); }
    // ism plashkasi
    if (cfg.name) {
      ctx.font = `900 30px ${FONT}`; const tw = ctx.measureText(cfg.name).width + 40;
      rr(cx - tw / 2, H - 62, tw, 48, 24); ctx.fillStyle = '#e63946'; ctx.fill();
      text(cfg.name, cx, H - 37, 30, '#fff');
    }
  }

  // ---------- Asosiy kadr ----------
  function renderAt(t) {
    T = clamp(t, 0, TL.duration);
    ({ i: I, p: P } = sceneAt(T));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBackground();
    const sc = EP.scenes[I];
    // sahnaga kirish: yumshoq paydo bo'lish + siljish
    const kin = ease(clamp(P * secs() / 0.45));
    ctx.save(); ctx.globalAlpha = kin; ctx.translate((1 - kin) * 60, 0);
    const art = ART[sc.art];
    const titleK = sc.title != null && sc.chapter >= 0 ? wEnd(sc.title - 1) + 0.03 : -1;
    if (art && P > titleK) {
      const k2 = ease(seg(P, titleK, titleK + 0.06));
      ctx.globalAlpha = kin * (titleK < 0 ? 1 : k2);
      art(P);
    }
    ctx.restore();
    drawTitleCard();
    drawChip();
    drawPops();
    drawBadge();
    // sahna almashinuvida oq chaqnash (yangi kasb boshlanganda)
    if (sc.title != null && P * secs() < 0.25) { ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - P * secs() / 0.25)})`; ctx.fillRect(0, 0, W, H); }
    drawCaption();
    drawAvatar();
    // yakunda qorayish
    const left = TL.duration - T; if (left < 0.6) { ctx.fillStyle = `rgba(0,0,0,${1 - left / 0.6})`; ctx.fillRect(0, 0, W, H); }
  }

  function loadImg(src) { return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

  async function init({ episode, timeline, assetBase = '../' }) {
    EP = episode; TL = timeline;
    AVIMG = await loadImg(assetBase + (EP.avatar?.image || 'assets/avatar/toj/toj.png'));
    if (document.fonts) await document.fonts.ready;
    renderAt(0);
    return { duration: TL.duration, avatarPngs: AVIMG ? [EP.avatar.image] : [] };
  }

  window.SHORTS = { init, renderAt, canvas };
})();
