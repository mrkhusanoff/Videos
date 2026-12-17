// 16:9 (1920x1080) «Tabiiy anatomik rekordchilar Top-10»: har bir sahna uchun kod bilan chizilgan original illyustratsiya
// (real shaxslarning rasmlari ishlatilmaydi: yuzsiz siluetlar va sxemalar) + personaj + subtitr.
// Deterministik: renderAt(t) faqat t (soniya) ga bog'liq. Epizod: episodes/anatomik-rekordchilar.json
// Asos: web/explainer.js (kasblar videosi); subtitrda "251{4}" ishlaydi (bitta so'z = ovozda 4 so'z).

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

  // ---------- Fon ----------
  const THEME = [
    ['#123f5c', '#06182a', '#7fd8ff'],   // 1 bo'y (erkak)
    ['#4a1838', '#1a0814', '#ff8fc7'],   // 2 bo'y (ayol)
    ['#0f3d2e', '#071a14', '#5be37d'],   // 3 ko'z
    ['#4a3a10', '#1c1406', '#ffd23f'],   // 4 teri
    ['#5c1a1a', '#200808', '#ff7a7a'],   // 5 til
    ['#2a1e5c', '#0d0a22', '#b8a6ff'],   // 6 burun
    ['#5c3410', '#201004', '#ffb35c'],   // 7 og'iz
    ['#0d4d4d', '#041c1c', '#5ee6d0'],   // 8 qo'l
    ['#1b2f4a', '#080f1e', '#cfe6ff'],   // 9 tish
    ['#3d2a4a', '#140a1a', '#e0b3ff'],   // 10 tuk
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

  // ---------- Umumiy elementlar ----------
  const fmt = (v, dec) => v.toFixed(dec).replace('.', ',');
  // sanab boruvchi raqam (0 -> val)
  function counter(x, y, val, dec, unit, k, size = 110, color = '#ffd23f') {
    if (k <= 0) return;
    const v = val * ease(clamp(k));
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
  // o'lchov chizig'i (ikki uchida "tish"lar bilan)
  function dimLine(x1, y1, x2, y2, k, color = '#ffd23f', lw = 6) {
    if (k <= 0) return;
    const xe = lerp(x1, x2, k), ye = lerp(y1, y2, k);
    const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a) * 22, ny = Math.cos(a) * 22;
    line([[x1, y1], [xe, ye]], color, lw);
    line([[x1 - nx, y1 - ny], [x1 + nx, y1 + ny]], color, lw);
    if (k >= 1) line([[x2 - nx, y2 - ny], [x2 + nx, y2 + ny]], color, lw);
  }
  function crossOut(x, y, w, k) { if (k > 0) line([[x - w / 2, y + 20], [x - w / 2 + w * ease(k), y - 20]], '#ff4d4d', 14); }
  function stamp(s, x, y, k, color = '#5be37d', rot = -0.12) {
    if (k <= 0) return;
    withT(x, y, lerp(2.2, 1, ease(k)), rot, () => {
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.font = `900 54px ${FONT}`; const w = ctx.measureText(s).width + 70;
      rr(-w / 2, -50, w, 100, 14); ctx.lineWidth = 10; ctx.strokeStyle = color; ctx.stroke();
      text(s, 0, 4, 54, color); ctx.globalAlpha = 1;
    });
  }
  function checkMark(x, y, s, k = 1, ok = true) {
    withT(x, y, s * popIn(k), 0, () => {
      circle(0, 0, 60, ok ? '#2fbf5b' : '#e63946', '#fff', 8);
      if (ok) line([[-28, 2], [-6, 24], [30, -22]], '#fff', 14);
      else { line([[-24, -24], [24, 24]], '#fff', 14); line([[24, -24], [-24, 24]], '#fff', 14); }
    });
  }
  function warnSign(x, y, s, k = 1) {
    withT(x, y, s * popIn(k), Math.sin(T * 3) * 0.05, () => {
      ctx.beginPath(); ctx.moveTo(0, -90); ctx.lineTo(95, 75); ctx.lineTo(-95, 75); ctx.closePath();
      ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = '#1a1a1a'; ctx.lineJoin = 'round'; ctx.stroke();
      text('!', 0, 18, 110, '#1a1a1a');
    });
  }
  // yuzsiz, umumlashtirilgan siluet (real shaxs tasviri emas)
  function figure(x, floor, h, color, o = {}) {
    const s = h / 100;           // 100 birlik = to'liq bo'y
    ctx.save(); ctx.translate(x, floor); ctx.scale(s, s);
    const wave = o.wave ? Math.sin(T * 6) * 0.5 : 0;
    ctx.lineCap = 'round';
    line([[-5, -48], [-6, -2]], color, 8); line([[5, -48], [6, -2]], color, 8);           // oyoqlar
    line([[-11, -80], [-17, -54]], color, 6.5);                                            // qo'llar
    if (o.wave) line([[11, -80], [20 + Math.cos(wave - 1) * 6, -94 + Math.sin(wave) * 4]], color, 6.5);
    else line([[11, -80], [17, -54]], color, 6.5);
    rr(-12, -84, 24, 40, 10); ctx.fillStyle = color; ctx.fill();                           // tana
    if (o.dress) { ctx.beginPath(); ctx.moveTo(-12, -60); ctx.lineTo(12, -60); ctx.lineTo(17, -36); ctx.lineTo(-17, -36); ctx.closePath(); ctx.fill(); }
    circle(0, -92, 8.5, color);                                                           // bosh
    if (o.hair) { ctx.beginPath(); ctx.arc(0, -93, 9.5, Math.PI * 0.9, Math.PI * 2.1); ctx.lineWidth = 4; ctx.strokeStyle = o.hair; ctx.stroke(); rr(-10, -94, 5, 16, 2.5); ctx.fillStyle = o.hair; ctx.fill(); rr(5, -94, 5, 16, 2.5); ctx.fill(); }
    ctx.restore();
  }
  function person(x, y, s, o = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const skin = o.skin || '#f1c27d', shirt = o.shirt || '#3d7bd9', pants = o.pants || '#2b3550', ink = '#14161f';
    ctx.lineCap = 'round';
    line([[-18, 60], [-22, 140]], pants, 26); line([[18, 60], [22, 140]], pants, 26);
    ell(-28, 146, 22, 10, 0, ink); ell(28, 146, 22, 10, 0, ink);
    const arm = (side, a1, a2) => {
      const sx = side * 40, sy = -40, ex = sx + Math.cos(a1) * 50, ey = sy + Math.sin(a1) * 50;
      const hx = ex + Math.cos(a2) * 46, hy = ey + Math.sin(a2) * 46;
      line([[sx, sy], [ex, ey], [hx, hy]], shirt, 22); circle(hx, hy, 13, o.gloves || skin); return [hx, hy];
    };
    const A = o.arms || [[Math.PI * 0.6, Math.PI * 0.55], [Math.PI * 0.4, Math.PI * 0.45]];
    const hands = [arm(-1, A[0][0], A[0][1]), arm(1, A[1][0], A[1][1])];
    rr(-44, -62, 88, 130, 34); ctx.fillStyle = shirt; ctx.fill();
    if (o.coat) { rr(-44, -62, 88, 150, 30); ctx.fillStyle = '#f4f6fb'; ctx.fill(); line([[0, -60], [0, 80]], '#c9d3e2', 4); }
    circle(0, -105, 44, skin);
    circle(-15, -110, 5, ink); circle(15, -110, 5, ink);
    ctx.beginPath(); ctx.arc(0, -92, 14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.lineWidth = 5; ctx.strokeStyle = ink; ctx.stroke();
    if (o.hair) { ctx.beginPath(); ctx.arc(0, -112, 46, Math.PI * 0.95, Math.PI * 2.05); ctx.lineWidth = 14; ctx.strokeStyle = o.hair; ctx.stroke(); }
    if (o.long) { rr(-50, -120, 16, 80, 8); ctx.fillStyle = o.hair; ctx.fill(); rr(34, -120, 16, 80, 8); ctx.fill(); }
    if (o.mirror) { line([[-30, -150], [30, -150]], ink, 0); }
    if (o.steth) { ctx.beginPath(); ctx.arc(0, -40, 26, 0.1 * Math.PI, 0.9 * Math.PI); ctx.lineWidth = 6; ctx.strokeStyle = '#4a5568'; ctx.stroke(); circle(0, -8, 9, '#9aa8b8'); }
    ctx.restore();
    return hands.map(([hx, hy]) => [x + hx * s, y + hy * s]);
  }
  function dna(x, y, len, t, o = {}) {
    const n = 26, amp = o.amp || 70, hi = o.hi;   // hi: [a, b] yoritiladigan bo'lak (0..1)
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), yy = y - len / 2 + u * len, ph = t * 1.6 + u * Math.PI * 3;
      const x1 = x + Math.sin(ph) * amp, x2 = x - Math.sin(ph) * amp, front = Math.cos(ph) > 0;
      const lit = hi && u >= hi[0] && u <= hi[1];
      line([[x1, yy], [x2, yy]], lit ? '#ffd23f' : 'rgba(255,255,255,0.35)', lit ? 7 : 5);
      circle(x1, yy, front ? 12 : 9, lit ? '#ffd23f' : (o.c1 || '#7fd8ff'));
      circle(x2, yy, front ? 9 : 12, lit ? '#ffb31f' : (o.c2 || '#ff8fc7'));
    }
  }
  // kaft: (x, y) bilak burmasi, len = bilakdan o'rta barmoq uchigacha
  function hand(x, y, len, rot, o = {}) {
    withT(x, y, len / 200, rot, () => {
      const skin = o.skin || '#f1c27d', edge = o.edge || '#c99a5a';
      const fingers = [[-46, -96, 58, -0.25], [-20, -110, 82, -0.06], [6, -112, 90, 0], [30, -108, 80, 0.07], [50, -92, 60, 0.2]];
      ctx.lineCap = 'round';
      line([[-62, -40], [-104, -96]], edge, 34); line([[-62, -40], [-104, -96]], skin, 26);   // bosh barmoq
      for (const [fx, fy, fl, fr] of fingers.slice(1)) { const ex = fx + Math.sin(fr) * fl, ey = fy - Math.cos(fr) * fl; line([[fx, fy], [ex, ey]], edge, 30); line([[fx, fy], [ex, ey]], skin, 22); }
      rr(-62, -116, 124, 120, 34); ctx.fillStyle = skin; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = edge; ctx.stroke();
      if (o.crease) line([[-40, 0], [40, 0]], '#a0522d', 4);
    });
  }
  function tooth(x, y, s, o = {}) {
    withT(x, y, s, o.rot || 0, () => {
      ctx.beginPath(); ctx.moveTo(-14, -18); ctx.quadraticCurveTo(0, -26, 14, -18); ctx.lineTo(12, 12); ctx.quadraticCurveTo(6, 22, 0, 12); ctx.quadraticCurveTo(-6, 22, -12, 12); ctx.closePath();
      ctx.fillStyle = o.color || '#fbfbf5'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = o.edge || '#b9c2cf'; ctx.stroke();
      if (o.glow) { ctx.save(); ctx.globalAlpha = 0.5 + Math.sin(T * 6) * 0.3; circle(0, -2, 26, null, '#ffd23f', 4); ctx.restore(); }
    });
  }
  function bookOpen(x, y, s) {
    withT(x, y, s, 0, () => {
      ctx.beginPath(); ctx.moveTo(0, -150); ctx.quadraticCurveTo(-180, -190, -360, -150); ctx.lineTo(-360, 170); ctx.quadraticCurveTo(-180, 130, 0, 170); ctx.closePath(); ctx.fillStyle = '#f7f1e3'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -150); ctx.quadraticCurveTo(180, -190, 360, -150); ctx.lineTo(360, 170); ctx.quadraticCurveTo(180, 130, 0, 170); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = '#c9b48a'; ctx.stroke(); line([[0, -150], [0, 170]], '#c9b48a', 5);
      for (let k = 0; k < 6; k++) { line([[-320, -90 + k * 40], [-50, -90 + k * 40]], 'rgba(0,0,0,0.12)', 6); }
    });
  }
  function medal(x, y, s, n) {
    withT(x, y, s, Math.sin(T * 2) * 0.06, () => {
      line([[-30, -120], [0, -40]], '#e63946', 22); line([[30, -120], [0, -40]], '#3d7bd9', 22);
      circle(0, 0, 60, '#ffd23f', '#b88a00', 8); text(String(n), 0, 4, 60, '#7a5a00');
    });
  }

  // ---------- Rekord ikonkalari ----------
  function icon(k, x, y, s, t) {
    withT(x, y, s, 0, () => {
      circle(0, 0, 90, THEME[k][0], THEME[k][2], 8);
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.clip();
      const c = THEME[k][2];
      if (k === 0) { figure(16, 70, 130, '#fff'); figure(-36, 70, 80, 'rgba(255,255,255,0.5)'); line([[52, 70], [52, -62]], c, 6); }
      if (k === 1) { figure(16, 70, 122, '#fff', { hair: '#fff', dress: true }); figure(-36, 70, 76, 'rgba(255,255,255,0.5)', { dress: true }); line([[52, 70], [52, -54]], c, 6); }
      if (k === 2) { ell(-10, 0, 62, 40, 0, '#fff'); circle(4 + Math.sin(t * 2) * 6, 0, 26, '#3a7d44'); circle(4 + Math.sin(t * 2) * 6, 0, 12, '#111'); line([[60, -30], [60, 30]], c, 6); }
      if (k === 3) { ctx.beginPath(); ctx.moveTo(-70, -30); ctx.quadraticCurveTo(0, -30, 20 + Math.sin(t * 3) * 14, -4); ctx.quadraticCurveTo(0, 30, -70, 30); ctx.closePath(); ctx.fillStyle = '#f1c27d'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#c99a5a'; ctx.stroke(); line([[-60, 52], [40, 52]], c, 6); }
      if (k === 4) { ell(0, -30, 56, 26, 0, '#c0392b'); rr(-26, -34, 52, 90 + Math.sin(t * 3) * 8, 26); ctx.fillStyle = '#ff7a8a'; ctx.fill(); line([[0, -20], [0, 40]], '#d64a5e', 4); }
      if (k === 5) { ctx.beginPath(); ctx.moveTo(-20, -70); ctx.quadraticCurveTo(-10, -10, 50, 20); ctx.quadraticCurveTo(10, 36, -10, 30); ctx.lineWidth = 10; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.stroke(); }
      if (k === 6) { ell(0, 0, 60, 38 + Math.sin(t * 3) * 8, 0, '#d9485f'); ell(0, 0, 44, 26 + Math.sin(t * 3) * 8, 0, '#3a0a0a'); line([[74, -40], [74, 40]], c, 6); }
      if (k === 7) { hand(0, 70, 140, 0, {}); }
      if (k === 8) { tooth(0, 0, 2.6, {}); text('+6', 44, -50, 34, c, { stroke: INK, lw: 6 }); }
      if (k === 9) { for (let j = 0; j < 7; j++) { const xx = -60 + j * 20; ctx.beginPath(); ctx.moveTo(xx, 50); ctx.quadraticCurveTo(xx + 20 + Math.sin(t * 2 + j) * 6, 0, xx + 6, -50); ctx.lineWidth = 6; ctx.strokeStyle = '#d9b38c'; ctx.stroke(); } rr(-80, 46, 160, 30, 6); ctx.fillStyle = '#f1c27d'; ctx.fill(); }
      ctx.restore();
    });
  }

  // Bo'y o'lchagich devor (cm -> px)
  function heightWall(p, o) {
    const floor = 800, px = 2.6, x0 = CX - 520;
    rr(x0 - 60, 120, 1180, floor - 120, 20); ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fill();
    for (let cm = 0; cm <= 260; cm += 10) {
      const y = floor - cm * px, big = cm % 50 === 0;
      line([[x0, y], [x0 + (big ? 40 : 22), y]], 'rgba(255,255,255,0.6)', big ? 4 : 2);
      if (big) text(String(cm), x0 - 14, y, 26, 'rgba(255,255,255,0.8)', { align: 'right', weight: 800 });
    }
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x0 - 60, floor, 1180, 8);
    // eshik (2 m)
    const dx = CX + 360; rr(dx - 70, floor - 200 * px, 140, 200 * px, 6); ctx.fillStyle = 'rgba(160,110,60,0.55)'; ctx.fill(); circle(dx + 46, floor - 100 * px, 7, '#ffd23f');
    text('ESHIK · 2 M', dx, floor + 34, 26, 'rgba(255,255,255,0.8)', { weight: 800 });
    // o'rtacha odam
    figure(CX - 220, floor, o.avg * px, 'rgba(255,255,255,0.55)', { dress: o.dress, hair: o.dress ? 'rgba(255,255,255,0.55)' : null, wave: true });
    text('O‘RTACHA ODAM', CX - 220, floor + 34, 26, 'rgba(255,255,255,0.8)', { weight: 800 });
    // rekordchi siluet (yuzsiz)
    const grow = ease(seg(p, 0, 0.12));
    figure(CX + 60, floor, o.h * px * (0.4 + 0.6 * grow), ACC(), { dress: o.dress, hair: o.dress ? ACC() : null });
    // o'lchov chizig'i
    const k = seg(p, wp(wa('bo‘yi')), wp(wa('santimetr.')));
    const yTop = floor - o.h * px * ease(k);
    if (k > 0) { line([[x0 + 50, yTop], [CX + 200, yTop]], '#ffd23f', 5, [16, 10]); dimLine(CX + 230, floor, CX + 230, floor - o.h * px, k); }
    counter(CX + 230, Math.min(yTop, floor - 60) - 60, o.h, o.dec, 'SM', k, 70);
  }

  // ---------- Illyustratsiyalar (scene.art) ----------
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
      withT(CX, 210, popIn(k1) * (1 + Math.sin(T * 3) * 0.015), -0.03, () => {
        text('KANALGA', 0, -60, 110, '#ffffff', { stroke: INK, lw: 18 });
        text('XUSH KELIBSIZ!', 0, 60, 130, '#ffd23f', { stroke: INK, lw: 20, shadow: '#ffd23f' });
      });
      const k2 = seg(p, wp(wa('Ginnesning')), wp(wa('Ginnesning')) + 0.08);
      if (k2 > 0) { ctx.save(); ctx.globalAlpha = k2; ctx.font = `900 46px ${FONT}`; const w = ctx.measureText(EP.title).width + 80; rr(CX - w / 2, 352, w, 80, 40); ctx.fillStyle = '#e63946'; ctx.fill(); text(EP.title, CX, 394, 46, '#fff'); ctx.restore(); }
      const a0 = wp(wa('o‘nta'));
      for (let k = 0; k < 10; k++) { const a = seg(p, a0 + k * 0.035, a0 + k * 0.035 + 0.08); if (a > 0) icon(k, CX - 600 + (k % 5) * 300, 560 + Math.floor(k / 5) * 200 + Math.sin(T * 3 + k) * 6, 0.8 * popIn(a), T); }
    },

    natural(p) {
      dna(CX, CY - 40, 600, T, { amp: 80 });
      const a = at('sun’iy'), b = at('Faqat');
      if (a > 0) withT(CX - 430, CY - 150, popIn(a), -0.05, () => { text('SUN’IY', 0, 0, 90, '#ff9a9a', { stroke: INK, lw: 14 }); });
      crossOut(CX - 430, CY - 150, 360, seg(P, wp(wa('yo‘q.')), wp(wa('yo‘q.')) + 0.06));
      if (b > 0) { withT(CX + 430, CY - 150, popIn(b), 0.04, () => text('TABIIY', 0, 0, 90, '#5be37d', { stroke: INK, lw: 14, shadow: '#5be37d' })); checkMark(CX + 430, CY - 20, 0.9, b, true); }
      const c = seg(P, wp(wa('Har')), wp(wa('Har')) + 0.1);
      if (c > 0) {
        const skins = ['#f1c27d', '#8d5524', '#e0ac69', '#c68642', '#ffdbac', '#5c3a21'], shirts = ['#e63946', '#3d7bd9', '#2fbf5b', '#ff9f1c', '#9b5de5', '#00b4d8'];
        for (let k = 0; k < 6; k++) { const kk = seg(c, k * 0.1, k * 0.1 + 0.4); if (kk <= 0) continue;
          const s = [0.62, 0.8, 0.7, 0.9, 0.66, 0.76][k];
          person(560 + k * 230, 830 - 150 * s - (1 - ease(kk)) * 80, s, { skin: skins[k], shirt: shirts[k], hair: k % 2 ? '#2a1a10' : '#6b4423', long: k % 3 === 1, arms: [[Math.PI * 0.6, Math.PI * 0.55], [-0.6, -1.3 + Math.sin(T * 8 + k) * 0.3]] }); }
      }
    },

    height_man(p) { heightWall(p, { h: 251, dec: 0, avg: 170 }); },
    height_woman(p) { heightWall(p, { h: 215.16, dec: 2, avg: 162, dress: true }); },

    pituitary(p) {
      // bosh profili
      const hx = CX - 200, hy = CY - 30;
      ctx.beginPath(); ctx.moveTo(hx - 150, hy + 260); ctx.bezierCurveTo(hx - 280, hy + 100, hx - 260, hy - 260, hx, hy - 280); ctx.bezierCurveTo(hx + 240, hy - 290, hx + 300, hy - 60, hx + 250, hy + 30);
      ctx.lineTo(hx + 300, hy + 90); ctx.lineTo(hx + 250, hy + 110); ctx.quadraticCurveTo(hx + 260, hy + 200, hx + 150, hy + 210); ctx.lineTo(hx + 120, hy + 300);
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke();
      // miya
      ell(hx - 10, hy - 110, 190, 130, 0, '#ff9ec4'); for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(hx - 120 + k * 55, hy - 110 + (k % 2) * 30, 34, 0.3, 2.6); ctx.lineWidth = 6; ctx.strokeStyle = '#c75b8a'; ctx.stroke(); }
      // gipofiz
      const gx = hx + 30, gy = hy + 30, pulse = 1 + Math.sin(T * 6) * 0.12;
      ctx.save(); ctx.globalAlpha = 0.5; circle(gx, gy, 40 * pulse, '#ffd23f'); ctx.restore(); circle(gx, gy, 20, '#ffb31f', '#fff', 4);
      const g = at('gipofiz'); if (g > 0) { line([[gx + 20, gy + 10], [gx + 220, gy + 160]], '#fff', 4); label('GIPOFIZ BEZI', gx + 330, gy + 175, 34, '#ffd23f', INK, g); }
      // gormon zarrachalari
      if (after('gormonini')) for (let k = 0; k < 18; k++) { const ph = (T * 0.5 + k / 18) % 1; const x = lerp(gx, CX + 520, ph) + Math.sin(ph * 9 + k) * 30, y = lerp(gy, CY - 220 + (k % 5) * 50, ph); ctx.globalAlpha = Math.sin(ph * Math.PI); text('GH', x, y, 28, '#7fd8ff', { stroke: INK, lw: 5 }); ctx.globalAlpha = 1; }
      // o'sish strelkasi
      const up = at('haddan', 0.12);
      if (up > 0 && !after('to‘xtagan.')) { const L = 340 * ease(up); rr(CX + 470, CY + 230 - L, 90, L, 12); ctx.fillStyle = '#5be37d'; ctx.fill(); ctx.beginPath(); ctx.moveTo(CX + 440, CY + 230 - L); ctx.lineTo(CX + 515, CY + 150 - L); ctx.lineTo(CX + 590, CY + 230 - L); ctx.closePath(); ctx.fill(); text('O‘SISH', CX + 515, CY + 280, 38, '#5be37d', { stroke: INK, lw: 7 }); }
      const d = at('davolangach,');
      if (d > 0) { withT(CX + 330, CY - 250, popIn(d), 0, () => { rr(-24, -70, 48, 140, 8); ctx.fillStyle = '#fff'; ctx.fill(); rr(-70, -24, 140, 48, 8); ctx.fill(); }); stamp('O‘SISH TO‘XTADI', CX + 170, CY + 320, at('to‘xtagan.'), '#5be37d', -0.08); }
    },

    weaver_dna(p) {
      const q = after('Qizig‘i,'), qk = at('Qizig‘i,', 0.05);
      ctx.save(); ctx.globalAlpha = Math.max(0, 1 - qk * 2);
      dna(CX - 330, CY - 20, 620, T, { amp: 70, hi: after('Uiver') ? [0.42, 0.58] : null, c1: '#ff8fc7', c2: '#b8a6ff' });
      label('UIVER SINDROMI', CX - 330, CY + 330, 38, '#ffd23f', INK, at('Uiver'));
      // o'sish grafigi
      const gx = CX + 60, gy = CY + 220;
      line([[gx, gy], [gx + 560, gy]], 'rgba(255,255,255,0.7)', 5); line([[gx, gy], [gx, gy - 400]], 'rgba(255,255,255,0.7)', 5);
      text('YOSH →', gx + 500, gy + 34, 26, '#fff', { weight: 800 }); text('BO‘Y', gx - 10, gy - 430, 26, '#fff', { weight: 800 });
      const gk = at('tezlashgan', 0.2);
      const curve = (u, f) => [gx + u * 540, gy - (f ? 380 * (1 - Math.pow(1 - u, 1.6)) : 280 * (1 - Math.pow(1 - u, 2)))];
      line(Array.from({ length: 30 }, (_, j) => curve(j / 29, false)), 'rgba(255,255,255,0.5)', 6, [12, 10]);
      if (gk > 0) line(Array.from({ length: Math.max(2, Math.round(30 * gk)) }, (_, j, a) => curve(j / 29, true)), '#ff8fc7', 9);
      ctx.restore();
      if (q) {
        ctx.save(); ctx.globalAlpha = qk;
        // soddalashtirilgan Turkiya kontur xaritasi
        ctx.beginPath(); const pts = [[-520, 20], [-470, -60], [-380, -90], [-250, -110], [-120, -90], [20, -110], [160, -90], [300, -120], [430, -100], [520, -40], [500, 40], [380, 80], [220, 70], [80, 110], [-60, 90], [-200, 120], [-330, 100], [-450, 90]];
        pts.forEach(([x, y], j) => j ? ctx.lineTo(CX + x, CY + 220 + y) : ctx.moveTo(CX + x, CY + 220 + y)); ctx.closePath();
        ctx.fillStyle = 'rgba(230,57,70,0.35)'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#ff9a9a'; ctx.stroke();
        text('TURKIYA', CX, CY + 380, 44, '#fff', { stroke: INK, lw: 8 });
        figure(CX - 140, CY + 250, 251 * 1.5, '#7fd8ff'); figure(CX + 140, CY + 250, 215 * 1.5, '#ff8fc7', { dress: true, hair: '#ff8fc7' });
        text('251 SM', CX - 140, CY + 290, 34, '#7fd8ff', { stroke: INK, lw: 7 }); text('215,16 SM', CX + 140, CY + 290, 34, '#ff8fc7', { stroke: INK, lw: 7 });
        ctx.restore();
      }
    },

    eye_pop(p) {
      // yon kesim (10 px = 1 mm): ko'z kosasi chetidan (vertikal chiziq) shox pardagacha masofa
      const rim = CX - 40, cy = CY - 30, R = 120;
      // ko'z kosasi (suyak) — o'ngga ochilgan C shakli
      ctx.beginPath(); ctx.arc(rim + 150, cy, 175, Math.PI * 0.62, Math.PI * 1.38, true);
      ctx.lineWidth = 40; ctx.strokeStyle = '#e8dcc6'; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#b8a888'; ctx.stroke();
      const k = seg(p, wp(wa('soqqasini')), wp(wa('millimetr')) + 0.04);
      const d = lerp(70, 182, ease(k)), ex = rim - d + R;      // soqqa markazi
      line([[ex + R - 10, cy + 10], [rim + 330, cy + 40]], '#e8a0a0', 12);   // ko'rish nervi
      circle(ex, cy, R, '#fbfbfb', '#d6d6d6', 5);
      ell(ex - R + 8, cy, 14, 58, 0, '#3a7d44'); ell(ex - R + 4, cy, 7, 30, 0, '#111');
      text('KO‘Z KOSASI', rim + 150, cy - 230, 30, '#fff', { weight: 800 });
      line([[rim, cy - 260], [rim, cy + 280]], 'rgba(255,255,255,0.55)', 4, [10, 10]);
      text('KOSA CHETI', rim + 10, cy + 310, 26, 'rgba(255,255,255,0.8)', { weight: 800, align: 'left' });
      if (k > 0) { line([[rim - d, cy + 70], [rim - d, cy + 240]], 'rgba(255,255,255,0.55)', 3, [8, 8]); dimLine(rim, cy + 230, rim - d, cy + 230, 1); }
      counter(CX + 420, CY - 200, 18.2, 1, 'MM', k, 110);
      label('KO‘Z SOQQASI', ex - 60, cy - 170, 30, '#fff', INK, at('soqqasini'));
    },

    eye_safe(p) {
      const m = 1 - at('Shifokorlar', 0.08);
      if (m > 0) { ctx.save(); ctx.globalAlpha = m;
        ell(CX, CY - 20, 260, 330, 0, '#cfe6ff', '#c99a2e', 22); ell(CX - 30, CY - 60, 60, 160, 0.4, 'rgba(255,255,255,0.5)');
        // ko'zgudagi multfilm ko'zlar (bola)
        for (const sx of [-1, 1]) { const pop = after('kashf') ? 1.25 + Math.sin(T * 4) * 0.05 : 1; ell(CX + sx * 80, CY - 30, 56 * pop, 42 * pop, 0, '#fff', INK, 5); circle(CX + sx * 80, CY - 30, 18 * pop, INK); }
        text('9 YOSH', CX, CY + 250, 50, '#ffd23f', { stroke: INK, lw: 9 });
        ctx.restore(); }
      const s = at('Shifokorlar', 0.08);
      if (s > 0 && !after('Lekin')) { ctx.save(); ctx.globalAlpha = s;
        person(CX - 220, CY + 140, 1.3, { coat: true, steth: true, hair: '#3a2a1a', shirt: '#3d7bd9' });
        checkMark(CX + 200, CY - 100, 1.2, at('zararsiz'), true); label('ZARARSIZ', CX + 200, CY + 60, 44, '#5be37d', INK, at('zararsiz'));
        ctx.restore(); }
      const l = at('Lekin'); if (l > 0) { warnSign(CX - 300, CY, 1.6, l); text('UYDA', CX + 250, CY - 80, 90, '#fff', { stroke: INK, lw: 14 }); text('SINAMANG!', CX + 250, CY + 40, 90, '#ff4d4d', { stroke: INK, lw: 14 }); }
    },

    skin_stretch(p) {
      // tana (sxematik)
      const bx = CX - 380, by = CY - 20;
      rr(bx - 160, by - 300, 320, 620, 120); ctx.fillStyle = '#e8b98a'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#b8865a'; ctx.stroke();
      circle(bx + 40, by + 40, 8, '#b8865a');
      const k = seg(p, wp(wa('terisini')), wp(wa('cho‘za')) + 0.04), L = 474 * ease(k) * (1 + Math.sin(T * 5) * 0.01 * k);   // 30 px = 1 sm
      const x0 = bx + 150, tip = x0 + L;
      ctx.beginPath(); ctx.moveTo(x0, by - 60); ctx.bezierCurveTo(x0 + L * 0.5, by - 50, tip - 40, by - 30, tip, by); ctx.bezierCurveTo(tip - 40, by + 30, x0 + L * 0.5, by + 50, x0, by + 60); ctx.closePath();
      ctx.fillStyle = '#e8b98a'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#b8865a'; ctx.stroke();
      // ushlab turgan qo'l
      withT(tip + 30, by, 1, 0, () => { rr(-20, -40, 120, 80, 30); ctx.fillStyle = '#f1c27d'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#c99a5a'; ctx.stroke(); rr(-30, -30, 40, 26, 13); ctx.fill(); ctx.stroke(); });
      // chizg'ich
      const ry = by + 160; rr(x0 - 10, ry, 520, 70, 8); ctx.fillStyle = '#ffd23f'; ctx.fill();
      for (let c = 0; c <= 16; c++) { line([[x0 + c * 30, ry], [x0 + c * 30, ry + (c % 5 === 0 ? 34 : 18)]], INK, 3); if (c % 5 === 0) text(String(c), x0 + c * 30, ry + 52, 22, INK, { weight: 800 }); }
      if (k > 0) dimLine(x0, ry - 30, tip, ry - 30, 1);
      counter(CX + 260, CY - 290, 15.8, 1, 'SM', k, 100);
    },

    collagen(p) {
      const views = [[CX - 330, 'ODATDA', false], [CX + 330, 'EHLERS-DANLOS', true]];
      for (const [x, lbl, loose] of views) {
        const a = loose ? at('kollagen') : at('Sababi'); if (a <= 0 || after('bo‘g‘imlar')) continue;
        withT(x, CY - 40, popIn(a), 0, () => {
          circle(0, 0, 250, '#fde6e6', '#9aa8b8', 16);
          ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 242, 0, Math.PI * 2); ctx.clip();
          for (let j = 0; j < 14; j++) {
            const y0 = -260 + j * 40, pts = [];
            for (let xx = -260; xx <= 260; xx += 10) pts.push([xx, y0 + (loose ? Math.sin(xx / 40 + j + T * 2) * 22 : Math.sin(xx / 60 + j) * 4)]);
            line(pts, loose ? 'rgba(214,74,94,0.55)' : '#d64a5e', loose ? 6 : 10);
          }
          if (!loose) for (let j = 0; j < 14; j++) { const x0 = -260 + j * 40; line([[x0, -260], [x0 + 60, 260]], 'rgba(214,74,94,0.35)', 6); }
          ctx.restore();
          text(lbl, 0, 300, 40, loose ? '#ffd23f' : '#fff', { stroke: INK, lw: 8 });
        });
      }
      const j = at('bo‘g‘imlar');
      if (j > 0) withT(CX, CY + 40, popIn(j), 0, () => {
        rr(-430, -330, 860, 620, 30); ctx.fillStyle = 'rgba(6,10,20,0.85)'; ctx.fill();
        const bend = 0.6 + Math.sin(T * 3) * 0.6;
        line([[-260, 60], [0, 0]], '#f1c27d', 60); withT(0, 0, 1, -bend, () => line([[0, 0], [260, 0]], '#f1c27d', 52)); circle(0, 0, 40, '#e8b98a');
        text('EGILUVCHAN BO‘G‘IMLAR', 0, -240, 48, '#ffd23f', { stroke: INK, lw: 8 });
      });
    },

    tongue(p) {
      // umumlashtirilgan multfilm yuz (40 px = 1 sm)
      const fx = CX - 200, fy = CY - 150;
      circle(fx, fy, 210, '#f1c27d', '#c99a5a', 6);
      ctx.beginPath(); ctx.arc(fx, fy - 40, 214, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = 30; ctx.strokeStyle = '#4a3320'; ctx.stroke();
      for (const sx of [-1, 1]) { ell(fx + sx * 75, fy - 50, 30, 36, 0, '#fff', INK, 4); circle(fx + sx * 75, fy - 40, 14, INK); }
      const mY = fy + 90;
      ell(fx, mY, 70, 34, 0, '#5a1020', '#b03a48', 8);
      const k = seg(p, wp(wa('tili')), wp(wa('santimetr.')) + 0.04), L = 404 * ease(k);
      rr(fx - 46, mY - 6, 92, 40 + L, 46); ctx.fillStyle = '#ff7a8a'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#d64a5e'; ctx.stroke();
      line([[fx, mY + 10], [fx, mY + 10 + L]], '#d64a5e', 4);
      // o'lchov: yuqori lab o'rtasidan til uchigacha
      const top = mY - 34, bottom = mY + 34 + L;
      if (k > 0) { line([[fx + 50, top], [fx + 200, top]], 'rgba(255,255,255,0.6)', 3, [8, 8]); line([[fx + 50, bottom], [fx + 200, bottom]], 'rgba(255,255,255,0.6)', 3, [8, 8]); dimLine(fx + 190, top, fx + 190, bottom, 1); }
      label('YUQORI LAB O‘RTASI', fx + 470, top, 30, '#fff', INK, at('yuqori'));
      label('TIL UCHI', fx + 400, bottom, 30, '#fff', INK, at('uchidan'));
      counter(CX + 380, CY - 260, 10.1, 1, 'SM', k, 110);
    },

    tongue_compare(p) {
      const paint = after('mo‘yqalam');
      const pk = at('mo‘yqalam', 0.1);
      ctx.save(); ctx.globalAlpha = 1 - pk;
      const base = CY + 280, px = 50;
      const bars = [[CX - 230, 8.5, 'O‘RTACHA ERKAK', 'rgba(255,255,255,0.6)', 'uzunligi'], [CX + 230, 10.1, 'NIK', '#ff7a7a', 'Nik']];
      for (const [x, v, lb, c, w] of bars) {
        const k = at(w, 0.12); const h = v * px * ease(k);
        rr(x - 110, base - h, 220, h, 14); ctx.fillStyle = c; ctx.fill();
        text(lb, x, base + 44, 36, '#fff', { stroke: INK, lw: 7 });
        if (k > 0) text(fmt(v, 1) + ' SM', x, base - h - 50, 60, c === '#ff7a7a' ? '#ffd23f' : '#fff', { stroke: INK, lw: 10 });
      }
      line([[CX - 450, base], [CX + 450, base]], '#fff', 6);
      ctx.restore();
      if (paint) { ctx.save(); ctx.globalAlpha = pk;
        // molbert
        line([[CX - 260, CY + 360], [CX - 120, CY - 300]], '#8a5a35', 18); line([[CX + 260, CY + 360], [CX + 120, CY - 300]], '#8a5a35', 18);
        rr(CX - 300, CY - 280, 600, 460, 10); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = '#8a5a35'; ctx.stroke();
        const dk = seg(P, wp(wa('rasm')), 0.98);
        const strokes = [['#e63946', 0], ['#ffd23f', 1], ['#3d7bd9', 2], ['#2fbf5b', 3]];
        for (const [c, j] of strokes) { const sk = seg(dk, j * 0.22, j * 0.22 + 0.3); if (sk <= 0) continue; const pts = []; for (let u = 0; u <= sk; u += 0.02) pts.push([CX - 240 + u * 480, CY - 180 + j * 90 + Math.sin(u * 9 + j) * 30]); line(pts, c, 26); }
        ctx.restore(); }
    },

    nose(p) {
      // yon profil (sxematik, 24 px = 1 sm), yumshoq va hurmatli chiziq
      const x = CX - 300, y = CY + 10, L = 8.8 * 24;
      const b0 = [x + 40, y - 120], tip = [x + 40 + L * 0.72, y - 120 + L * 0.68];
      ctx.beginPath(); ctx.moveTo(x - 160, y - 300); ctx.bezierCurveTo(x - 20, y - 330, x + 50, y - 260, x + 50, y - 160);   // peshona
      ctx.quadraticCurveTo(x + 50, y - 130, b0[0], b0[1]);                                                                 // qanshar
      ctx.quadraticCurveTo(x + 40 + L * 0.45, y - 120 + L * 0.3, tip[0], tip[1]);                                          // burun qirrasi
      ctx.quadraticCurveTo(tip[0] + 18, tip[1] + 30, tip[0] - 30, tip[1] + 34);                                            // burun uchi
      ctx.quadraticCurveTo(x + 60, tip[1] + 40, x + 46, tip[1] + 50);                                                       // burun osti
      ctx.quadraticCurveTo(x + 70, tip[1] + 80, x + 62, tip[1] + 100); ctx.quadraticCurveTo(x + 52, tip[1] + 112, x + 64, tip[1] + 126);   // lablar
      ctx.quadraticCurveTo(x + 70, tip[1] + 210, x - 40, tip[1] + 230); ctx.lineTo(x - 160, tip[1] + 230); ctx.closePath();
      ctx.fillStyle = 'rgba(184,166,255,0.22)'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#e8e2ff'; ctx.lineJoin = 'round'; ctx.stroke();
      ell(tip[0] - 46, tip[1] + 22, 16, 7, 0.3, 'rgba(232,226,255,0.6)');    // burun teshigi
      ctx.beginPath(); ctx.arc(x - 20, y - 150, 16, 0.2, Math.PI - 0.2); ctx.lineWidth = 6; ctx.strokeStyle = '#e8e2ff'; ctx.stroke();   // yumuq ko'z
      const k = seg(p, wp(wa('qanshardan')), wp(wa('santimetr')) + 0.04);
      circle(b0[0], b0[1], 12, '#ffd23f'); label('QANSHAR', b0[0] - 90, b0[1] - 60, 30, '#ffd23f', INK, at('qanshardan'));
      if (k > 0) { dimLine(b0[0] + 40, b0[1] - 30, tip[0] + 40, tip[1] - 30, ease(k)); circle(tip[0], tip[1] + 14, 12, '#ffd23f'); label('UCHI', tip[0] + 110, tip[1] + 30, 30, '#ffd23f', INK, at('uchigacha')); }
      counter(CX + 400, CY - 200, 8.8, 1, 'SM', k, 110);
    },

    memorial(p) {
      const v = at('vafot', 0.12);
      ctx.save(); ctx.globalAlpha = 1 - v * 0.75;
      bookOpen(CX, CY - 20, 1.2);
      text('REKORDLAR KITOBI', CX - 220, CY - 170, 30, '#7a6440', { weight: 800 });
      [['2001,', -260, 60], ['2010', 200, -90], ['2021-yillarda.', 220, 110]].forEach(([w, dx, dy], j) => {
        const k = at(w, 0.05); if (k <= 0) return;
        withT(CX + dx, CY + dy, lerp(2, 1, ease(k)), -0.1 + j * 0.08, () => { ctx.globalAlpha = Math.min(1, k * 3) * (1 - v * 0.75); circle(0, 0, 90, null, '#c0392b', 9); text(w.slice(0, 4), 0, 4, 50, '#c0392b'); });
      });
      ctx.restore();
      if (v > 0) { ctx.save(); ctx.globalAlpha = v;
        rr(CX - 40, CY + 40, 80, 220, 10); ctx.fillStyle = '#f7f1e3'; ctx.fill();
        const fl = 1 + Math.sin(T * 9) * 0.08; ell(CX, CY + 0, 24 * fl, 50 * fl, Math.sin(T * 4) * 0.08, '#ffb31f'); ell(CX, CY + 12, 12, 26, 0, '#fff3b0');
        ctx.globalAlpha = v * 0.25; circle(CX, CY, 180 + Math.sin(T * 3) * 10, '#ffd23f'); ctx.globalAlpha = v;
        text('XOTIRASIGA', CX, CY - 220, 64, '#fff', { stroke: INK, lw: 10 });
        text('2023 · 75 YOSHDA', CX, CY + 330, 40, '#e8e2ff', { weight: 800 });
        ctx.restore(); }
    },

    mouth_gape(p) {
      // 60 px = 1 sm
      const mx = CX - 160, my = CY - 20, k = seg(p, wp(wa('og‘zini')), wp(wa('santimetrgacha')) + 0.04);
      const hgt = lerp(60, 6.52 * 60, ease(k)) + Math.sin(T * 3) * 4 * k;
      ell(mx, my, 260, hgt / 2 + 40, 0, '#d9485f', '#a8324a', 6);
      ell(mx, my, 220, hgt / 2, 0, '#3a0a0a');
      ctx.save(); ell(mx, my, 220, hgt / 2, 0, null); ctx.clip();
      rr(mx - 170, my - hgt / 2 - 4, 340, 30, 10); ctx.fillStyle = '#fbfbf5'; ctx.fill(); rr(mx - 160, my + hgt / 2 - 26, 320, 30, 10); ctx.fill();
      ell(mx, my + hgt / 2 - 20, 120, 40, 0, '#ff7a8a');
      ctx.restore();
      if (k > 0) { dimLine(mx + 330, my - hgt / 2, mx + 330, my + hgt / 2, 1); line([[mx + 160, my - hgt / 2], [mx + 350, my - hgt / 2]], 'rgba(255,255,255,0.5)', 3, [8, 8]); line([[mx + 160, my + hgt / 2], [mx + 350, my + hgt / 2]], 'rgba(255,255,255,0.5)', 3, [8, 8]); }
      label('VERTIKAL', mx, my - 290, 32, '#fff', INK, at('vertikal'));
      counter(CX + 470, CY + 40, 6.52, 2, 'SM', k, 100);
    },

    caliper(p) {
      const end = at('komediya', 0.08);
      ctx.save(); ctx.globalAlpha = 1 - end;
      // shtangensirkul
      const cx = CX - 200, cy = CY - 10, open = 6.52 * 50;
      rr(cx - 30, cy - 260, 40, 560, 6); ctx.fillStyle = '#cfd6e0'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#7a8699'; ctx.stroke();
      for (let j = 0; j < 26; j++) line([[cx - 30, cy - 240 + j * 20], [cx - 12 + (j % 5 ? 0 : 10), cy - 240 + j * 20]], '#3a4556', 3);
      rr(cx + 10, cy - 200, 180, 30, 6); ctx.fillStyle = '#cfd6e0'; ctx.fill(); ctx.stroke();
      const jk = ease(at('shtangensirkul', 0.12));
      rr(cx + 10, cy - 200 + open * jk, 180, 30, 6); ctx.fill(); ctx.stroke();
      rr(cx - 60, cy - 200 + open * jk - 20, 100, 70, 10); ctx.fillStyle = '#9aa8b8'; ctx.fill();
      if (jk > 0.95) text('6,52 SM', cx + 330, cy - 50, 64, '#ffd23f', { stroke: INK, lw: 10 });
      // hakam
      const j = at('hakami', 0.08);
      if (j > 0) { person(CX + 470, CY + 140, 1.15, { shirt: '#22252e', hair: '#3a2a1a', arms: [[Math.PI * 0.6, Math.PI * 0.55], [Math.PI * 0.7, -0.4]] });
        rr(CX + 300, CY + 40, 110, 150, 8); ctx.fillStyle = '#fff'; ctx.fill(); for (let q = 0; q < 4; q++) line([[CX + 315, CY + 80 + q * 26], [CX + 395, CY + 80 + q * 26]], '#9aa8b8', 4); }
      ctx.restore();
      if (end > 0) { ctx.save(); ctx.globalAlpha = end;
        for (let q = 0; q < 2; q++) { ctx.save(); ctx.globalAlpha = end * 0.18; ctx.beginPath(); ctx.moveTo(CX - 300 + q * 600, 90); ctx.lineTo(CX - 200 + q * 400 - 220, 780); ctx.lineTo(CX - 200 + q * 400 + 220, 780); ctx.closePath(); ctx.fillStyle = '#fff6b0'; ctx.fill(); ctx.restore(); }
        line([[CX, CY + 360], [CX, CY + 20]], '#9aa8b8', 10); line([[CX - 80, CY + 360], [CX + 80, CY + 360]], '#9aa8b8', 12);
        rr(CX - 46, CY - 190, 92, 160, 46); ctx.fillStyle = '#3a4556'; ctx.fill(); for (let q = 0; q < 6; q++) line([[CX - 40, CY - 170 + q * 22], [CX + 40, CY - 170 + q * 22]], '#5a677a', 4);
        text('KOMEDIYA', CX, CY - 270, 64, '#ffd23f', { stroke: INK, lw: 10 });
        ctx.restore(); }
    },

    small_hands(p) {
      // 30 px = 1 sm
      const items = [[CX - 260, 6.7, 'CHAP', 'chap'], [CX + 260, 6.4, 'O‘NG', 'o‘ng']];
      for (const [x, v, lb, w] of items) {
        const k = at(w, 0.08); if (k <= 0) continue;
        const L = v * 30 * 2.2;   // 2.2x kattalashtirib ko'rsatiladi
        withT(x, 0, 1, 0, () => {
          hand(0, CY + 160, L * popIn(k), 0, { crease: true, skin: '#e0ac69', edge: '#a8763a' });
          dimLine(170, CY + 160, 170, CY + 160 - L, ease(k));
          text(lb, 0, CY + 240, 44, '#fff', { stroke: INK, lw: 8 });
          if (k > 0.5) text(fmt(v, 1) + ' SM', 0, CY - 200, 70, '#ffd23f', { stroke: INK, lw: 11 });
        });
      }
      text('×2,2 KATTALASHTIRILGAN', CX, 140, 30, 'rgba(255,255,255,0.75)', { weight: 800 });
    },

    hands_compare(p) {
      const u = after('uch'), q = after('Qizig‘i,');
      const uk = at('uch', 0.06), qk = at('Qizig‘i,', 0.08);
      if (!u) {           // o'lchash usuli
        hand(CX - 100, CY + 250, 460, 0, { crease: true, skin: '#e0ac69', edge: '#a8763a' });
        const k = seg(P, 0.05, 0.4);
        line([[CX - 100 - 120, CY + 250], [CX - 100 + 220, CY + 250]], '#ff4d4d', 5, [12, 8]);
        dimLine(CX + 220, CY + 250, CX + 220, CY + 250 - 460, ease(k));
        label('O‘RTA BARMOQ UCHI', CX + 450, CY + 250 - 460, 30, '#ffd23f', INK, at('barmoq'));
        label('BILAK BURMASI', CX + 420, CY + 250, 30, '#ffd23f', INK, at('bilak'));
      } else if (!q) {    // uch baravar
        ctx.save(); ctx.globalAlpha = uk;
        hand(CX - 300, CY + 300, 560, 0, { skin: 'rgba(255,255,255,0.4)', edge: '#fff' });
        text('O‘RTACHA KATTA ODAM', CX - 300, CY + 350, 32, '#fff', { stroke: INK, lw: 7 });
        for (let j = 0; j < 3; j++) { const kk = seg(P, wp(wa('uch')) + j * 0.05, wp(wa('uch')) + j * 0.05 + 0.08); if (kk > 0) hand(CX + 240, CY + 300 - j * 190, 186 * popIn(kk), 0, { skin: '#e0ac69', edge: '#a8763a' }); }
        text('AFSHIN ×3', CX + 240, CY + 350, 32, '#ffd23f', { stroke: INK, lw: 7 });
        ctx.restore();
      } else {            // eng katta va eng kichik
        ctx.save(); ctx.globalAlpha = qk;
        hand(CX - 260, CY + 300, 580, -0.05, { skin: '#f1c27d', edge: '#c99a5a' });
        hand(CX + 330, CY + 300, 140, 0.05, { skin: '#e0ac69', edge: '#a8763a' });
        label('ENG KATTA: SULTON KO‘SEN', CX - 260, CY + 350, 34, '#7fd8ff', INK, at('katta'));
        label('ENG KICHIK: AFSHIN', CX + 330, CY + 350, 34, '#5ee6d0', INK, at('Qizig‘i,'));
        ctx.restore();
      }
    },

    teeth(p) {
      const cx = CX - 60, cy = CY + 10;
      const extra = after('38'), ek = at('38', 0.1);
      const arch = (upper, n, extraN) => {
        const out = []; const tot = n + extraN;
        for (let j = 0; j < tot; j++) {
          const a = Math.PI * (0.08 + 0.84 * j / (tot - 1)), sg = upper ? -1 : 1;
          const ux = -Math.cos(a) * 200, uy = sg * Math.sin(a) * 330;       // ellips normali (tashqariga)
          out.push([cx - Math.cos(a) * 330, cy + sg * (40 + Math.sin(a) * 200), Math.atan2(-ux, uy)]);
        }
        return out;
      };
      ell(cx, cy - 150, 380, 120, 0, 'rgba(255,140,160,0.25)'); ell(cx, cy + 150, 380, 120, 0, 'rgba(255,140,160,0.25)');
      const up = arch(true, 16, extra ? 2 : 0), lo = arch(false, 16, extra ? 4 : 0);
      const isExtra = (arr, j, ex) => ex && (ex === 2 ? (j === 4 || j === arr.length - 5) : (j === 3 || j === 6 || j === arr.length - 4 || j === arr.length - 7));
      up.forEach(([x, y, r], j) => tooth(x, y, 1.4, { rot: r, glow: isExtra(up, j, extra ? 2 : 0), color: isExtra(up, j, extra ? 2 : 0) ? '#fff3b0' : null }));
      lo.forEach(([x, y, r], j) => tooth(x, y, 1.4, { rot: r, glow: isExtra(lo, j, extra ? 4 : 0), color: isExtra(lo, j, extra ? 4 : 0) ? '#fff3b0' : null }));
      const n = !after('32') ? 0 : !extra ? 32 : Math.round(lerp(32, 38, ek));
      if (n) text(String(n), CX + 520, CY - 40, 160, extra ? '#ffd23f' : '#fff', { stroke: INK, lw: 22, shadow: extra ? '#ffd23f' : null });
      if (n) text('TISH', CX + 520, CY + 70, 50, '#fff', { stroke: INK, lw: 8 });
    },

    hyperdontia(p) {
      text('GIPERDONTIYA', CX, 160, 80, '#cfe6ff', { stroke: INK, lw: 12 });
      const rows = [['YUQORI JAG‘', 'ikkitasi', 16, 2, CY - 70], ['PASTKI JAG‘', 'to‘rttasi', 16, 4, CY + 150]];
      for (const [lb, w, n, ex, y] of rows) {
        const k = at(w, 0.08);
        for (let j = 0; j < n; j++) tooth(CX - 450 + j * 50, y, 1.1, { rot: y > CY ? Math.PI : 0 });
        for (let j = 0; j < ex; j++) { const kk = seg(k, j * 0.2, j * 0.2 + 0.5); if (kk > 0) tooth(CX + 380 + j * 60, y, 1.4 * popIn(kk), { glow: true, color: '#fff3b0', rot: y > CY ? Math.PI : 0 }); }
        text(lb, CX - 470, y - 70, 32, '#fff', { stroke: INK, lw: 7, align: 'left' });
        if (k > 0) label('+' + ex, CX + 380 + (ex - 1) * 30, y - 80, 40, '#ffd23f', INK, k);
      }
      const o = at('sezmaydi.'); if (o > 0) { checkMark(CX - 120, CY + 310, 0.9, o, true); label('OG‘RIQSIZ', CX + 90, CY + 310, 40, '#5be37d', INK, o); }
      const t = at('o‘smirlik'); if (t > 0 && !after('to‘rttasi')) label('O‘SMIRLIK YILLARIDA', CX, CY + 310, 38, '#cfe6ff', INK, t);
    },

    hair_follicle(p) {
      // teri kesimi
      const x0 = CX - 560, y0 = CY - 40, w = 1120;
      ctx.fillStyle = '#f1c27d'; ctx.fillRect(x0, y0, w, 60); ctx.fillStyle = '#e6a8a0'; ctx.fillRect(x0, y0 + 60, w, 200); ctx.fillStyle = '#f7e1a8'; ctx.fillRect(x0, y0 + 260, w, 110);
      text('TERI', x0 + w + 10, y0 + 30, 26, '#fff', { align: 'left', weight: 800 });
      const g = seg(p, 0.1, 0.95);
      for (let j = 0; j < 14; j++) {
        const fx = x0 + 50 + j * 78; ell(fx, y0 + 200, 16, 34, 0, '#b3666b'); line([[fx, y0 + 200], [fx, y0]], '#6b3a2a', 5);
        const h = 40 + 260 * ease(seg(g, j * 0.02, 0.6 + j * 0.02));
        ctx.beginPath(); ctx.moveTo(fx, y0); ctx.quadraticCurveTo(fx + 30 + Math.sin(T * 1.5 + j) * 10, y0 - h * 0.6, fx + 10 + Math.sin(T * 1.5 + j) * 18, y0 - h); ctx.lineWidth = 6; ctx.strokeStyle = '#6b3a2a'; ctx.stroke();
      }
      label('TUK FOLLIKULASI', x0 + 200, y0 + 320, 30, '#fff', INK, at('gipertrixoz,'));
      const k = at('gipertrixoz,'); if (k > 0) label('GIPERTRIXOZ', CX, 150, 50, '#e0b3ff', INK, k);
      const c = at('Ginnes', 0.08); if (c > 0 && !after('Tailandlik')) withT(CX + 420, CY - 210, popIn(c), 0.06, () => { rr(-170, -110, 340, 220, 14); ctx.fillStyle = '#fffbe8'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#c99a2e'; ctx.stroke(); text('REKORD', 0, -50, 44, '#7a5a00'); text('2010', 0, 20, 64, '#c0392b'); medal(150, 90, 0.6, 1); });
    },

    chromosome(p) {
      const n = after('noto‘g‘ri'), a = after('Aslida'), e = after('ellikka');
      if (!a) { withT(CX, CY - 60, popIn(seg(P, 0, 0.08)), -0.03, () => text('«BO‘RI ODAM»', 0, 0, 110, '#cfc0e0', { stroke: INK, lw: 16 })); crossOut(CX, CY - 60, 820, at('noto‘g‘ri', 0.06)); if (n) label('NOTO‘G‘RI NOM', CX, CY + 120, 44, '#ff4d4d', '#fff', at('noto‘g‘ri')); return; }
      const ak = at('Aslida', 0.1);
      ctx.save(); ctx.globalAlpha = ak;
      // xromosoma juftligi
      for (const [x, c] of [[CX - 330, '#e0b3ff'], [CX - 170, '#ff8fc7']]) withT(x, CY - 60, 1, Math.sin(T * 1.5 + x) * 0.05, () => {
        for (const sd of [-1, 1]) withT(0, 0, 1, sd * 0.35, () => { rr(-22, -170, 44, 340, 22); ctx.fillStyle = c; ctx.fill(); for (let q = 0; q < 5; q++) line([[-20, -130 + q * 60], [20, -130 + q * 60]], 'rgba(0,0,0,0.25)', 8); });
        circle(0, 0, 16, '#fff');
      });
      label('GENETIK HOLAT', CX - 250, CY + 200, 40, '#e0b3ff', INK, at('genetik'));
      // vaqt chizig'i: O'rta asrlar -> bugun, ~50 holat
      const tx0 = CX + 30, tx1 = CX + 600, ty = CY - 60;
      line([[tx0, ty], [tx1, ty]], '#fff', 6);
      text('O‘RTA ASRLAR', tx0, ty + 50, 26, '#fff', { weight: 800 }); text('BUGUN', tx1, ty + 50, 26, '#fff', { weight: 800 });
      const dk = at('ellikka', 0.2);
      for (let j = 0; j < 50; j++) { if (j / 50 > dk) break; const u = Math.pow(hash(j + 300), 0.35); circle(lerp(tx0, tx1, u), ty - 20 - (j % 6) * 18, 7, '#ffd23f'); }
      ctx.restore();
    },

    subscribe(p) {
      for (let k = 0; k < 10; k++) { const a = seg(p, 0.02 + k * 0.025, 0.08 + k * 0.025); if (a > 0) icon(k, CX - 650 + k * 144, 170 + Math.sin(T * 3 + k) * 8, 0.62 * popIn(a), T); }
      const k1 = seg(p, wp(wa('Kanalni')), wp(wa('Kanalni')) + 0.08);
      if (k1 <= 0) { text('HAR BIR INSON', CX, CY - 60, 90, '#fff', { stroke: INK, lw: 14 }); text('BETAKROR!', CX, CY + 50, 100, '#ffd23f', { stroke: INK, lw: 14, shadow: '#ffd23f' }); return; }
      withT(CX, CY - 40, popIn(k1), -0.02, () => { text('KANALNI YO‘QOTIB', 0, -40, 80, '#fff', { stroke: INK, lw: 14 }); text('QO‘YMANG!', 0, 50, 90, '#ffd23f', { stroke: INK, lw: 14, shadow: '#ffd23f' }); });
    },
  };

  // ---------- Sarlavha kartasi va rekord belgisi ----------
  function drawTitleCard() {
    const sc = EP.scenes[I]; if (sc.chapter < 0 || sc.title == null) return false;
    const ch = sc.chapter, c = EP.chapters[ch], th = THEME[ch];
    const S = subOf(I), end = wEnd((S.starts[sc.title] ?? S.total) - 1) + 0.06;
    if (P > end + 0.06) return false;
    const kin = seg(P, 0, 0.06), kout = seg(P, end, end + 0.06);
    ctx.save(); ctx.globalAlpha = 1 - kout;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
    withT(CX, CY - 80, popIn(kin) * (1 - kout * 0.3), 0, () => {
      label(`${ch + 1}-REKORD`, 0, -230, 54, th[2], INK, 1);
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
