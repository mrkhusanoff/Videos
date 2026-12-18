// 16:9 (1920x1080) hikoya videosi «Xoinga aylangan afsona» (Luish Figu transferi): kod bilan chizilgan sahnalar,
// Wikimedia Commons dagi erkin litsenziyali suratlar (muallif va litsenziya kadrda yoziladi) + personaj + subtitr.
// Deterministik: renderAt(t) faqat t (soniya) ga bog‘liq. Epizod: episodes/figo-xoin.json
// Asos: web/records.js (sana kartasi, surat kartochkalari, futbolka va olomon qo‘shilgan).

(() => {
  const W = 1920, H = 1080;
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const FONT = 'Inter, "DejaVu Sans", sans-serif';
  const CX = 1130, CY = 450;
  const AV = { x: 40, y: 735, w: 300 };
  const CAP = { x: 380, w: 1500, bottom: 1046 };

  let EP = null, TL = null, AVIMG = null; const PHOTOS = {};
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

  // ---------- Fon (sahna mavzusi) ----------
  const THEMES = {
    dark:   ['#3a0a10', '#0a0204', '#ff4d4d'],
    barca:  ['#173a7a', '#0a0f2a', '#ffd23f'],
    madrid: ['#3b3f58', '#0c0e18', '#f5f1e6'],
    gold:   ['#5a4410', '#140e02', '#ffd23f'],
    fire:   ['#6a1a06', '#1a0502', '#ff7a1a'],
    night:  ['#0d2a1e', '#030a07', '#7fe0a0'],
  };
  const ART_THEME = { hook: 'dark', legend: 'barca', promise: 'madrid', contract: 'dark', bet: 'barca', twist: 'madrid', fee: 'gold', unveil: 'madrid', hate: 'fire', return: 'night', pighead: 'night', stop: 'dark', result: 'gold', verdict: 'dark', outro: 'barca' };
  const themeOf = i => THEMES[ART_THEME[EP.scenes[i].art] || 'dark'];
  const ACC = () => themeOf(I)[2];
  const INK = '#0a1222';
  const GARNET = '#a50044', BLUE = '#004d98';

  function drawBackground() {
    const th = themeOf(I);
    const g = ctx.createRadialGradient(CX, CY, 80, CX, CY, 1300);
    g.addColorStop(0, th[0]); g.addColorStop(1, th[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = 0.06;
    for (let k = 0; k < 14; k++) {
      const x = (hash(k) * W + T * (10 + hash(k + 5) * 16)) % (W + 200) - 100;
      const y = hash(k + 9) * H + Math.sin(T * 0.5 + k) * 20;
      circle(x, y, 20 + hash(k + 3) * 70, th[2]);
    }
    ctx.restore();
    const v = ctx.createRadialGradient(W / 2, H / 2, 450, W / 2, H / 2, 1150);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  // ---------- Umumiy elementlar ----------
  function label(s, x, y, size = 36, bg = '#ffd23f', fg = INK, k = 1) {
    if (k <= 0) return;
    withT(x, y, popIn(k), 0, () => {
      ctx.font = `900 ${size}px ${FONT}`; const w = ctx.measureText(s).width + size * 1.2;
      rr(-w / 2, -size * 0.8, w, size * 1.6, size * 0.8); ctx.fillStyle = bg; ctx.fill();
      text(s, 0, 2, size, fg);
    });
  }
  function stamp(s, x, y, k, color = '#ff4d4d', rot = -0.12, size = 54) {
    if (k <= 0) return;
    withT(x, y, lerp(2.2, 1, ease(k)), rot, () => {
      ctx.globalAlpha = Math.min(1, k * 3);
      ctx.font = `900 ${size}px ${FONT}`; const w = ctx.measureText(s).width + size * 1.3;
      rr(-w / 2, -size * 0.95, w, size * 1.9, 14); ctx.lineWidth = size * 0.19; ctx.strokeStyle = color; ctx.stroke();
      text(s, 0, size * 0.07, size, color); ctx.globalAlpha = 1;
    });
  }
  function counter(x, y, val, dec, unit, k, size = 110, color = '#ffd23f') {
    if (k <= 0) return;
    const v = val * ease(clamp(k));
    withT(x, y, 1 + (k >= 1 ? Math.sin(T * 4) * 0.015 : 0), 0, () => {
      text(v.toFixed(dec).replace('.', ',') + (unit ? ' ' + unit : ''), 0, 0, size, color, { stroke: INK, lw: size * 0.16, shadow: k >= 1 ? color : null });
    });
  }
  // Futbolka: kit = 'barca' (ko'k-qizil yo'l-yo'l) | 'white' (oppoq); logotiplarsiz
  function shirt(x, y, s, kit, num, o = {}) {
    withT(x, y, s, o.rot || 0, () => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-70, -120); ctx.quadraticCurveTo(0, -95, 70, -120); ctx.lineTo(150, -70); ctx.lineTo(118, 0); ctx.lineTo(82, -18);
      ctx.lineTo(82, 140); ctx.lineTo(-82, 140); ctx.lineTo(-82, -18); ctx.lineTo(-118, 0); ctx.lineTo(-150, -70); ctx.closePath();
      if (kit === 'barca') {
        ctx.save(); ctx.clip();
        for (let k = -6; k < 6; k++) { ctx.fillStyle = k % 2 ? GARNET : BLUE; ctx.fillRect(k * 32, -130, 32, 280); }
        ctx.restore();
      } else { ctx.fillStyle = '#f7f5ee'; ctx.fill(); }
      ctx.lineWidth = 6; ctx.strokeStyle = kit === 'barca' ? '#0a0f2a' : '#c9c3b0'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-34, -112); ctx.quadraticCurveTo(0, -80, 34, -112); ctx.lineWidth = 10; ctx.strokeStyle = kit === 'barca' ? '#ffd23f' : '#d4af37'; ctx.stroke();
      if (num) text(String(num), 0, 40, 120, kit === 'barca' ? '#ffd23f' : '#1a1a2e', { stroke: kit === 'barca' ? INK : null });
      if (o.name) text(o.name, 0, -55, 34, kit === 'barca' ? '#ffd23f' : '#1a1a2e', { stroke: kit === 'barca' ? INK : null, lw: 6 });
      if (o.captain) { withT(-122, -40, 1, -0.5, () => { rr(-26, -22, 52, 44, 8); ctx.fillStyle = '#ffd23f'; ctx.fill(); text('C', 0, 2, 32, INK); }); }
      ctx.restore();
    });
  }
  // Yuzsiz futbolchi siluet (real shaxs tasviri emas)
  function player(x, floor, h, kit, num, o = {}) {
    const s = h / 100;
    ctx.save(); ctx.translate(x, floor); ctx.scale(o.flip ? -s : s, s);
    const run = o.run ? Math.sin(T * 10) : 0;
    const skin = '#c99a6b', shorts = kit === 'barca' ? BLUE : '#f7f5ee', body = kit === 'barca' ? GARNET : '#f7f5ee';
    line([[-4, -46], [-6 - run * 8, -2]], skin, 7); line([[4, -46], [6 + run * 8, -2]], skin, 7);
    rr(-12, -52, 24, 14, 4); ctx.fillStyle = shorts; ctx.fill();
    line([[-11, -80], [-18 + run * 6, -56]], body, 6); line([[11, -80], [18 - run * 6, -56]], body, 6);
    rr(-12, -84, 24, 36, 9); ctx.fillStyle = body; ctx.fill();
    if (kit === 'barca') { ctx.fillStyle = BLUE; ctx.fillRect(-4, -84, 8, 34); }
    if (num) text(String(num), 0, -66, 14, kit === 'barca' ? '#ffd23f' : '#1a1a2e');
    circle(0, -92, 8.5, '#2a1a10');
    ctx.restore();
  }
  // Surat kartochkasi (Wikimedia Commons, erkin litsenziya) — muallif va litsenziya ostida yoziladi
  function photo(key, x, y, w, o = {}) {
    const ph = EP.photos?.[key], im = PHOTOS[key];
    const k = o.k ?? 1; if (k <= 0) return;
    const cr = o.crop || [0, 0, 1, 1], ih = im ? w * (o.aspect || (im.height * (cr[3] - cr[1])) / (im.width * (cr[2] - cr[0]))) : w * 1.2;
    withT(x, y, popIn(k) * (o.scale || 1), o.rot ?? -0.03, () => {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 40;
      rr(-w / 2 - 16, -ih / 2 - 16, w + 32, ih + 70, 10); ctx.fillStyle = '#f4f0e6'; ctx.fill(); ctx.restore();
      if (im) {
        ctx.save(); rr(-w / 2, -ih / 2, w, ih, 4); ctx.clip();
        if (o.gray) ctx.filter = `grayscale(${o.gray}) contrast(1.1)`;
        // "cover": rasmni markazdan kesib joylash (crop: [x0, y0, x1, y1] ulushlarda)
        const c = o.crop || [0, 0, 1, 1], sw = im.width * (c[2] - c[0]), sh = im.height * (c[3] - c[1]);
        const sc = Math.max(w / sw, ih / sh), dw = sw * sc, dh = sh * sc;
        const zoom = 1 + 0.04 * Math.sin(T * 0.4);
        ctx.drawImage(im, im.width * c[0], im.height * c[1], sw, sh, -dw / 2 * zoom, -dh / 2 * zoom, dw * zoom, dh * zoom);
        ctx.filter = 'none';
        if (o.tint) { ctx.fillStyle = o.tint; ctx.fillRect(-w / 2, -ih / 2, w, ih); }
        ctx.restore();
      } else { rr(-w / 2, -ih / 2, w, ih, 4); ctx.fillStyle = '#333'; ctx.fill(); }
      if (o.crack > 0) crack(-w * 0.1, -ih / 2, ih, o.crack);
      if (o.caption) text(o.caption, 0, ih / 2 + 22, 26, '#1a1a2e', { weight: 900 });
      if (ph?.credit) text(ph.credit, 0, ih / 2 + 46, 15, '#55555f', { weight: 600 });
    });
  }
  function crack(x, y, len, k) {
    const pts = []; let cx = x, cy = y;
    for (let j = 0; j <= 12; j++) { pts.push([cx, cy]); cx += (hash(j + 40) - 0.5) * 70; cy += len / 12; }
    const n = Math.max(2, Math.round(pts.length * clamp(k)));
    line(pts.slice(0, n), '#ff2a2a', 7); line(pts.slice(0, n), 'rgba(255,255,255,0.7)', 2);
  }
  function heart(x, y, s, color, broken = 0) {
    for (const side of [-1, 1]) {
      if (broken <= 0 && side === 1) break;
      withT(x + side * broken * 26, y + broken * 10, s, side * broken * 0.25, () => {
        ctx.save();
        if (broken > 0) { ctx.beginPath(); if (side < 0) { ctx.moveTo(-100, -100); ctx.lineTo(0, -40); ctx.lineTo(-14, 0); ctx.lineTo(8, 30); ctx.lineTo(0, 100); ctx.lineTo(-100, 100); } else { ctx.moveTo(100, -100); ctx.lineTo(0, -40); ctx.lineTo(-14, 0); ctx.lineTo(8, 30); ctx.lineTo(0, 100); ctx.lineTo(100, 100); } ctx.clip(); }
        ctx.beginPath(); ctx.moveTo(0, 60); ctx.bezierCurveTo(-90, 0, -70, -70, 0, -36); ctx.bezierCurveTo(70, -70, 90, 0, 0, 60);
        ctx.fillStyle = color; ctx.fill(); ctx.restore();
      });
    }
  }
  // Tribuna: olomon nuqtalari
  function crowd(y0, rows, color, wave = 1, angry = 0) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < 46; c++) {
      const x = 360 + c * 34 + (r % 2) * 17, j = r * 46 + c;
      const jump = Math.max(0, Math.sin(T * (6 + angry * 6) + j * 0.7)) * (4 + angry * 10) * wave;
      circle(x, y0 + r * 30 - jump, 11, hash(j) < 0.5 ? color : (hash(j + 3) < 0.5 ? GARNET : BLUE));
      if (angry && hash(j + 9) < 0.25) line([[x, y0 + r * 30 - jump], [x + 8, y0 + r * 30 - 24 - jump]], color, 5);
    }
  }
  function banknote(x, y, rot, s = 1) {
    withT(x, y, s, rot, () => { rr(-46, -22, 92, 44, 4); ctx.fillStyle = '#9fd6a0'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#4c8a4e'; ctx.stroke(); circle(0, 0, 13, null, '#4c8a4e', 3); text('€', 0, 1, 18, '#2f5e31'); });
  }
  function dateCard(d, k, kout) {
    if (k <= 0 || kout >= 1) return;
    ctx.save(); ctx.globalAlpha = 1 - kout;
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
    withT(CX, CY - 40, popIn(k), -0.02, () => {
      rr(-260, -210, 520, 420, 30); ctx.fillStyle = '#f4f0e6'; ctx.fill();
      rr(-260, -210, 520, 110, 30); ctx.fillStyle = '#c8102e'; ctx.fill(); ctx.fillRect(-260, -130, 520, 30);
      for (const xx of [-150, 150]) { rr(xx - 12, -240, 24, 70, 12); ctx.fillStyle = '#555'; ctx.fill(); }
      text(d.year, 0, -150, 56, '#fff');
      text(d.day, 0, 10, 170, '#1a1a2e');
      text(d.month, 0, 140, 64, '#c8102e');
    });
    ctx.restore();
  }
  function bars(items, x, y, wmax, k) {   // gorizontal ustunlar: [{name, v, color}]
    items.forEach((it, j) => {
      const yy = y + j * 110, L = wmax * it.v * ease(clamp(k));
      text(it.name, x - 20, yy, 42, '#fff', { align: 'right', stroke: INK, lw: 8 });
      rr(x, yy - 34, wmax, 68, 34); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
      if (L > 10) { rr(x, yy - 34, L, 68, 34); ctx.fillStyle = it.color; ctx.fill(); }
    });
  }
  function trophy(x, y, s, color = '#ffd23f', big = false) {
    withT(x, y, s, 0, () => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(-50, -120); ctx.lineTo(50, -120); ctx.quadraticCurveTo(52, -20, 0, 0); ctx.quadraticCurveTo(-52, -20, -50, -120); ctx.fill();
      if (big) { ctx.lineWidth = 12; ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(-58, -80, 34, Math.PI * 0.4, Math.PI * 1.6); ctx.stroke(); ctx.beginPath(); ctx.arc(58, -80, 34, -Math.PI * 0.6, Math.PI * 0.6); ctx.stroke(); }
      else { ctx.lineWidth = 8; ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(-50, -90, 20, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke(); ctx.beginPath(); ctx.arc(50, -90, 20, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke(); }
      rr(-10, 0, 20, 40, 4); ctx.fill(); rr(-40, 40, 80, 26, 6); ctx.fill();
      ctx.save(); ctx.globalAlpha = 0.35 + 0.2 * Math.sin(T * 3 + x); rr(-30, -110, 14, 80, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
    });
  }
  function flash(k) { if (k > 0 && k < 1) { ctx.fillStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; ctx.fillRect(0, 0, W, H); } }
  function lightning(x, y, k) {
    if (k <= 0 || k >= 1) return;
    const pts = [[x, y]]; for (let j = 1; j < 9; j++) pts.push([x + (hash(j + Math.floor(x)) - 0.5) * 120, y + j * 70]);
    ctx.save(); ctx.globalAlpha = 1 - k; line(pts, '#fff', 10); line(pts, '#9fd0ff', 4); ctx.restore();
  }

  // ---------- Illyustratsiyalar (scene.art) ----------
  const ART = {
    hook(p) {
      const heartK = at('sevardi.', 0.08), brk = at('otdi!', 0.1), cr = at('cho‘chqa', 0.12);
      photo('portrait', CX + 400, CY - 20, 360, { k: seg(p, 0.12, 0.2), gray: 1, crack: cr, rot: 0.04, caption: 'LUISH FIGU', crop: [0.12, 0.04, 0.88, 0.6] });
      const k1 = seg(p, 0, 0.07), shrink = ease(seg(p, 0.14, 0.22));
      withT(lerp(CX, CX - 300, shrink), lerp(CY - 60, CY - 200, shrink), popIn(k1) * lerp(1, 0.62, shrink) * (1 + Math.sin(T * 3) * 0.01), -0.03, () => {
        text('XOINGA AYLANGAN', 0, -70, 110, '#ffffff', { stroke: INK, lw: 18 });
        text('AFSONA', 0, 70, 170, '#ff3b3b', { stroke: INK, lw: 22, shadow: '#ff3b3b' });
      });
      if (heartK > 0) {
        const pulse = brk > 0 ? 1 : 1 + 0.06 * Math.abs(Math.sin(T * 5));
        heart(CX - 300, CY + 140, 1.6 * popIn(heartK) * pulse, brk > 0 ? '#7a1020' : '#ff3b5c', brk);
        label(brk > 0 ? 'NAFRAT' : 'MUHABBAT', CX - 300, CY + 290, 40, brk > 0 ? '#ff3b3b' : '#ffd23f', brk > 0 ? '#fff' : INK, heartK);
      }
    },

    legend(p) {
      // projektor nurlari
      ctx.save(); ctx.globalAlpha = 0.12;
      for (const sx of [500, 1760]) for (let j = 0; j < 3; j++) { const a = Math.sin(T * 0.6 + j + sx) * 0.25; ctx.save(); ctx.translate(sx, 60); ctx.rotate(a + (sx < 1000 ? -0.4 : 0.4)); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-90, 900); ctx.lineTo(90, 900); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore(); }
      ctx.restore();
      crowd(720, 3, '#f1c27d', 1 + (after('olqishlar') ? 1 : 0));
      const k = seg(p, 0, 0.1);
      shirt(CX - 260, CY - 40 + Math.sin(T * 1.5) * 8, 1.5 * popIn(k), 'barca', 7, { name: 'FIGU', captain: after('sardori,') });
      photo('wc2006', CX + 360, CY - 40, 360, { k: at('Kamp', 0.08), rot: 0.04, caption: 'LUISH FIGU (O‘NGDA)', crop: [0.4, 0.18, 1, 0.78] });
      if (after('ramzi')) label('JAMOA RAMZI', CX - 260, CY + 230, 44, '#ffd23f', INK, at('ramzi'));
    },

    promise(p) {
      // minbar va yuzsiz siluet
      const px = CX - 330, py = CY + 220;
      ctx.save(); ctx.globalAlpha = 0.95;
      circle(px, py - 330, 58, '#1c2033'); rr(px - 90, py - 270, 180, 230, 50); ctx.fillStyle = '#1c2033'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(px - 18, py - 270); ctx.lineTo(px, py - 200); ctx.lineTo(px + 18, py - 270); ctx.fillStyle = '#f5f1e6'; ctx.fill();
      rr(px - 150, py - 120, 300, 230, 16); ctx.fillStyle = '#e9e4d6'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#b8b09a'; ctx.stroke();
      line([[px + 40, py - 120], [px + 70, py - 210]], '#333', 8); circle(px + 72, py - 218, 14, '#333');
      ctx.restore();
      label('FLORENTINO PERES', px, py + 150, 38, '#f5f1e6', INK, at('Florentino'));
      text('2000-YIL YOZI', px, 150, 54, '#ffd23f', { stroke: INK, lw: 10 });
      // saylov qutisi
      const bx = CX + 380, by = CY + 190;
      rr(bx - 130, by - 100, 260, 200, 16); ctx.fillStyle = '#e9e4d6'; ctx.fill(); rr(bx - 60, by - 108, 120, 16, 6); ctx.fillStyle = '#333'; ctx.fill();
      text('SAYLOV', bx, by + 10, 40, '#1a1a2e');
      for (let j = 0; j < 4; j++) { const ph = (T * 0.7 + j / 4) % 1; ctx.save(); ctx.globalAlpha = Math.sin(ph * Math.PI); rr(bx - 30 + (j % 2) * 20, by - 300 + ph * 190, 60, 80, 4); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore(); }
      // nutq pufagi
      const q = at('«Saylovda', 0.08);
      if (q > 0) withT(CX + 120, CY - 200, popIn(q), -0.02, () => {
        rr(-430, -110, 860, 220, 40); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-330, 100); ctx.lineTo(-420, 190); ctx.lineTo(-250, 100); ctx.fill();
        text('«FIGU MADRIDDA', 0, -38, 64, INK); text('O‘YNAYDI!»', 0, 42, 70, '#c8102e');
      });
    },

    contract(p) {
      // stol chirog'i
      ctx.save(); const g = ctx.createRadialGradient(CX, CY - 100, 30, CX, CY + 80, 650); g.addColorStop(0, 'rgba(255,220,140,0.35)'); g.addColorStop(1, 'rgba(255,220,140,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
      const k = seg(p, 0, 0.12);
      withT(CX - 80, CY - 10 + (1 - ease(k)) * 300, 1, -0.04, () => {
        rr(-300, -330, 600, 660, 12); ctx.fillStyle = '#f7f2e4'; ctx.fill();
        text('YASHIRIN KELISHUV', 0, -270, 46, '#1a1a2e');
        line([[-240, -225], [240, -225]], '#1a1a2e', 4);
        for (let j = 0; j < 9; j++) line([[-240, -180 + j * 42], [240 - (j % 3) * 60, -180 + j * 42]], 'rgba(0,0,0,0.18)', 10);
        // imzo
        const s = at('imzolaydi.', 0.12);
        if (s > 0) { const pts = []; for (let j = 0; j <= 40 * s; j++) { const u = j / 40; pts.push([-200 + u * 260, 240 + Math.sin(u * 18) * 22 * (1 - u * 0.5) - u * 20]); } if (pts.length > 1) line(pts, '#1b3a8a', 5); }
        line([[-230, 275], [80, 275]], '#555', 3); text('IMZO', -75, 300, 20, '#555');
        if (s > 0 && s < 1) { const u = s, ex = -200 + u * 260, ey = 240 + Math.sin(u * 18) * 22 - u * 20; withT(ex, ey, 1, -0.7, () => { rr(-8, -150, 16, 150, 6); ctx.fillStyle = '#222'; ctx.fill(); }); }
      });
      stamp('MAXFIY', CX - 200, CY - 120, at('yashirin', 0.05), '#c8102e', -0.25, 44);
      const m = at('taxminan', 0.08);
      if (m > 0) { stamp('JARIMA ≈ 30 MLN €', CX + 360, CY + 40, m, '#ff3b3b', 0.1, 50); }
      const sh = at('Sharti', 0.06);
      if (sh > 0 && !after('taxminan')) label('PERES YUTSA + FIGU KELMASA', CX + 420, CY - 160, 34, '#ffd23f', INK, sh);
    },

    bet(p) {
      const k = seg(p, 0, 0.12), spin = (1 - ease(k)) * 6;
      const say = at('«Men', 0.08);
      withT(CX - 120, CY - 40, lerp(0.2, 1, ease(k)), spin - 0.04, () => {
        rr(-420, -300, 840, 560, 6); ctx.fillStyle = '#ece6d6'; ctx.fill();
        text('FUTBOL GAZETASI', 0, -250, 34, '#1a1a2e', { weight: 900 }); line([[-390, -222], [390, -222]], '#1a1a2e', 4);
        text(say > 0 ? 'FIGU: «QOLAMAN!»' : 'PERES YUTMAYDI?', 0, -150, 72, '#1a1a2e');
        rr(-390, -90, 380, 300, 4); ctx.fillStyle = '#bbb'; ctx.fill();
        shirt(-200, 70, 0.95, 'barca', 7, { captain: true });
        for (let j = 0; j < 8; j++) line([[20, -70 + j * 36], [390 - (j % 3) * 50, -70 + j * 36]], 'rgba(0,0,0,0.22)', 12);
      });
      if (after('Muxlislar')) for (let j = 0; j < 7; j++) { const ph = (T * 0.4 + j / 7) % 1; ctx.save(); ctx.globalAlpha = Math.sin(ph * Math.PI); heart(CX + 470 + Math.sin(ph * 6 + j) * 60, CY + 280 - ph * 520, 0.5, '#ff3b5c'); ctx.restore(); }
      if (after('ishonmagan.') && !after('«Men')) label('YUTMAYDI!', CX + 470, CY - 220, 44, '#ffd23f', INK, at('ishonmagan.'));
    },

    twist(p) {
      lightning(CX - 520, 0, at('Ammo', 0.05) * 1.2); lightning(CX + 600, 0, seg(P, wp(wa('Ammo')) + 0.03, wp(wa('Ammo')) + 0.09));
      flash(seg(P, wp(wa('Ammo')), wp(wa('Ammo')) + 0.05) + (P < wp(wa('Ammo')) ? 1 : 0));
      // kalendar
      const fl = at('16-iyul', 0.08);
      withT(CX - 420, CY - 30, popIn(seg(p, 0, 0.06)), -0.04, () => {
        rr(-200, -200, 400, 400, 26); ctx.fillStyle = '#f4f0e6'; ctx.fill(); rr(-200, -200, 400, 90, 26); ctx.fillStyle = '#c8102e'; ctx.fill(); ctx.fillRect(-200, -130, 400, 20);
        text('2000', 0, -150, 48, '#fff'); text(fl > 0.5 ? '16' : String(1 + Math.floor((T * 12) % 15)), 0, 20, 150, '#1a1a2e'); text('IYUL', 0, 140, 56, '#c8102e');
        if (fl > 0 && fl < 0.5) { ctx.save(); ctx.globalAlpha = 1 - fl * 2; withT(0, -110, 1, 0, () => { ctx.scale(1, 1 - fl * 2); rr(-200, 0, 400, 310, 10); ctx.fillStyle = '#e4ddd0'; ctx.fill(); }); ctx.restore(); }
      });
      const v = at('saylovda', 0.25);
      text('SAYLOV NATIJASI', CX + 330, CY - 220, 46, '#fff', { stroke: INK, lw: 8 });
      bars([{ name: 'PERES', v: 0.9, color: '#f5f1e6' }, { name: 'SANS', v: 0.72, color: '#7a7f99' }], CX + 160, CY - 90, 520, v);
      stamp('PERES G‘OLIB!', CX + 360, CY + 230, at('qozondi!', 0.05), '#ffd23f', -0.08, 60);
      if (after('Endi')) label('ORTGA YO‘L YO‘Q', CX - 420, CY + 270, 40, '#ff3b3b', '#fff', at('Endi'));
    },

    fee(p) {
      // pul dastalari
      const k = at('60', 0.45);
      for (let c = 0; c < 6; c++) { const n = Math.floor(14 * clamp(k * 1.2 - c * 0.08)); for (let j = 0; j < n; j++) withT(CX - 520 + c * 90, CY + 300 - j * 22, 1, 0, () => { rr(-40, -10, 80, 20, 3); ctx.fillStyle = j % 2 ? '#8fcf90' : '#7fbf80'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#3d6e3f'; ctx.stroke(); }); }
      counter(CX + 230, CY - 120, 62, 0, 'MLN €', k, 150);
      if (k > 0) text('≈ 10 MLRD PESETA · SHARTNOMADAGI TOVON PULI', CX + 230, CY + 10, 30, '#fff', { stroke: INK, lw: 6, weight: 800 });
      const r = at('jahon', 0.08);
      if (r > 0) { withT(CX + 230, CY + 150, popIn(r), 0, () => { circle(0, 0, 80, '#1b5fa8', '#ffd23f', 8); ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 76, 0, Math.PI * 2); ctx.clip(); for (let j = -3; j <= 3; j++) { ell(j * 30 + (T * 20) % 30, 0, 18, 76, 0, null, 'rgba(255,255,255,0.35)', 3); } line([[-80, 0], [80, 0]], 'rgba(255,255,255,0.35)', 3); ctx.restore(); }); label('O‘SHA DAVR UCHUN', CX + 230, CY + 270, 34, '#ffd23f', INK, r); }
    },

    unveil(p) {
      // kamera chaqnashlari
      if (after('Luish')) for (let j = 0; j < 6; j++) { const ph = (T * 1.7 + hash(j) * 7) % 1; if (ph < 0.12) circle(400 + hash(j + Math.floor(T * 1.7)) * 1450, 150 + hash(j + 7 + Math.floor(T)) * 500, 60 * (1 - ph / 0.12), 'rgba(255,255,255,0.8)'); }
      const f = at('oppoq', 0.1), sx = Math.cos(Math.PI * clamp(f));
      withT(CX - 180, CY - 30, 1, 0, () => { ctx.scale(Math.max(0.02, Math.abs(sx)), 1); shirt(0, 0, 1.6, f < 0.5 ? 'barca' : 'white', f < 0.5 ? 7 : 10, { name: 'FIGU' }); });
      if (f >= 1) label('«REAL MADRID»GA TAQDIM ETILDI', CX - 180, CY + 300, 38, '#f5f1e6', INK, at('taqdim'));
      text('24-IYUL 2000', CX + 420, CY - 220, 64, '#f5f1e6', { stroke: INK, lw: 10 });
      const x = at('xiyonat', 0.06);
      if (x > 0) { ctx.save(); ctx.globalAlpha = 0.35 * x; ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, W, H); ctx.restore(); stamp('XIYONAT KUNI', CX + 470, CY + 40, x, '#ff3b3b', 0.08, 52); }
    },

    hate(p) {
      // olov zarrachalari
      for (let j = 0; j < 70; j++) { const ph = (T * (0.5 + hash(j) * 0.6) + hash(j + 1)) % 1; const x = 420 + hash(j + 2) * 1450 + Math.sin(T * 3 + j) * 20, y = 1000 - ph * 700; ctx.save(); ctx.globalAlpha = (1 - ph) * 0.7; circle(x, y, 14 * (1 - ph) + 3, ph < 0.4 ? '#ffd23f' : '#ff5a1a'); ctx.restore(); }
      const b = at('yoqdi.', 0.1);
      for (let j = 0; j < 3; j++) {
        const x = CX - 450 + j * 300, y = CY + 160;
        shirt(x, y, 0.8, 'barca', 7, { rot: (j - 1) * 0.2 });
        if (b > 0) for (let q = 0; q < 12; q++) { const ph = (T * 1.4 + q / 12) % 1; ctx.save(); ctx.globalAlpha = b * (1 - ph); ell(x + Math.sin(q * 3 + T * 5) * 50, y + 60 - ph * 260, 30 * (1 - ph) + 6, 50 * (1 - ph) + 8, 0, q % 2 ? '#ff7a1a' : '#ffd23f'); ctx.restore(); }
      }
      const signs = [['XOIN', '#ff3b3b', -0.08], ['IUDA', '#ffd23f', 0.06], ['PULPARAST', '#ffffff', -0.04]];
      signs.forEach(([s, c, r], j) => { const k = seg(P, wp(wa('Ko‘chalarda')) + j * 0.05, wp(wa('Ko‘chalarda')) + j * 0.05 + 0.06); if (k <= 0) return;
        const x = CX - 420 + j * 420, y = CY - 200 + Math.sin(T * 4 + j) * 10;
        line([[x, y + 60], [x, y + 260]], '#6b4a2a', 14);
        withT(x, y, popIn(k), r + Math.sin(T * 3 + j) * 0.04, () => { ctx.font = `900 64px ${FONT}`; const w = ctx.measureText(s).width + 70; rr(-w / 2, -60, w, 120, 8); ctx.fillStyle = '#f4f0e6'; ctx.fill(); text(s, 0, 4, 64, c === '#ffffff' ? '#1a1a2e' : c === '#ffd23f' ? '#b8860b' : c, {}); }); });
    },

    return(p) {
      // stadion kosasi
      ell(CX, CY + 60, 760, 330, 0, '#1a2a22'); crowdRing(CX, CY + 60, 760, 330, after('hushtak') ? 1 : 0.3);
      ell(CX, CY + 80, 520, 200, 0, '#2f7a43', '#d8f0d8', 4); line([[CX, CY - 120], [CX, CY + 280]], 'rgba(255,255,255,0.6)', 4); ell(CX, CY + 80, 70, 30, 0, null, 'rgba(255,255,255,0.6)', 4);
      player(CX + Math.sin(T * 0.8) * 40, CY + 110, 90, 'white', 10, { run: true });
      if (after('Figu')) label('«KAMP NOU»', CX - 420, 175, 40, '#7fe0a0', INK, at('«Kamp', 0.06));
      // shovqin o'lchagich
      const dk = clamp(at('Yuz', 0.25) * 0.75 + at('Shovqin', 0.12) * 0.25);
      const mx = 1760, my = CY + 230;
      rr(mx - 40, my - 520, 80, 540, 40); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill();
      const lvl = dk * (0.94 + 0.06 * Math.sin(T * 20));
      for (let j = 0; j < 16; j++) { if (j / 16 > lvl) break; rr(mx - 28, my - 30 - j * 31, 56, 24, 6); ctx.fillStyle = j < 8 ? '#5be37d' : j < 12 ? '#ffd23f' : '#ff3b3b'; ctx.fill(); }
      text('SHOVQIN', mx, my + 50, 26, '#fff', { stroke: INK, lw: 5 });
      // hushtaklar va soxta banknotlar
      if (after('hushtak')) for (let j = 0; j < 16; j++) { const ph = (T * 0.5 + hash(j + 20)) % 1; banknote(420 + hash(j + 30) * 1250, -40 + ph * 1100, T * 2 + j, 0.9); }
      if (after('«Xoin!»,')) { text('«XOIN!»', CX - 420, CY - 260 + Math.sin(T * 7) * 6, 70, '#ff3b3b', { stroke: INK, lw: 12 }); text('«IUDA!»', CX + 380, CY - 280 + Math.sin(T * 7 + 1) * 6, 70, '#ffd23f', { stroke: INK, lw: 12 }); }
      const c = at('burchak', 0.06);
      if (c > 0) { withT(CX + 470, CY + 250, popIn(c), 0, () => { line([[0, 60], [0, -90]], '#fff', 8); ctx.beginPath(); ctx.moveTo(0, -90); ctx.lineTo(70, -65); ctx.lineTo(0, -40); ctx.fillStyle = '#ffd23f'; ctx.fill(); line([[-60, -100], [60, 40]], '#ff3b3b', 14); line([[60, -100], [-60, 40]], '#ff3b3b', 14); }); }
    },

    pighead(p) {
      // maydon burchagi (perspektiva)
      ctx.fillStyle = '#2f7a43'; ctx.beginPath(); ctx.moveTo(380, 1080); ctx.lineTo(380, 520); ctx.lineTo(1900, 420); ctx.lineTo(1900, 1080); ctx.fill();
      for (let j = 0; j < 6; j++) { ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.beginPath(); ctx.moveTo(380 + j * 260, 1080); ctx.lineTo(380 + j * 260, 520 - j * 17); ctx.lineTo(510 + j * 260, 512 - j * 17); ctx.lineTo(510 + j * 260, 1080); ctx.fill(); }
      line([[380, 600], [1900, 500]], '#e8f5e8', 6); line([[1500, 526], [1500, 1080]], '#e8f5e8', 6);
      crowdBand(380, 210, 1520, 280, after('Tribunadan') ? 1 : 0.4);
      const fx = 1500, fy = 560;
      line([[fx, fy], [fx, fy - 140]], '#fff', 7); ctx.beginPath(); ctx.moveTo(fx, fy - 140); ctx.lineTo(fx + 60 + Math.sin(T * 6) * 8, fy - 118); ctx.lineTo(fx, fy - 96); ctx.fillStyle = '#ffd23f'; ctx.fill();
      const walk = at('yaqinlashadi…', 0.12) + at('Figu', 0.1) * 0.0;
      const px = lerp(900, 1380, ease(clamp(seg(P, wp(wa('Figu')), wp(wa('yaqinlashadi…')) + 0.04))));
      player(px, 760, 220, 'white', 10, { run: P < wp(wa('yaqinlashadi…')) + 0.04 && after('Figu'), flip: false });
      // uchayotgan buyumlar
      const t0 = wp(wa('Tribunadan')), pig = wp(wa('qovurilgan'));
      if (P >= t0) for (let j = 0; j < 26; j++) {
        const st = t0 + hash(j + 60) * Math.max(0.02, pig - t0), ph = (P - st) / 0.08; if (ph < 0 || ph > 1.4) continue;
        const u = Math.min(1, ph), x = lerp(600 + hash(j + 1) * 1200, px + (hash(j + 2) - 0.5) * 260, u), y = lerp(250, 720 + hash(j + 3) * 60, u) - Math.sin(u * Math.PI) * 120;
        const tp = j % 3;
        withT(x, y, 1, T * 8 + j, () => {
          if (tp === 0) { rr(-10, -26, 20, 52, 4); ctx.fillStyle = 'rgba(160,220,190,0.9)'; ctx.fill(); rr(-5, -36, 10, 12, 3); ctx.fill(); }
          else if (tp === 1) { circle(0, 0, 11, '#d4af37', '#8a6d1a', 3); }
          else { rr(-9, -18, 18, 36, 4); ctx.fillStyle = ['#ff3b3b', '#3d7bd9', '#ffd23f'][j % 3]; ctx.fill(); }
        });
      }
      if (P >= t0) { label('CHAQMOQLAR · SHISHALAR · TANGALAR', CX - 120, 160, 34, '#ffd23f', INK, at('Tribunadan', 0.05)); }
      // cho'chqa boshi (sekin harakat)
      const pk = seg(P, pig, Math.min(1, pig + 0.09));
      if (pk > 0) {
        ctx.save(); const vg = ctx.createRadialGradient(CX, CY, 300, CX, CY, 1100); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, `rgba(60,0,0,${0.6 * pk})`); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H); ctx.restore();
        const u = ease(pk), x = lerp(1100, fx - 30, u), y = lerp(200, 760, u) - Math.sin(u * Math.PI) * 160;
        withT(x, y, 1.1, lerp(-2.5, 0.15, u), () => pigHead());
        if (pk >= 1) text('SLOW MOTION', 1700, 100, 28, 'rgba(255,255,255,0.7)', { weight: 800 });
      }
      text('23-NOYABR 2002', 640, 120, 46, '#fff', { stroke: INK, lw: 8 });
    },

    stop(p) {
      // hakam siluet
      const hx = CX - 380, fl = CY + 330;
      ctx.save(); const sg = ctx.createRadialGradient(hx, fl - 200, 20, hx, fl - 200, 360); sg.addColorStop(0, 'rgba(255,240,200,0.35)'); sg.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = sg; ctx.fillRect(hx - 400, fl - 600, 800, 700); ctx.restore();
      ell(hx, fl, 120, 20, 0, 'rgba(0,0,0,0.4)');
      ctx.save(); ctx.translate(hx, fl); ctx.scale(4.2, 4.2);
      line([[-5, -48], [-6, -2]], '#111', 8); line([[5, -48], [6, -2]], '#111', 8);
      rr(-12, -84, 24, 40, 10); ctx.fillStyle = '#111'; ctx.fill(); circle(0, -92, 8.5, '#2a1a10');
      line([[11, -80], [8, -98]], '#111', 6.5); line([[-11, -80], [-26, -96 + Math.sin(T * 4) * 3]], '#111', 6.5);
      ctx.restore();
      withT(hx + 20, fl - 410, 1, 0, () => { rr(-14, -8, 34, 16, 6); ctx.fillStyle = '#c0c0c0'; ctx.fill(); });
      if (at('Hakam') > 0 && at('Hakam') < 1) for (let j = 0; j < 3; j++) circle(hx + 60, fl - 410, 30 + j * 30 + at('Hakam') * 80, null, `rgba(255,255,255,${0.6 - j * 0.18})`, 5);
      // sekundomer
      const k = at('15', 0.3), mins = 16 * ease(k);
      const sx = CX + 300, sy = CY - 20;
      circle(sx, sy, 250, '#f4f0e6', '#333', 14); rr(sx - 30, sy - 300, 60, 50, 10); ctx.fillStyle = '#333'; ctx.fill();
      for (let j = 0; j < 60; j++) { const a = j / 60 * Math.PI * 2; line([[sx + Math.sin(a) * (j % 5 ? 222 : 205), sy - Math.cos(a) * (j % 5 ? 222 : 205)], [sx + Math.sin(a) * 236, sy - Math.cos(a) * 236]], '#333', j % 5 ? 3 : 6); }
      ctx.save(); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, 200, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * mins / 60); ctx.closePath(); ctx.fillStyle = 'rgba(200,16,46,0.35)'; ctx.fill(); ctx.restore();
      const a = Math.PI * 2 * mins / 60; line([[sx, sy], [sx + Math.sin(a) * 190, sy - Math.cos(a) * 190]], '#c8102e', 10); circle(sx, sy, 16, '#333');
      text(`${Math.floor(mins)}+ DAQ`, sx, sy + 110, 54, '#1a1a2e');
      stamp('O‘YIN TO‘XTATILDI', CX + 300, CY + 330, at('majbur', 0.06), '#ff3b3b', -0.05, 50);
    },

    result(p) {
      const s = at('5', 0.08);
      if (s > 0) withT(CX - 520, CY - 200, popIn(s), 0, () => { text('5', 0, -10, 160, '#ffd23f', { stroke: INK, lw: 20, shadow: '#ffd23f' }); text('MAVSUM', 0, 90, 44, '#fff', { stroke: INK, lw: 8 }); });
      // javon
      rr(CX - 700, CY + 200, 900, 26, 8); ctx.fillStyle = '#6b4a2a'; ctx.fill();
      const l = at('La', 0.08), c = at('Chempionlar', 0.08);
      if (l > 0) { trophy(CX - 560, CY + 134, 1.1 * popIn(l), '#e8e8f0'); trophy(CX - 400, CY + 134, 1.1 * popIn(seg(l, 0.3, 1)), '#e8e8f0'); label('2× LA LIGA', CX - 480, CY + 290, 34, '#e8e8f0', INK, l); }
      if (c > 0) { trophy(CX - 110, CY + 130, 1.45 * popIn(c), '#d8d8e4', true); label('1× CHEMPIONLAR LIGASI', CX - 110, CY + 360, 32, '#7fd8ff', INK, c); }
      const b = at('«Oltin', 0.08);
      if (b > 0) {
        ctx.save(); ctx.globalAlpha = 0.25 + 0.15 * Math.sin(T * 3); circle(CX + 430, CY - 40, 330, '#ffd23f'); ctx.restore();
        photo('ballon', CX + 430, CY - 60, 330, { k: b, rot: 0.04, caption: '«OLTIN TO‘P» · 2000', crop: [0.08, 0.2, 0.92, 0.95] });
      }
    },

    verdict(p) {
      const a = at('Afsona', 0.1), x = at('ketgan.', 0.06);
      // chap: afsona (ko'k-qizil), o'ng: xoin (qizil-qora)
      ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = BLUE; ctx.fillRect(360, 0, (W - 360) / 2, H);
      for (let k = 0; k < 6; k++) { ctx.fillStyle = GARNET; ctx.fillRect(360 + k * 130, 0, 65, H); }
      ctx.fillStyle = '#3a0000'; ctx.fillRect(360 + (W - 360) / 2, 0, (W - 360) / 2, H); ctx.restore();
      photo('portrait', CX, CY - 70, 330, { k: seg(p, 0, 0.08), gray: 1, crack: at('xoin.', 0.1), rot: 0, crop: [0.12, 0.04, 0.88, 0.6] });
      const lx = 360 + (W - 360) / 4, rx = 360 + (W - 360) * 3 / 4;
      if (a > 0) { ctx.save(); ctx.globalAlpha = Math.max(0.25, 1 - x); text('AFSONA', lx, CY - 40, 100, '#ffd23f', { stroke: INK, lw: 14 }); text('BO‘LIB KELGAN', lx, CY + 60, 44, '#fff', { stroke: INK, lw: 8 }); ctx.restore(); }
      const xk = at('xoin.', 0.06);
      if (xk > 0) stamp('XOIN', rx, CY - 40, Math.max(xk, x), '#ff3b3b', 0.1, 100);
      if (x > 0) text('BO‘LIB KETGAN', rx, CY + 100, 44, '#fff', { stroke: INK, lw: 8 });
    },

    outro(p) {
      const q = seg(p, 0, 0.08);
      withT(CX, 200, popIn(q), -0.02, () => text('SIZNINGCHA-CHI?', 0, 0, 100, '#fff', { stroke: INK, lw: 16 }));
      const k1 = at('xoinmi', 0.06), k2 = at('professionalmi?', 0.06);
      const vote = 0.5 + 0.12 * Math.sin(T * 1.3);
      if (k1 > 0) withT(CX - 340, CY + 60, popIn(k1), 0, () => { rr(-220, -110, 440, 220, 30); ctx.fillStyle = '#c8102e'; ctx.fill(); text('XOIN', 0, -20, 80, '#fff'); rr(-180, 50, 360 * vote, 24, 12); ctx.fillStyle = '#fff'; ctx.fill(); });
      if (k2 > 0) withT(CX + 340, CY + 60, popIn(k2), 0, () => { rr(-220, -110, 440, 220, 30); ctx.fillStyle = BLUE; ctx.fill(); text('PROFESSIONAL', 0, -20, 56, '#fff'); rr(-180, 50, 360 * (1 - vote), 24, 12); ctx.fillStyle = '#fff'; ctx.fill(); });
      if (k1 > 0 && k2 > 0) text('YOKI', CX, CY + 60, 50, '#ffd23f', { stroke: INK, lw: 8 });
      if (after('Fikringizni')) label('IZOHLARDA YOZING 💬', CX, CY - 110, 40, '#ffd23f', INK, at('Fikringizni'));
    },
  };
  function crowdRing(cx, cy, rx, ry, angry) {
    for (let r = 0; r < 4; r++) for (let j = 0; j < 90; j++) {
      const a = j / 90 * Math.PI * 2, rr2 = 1 - r * 0.07, x = cx + Math.cos(a) * rx * rr2, y = cy + Math.sin(a) * ry * rr2;
      const jump = Math.max(0, Math.sin(T * 10 + j * 1.3 + r)) * 10 * angry;
      circle(x, y - jump, 9, hash(j * 4 + r) < 0.5 ? GARNET : hash(j + r * 7) < 0.5 ? BLUE : '#f1c27d');
    }
  }
  function crowdBand(x, y, w, h, angry) {
    ctx.fillStyle = '#121a16'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y - 60); ctx.lineTo(x + w, y + h - 100); ctx.lineTo(x, y + h); ctx.fill();
    for (let r = 0; r < 7; r++) for (let c = 0; c < 44; c++) {
      const u = c / 43, xx = x + u * w, yy = y + 20 + r * 36 - u * 60 + (r * 0) ;
      const j = r * 44 + c, jump = Math.max(0, Math.sin(T * 11 + j * 0.9)) * 9 * angry;
      circle(xx + (r % 2) * 14, yy - jump, 10, hash(j) < 0.5 ? GARNET : hash(j + 3) < 0.5 ? BLUE : '#f1c27d');
      if (angry > 0.5 && hash(j + 9) < 0.2) line([[xx, yy - jump], [xx + 6, yy - 22 - jump]], '#f1c27d', 5);
    }
  }
  function pigHead() {
    // stilizatsiya qilingan multfilm cho'chqa boshi (silueti)
    ell(0, 0, 90, 74, 0, '#d98a6a', '#8a4a2e', 5);
    ctx.beginPath(); ctx.moveTo(-70, -40); ctx.lineTo(-92, -110); ctx.lineTo(-30, -66); ctx.closePath(); ctx.fillStyle = '#c47658'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(70, -40); ctx.lineTo(92, -110); ctx.lineTo(30, -66); ctx.closePath(); ctx.fill();
    ell(0, 26, 44, 32, 0, '#e8a080', '#8a4a2e', 4); ell(-14, 26, 8, 12, 0, '#5a2a1a'); ell(14, 26, 8, 12, 0, '#5a2a1a');
    line([[-46, -18], [-24, -14]], '#3a1a0a', 6); line([[46, -18], [24, -14]], '#3a1a0a', 6);
  }

  // ---------- Sana kartasi va yuqori belgi ----------
  function drawDateCard() {
    const d = EP.scenes[I].date; if (!d) return false;
    const end = wEnd(d.word) + 0.03;
    if (P > end + 0.06) return false;
    dateCard(d, seg(P, 0, 0.05), seg(P, end, end + 0.06));
    return true;
  }
  function drawChip() {
    const sc = EP.scenes[I]; if (sc.art === 'hook' && P < 0.3) return;
    ctx.save();
    ctx.font = `900 30px ${FONT}`;
    const lb = 'XOINGA AYLANGAN AFSONA', tw = ctx.measureText(lb).width;
    rr(30, 28, 90 + tw + 30, 66, 33); ctx.fillStyle = 'rgba(6,10,20,0.78)'; ctx.fill();
    circle(63, 61, 24, '#c8102e'); text('!', 63, 63, 32, '#fff');
    text(lb, 100, 63, 30, '#fff', { align: 'left' });
    if (sc.chip) { ctx.font = `900 26px ${FONT}`; const w2 = ctx.measureText(sc.chip).width + 40; rr(30, 104, w2, 46, 23); ctx.fillStyle = ACC(); ctx.fill(); text(sc.chip, 30 + w2 / 2, 128, 26, INK); }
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
    const kin = ease(clamp(P * secs() / 0.45));
    // sana kartasi tugaguncha sahna rasmi kutib turadi
    const dEnd = sc.date ? wEnd(sc.date.word) + 0.03 : -1;
    ctx.save(); ctx.globalAlpha = kin; ctx.translate((1 - kin) * 60, 0);
    const art = ART[sc.art];
    if (art && P > dEnd) { ctx.globalAlpha = kin * (dEnd < 0 ? 1 : ease(seg(P, dEnd, dEnd + 0.06))); art(P); }
    ctx.restore();
    drawDateCard();
    drawChip();
    drawPops();
    drawBadge();
    if (P * secs() < 0.22 && I > 0) { ctx.fillStyle = `rgba(255,255,255,${0.35 * (1 - P * secs() / 0.22)})`; ctx.fillRect(0, 0, W, H); }
    drawCaption();
    drawAvatar();
    const left = TL.duration - T; if (left < 0.6) { ctx.fillStyle = `rgba(0,0,0,${1 - left / 0.6})`; ctx.fillRect(0, 0, W, H); }
    if (T < 0.5) { ctx.fillStyle = `rgba(0,0,0,${1 - T / 0.5})`; ctx.fillRect(0, 0, W, H); }
  }

  function loadImg(src) { return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

  async function init({ episode, timeline, assetBase = '../' }) {
    EP = episode; TL = timeline;
    AVIMG = await loadImg(assetBase + (EP.avatar?.image || 'assets/avatar/toj/toj.png'));
    for (const [k, v] of Object.entries(EP.photos || {})) PHOTOS[k] = await loadImg(assetBase + v.src);
    if (document.fonts) await document.fonts.ready;
    renderAt(0);
    return { duration: TL.duration, avatarPngs: AVIMG ? [EP.avatar.image] : [] };
  }

  window.SHORTS = { init, renderAt, canvas };
})();
