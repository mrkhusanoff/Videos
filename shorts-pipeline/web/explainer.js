// 16:9 (1920x1080) "hikoya" sahnasi: har bir sahna uchun kod bilan chizilgan illyustratsiya + personaj + subtitr.
// Deterministik: renderAt(t) faqat t (soniya) ga bog'liq (Math.random ishlatilmaydi).
// Epizod: episodes/qiziqarli-kasblar.json  (scene.art — qaysi illyustratsiya chiziladi)

(() => {
  const W = 1920, H = 1080;
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const FONT = 'Inter, "DejaVu Sans", sans-serif';
  const CX = 1130, CY = 450;                  // illyustratsiya markazi
  const AV = { x: 40, y: 735, w: 300 };       // personaj (pastki chap burchak)
  const CAP = { x: 380, w: 1500, bottom: 1046 };

  let EP = null, TL = null, AVIMG = null;
  let I = 0, P = 0, T = 0;                    // joriy sahna, ulush, vaqt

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
  // k-so'z aytilgan payt (sahna ulushi)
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
  // so'zdan beri o'tgan soniya
  const since = k => (P - wp(k)) * (TL.scenes[I].end - TL.scenes[I].start);
  const secs = () => TL.scenes[I].end - TL.scenes[I].start;

  // ---------- Fon ----------
  const THEME = [
    ['#0f3d2e', '#071a14', '#5be37d'],   // ilon
    ['#4a3a10', '#1c1406', '#ffd23f'],   // tuxum
    ['#4a1838', '#1a0814', '#ff8fc7'],   // miya
    ['#0d4d6b', '#06202e', '#7fd8ff'],   // kokos
    ['#1b1f4a', '#080a1e', '#b8a6ff'],   // qurt
    ['#2a1e5c', '#0d0a22', '#9fb4ff'],   // uyqu
  ];
  const INTRO_THEME = ['#7a0d16', '#1a0306', '#ffd23f'];
  const themeOf = i => { const c = EP.scenes[i].chapter; return c >= 0 ? THEME[c] : INTRO_THEME; };

  function drawBackground() {
    const th = themeOf(I);
    const g = ctx.createRadialGradient(CX, CY, 80, CX, CY, 1300);
    g.addColorStop(0, th[0]); g.addColorStop(1, th[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // suzib yuruvchi yumshoq doiralar
    ctx.save(); ctx.globalAlpha = 0.07;
    for (let k = 0; k < 14; k++) {
      const x = (hash(k) * W + T * (12 + hash(k + 5) * 20)) % (W + 200) - 100;
      const y = hash(k + 9) * H + Math.sin(T * 0.5 + k) * 20;
      circle(x, y, 20 + hash(k + 3) * 70, th[2]);
    }
    ctx.restore();
    // vinyetka
    const v = ctx.createRadialGradient(W / 2, H / 2, 500, W / 2, H / 2, 1150);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  // ---------- Odamcha (multfilm) ----------
  // o: {skin, shirt, pants, hat: 'miner'|'cap'|'hard'|'chef'|null, apron, gloves, glasses, mood: 'happy'|'angry'|'sleep'|'scared', arms: [[ang, ang2], [ang, ang2]], lamp}
  function person(x, y, s, o = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const skin = o.skin || '#f1c27d', shirt = o.shirt || '#3d7bd9', pants = o.pants || '#2b3550', ink = '#14161f';
    ctx.lineCap = 'round';
    // oyoqlar
    if (!o.sit) {
      line([[-18, 60], [-22, 140]], pants, 26); line([[18, 60], [22, 140]], pants, 26);
      ell(-28, 146, 22, 10, 0, ink); ell(28, 146, 22, 10, 0, ink);
    }
    // qo'llar
    const arm = (side, a1, a2, k) => {
      const sx = side * 40, sy = -40;
      const ex = sx + Math.cos(a1) * 50, ey = sy + Math.sin(a1) * 50;
      const hx = ex + Math.cos(a2) * 46, hy = ey + Math.sin(a2) * 46;
      line([[sx, sy], [ex, ey], [hx, hy]], shirt, 22);
      circle(hx, hy, 13, o.gloves || skin);
      if (o.lamp && side === -1 && k === 0) { circle(ex, ey, 9, '#ffe27a', ink, 3); }
      return [hx, hy];
    };
    const A = o.arms || [[Math.PI * 0.6, Math.PI * 0.55], [Math.PI * 0.4, Math.PI * 0.45]];
    const hands = [arm(-1, A[0][0], A[0][1], 0), arm(1, A[1][0], A[1][1], 1)];
    // tana
    rr(-44, -62, 88, 130, 34); ctx.fillStyle = shirt; ctx.fill();
    if (o.apron) { rr(-34, -30, 68, 96, 16); ctx.fillStyle = o.apron; ctx.fill(); }
    // bosh
    circle(0, -105, 44, skin);
    const m = o.mood || 'happy';
    ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 5;
    if (m === 'sleep') { line([[-22, -108], [-8, -106]], ink, 5); line([[8, -106], [22, -108]], ink, 5); }
    else if (o.glasses) { rr(-32, -120, 28, 18, 6); ctx.fill(); rr(4, -120, 28, 18, 6); ctx.fill(); line([[-4, -112], [4, -112]], ink, 4); }
    else { circle(-15, -110, m === 'scared' ? 7 : 5, ink); circle(15, -110, m === 'scared' ? 7 : 5, ink); }
    if (m === 'angry') { line([[-26, -128], [-6, -120]], ink, 6); line([[26, -128], [6, -120]], ink, 6); ell(0, -82, 12, 6, 0, '#6b1b1b'); }
    else if (m === 'scared') ell(0, -82, 9, 12, 0, '#6b1b1b');
    else if (m === 'sleep') ell(0, -84, 6, 4, 0, '#6b1b1b');
    else { ctx.beginPath(); ctx.arc(0, -92, 14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
    // bosh kiyim
    if (o.hat === 'miner' || o.hat === 'hard') {
      ctx.beginPath(); ctx.arc(0, -118, 48, Math.PI, 0); ctx.closePath(); ctx.fillStyle = o.hatColor || '#f2c230'; ctx.fill();
      rr(-56, -122, 112, 12, 6); ctx.fill();
      if (o.hat === 'miner') { rr(-14, -160, 28, 22, 6); ctx.fillStyle = '#ddd'; ctx.fill(); circle(0, -149, 8, '#fff7b0'); }
    } else if (o.hat === 'cap') {
      ctx.beginPath(); ctx.arc(0, -118, 46, Math.PI, 0); ctx.closePath(); ctx.fillStyle = o.hatColor || '#e63946'; ctx.fill();
      rr(0, -124, 64, 12, 6); ctx.fill();
    } else if (o.hat === 'chef') {
      rr(-34, -178, 68, 50, 10); ctx.fillStyle = '#fff'; ctx.fill(); circle(-22, -176, 20, '#fff'); circle(0, -186, 24, '#fff'); circle(22, -176, 20, '#fff');
    } else if (o.hat === 'boss') {
      ctx.beginPath(); ctx.arc(0, -112, 46, Math.PI * 1.05, Math.PI * 1.95); ctx.lineWidth = 12; ctx.strokeStyle = '#3a2a1a'; ctx.stroke();
    } else if (o.hair) {
      ctx.beginPath(); ctx.arc(0, -112, 46, Math.PI * 0.95, Math.PI * 2.05); ctx.lineWidth = 14; ctx.strokeStyle = o.hair; ctx.stroke();
    }
    if (o.tie) { ctx.beginPath(); ctx.moveTo(0, -60); ctx.lineTo(-9, -40); ctx.lineTo(0, 10); ctx.lineTo(9, -40); ctx.closePath(); ctx.fillStyle = o.tie; ctx.fill(); }
    ctx.restore();
    return hands.map(([hx, hy]) => [x + hx * s, y + hy * s]);
  }

  // ---------- Narsalar ----------
  function snake(x, y, s, t, o = {}) {
    // kobra: S shaklidagi tana + kapyushon + bosh
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const sway = Math.sin(t * 2.2) * 14, body = o.color || '#3fae5a', dark = '#1f6b35', belly = '#d9e98a';
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-160, 150);
    ctx.bezierCurveTo(-60, 190, 120, 170, 90, 110);
    ctx.bezierCurveTo(60, 50, -60, 80, -40, 0);
    ctx.bezierCurveTo(-25, -60, sway, -80, sway, -120);
    ctx.lineWidth = 54; ctx.strokeStyle = dark; ctx.stroke();
    ctx.lineWidth = 42; ctx.strokeStyle = body; ctx.stroke();
    ctx.lineWidth = 12; ctx.strokeStyle = belly; ctx.setLineDash([14, 16]); ctx.stroke(); ctx.setLineDash([]);
    // kapyushon
    ctx.translate(sway, -150); ctx.rotate(Math.sin(t * 2.2) * 0.05);
    ell(0, 10, 78, 92, 0, dark); ell(0, 10, 68, 82, 0, body);
    ell(0, 20, 30, 56, 0, belly);
    // bosh
    ell(0, -54, 44, 36, 0, body, dark, 5);
    const eyeR = o.shock ? 14 : 10;
    for (const sx of [-1, 1]) { circle(sx * 20, -62, eyeR, '#fff7a8'); ell(sx * 20, -62, 3, eyeR * 0.8, 0, '#111'); }
    // til
    const tongue = (Math.sin(t * 6) > 0.3) ? 1 : 0;
    if (tongue && !o.bite) line([[0, -22], [0, 8], [-8, 18]], '#e63946', 4), line([[0, 8], [8, 18]], '#e63946', 4);
    if (o.bite) { // ochiq og'iz va tishlar
      ell(0, -30, 26, 18 * o.bite, 0, '#5a1020');
      line([[-12, -40], [-10, -24 + 6 * o.bite]], '#fff', 5); line([[12, -40], [10, -24 + 6 * o.bite]], '#fff', 5);
    }
    ctx.restore();
  }

  function snakeHeadSide(x, y, s, t, o = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const body = '#3fae5a', dark = '#1f6b35';
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(320, 160); ctx.bezierCurveTo(260, 40, 180, 0, 60, 0);
    ctx.lineWidth = 92; ctx.strokeStyle = dark; ctx.stroke(); ctx.lineWidth = 78; ctx.strokeStyle = body; ctx.stroke();
    // bosh (yon tomondan)
    ctx.beginPath(); ctx.moveTo(90, -50); ctx.quadraticCurveTo(-120, -70, -170, 0);
    const jaw = (o.open || 0) * 40;
    ctx.quadraticCurveTo(-120, 30 + jaw, 90, 50); ctx.closePath();
    ctx.fillStyle = body; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = dark; ctx.stroke();
    if (jaw > 2) { ctx.beginPath(); ctx.moveTo(-160, 4); ctx.quadraticCurveTo(-80, 10 + jaw * 0.6, 20, 18); ctx.lineWidth = 5; ctx.stroke(); line([[-120, 6], [-116, 30]], '#fff', 6); }
    // ko'z
    const er = o.shock ? 22 : 15;
    circle(-60, -26, er, '#fff7a8', dark, 4); ell(-60, -26, 5, er * 0.8, 0, '#111');
    // yonoq (zahar bezi)
    ell(-10, 14, 34, 22, 0, o.cheek || '#56c46e');
    ctx.restore();
  }

  function jar(x, y, w, h, fill, level, o = {}) {
    ctx.save(); ctx.translate(x, y);
    rr(-w / 2, -h, w, h, 24); ctx.fillStyle = 'rgba(200,235,255,0.18)'; ctx.fill();
    if (level > 0) { ctx.save(); rr(-w / 2, -h, w, h, 24); ctx.clip(); ctx.fillStyle = fill; ctx.fillRect(-w / 2, -h * level, w, h * level); ell(0, -h * level, w / 2, 8, 0, 'rgba(255,255,255,0.35)'); ctx.restore(); }
    rr(-w / 2, -h, w, h, 24); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(230,245,255,0.85)'; ctx.stroke();
    line([[-w / 2 + 20, -h + 30], [-w / 2 + 20, -40]], 'rgba(255,255,255,0.5)', 8);
    if (o.membrane) { rr(-w / 2 - 12, -h - 14, w + 24, 22, 10); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill(); }
    if (o.label) { rr(-w / 2 + 14, -h * 0.55, w - 28, 50, 10); ctx.fillStyle = '#fff'; ctx.fill(); text(o.label, 0, -h * 0.55 + 26, 26, '#1b5e33'); }
    ctx.restore();
  }

  function drop(x, y, r, color) {
    ctx.beginPath(); ctx.moveTo(x, y - r * 1.8); ctx.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x, y + r); ctx.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 1.8);
    ctx.fillStyle = color; ctx.fill();
  }

  function warnSign(x, y, s, k = 1) {
    withT(x, y, s * popIn(k), Math.sin(T * 3) * 0.05, () => {
      ctx.beginPath(); ctx.moveTo(0, -90); ctx.lineTo(95, 75); ctx.lineTo(-95, 75); ctx.closePath();
      ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = '#1a1a1a'; ctx.lineJoin = 'round'; ctx.stroke();
      text('!', 0, 18, 110, '#1a1a1a');
    });
  }
  function checkMark(x, y, s, k = 1, ok = true) {
    withT(x, y, s * popIn(k), 0, () => {
      circle(0, 0, 60, ok ? '#2fbf5b' : '#e63946', '#fff', 8);
      if (ok) line([[-28, 2], [-6, 24], [30, -22]], '#fff', 14);
      else { line([[-24, -24], [24, 24]], '#fff', 14); line([[24, -24], [-24, 24]], '#fff', 14); }
    });
  }
  function coinStack(x, y, n, s = 1) {
    for (let k = 0; k < n; k++) { ell(x, y - k * 14 * s, 46 * s, 16 * s, 0, '#e8b923', '#a87d0b', 4); }
    if (n > 0) text('$', x, y - (n - 1) * 14 * s, 22 * s, '#a87d0b');
  }
  function bill(x, y, s, rot) {
    withT(x, y, s, rot, () => { rr(-70, -36, 140, 72, 8); ctx.fillStyle = '#5bbf6a'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#2f7a3a'; ctx.stroke(); circle(0, 0, 20, null, '#2f7a3a', 4); text('$', 0, 2, 30, '#1f5a28'); });
  }

  function egg(x, y, s, o = {}) {
    withT(x, y, s, o.rot || 0, () => {
      const crack = o.crack || 0, split = o.split || 0;
      if (split <= 0) {
        ctx.beginPath(); ctx.moveTo(0, -120); ctx.bezierCurveTo(80, -120, 95, 20, 90, 40); ctx.bezierCurveTo(85, 110, -85, 110, -90, 40); ctx.bezierCurveTo(-95, 20, -80, -120, 0, -120);
        ctx.fillStyle = '#f7ead2'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#c9a97a'; ctx.stroke();
        ell(-35, -50, 16, 34, -0.3, 'rgba(255,255,255,0.6)');
        if (crack > 0) { const n = Math.ceil(crack * 6); const pts = [[-90, 0]]; for (let k = 1; k <= n; k++) pts.push([-90 + k * 30, k % 2 ? -18 : 12]); line(pts, '#7a5a2e', 6); }
      } else {
        const d = split * 120;
        for (const sd of [-1, 1]) withT(sd * d, -split * 40, 1, sd * split * 0.6, () => {
          ctx.beginPath(); ctx.moveTo(sd * -2, -120); ctx.bezierCurveTo(sd * 80, -120, sd * 95, 20, sd * 90, 40); ctx.lineTo(sd * 60, 46); ctx.lineTo(sd * 30, 30); ctx.lineTo(sd * 2, 46); ctx.closePath();
          ctx.fillStyle = '#f7ead2'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#c9a97a'; ctx.stroke();
        });
      }
    });
  }
  function bowl(x, y, w, fill, label) {
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x, y + w * 0.75, x + w / 2, y); ctx.closePath();
    ctx.fillStyle = '#e9eef5'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#9aa8b8'; ctx.stroke();
    if (fill) { ell(x, y + 8, w * 0.38, 16, 0, fill); }
    if (label) text(label, x, y + w * 0.5, 30, '#fff', { stroke: '#0a1222', lw: 6 });
  }

  function brain(x, y, s, t, o = {}) {
    withT(x, y, s * (1 + (o.pulse ? Math.sin(t * 5) * 0.03 : 0)), o.rot || 0, () => {
      const pink = o.color || '#ff9ec4', dk = '#c75b8a';
      const lobes = [[-60, -30, 60], [0, -50, 64], [60, -30, 60], [-70, 25, 54], [0, 20, 62], [70, 25, 54]];
      for (const [lx, ly, r] of lobes) circle(lx, ly, r, pink);
      ctx.lineWidth = 7; ctx.strokeStyle = dk; ctx.lineCap = 'round';
      for (const [lx, ly, r] of lobes) { ctx.beginPath(); ctx.arc(lx, ly, r * 0.55, 0.3, 2.4); ctx.stroke(); }
      line([[0, -100], [0, 60]], dk, 7);
      if (o.face) { circle(-30, -10, 9, '#2a1020'); circle(30, -10, 9, '#2a1020'); ctx.beginPath(); ctx.arc(0, 15, 18, 0.2, Math.PI - 0.2); ctx.lineWidth = 6; ctx.strokeStyle = '#2a1020'; ctx.stroke(); }
    });
  }

  function palm(x, y, s, t, o = {}) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const sway = Math.sin(t * 1.3 + (o.ph || 0)) * 0.05;
    // tana (egri)
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.quadraticCurveTo(-40, -200, 20, -420); ctx.lineTo(48, -420); ctx.quadraticCurveTo(-5, -200, 18, 0); ctx.closePath();
    ctx.fillStyle = '#9a6b3c'; ctx.fill();
    for (let k = 1; k < 12; k++) { const yy = -k * 35, xx = lerp(0, 34, k / 12) - 14 * Math.sin(k / 12 * Math.PI); line([[xx - 22, yy], [xx + 22, yy + 6]], '#7a522a', 5); }
    ctx.translate(34, -425); ctx.rotate(sway);
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI + k * Math.PI / 6 + (k > 3 ? 0.2 : -0.2);
      ctx.save(); ctx.rotate(a + Math.PI / 2 + Math.sin(t * 2 + k) * 0.03);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(40, -110, 0, -230); ctx.quadraticCurveTo(-30, -110, 0, 0);
      ctx.fillStyle = k % 2 ? '#2f9e4f' : '#3cbf62'; ctx.fill(); ctx.restore();
    }
    // kokoslar (o.coco: har biri uchun tushish holati)
    const cs = o.coco || [0, 0, 0];
    const base = [[-26, 14], [12, 22], [40, 8]];
    base.forEach(([cx, cy], k) => { if (cs[k] === 0) circle(cx, cy, 24, '#6b4423', '#3f2611', 4); });
    ctx.restore();
  }
  function coconut(x, y, r = 24, rot = 0) { withT(x, y, 1, rot, () => { circle(0, 0, r, '#6b4423', '#3f2611', 4); circle(-r * 0.3, -r * 0.2, r * 0.13, '#3f2611'); circle(r * 0.15, -r * 0.35, r * 0.13, '#3f2611'); }); }

  function worm(x, y, s, t, ph = 0, color = '#e98a8a') {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const pts = []; for (let k = 0; k <= 10; k++) pts.push([k * 9 - 45, Math.sin(t * 6 + ph + k * 0.7) * 9]);
    line(pts, '#b35a5a', 22); line(pts, color, 16);
    circle(pts[10][0], pts[10][1], 10, color); circle(pts[10][0] + 3, pts[10][1] - 3, 2.5, '#2a1010');
    ctx.restore();
  }
  function box(x, y, w, h, o = {}) {
    rr(x - w / 2, y - h, w, h, 10); ctx.fillStyle = o.color || '#c98d4b'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#7a4f22'; ctx.stroke();
    line([[x - w / 2, y - h + 24], [x + w / 2, y - h + 24]], '#7a4f22', 4);
    if (o.label) text(o.label, x, y - h / 2 + 10, o.size || 36, '#fff', { stroke: '#7a4f22', lw: 7 });
  }
  function zzz(x, y, t, s = 1, color = '#cfe0ff') {
    for (let k = 0; k < 3; k++) {
      const ph = (t * 0.6 + k / 3) % 1;
      ctx.save(); ctx.globalAlpha = Math.sin(ph * Math.PI);
      text('Z', x + ph * 90 * s + k * 6, y - ph * 140 * s, (34 + k * 12) * s, color, { stroke: '#0a1222', lw: 6 });
      ctx.restore();
    }
  }
  function bed(x, y, s, o = {}) {
    withT(x, y, s, 0, () => {
      rr(-260, -40, 520, 80, 16); ctx.fillStyle = '#7a5230'; ctx.fill();
      rr(-280, -150, 40, 230, 12); ctx.fill(); rr(240, -100, 40, 180, 12); ctx.fill();
      rr(-240, -80, 480, 50, 18); ctx.fillStyle = '#f1f4fa'; ctx.fill();
      ell(-180, -95, 60, 30, 0, '#ffffff', '#c9d3e2', 4);
      circle(-170, -120, 38, o.skin || '#f1c27d');
      if (o.hair) { ctx.beginPath(); ctx.arc(-170, -120, 38, Math.PI * 0.8, Math.PI * 1.9); ctx.lineWidth = 16; ctx.strokeStyle = o.hair; ctx.stroke(); }
      line([[-185, -120], [-172, -118]], '#14161f', 4); line([[-160, -118], [-148, -120]], '#14161f', 4);
      const br = Math.sin(T * 2) * 4;
      ctx.beginPath(); ctx.moveTo(-140, -70); ctx.quadraticCurveTo(-60, -140 - br, 60, -120 - br); ctx.quadraticCurveTo(200, -110, 240, -60); ctx.lineTo(240, -40); ctx.lineTo(-140, -40); ctx.closePath();
      ctx.fillStyle = o.blanket || '#5f7de8'; ctx.fill();
      for (let k = 0; k < 5; k++) circle(-80 + k * 70, -80 - br * 0.5, 8, 'rgba(255,255,255,0.35)');
      if (o.sensors) { for (const [dx, dy] of [[-196, -150], [-170, -158], [-146, -150]]) { circle(dx, dy, 7, '#e63946'); line([[dx, dy], [dx + 60 + (dx + 170) * 2, -230]], '#e63946', 3); } }
    });
  }
  function van(x, y, s, o = {}) {
    withT(x, y, s, 0, () => {
      rr(-170, -150, 240, 130, 14); ctx.fillStyle = '#f4f6fb'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#8a96aa'; ctx.stroke();
      rr(70, -110, 100, 90, 14); ctx.fillStyle = '#3d7bd9'; ctx.fill(); rr(100, -100, 56, 40, 8); ctx.fillStyle = '#bfe3ff'; ctx.fill();
      text('❄', -50, -86, 64, '#3db4ff', { weight: 400 });
      text('SOVUQ', -50, -40, 26, '#3d7bd9');
      const wr = (o.wheel || 0);
      for (const wx of [-110, 110]) withT(wx, -16, 1, wr, () => { circle(0, 0, 32, '#1d2230'); circle(0, 0, 14, '#aab4c4'); line([[-14, 0], [14, 0]], '#1d2230', 4); });
    });
  }
  function building(x, y, w, h, color, o = {}) {
    rr(x - w / 2, y - h, w, h, 8); ctx.fillStyle = color; ctx.fill();
    if (o.roof) { ctx.beginPath(); ctx.moveTo(x - w / 2 - 20, y - h); ctx.lineTo(x, y - h - 70); ctx.lineTo(x + w / 2 + 20, y - h); ctx.closePath(); ctx.fillStyle = o.roof; ctx.fill(); }
    if (o.awning) { for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? '#fff' : o.awning; ctx.fillRect(x - w / 2 + k * w / 6, y - h + 20, w / 6, 36); } }
    if (o.sign) { rr(x - w * 0.4, y - h - 64, w * 0.8, 54, 10); ctx.fillStyle = '#1a1a2a'; ctx.fill(); text(o.sign, x, y - h - 37, 30, '#ffd23f'); }
    const cols = o.cols || 3, rows = o.rows || 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { rr(x - w / 2 + 20 + c * (w - 40) / cols, y - h + 80 + r * 70, (w - 40) / cols - 16, 46, 6); ctx.fillStyle = o.win || '#ffe9a8'; ctx.fill(); }
  }

  // ---------- Kasb ikonkalari (intro/outro) ----------
  function icon(k, x, y, s, t) {
    withT(x, y, s, 0, () => {
      circle(0, 0, 90, THEME[k][0], THEME[k][2], 8);
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.clip();
      if (k === 0) snake(0, 70, 0.42, t);
      if (k === 1) egg(0, 30, 0.5, {});
      if (k === 2) brain(0, 10, 0.55, t, { face: true });
      if (k === 3) { palm(-10, 120, 0.28, t); coconut(30, 40, 22); }
      if (k === 4) { worm(-10, -10, 1.1, t); worm(10, 30, 1.1, t, 2, '#f0a0a0'); }
      if (k === 5) { rr(-60, -24, 120, 60, 24); ctx.fillStyle = '#e9eefc'; ctx.fill(); zzz(10, -20, t, 0.6); }
      ctx.restore();
    });
  }

  // ---------- Illyustratsiyalar (scene.art) ----------
  const ART = {
    intro(p) {
      // nurlar
      ctx.save(); ctx.translate(CX, CY - 60); ctx.rotate(T * 0.15);
      for (let k = 0; k < 16; k++) { ctx.rotate(Math.PI / 8); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-60, -1100); ctx.lineTo(60, -1100); ctx.closePath(); ctx.fillStyle = k % 2 ? 'rgba(255,210,63,0.07)' : 'rgba(255,255,255,0.03)'; ctx.fill(); }
      ctx.restore();
      // konfetti
      for (let k = 0; k < 60; k++) {
        const x = 380 + hash(k) * 1500, y = ((hash(k + 1) * 1200 + T * (80 + hash(k + 2) * 120)) % 1200) - 100;
        withT(x, y, 1, T * 3 + k, () => { ctx.fillStyle = ['#ffd23f', '#e63946', '#5be37d', '#7fd8ff', '#ff8fc7'][k % 5]; ctx.fillRect(-8, -4, 16, 8); });
      }
      const k1 = seg(p, 0.0, 0.08);
      withT(CX, 250, popIn(k1) * (1 + Math.sin(T * 3) * 0.015), -0.03, () => {
        text('KANALGA', 0, -60, 120, '#ffffff', { stroke: '#0a1222', lw: 18 });
        text('XUSH KELIBSIZ!', 0, 70, 140, '#ffd23f', { stroke: '#0a1222', lw: 20, shadow: '#ffd23f' });
      });
      const k2 = seg(p, wp(3), wp(3) + 0.08);
      if (k2 > 0) { ctx.save(); ctx.globalAlpha = k2; rr(CX - 470, 420, 940, 80, 40); ctx.fillStyle = '#e63946'; ctx.fill(); text(EP.title, CX, 462, 46, '#fff'); ctx.restore(); }
      for (let k = 0; k < 6; k++) { const a = seg(p, wp(4) + k * 0.05, wp(4) + k * 0.05 + 0.08); if (a > 0) icon(k, CX - 625 + k * 250, 640 + Math.sin(T * 3 + k) * 8, 0.95 * popIn(a), T); }
    },

    snake_intro(p) {
      snake(CX, CY + 170, 1.15, T, { shock: P > wp(10) && P < wp(13) });
      const a = seg(p, wp(10), wp(10) + 0.05);
      if (a > 0) warnSign(CX - 450, CY - 20, 1.1, a);
      const b = seg(p, wp(16), wp(16) + 0.05);
      if (b > 0) withT(CX + 450, CY + 80, popIn(b), Math.sin(T * 2) * 0.1, () => {
        rr(-110, -45, 220, 90, 45); ctx.fillStyle = '#fff'; ctx.fill(); ctx.save(); rr(-110, -45, 220, 90, 45); ctx.clip(); ctx.fillStyle = '#5be37d'; ctx.fillRect(0, -45, 110, 90); ctx.restore();
        rr(-110, -45, 220, 90, 45); ctx.lineWidth = 6; ctx.strokeStyle = '#0a1222'; ctx.stroke();
        withT(0, -120, 1, 0, () => { rr(-18, -50, 36, 100, 8); ctx.fillStyle = '#5be37d'; ctx.fill(); rr(-50, -18, 100, 36, 8); ctx.fill(); });
      });
    },

    lab(p) {
      // stol
      rr(CX - 600, CY + 160, 1200, 30, 10); ctx.fillStyle = '#c9d3e2'; ctx.fill();
      const fl = [[-380, 0.6, '#5be37d'], [-150, 0.45, '#b6f06a'], [80, 0.7, '#3fd6a0']];
      fl.forEach(([dx, lvl, c], k) => {
        const x = CX + dx, y = CY + 160;
        // kolba (konus)
        ctx.beginPath(); ctx.moveTo(x - 30, y - 220); ctx.lineTo(x - 30, y - 140); ctx.lineTo(x - 100, y); ctx.lineTo(x + 100, y); ctx.lineTo(x + 30, y - 140); ctx.lineTo(x + 30, y - 220); ctx.closePath();
        ctx.save(); ctx.clip(); ctx.fillStyle = c; ctx.fillRect(x - 110, y - 140 * lvl, 220, 200); ctx.restore();
        ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(230,245,255,0.9)'; ctx.stroke();
        for (let b = 0; b < 5; b++) { const ph = (T * 0.8 + b / 5 + k * 0.3) % 1; circle(x - 30 + hash(b + k * 7) * 60, y - 20 - ph * 140 * lvl - ph * 140, 6 + b % 3 * 3, `rgba(255,255,255,${0.7 * (1 - ph)})`); }
      });
      const a = seg(p, wp(2), wp(2) + 0.08);
      if (a > 0) withT(CX + 360, CY + 160, popIn(a), 0, () => jar(0, 0, 160, 230, '#5be37d', 0.6, { label: 'ANTIDOT' }));
      // shprits
      withT(CX - 20, CY - 210, 1, -0.4 + Math.sin(T) * 0.05, () => {
        rr(-140, -22, 220, 44, 10); ctx.fillStyle = 'rgba(220,240,255,0.9)'; ctx.fill(); ctx.fillStyle = '#5be37d'; ctx.fillRect(-60, -16, 130, 32);
        rr(-190, -8, 60, 16, 4); ctx.fillStyle = '#8a96aa'; ctx.fill(); line([[80, 0], [160, 0]], '#d0d8e4', 5);
      });
      // o'sma hujayrasi kichrayadi
      const b = seg(p, wp(6), wp(6) + 0.3);
      if (b > 0) {
        const r = lerp(80, 22, ease(b));
        withT(CX + 560, CY - 180, 1, 0, () => {
          for (let k = 0; k < 8; k++) circle(Math.cos(k + T) * r * 0.5, Math.sin(k * 1.3 + T) * r * 0.5, r * 0.7, 'rgba(180,90,200,0.55)');
          if (b > 0.5) for (let k = 0; k < 6; k++) { const a2 = k * Math.PI / 3 + T; text('✦', Math.cos(a2) * 100, Math.sin(a2) * 100, 30, '#5be37d', { weight: 400 }); }
        });
        text('O‘SMA', CX + 560, CY - 50, 34, '#fff', { stroke: '#0a1222', lw: 7 });
      }
    },

    milking(p) {
      const bite = seg(p, wp(10) - 0.04, wp(10) + 0.03);
      const press = seg(p, wp(13), wp(13) + 0.05);
      const lvl = 0.05 + 0.35 * ease(seg(p, wp(15), 0.98));
      jar(CX, CY + 270, 300, 300, '#f5d442', lvl, { membrane: true });
      // tomchilar
      if (P > wp(15)) for (let k = 0; k < 4; k++) { const ph = (T * 1.4 + k / 4) % 1; drop(CX - 20 + k * 12, CY - 20 + ph * 260, 12, '#f5d442'); }
      // ilon boshi tepadan tushadi
      const hy = lerp(-260, -60, ease(seg(p, wp(3), wp(10))));
      ctx.save(); ctx.translate(CX + 10, CY + hy);
      ctx.rotate(-Math.PI / 2 * 0);
      snakeHeadSide(0, 0, 0.9, T, { open: 1 - bite * 0.6 + 0.4 * (bite >= 1 ? 0 : 1) * 0 , shock: press > 0 });
      ctx.restore();
      // qo'lqopli qo'l
      withT(CX + 150, CY + hy - 20 + press * 10, 1, 0, () => {
        rr(-40, -50, 300, 90, 40); ctx.fillStyle = '#4fb0e8'; ctx.fill();
        for (let k = 0; k < 3; k++) { rr(-80 - k * 6, -46 + k * 30, 90, 28, 14); ctx.fillStyle = '#3a9ad4'; ctx.fill(); }
        rr(-70, -80 + press * 14, 70, 30, 15); ctx.fillStyle = '#3a9ad4'; ctx.fill();
      });
      if (press > 0) for (let k = 0; k < 3; k++) { ctx.save(); ctx.globalAlpha = 1 - ((T * 2 + k / 3) % 1); circle(CX - 10, CY + hy + 14, 40 + ((T * 2 + k / 3) % 1) * 60, null, '#ffd23f', 4); ctx.restore(); }
      text('MEMBRANA', CX - 300, CY - 20, 34, '#fff', { stroke: '#0a1222', lw: 7 }); line([[CX - 300, CY + 10], [CX - 170, CY + 6]], '#fff', 4, [10, 8]);
      if (lvl > 0.1) text('ZAHAR', CX + 300, CY + 180, 34, '#f5d442', { stroke: '#0a1222', lw: 7 });
    },

    zap(p) {
      const on = P > wp(3);
      snakeHeadSide(CX + 40, CY + 20, 1.7, T, { shock: on, cheek: on && Math.sin(T * 30) > 0 ? '#9be8ff' : '#56c46e', open: on ? 0.5 + Math.sin(T * 20) * 0.1 : 0.2 });
      // elektrodlar
      for (const [dx, dy] of [[-120, 150], [60, 150]]) {
        line([[CX + 40 + dx * 0.9, CY + 50], [CX + 40 + dx, CY + 240], [CX + dx * 2.2 - 100, CY + 330]], '#e63946', 8);
        rr(CX + 40 + dx * 0.9 - 14, CY + 30, 28, 40, 6); ctx.fillStyle = '#c0c8d4'; ctx.fill();
      }
      if (on) {
        for (let k = 0; k < 6; k++) {
          const a = hash(k + Math.floor(T * 12)) * Math.PI * 2, r = 60 + hash(k * 3 + Math.floor(T * 12)) * 60;
          const x0 = CX + 20, y0 = CY + 45;
          const pts = [[x0, y0]]; for (let j = 1; j <= 4; j++) pts.push([x0 + Math.cos(a) * r * j / 4 + (hash(j + k + Math.floor(T * 12)) - 0.5) * 30, y0 + Math.sin(a) * r * j / 4 + (hash(j * 2 + k) - 0.5) * 30]);
          line(pts, '#9be8ff', 5); line(pts, '#ffffff', 2);
        }
        for (let k = 0; k < 2; k++) { const ph = (T * 1.2 + k / 2) % 1; drop(CX - 230, CY + 90 + ph * 220, 14, '#f5d442'); }
        jar(CX - 230, CY + 360, 140, 110, '#f5d442', 0.3);
      }
      // batareya
      withT(CX + 520, CY + 260, 1, 0, () => { rr(-70, -120, 140, 200, 16); ctx.fillStyle = '#2b3550'; ctx.fill(); rr(-30, -140, 60, 24, 6); ctx.fill(); text('⚡', 0, -20, 90, '#ffd23f', { weight: 400 }); });
    },

    danger_money(p) {
      // xavf o'lchagichi
      const x = CX - 330, y = CY + 160;
      const segs = ['#2fbf5b', '#ffd23f', '#ff9f1c', '#e63946'];
      segs.forEach((c, k) => { ctx.beginPath(); ctx.arc(x, y, 230, Math.PI + k * Math.PI / 4, Math.PI + (k + 1) * Math.PI / 4); ctx.lineWidth = 60; ctx.strokeStyle = c; ctx.stroke(); });
      const ang = Math.PI + lerp(0.15, 0.93, ease(seg(p, wp(1), wp(3)))) * Math.PI + Math.sin(T * 25) * 0.02 * (P > wp(3) ? 1 : 0);
      line([[x, y], [x + Math.cos(ang) * 200, y + Math.sin(ang) * 200]], '#fff', 12); circle(x, y, 22, '#fff');
      text('XAVF', x, y + 60, 44, '#fff', { stroke: '#0a1222', lw: 8 });
      // pul
      const g = ease(seg(p, wp(6), 0.95));
      for (let k = 0; k < 3; k++) coinStack(CX + 230 + k * 120, CY + 220, Math.round(g * (8 + k * 3)), 1.1);
      for (let k = 0; k < 5; k++) { const a = seg(p, wp(7) + k * 0.04, wp(7) + k * 0.04 + 0.1); if (a > 0) bill(CX + 300 + (k - 2) * 90, CY - 80 - k * 20 + Math.sin(T * 2 + k) * 10, popIn(a), (k - 2) * 0.15); }
      text('MAOSH', CX + 350, CY + 290, 44, '#5be37d', { stroke: '#0a1222', lw: 8 });
    },

    egg_crack(p) {
      const a = wp(4);
      const crack = seg(p, a - 0.06, a), split = ease(seg(p, a, a + 0.12));
      bowl(CX - 330, CY + 240, 300, split > 0.6 ? '#ffb31f' : null, 'SARIQ');
      bowl(CX + 330, CY + 240, 300, split > 0.6 ? 'rgba(255,255,255,0.85)' : null, 'OQ');
      egg(CX, CY - 40 + Math.sin(T * 3) * 6 * (1 - split), 1.3, { crack, split });
      if (split > 0 && split < 1) { drop(lerp(CX, CX - 330, split), lerp(CY, CY + 230, split), 26, '#ffb31f'); drop(lerp(CX, CX + 330, split), lerp(CY, CY + 230, split), 22, 'rgba(255,255,255,0.8)'); }
      if (split >= 1) { circle(CX - 330, CY + 236, 40, '#ffb31f', '#e68a00', 4); }
    },

    robot_vs_human(p) {
      // ajratuvchi
      line([[CX, CY - 330], [CX, CY + 330]], 'rgba(255,255,255,0.25)', 6, [16, 14]);
      // robot qo'l
      const sq = ease(seg(p, wp(7), wp(8)));
      const rx = CX - 360, ry = CY - 200 + sq * 140 + Math.sin(T * 8) * 4 * (1 - sq);
      rr(rx - 40, CY - 250, 80, ry - CY + 250 - 40, 12); ctx.fillStyle = '#9aa8b8'; ctx.fill();
      circle(rx, ry - 40, 34, '#6b7a90'); rr(rx - 70, ry - 10, 140, 40, 10); ctx.fillStyle = '#6b7a90'; ctx.fill();
      rr(rx - 70, ry + 20, 26, 70 - sq * 10, 8); ctx.fill(); rr(rx + 44, ry + 20, 26, 70 - sq * 10, 8); ctx.fill();
      if (sq < 0.95) egg(rx, CY + 170, 0.7, {});
      else { ell(rx, CY + 220, 150, 30, 0, 'rgba(255,255,255,0.8)'); ell(rx + 20, CY + 215, 60, 18, 0, '#ffb31f'); for (let k = 0; k < 5; k++) ell(rx - 100 + k * 50, CY + 200 - (k % 2) * 10, 16, 8, k, '#f7ead2', '#c9a97a', 3); }
      const x1 = seg(p, wp(9), wp(9) + 0.05); if (x1 > 0) checkMark(rx + 200, CY - 120, 1, x1, false);
      // inson
      const hx = CX + 360, hp = seg(p, wp(13), wp(18));
      const split = ease(seg(hp, 0.2, 0.6));
      egg(hx, CY - 20, 0.7, { crack: seg(hp, 0, 0.2), split });
      bowl(hx - 150, CY + 200, 180, split > 0.7 ? '#ffb31f' : null);
      bowl(hx + 150, CY + 200, 180, split > 0.7 ? 'rgba(255,255,255,0.85)' : null);
      for (const sd of [-1, 1]) { const ox = hx + sd * (60 + split * 90), oy = CY + 30 - split * 30; ell(ox + sd * 30, oy + 20, 46, 32, 0, '#f1c27d', '#c99a5a', 4); }
      const c1 = seg(p, wp(12), wp(12) + 0.05); if (c1 > 0) checkMark(hx + 220, CY - 120, 1, c1, true);
      text('MASHINA', CX - 360, CY - 300, 50, '#9fb4ff', { stroke: '#0a1222', lw: 8 });
      text('ODAM', CX + 360, CY - 300, 50, '#ffd23f', { stroke: '#0a1222', lw: 8 });
    },

    brain_intro(p) {
      brain(CX, CY + 10, 1.5, T, { pulse: true, face: true });
      const a = seg(p, wp(5), wp(5) + 0.06);
      if (a > 0) withT(CX + 470, CY + 120, popIn(a), 0, () => {
        rr(-150, -40, 300, 80, 30); ctx.fillStyle = '#8a4b2a'; ctx.fill(); rr(-170, -110, 80, 150, 30); ctx.fill(); rr(-150, 30, 20, 50, 6); ctx.fill(); rr(130, 30, 20, 50, 6); ctx.fill();
        text('?', 30, -140, 120, '#fff', { stroke: '#0a1222', lw: 14 });
      });
      const x = seg(p, wp(7), wp(7) + 0.06);
      if (x > 0) { line([[CX + 290, CY - 120], [lerp(CX + 290, CX + 650, x), lerp(CY - 120, CY + 220, x)]], '#e63946', 22); }
    },

    butcher(p) {
      // devor plitkalari
      ctx.save(); ctx.globalAlpha = 0.12; for (let r = 0; r < 8; r++) for (let c = 0; c < 18; c++) { rr(380 + c * 84, 100 + r * 84, 78, 78, 6); ctx.fillStyle = '#ffffff'; ctx.fill(); } ctx.restore();
      // stol
      rr(CX - 450, CY + 190, 900, 40, 12); ctx.fillStyle = '#c0c8d4'; ctx.fill(); rr(CX - 420, CY + 230, 30, 130, 6); ctx.fill(); rr(CX + 390, CY + 230, 30, 130, 6); ctx.fill();
      const lift = ease(seg(p, wp(6), wp(13)));
            const hands = person(CX - 50, CY + 160, 1.25, { shirt: '#f4f6fb', apron: '#ffffff', hat: 'cap', hatColor: '#3d7bd9', gloves: '#4fb0e8', mood: 'happy',
        arms: [[Math.PI * 0.25, -0.15 - lift * 0.6], [Math.PI * 0.2, -0.35 - lift * 0.6]] });
      const bx2 = (hands[0][0] + hands[1][0]) / 2, by2 = (hands[0][1] + hands[1][1]) / 2 - 30;
      brain(bx2, by2, 0.5, T, { pulse: lift > 0 });
      for (const [hx2, hy2] of hands) circle(hx2, hy2, 16, '#4fb0e8');
      if (lift > 0) { ctx.save(); ctx.globalAlpha = 0.6 + Math.sin(T * 6) * 0.3; ctx.setLineDash([12, 10]); circle(bx2, by2, 100, null, '#ffd23f', 5); ctx.setLineDash([]); ctx.restore(); }
      text('KUSHXONA', CX - 420, CY - 290, 40, '#fff', { stroke: '#0a1222', lw: 8, align: 'left' });
    },

    delivery(p) {
      // yo'l
      ctx.fillStyle = '#2b2f3a'; ctx.fillRect(380, CY + 220, 1540, 120); line([[380, CY + 280], [1920, CY + 280]], '#ffd23f', 8, [40, 30]);
      building(CX + 520, CY + 220, 300, 320, '#b5523b', { awning: '#e63946', sign: 'RESTORAN', cols: 2 });
      const k = ease(seg(p, 0.05, wp(6)));
      const vx = lerp(CX - 560, CX + 230, k);
      // muz quti yuklanadi
      const boxIn = seg(p, 0, 0.08);
      van(vx, CY + 300, 1, { wheel: k * 30 });
      if (boxIn < 1) withT(vx - 60, lerp(CY + 60, CY + 150, boxIn), 1, 0, () => { box(0, 0, 120, 90, { color: '#e8f4ff', label: '❄' }); });
      // kloshe
      const c = seg(p, wp(7), wp(7) + 0.1);
      if (c > 0) withT(CX + 520, CY - 200, popIn(Math.min(1, c * 2)), 0, () => {
        ell(0, 30, 140, 20, 0, '#e9eef5', '#9aa8b8', 4);
        brain(0, 0, 0.3, T, {});
        ctx.save(); ctx.translate(-130, 26); ctx.rotate(-ease(seg(c, 0.4, 1)) * 0.9);
        ctx.beginPath(); ctx.arc(130, 0, 120, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#d6dde8'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#8a96aa'; ctx.stroke(); circle(130, -124, 14, '#8a96aa');
        ctx.restore();
        if (c > 0.6) for (let k = 0; k < 4; k++) text('✦', Math.cos(k * 1.6 + T * 2) * 170, -40 + Math.sin(k * 1.6 + T * 2) * 60, 30, '#ffd23f', { weight: 400 });
      });
      text('SHIKASTSIZ', CX - 460, CY - 260, 46, '#5be37d', { stroke: '#0a1222', lw: 8 });
    },

    island(p) {
      // osmon/dengiz/qum
      const sky = ctx.createLinearGradient(0, 100, 0, CY + 100); sky.addColorStop(0, '#5ec8f2'); sky.addColorStop(1, '#bdeeff');
      ctx.fillStyle = sky; rr(390, 100, 1480, 720, 30); ctx.fill();
      ctx.save(); rr(390, 100, 1480, 720, 30); ctx.clip();
      circle(1700, 220, 70, '#ffe066'); ctx.save(); ctx.globalAlpha = 0.3; circle(1700, 220, 100 + Math.sin(T * 2) * 8, '#ffe066'); ctx.restore();
      ctx.fillStyle = '#1e88c7'; ctx.fillRect(390, CY + 50, 1480, 300);
      for (let k = 0; k < 4; k++) line(Array.from({ length: 30 }, (_, j) => [390 + j * 52, CY + 80 + k * 50 + Math.sin(T * 2 + j * 0.6 + k) * 8]), 'rgba(255,255,255,0.5)', 4);
      ctx.beginPath(); ctx.moveTo(390, CY + 400); ctx.quadraticCurveTo(CX, CY + 200, 1870, CY + 380); ctx.lineTo(1870, 820); ctx.lineTo(390, 820); ctx.closePath(); ctx.fillStyle = '#f3d79b'; ctx.fill();
      palm(CX - 380, CY + 330, 0.8, T, { ph: 0 }); palm(CX + 420, CY + 310, 0.7, T, { ph: 1 }); palm(CX + 560, CY + 330, 0.55, T, { ph: 2 });
      // soyabon + shezlong
      line([[CX + 30, CY + 330], [CX + 30, CY + 120]], '#fff', 8);
      ctx.beginPath(); ctx.arc(CX + 30, CY + 130, 120, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#e63946'; ctx.fill();
      rr(CX - 60, CY + 300, 200, 22, 8); ctx.fillStyle = '#ffffff'; ctx.fill(); line([[CX - 50, CY + 300], [CX - 90, CY + 250]], '#ffffff', 12);
      ctx.restore();
    },

    pole(p) {
      ctx.fillStyle = '#f3d79b'; ctx.fillRect(380, CY + 300, 1540, 400);
      const hit = [wp(11), wp(12), wp(12) + 0.08];
      const fallK = hit.map(h => seg(p, h, h + 0.08));
      palm(CX + 140, CY + 320, 1.15, T, { coco: fallK.map(k => k > 0 ? 1 : 0) });
      // to'r
      ell(CX + 160, CY + 320, 170, 26, 0, 'rgba(255,255,255,0.25)', '#fff', 4);
      const top = [[CX + 140 + (-26 + 34) * 1.15, CY + 320 - 425 * 1.15 + 14 * 1.15], [CX + 140 + (12 + 34) * 1.15, CY + 320 - 425 * 1.15 + 22 * 1.15], [CX + 140 + (40 + 34) * 1.15, CY + 320 - 425 * 1.15 + 8 * 1.15]];
      fallK.forEach((k, j) => { if (k > 0) { const [x0, y0] = top[j]; coconut(lerp(x0, CX + 110 + j * 50, k), lerp(y0, CY + 305, k * k), 28, k * 6); } });
      // ishchi va tayoq
      const swing = Math.max(...hit.map(h => Math.exp(-Math.abs(P - h) * 40)));
            const hands = person(CX - 230, CY + 160, 1.2, { hat: 'hard', hatColor: '#ff9f1c', shirt: '#2fbf5b', arms: [[-0.9, -1.0], [-0.7, -0.9]] });
      { const tx = top[0][0] - 30 + swing * 20, ty = top[0][1] + 40 - swing * 30; const sx0 = hands[0][0] - 30, sy0 = hands[0][1] + 60; const L = Math.hypot(tx - sx0, ty - sy0); line([[sx0, sy0], [sx0 + (tx - sx0) / L * (L + 10), sy0 + (ty - sy0) / L * (L + 10)]], '#c58a4a', 12); }
      if (swing > 0.5) text('TAQ!', CX + 260, CY - 250, 60, '#ffd23f', { stroke: '#0a1222', lw: 10 });
      text('PISHGAN', CX + 380, CY - 120, 40, '#fff', { stroke: '#0a1222', lw: 8 });
    },

    tourist(p) {
      ctx.fillStyle = '#f3d79b'; ctx.fillRect(380, CY + 260, 1540, 450);
      palm(CX + 40, CY + 280, 1.1, T, { coco: [P > wp(8) ? 1 : 0, 0, 0] });
      // soya
      ell(CX - 60, CY + 300, 330, 40, 0, 'rgba(0,0,0,0.18)');
      // shezlong + sayyoh
      rr(CX - 240, CY + 230, 330, 26, 10); ctx.fillStyle = '#3d7bd9'; ctx.fill(); line([[CX - 230, CY + 232], [CX - 290, CY + 160]], '#3d7bd9', 18);
      const scared = P > wp(9) && P < wp(11);
      withT(CX - 250, CY + 160, 1, -0.9, () => person(0, 0, 0.85, { glasses: !scared, mood: scared ? 'scared' : 'happy', shirt: '#ff8fc7', sit: true }));
      text('☀', CX - 520, CY - 200, 120, '#ffe066', { weight: 400 });
      // kokos tushadi, mutaxassis tutadi
      const f = seg(p, wp(8), wp(10));
      const cx0 = CX + 40 + (-26 + 34) * 1.1, cy0 = CY + 280 - 425 * 1.1 + 15;
      if (f > 0) {
        const catchY = CY - 60;
        const y = f < 1 ? lerp(cy0, catchY, f * f) : catchY;
        coconut(cx0 - f * 120, y, 30, f * 5);
        if (f < 1) line([[cx0 - f * 120, y - 40], [cx0 - f * 120, y - 90]], 'rgba(255,255,255,0.6)', 5, [8, 8]);
        // tutuvchi qo'l (to'r bilan)
        const h = ease(seg(p, wp(9), wp(10)));
        withT(lerp(CX + 600, cx0 - 120, h), catchY + 40, 1, 0, () => { ell(0, 0, 70, 22, 0, 'rgba(255,255,255,0.3)', '#fff', 5); line([[0, 20], [160, 140]], '#c58a4a', 10); });
      }
      const c = seg(p, wp(11), wp(11) + 0.05); if (c > 0) checkMark(CX + 400, CY - 180, 1.1, c, true);
    },

    route(p) {
      // xarita
      rr(410, 110, 1440, 700, 30); ctx.fillStyle = '#1e88c7'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(560, 470); ctx.bezierCurveTo(600, 180, 1100, 150, 1400, 230); ctx.bezierCurveTo(1760, 320, 1780, 620, 1500, 700); ctx.bezierCurveTo(1200, 790, 600, 760, 560, 470); ctx.closePath();
      ctx.fillStyle = '#f3d79b'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#fff3c8'; ctx.stroke();
      const stops = [[700, 520, 'hotel'], [880, 330, 'palm'], [1080, 300, 'villa'], [1300, 350, 'palm'], [1520, 420, 'hotel'], [1480, 620, 'palm'], [1200, 650, 'villa'], [920, 620, 'palm']];
      // marshrut
      const k = ease(seg(p, 0.05, 0.92)), n = stops.length - 1, upto = k * n;
      const pts = []; for (let j = 0; j <= Math.floor(upto); j++) pts.push(stops[j].slice(0, 2));
      const fj = Math.floor(upto), fr = upto - fj;
      if (fj < n) pts.push([lerp(stops[fj][0], stops[fj + 1][0], fr), lerp(stops[fj][1], stops[fj + 1][1], fr)]);
      line(pts, '#e63946', 8, [18, 14]);
      stops.forEach(([x, y, kind], j) => {
        if (kind === 'palm') { palm(x - 20, y + 40, 0.22, T, { ph: j }); }
        else building(x, y + 40, 110, 110, kind === 'hotel' ? '#ff9f1c' : '#ff8fc7', { cols: 2, rows: 1, roof: kind === 'villa' ? '#b5523b' : null });
        if (upto >= j + 0.2 && kind === 'palm') checkMark(x + 60, y - 60, 0.5, seg(upto, j + 0.2, j + 0.6), true);
      });
      const [px, py] = pts[pts.length - 1];
      person(px, py - 40, 0.45, { hat: 'hard', hatColor: '#ff9f1c', shirt: '#2fbf5b' });
      text('MEHMONXONALAR • XUSUSIY MULKLAR', CX, 770, 40, '#fff', { stroke: '#0a1222', lw: 8 });
    },

    night_hunt(p) {
      ctx.fillStyle = '#05081a'; ctx.fillRect(380, 90, 1520, 740);
      for (let k = 0; k < 70; k++) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(T * 2 + k)); circle(400 + hash(k) * 1480, 100 + hash(k + 3) * 360, 2 + hash(k + 7) * 2, '#fff'); } ctx.globalAlpha = 1;
      circle(1700, 200, 60, '#f4f1d0'); circle(1725, 185, 55, '#05081a');
      ctx.fillStyle = '#0f3a1e'; ctx.fillRect(380, CY + 230, 1520, 600);
      for (let k = 0; k < 120; k++) { const x = 390 + k * 13; line([[x, CY + 236], [x + Math.sin(T + k) * 4, CY + 210 - hash(k) * 20]], '#1d5c30', 4); }
      const wx = lerp(CX - 300, CX - 120, ease(seg(p, 0, 1)));
      // nur
      const ba = 0.35 + Math.sin(T * 0.9) * 0.25;
      ctx.save(); ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.moveTo(wx, CY - 20); ctx.lineTo(wx + 900, CY + 240 + ba * 200); ctx.lineTo(wx + 900, CY + 600); ctx.closePath(); ctx.fillStyle = '#fff6b0'; ctx.fill(); ctx.restore();
      const hands = person(wx, CY + 110, 1.25, { hat: 'miner', hatColor: '#f2c230', shirt: '#6b7a90', lamp: true, arms: [[Math.PI * 0.55, Math.PI * 0.5], [Math.PI * 0.2, 0.2]] });
      box(hands[0][0], hands[0][1] + 50, 80, 60, {});
      for (let k = 0; k < 4; k++) worm(wx + 450 + k * 120, CY + 280 + (k % 2) * 30, 0.8, T, k);
      const lbls = [[wp(5), 'DUBULG‘A', wx - 10, CY - 150], [wp(7), 'CHIROQ', wx - 200, CY + 20], [wp(9), 'QUTI', wx - 140, CY + 260]];
      for (const [a, s, x, y] of lbls) { const k = seg(p, a, a + 0.05); if (k > 0) withT(x, y, popIn(k), 0, () => { rr(-100, -28, 200, 56, 28); ctx.fillStyle = '#ffd23f'; ctx.fill(); text(s, 0, 2, 30, '#0a1222'); }); }
    },

    worms(p) {
      ctx.fillStyle = '#123d22'; ctx.fillRect(380, CY + 150, 1520, 680);
      for (let k = 0; k < 40; k++) { const ph = (T * 1.5 + hash(k)) % 1; line([[400 + hash(k + 1) * 1480, 100 + ph * 600], [396 + hash(k + 1) * 1480, 130 + ph * 600]], 'rgba(170,210,255,0.4)', 3); }
      for (let k = 0; k < 10; k++) ell(450 + hash(k + 20) * 1350, CY + 200 + hash(k + 30) * 250, 60 + hash(k) * 50, 14, 0, 'rgba(120,180,255,0.25)');
      const bx = CX + 450, by = CY + 300;
      const fill = ease(seg(p, wp(9), 0.95));
      box(bx, by, 260, 180, { label: Math.round(fill * 100) + '%', size: 44 });
      const N = 12;
      for (let k = 0; k < N; k++) {
        const x0 = 520 + hash(k + 40) * 900, y0 = CY + 200 + hash(k + 50) * 260;
        const jk = seg(fill, k / N, (k + 1) / N);
        if (jk <= 0) worm(x0, y0, 1.1, T, k);
        else if (jk < 1) worm(lerp(x0, bx, jk), lerp(y0, by - 200, jk) - Math.sin(jk * Math.PI) * 200, 1.1, T, k);
      }
      rr(bx - 120, by - 230, 240 * fill, 20, 10); ctx.fillStyle = '#5be37d'; ctx.fill();
    },

    price(p) {
      const bx = CX - 160, by = CY + 300;
      box(bx, by, 420, 260, {});
      for (let k = 0; k < 8; k++) worm(bx - 150 + (k % 4) * 100, by - 250 + Math.floor(k / 4) * 30, 0.9, T, k);
      rr(bx - 210, by - 280, 420, 50, 10); ctx.fillStyle = '#7a4f22'; ctx.globalAlpha = 0.0; ctx.fill(); ctx.globalAlpha = 1;
      const a = seg(p, wp(4) - 0.02, wp(4) + 0.06);
      if (a > 0) withT(CX + 380, CY - 40, popIn(a), Math.sin(T * 2) * 0.12, () => {
        line([[-180, -40], [-300, 120]], '#fff', 4);
        ctx.beginPath(); ctx.moveTo(-180, -110); ctx.lineTo(180, -110); ctx.lineTo(180, 110); ctx.lineTo(-180, 110); ctx.lineTo(-250, 0); ctx.closePath();
        ctx.fillStyle = '#2fbf5b'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.stroke(); circle(-190, 0, 14, '#fff');
        text('$18', 20, 0, 140, '#fff', { stroke: '#1f6b35', lw: 12 });
      });
      text('1 QUTI', bx, by - 300, 50, '#fff', { stroke: '#0a1222', lw: 9 });
      if (P > wp(4)) for (let k = 0; k < 6; k++) { const ph = (T * 0.9 + k / 6) % 1; ctx.globalAlpha = 1 - ph; ell(CX + 260 + k * 50, CY + 200 - ph * 200, 24, 24 * Math.abs(Math.cos(T * 6 + k)), 0, '#e8b923', '#a87d0b', 3); ctx.globalAlpha = 1; }
    },

    worm_danger(p) {
      ctx.fillStyle = '#05060f'; ctx.fillRect(380, 90, 1520, 740);
      const flick = Math.sin(T * 23) > -0.2 || Math.sin(T * 7) > 0.5;
      if (flick) { ctx.save(); ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.moveTo(CX - 200, CY - 60); ctx.lineTo(CX + 700, CY + 120); ctx.lineTo(CX + 700, CY + 400); ctx.closePath(); ctx.fillStyle = '#fff6b0'; ctx.fill(); ctx.restore(); }
      person(CX - 260, CY + 120, 1.3, { hat: 'miner', shirt: '#6b7a90', mood: P > wp(5) ? 'scared' : 'happy', lamp: true });
      for (const yy of [140, 760]) { ctx.save(); rr(380, yy - 30, 1520, 60, 0); ctx.clip(); for (let k = -2; k < 40; k++) { ctx.beginPath(); ctx.moveTo(380 + k * 80 + (T * 60) % 80, yy - 30); ctx.lineTo(420 + k * 80 + (T * 60) % 80, yy - 30); ctx.lineTo(380 + k * 80 + (T * 60) % 80, yy + 30); ctx.lineTo(340 + k * 80 + (T * 60) % 80, yy + 30); ctx.closePath(); ctx.fillStyle = k % 2 ? '#ffd23f' : '#1a1a1a'; ctx.fill(); } ctx.restore(); }
      const a = seg(p, wp(5), wp(5) + 0.06); if (a > 0) warnSign(CX + 330, CY + 40, 1.5, a);
      text('G‘ALATI', CX + 330, CY - 210, 54, '#b8a6ff', { stroke: '#0a1222', lw: 9 });
    },

    rivals(p) {
      ctx.fillStyle = '#05081a'; ctx.fillRect(380, 90, 1520, 740);
      ctx.fillStyle = '#0f3a1e'; ctx.fillRect(380, CY + 260, 1520, 570);
      for (let k = 0; k < 5; k++) worm(CX - 120 + k * 60, CY + 300 + (k % 2) * 20, 0.8, T, k);
      // bo'sh idishlar (taqqoslash)
      const a = seg(p, wp(3), wp(3) + 0.06);
      if (a > 0 && P < wp(10)) withT(CX, CY - 180, popIn(a), 0, () => {
        for (let k = 0; k < 4; k++) withT(-120 + k * 80, 0, 1, (k - 1.5) * 0.15, () => { rr(-22, -60, 44, 110, 12); ctx.fillStyle = 'rgba(160,220,255,0.5)'; ctx.fill(); rr(-12, -80, 24, 24, 4); ctx.fill(); });
        text('= BO‘SH IDISHLAR', 0, 100, 38, '#fff', { stroke: '#0a1222', lw: 7 });
      });
      const come = ease(seg(p, wp(10), wp(13)));
      const L = CX - 520 + come * 120, R = CX + 520 - come * 120;
      for (const [x, sd, col] of [[L, 1, '#ff9f1c'], [R, -1, '#7fd8ff']]) {
        for (let j = 0; j < 2; j++) {
          const px = x - sd * j * 130, py = CY + 130 + j * 20;
          ctx.save(); ctx.globalAlpha = 0.22; ctx.beginPath(); ctx.moveTo(px, py - 155); ctx.lineTo(px + sd * 600, py - 60); ctx.lineTo(px + sd * 600, py + 120); ctx.closePath(); ctx.fillStyle = '#fff6b0'; ctx.fill(); ctx.restore();
          person(px, py, 1.0, { hat: 'miner', hatColor: col, shirt: col === '#ff9f1c' ? '#a0522d' : '#2b5c8a', mood: come > 0.5 ? 'angry' : 'happy', arms: [[0.2 * sd + (sd < 0 ? Math.PI : 0), (sd < 0 ? Math.PI : 0) - 0.3 * sd], [Math.PI * 0.45, Math.PI * 0.5]] });
        }
      }
      const v = seg(p, wp(15), wp(15) + 0.06);
      if (v > 0) { withT(CX, CY - 40, popIn(v) * (1 + Math.sin(T * 10) * 0.04), -0.05, () => { text('VS', 0, 0, 170, '#ff4d4d', { stroke: '#fff', lw: 16, shadow: '#ff4d4d' }); }); }
    },

    office(p) {
      // ofis
      rr(400, CY + 160, 1460, 30, 8); ctx.fillStyle = '#8a5a35'; ctx.fill();
      rr(CX - 420, CY - 120, 280, 190, 12); ctx.fillStyle = '#2b3550'; ctx.fill(); rr(CX - 404, CY - 104, 248, 150, 8); ctx.fillStyle = '#7fd8ff'; ctx.fill(); rr(CX - 300, CY + 70, 40, 90, 4); ctx.fillStyle = '#2b3550'; ctx.fill();
      // uxlayotgan xodim (bosh stolda)
      withT(CX - 40, CY + 100, 1, 0, () => { rr(-80, -50, 160, 120, 40); ctx.fillStyle = '#3d7bd9'; ctx.fill(); circle(-60, -30, 46, '#f1c27d'); ctx.beginPath(); ctx.arc(-60, -30, 46, Math.PI * 1.0, Math.PI * 1.9); ctx.lineWidth = 14; ctx.strokeStyle = '#3a2a1a'; ctx.stroke(); line([[-80, -24], [-64, -22]], '#14161f', 4); line([[-50, -22], [-36, -24]], '#14161f', 4); rr(-150, 40, 200, 30, 15); ctx.fillStyle = '#3d7bd9'; ctx.fill(); });
      const caught = P > wp(7);
      if (!caught || Math.floor(T * 4) % 2) zzz(CX - 80, CY - 10, T, 1.2);
      // xo'jayin
      const b = ease(seg(p, wp(6), wp(8)));
      if (b > 0) {
        person(lerp(1980, CX + 380, b), CY + 30, 1.35, { shirt: '#22252e', tie: '#e63946', hat: 'boss', mood: 'angry', arms: [[Math.PI * 0.6, Math.PI * 0.55], [-0.4 - Math.sin(T * 10) * 0.2, -1.2]] });
        if (b >= 1) text('!!!', CX + 470, CY - 150, 70, '#ff4d4d', { stroke: '#0a1222', lw: 10 });
      }
      const s = seg(p, wp(13), wp(13) + 0.06);
      if (s > 0) withT(CX - 60, CY - 230, lerp(2.2, 1, ease(s)), -0.12, () => {
        ctx.globalAlpha = Math.min(1, s * 3);
        rr(-330, -55, 660, 110, 14); ctx.lineWidth = 10; ctx.strokeStyle = '#e63946'; ctx.stroke();
        text('ISHDAN BO‘SHATILDI', 0, 4, 52, '#e63946'); ctx.globalAlpha = 1;
      });
    },

    paid_sleep(p) {
      bed(CX - 60, CY + 220, 1.2, { blanket: '#5f7de8', hair: '#3a2a1a' });
      zzz(CX - 290, CY + 40, T, 1.4);
      for (let k = 0; k < 6; k++) {
        const a = seg(p, wp(5) + k * 0.03, wp(5) + k * 0.03 + 0.1); if (a <= 0) continue;
        const ph = (T * 0.35 + k / 6) % 1;
        ctx.save(); ctx.globalAlpha = Math.sin(ph * Math.PI) * a; bill(CX - 100 + k * 110 + Math.sin(T + k) * 20, CY + 40 - ph * 330, 0.9, Math.sin(T * 2 + k) * 0.3); ctx.restore();
      }
    },

    sleep_lab(p) {
      bed(CX - 230, CY + 260, 0.95, { blanket: '#7fd8ff', sensors: true, hair: '#6b4423' });
      // monitor
      const mx = CX + 340, my = CY - 80;
      rr(mx - 260, my - 190, 520, 360, 20); ctx.fillStyle = '#1d2230'; ctx.fill(); rr(mx - 240, my - 170, 480, 320, 12); ctx.fillStyle = '#061018'; ctx.fill();
      ctx.save(); rr(mx - 240, my - 170, 480, 320, 12); ctx.clip();
      const waves = [['EEG', '#5be37d', 3.5, 22], ['EKG', '#ff6b6b', 1.2, 0], ['NAFAS', '#7fd8ff', 0.4, 26]];
      waves.forEach(([lbl, c, f, a], k) => {
        const y0 = my - 110 + k * 100, pts = [];
        for (let x = 0; x <= 460; x += 4) {
          const tt = (x / 460) * 4 - T;
          let v = lbl === 'EKG' ? (((tt % 1.2) + 1.2) % 1.2 < 0.06 ? -60 : ((tt % 1.2) + 1.2) % 1.2 < 0.1 ? 25 : 0) : Math.sin(tt * f * 6) * a + Math.sin(tt * f * 13 + k) * a * 0.4;
          pts.push([mx - 230 + x, y0 + v]);
        }
        line(pts, c, 4); text(lbl, mx - 230, y0 - 34, 22, c, { align: 'left', weight: 700 });
      });
      ctx.restore();
      line([[CX - 360, CY + 20], [mx - 260, my + 100]], '#e63946', 4);
      text('UYQU LABORATORIYASI', mx, my - 230, 40, '#fff', { stroke: '#0a1222', lw: 8 });
    },

    museum(p) {
      // devor va pol
      ctx.fillStyle = '#ece6da'; ctx.fillRect(380, 90, 1520, 560); ctx.fillStyle = '#a58b6a'; ctx.fillRect(380, 650, 1520, 180);
      // deraza: Nyu-York silueti, quyosh chiqib-botadi
      const wx = 520, wy = 150, ww = 420, wh = 300;
      const day = seg(p, wp(6), 0.95), sunA = Math.PI * (1 - day);
      ctx.save(); rr(wx, wy, ww, wh, 10); ctx.clip();
      const skyc = day < 0.15 ? '#ff9e6b' : '#7cc8f2'; ctx.fillStyle = P < wp(6) ? '#1b2a5c' : skyc; ctx.fillRect(wx, wy, ww, wh);
      circle(wx + ww / 2 + Math.cos(sunA) * 180, wy + wh - Math.sin(sunA) * 220, 34, '#ffe066');
      for (let k = 0; k < 9; k++) { const bh = 80 + hash(k + 60) * 170; ctx.fillStyle = '#2b3550'; ctx.fillRect(wx + k * 48, wy + wh - bh, 40, bh); }
      ctx.restore(); rr(wx, wy, ww, wh, 10); ctx.lineWidth = 12; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      text('NYU-YORK', wx + ww / 2, wy + wh + 40, 30, '#5a4a3a', { weight: 800 });
      // vitrina
      const vx = CX + 260, vy = 640;
      rr(vx - 330, vy - 60, 660, 70, 10); ctx.fillStyle = '#ffffff'; ctx.fill();
      bed(vx, vy - 60, 0.85, { blanket: '#c9d3e2', hair: '#e0a85a', skin: '#f6d3a7' });
      zzz(vx - 180, vy - 230, T, 0.9, '#5a6a8a');
      ctx.save(); rr(vx - 340, vy - 400, 680, 410, 6); ctx.fillStyle = 'rgba(190,230,255,0.18)'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      line([[vx - 300, vy - 380], [vx - 200, vy - 300]], 'rgba(255,255,255,0.6)', 6); ctx.restore();
      // dori
      const pill = seg(p, wp(9), wp(9) + 0.06);
      if (pill > 0) withT(vx + 420, vy - 300, popIn(pill), 0.2, () => { rr(-30, -50, 60, 100, 10); ctx.fillStyle = '#ff9f1c'; ctx.fill(); rr(-36, -70, 72, 26, 6); ctx.fillStyle = '#fff'; ctx.fill(); text('💊', 0, 90, 50, '#fff', { weight: 400 }); });
      // tomoshabinlar siluetlari
      for (let k = 0; k < 3; k++) withT(560 + k * 170 + Math.sin(T * 0.5 + k) * 10, 830, 1, 0, () => { ctx.fillStyle = 'rgba(20,22,31,0.55)'; circle(0, -250, 40, 'rgba(20,22,31,0.55)'); rr(-50, -205, 100, 205, 40); ctx.fill(); });
      text('ZAMONAVIY SAN’AT MUZEYI', vx, 130, 38, '#5a4a3a');
    },

    artwork(p) {
      ctx.fillStyle = '#efe8dc'; ctx.fillRect(380, 90, 1520, 740);
      const z = 1 + ease(seg(p, 0, 1)) * 0.08;
      withT(CX, CY - 20, z, 0, () => {
        rr(-430, -290, 860, 560, 8); ctx.fillStyle = '#c99a2e'; ctx.fill(); rr(-400, -260, 800, 500, 4); ctx.fillStyle = '#8c6a1e'; ctx.fill(); rr(-385, -245, 770, 470, 4);
        const g = ctx.createLinearGradient(0, -245, 0, 225); g.addColorStop(0, '#d9e4f2'); g.addColorStop(1, '#a9b8cf'); ctx.fillStyle = g; ctx.fill();
        ctx.save(); rr(-385, -245, 770, 470, 4); ctx.clip();
        ctx.fillStyle = '#e6e9ef'; ctx.fillRect(-385, 60, 770, 200);
        bed(20, 150, 0.95, { blanket: '#f4f4f4', hair: '#e0a85a', skin: '#f6d3a7' });
        ctx.restore();
      });
      const a = seg(p, wp(4), wp(4) + 0.06);
      withT(CX, CY + 320, popIn(Math.max(0.001, a)), 0, () => { rr(-200, -40, 400, 80, 8); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#999'; ctx.stroke(); text('«BU KEYT»', 0, 2, 44, '#1a1a1a'); });
      for (let k = 0; k < 3; k++) { ctx.save(); ctx.globalAlpha = 0.12; ctx.beginPath(); ctx.moveTo(CX - 300 + k * 300, 90); ctx.lineTo(CX - 400 + k * 300, 700); ctx.lineTo(CX - 200 + k * 300, 700); ctx.closePath(); ctx.fillStyle = '#fff9d0'; ctx.fill(); ctx.restore(); }
    },

    subscribe(p) {
      for (let k = 0; k < 6; k++) { const a = seg(p, 0.03 + k * 0.03, 0.1 + k * 0.03); if (a > 0) icon(k, CX - 600 + k * 240, 170 + Math.sin(T * 3 + k) * 10, 0.75 * popIn(a), T); }
      const k1 = seg(p, 0, 0.08);
      withT(CX, CY - 40, popIn(k1), -0.02, () => { text('KANALNI YO‘QOTIB', 0, -40, 80, '#fff', { stroke: '#0a1222', lw: 14 }); text('QO‘YMANG!', 0, 50, 90, '#ffd23f', { stroke: '#0a1222', lw: 14, shadow: '#ffd23f' }); });
    },
  };

  // ---------- Sarlavha kartasi va kasb belgisi ----------
  function drawTitleCard() {
    const sc = EP.scenes[I]; if (sc.chapter < 0) return false;
    const ch = sc.chapter, name = EP.chapters[ch], th = THEME[ch];
    if (sc.title == null) return false;
    const end = wEnd(sc.title - 1) + 0.03;
    if (P > end + 0.06) return false;
    const kin = seg(P, 0, 0.06), kout = seg(P, end, end + 0.06);
    ctx.save(); ctx.globalAlpha = 1 - kout;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
    withT(CX, CY - 40, popIn(kin) * (1 - kout * 0.3), 0, () => {
      text(`${ch + 1}-KASB`, 0, -150, 64, th[2], { stroke: '#0a1222', lw: 12 });
      ctx.font = `900 96px ${FONT}`;
      const words = name.split(' '), lines = []; let cur = '';
      for (const w of words) { const nx = cur ? cur + ' ' + w : w; if (ctx.measureText(nx).width > 1300 && cur) { lines.push(cur); cur = w; } else cur = nx; }
      lines.push(cur);
      lines.forEach((l, k) => text(l, 0, -20 + k * 110, 96, '#fff', { stroke: '#0a1222', lw: 16 }));
      icon(ch, 0, 130 + lines.length * 110, 1, T);
    });
    ctx.restore();
    return P < end;
  }

  function drawChip() {
    const sc = EP.scenes[I]; if (sc.chapter < 0) return;
    const ch = sc.chapter, th = THEME[ch];
    ctx.save();
    ctx.font = `900 34px ${FONT}`;
    const label = EP.chapters[ch], tw = ctx.measureText(label).width;
    rr(30, 28, 120 + tw + 40, 72, 36); ctx.fillStyle = 'rgba(6,10,20,0.78)'; ctx.fill();
    circle(66, 64, 30, th[2]); text(String(ch + 1), 66, 66, 36, '#0a1222');
    text(label, 112, 66, 34, '#fff', { align: 'left' });
    // jarayon nuqtalari
    for (let k = 0; k < 6; k++) circle(56 + k * 26, 122, 8, k <= ch ? th[2] : 'rgba(255,255,255,0.25)');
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

  // ---------- Subtitr ----------
  function drawCaption() {
    const sc = EP.scenes[I], tw = TL.scenes[I].words;
    const words = (sc.subtitle || sc.text).split(/\s+/).map(w => w.replace(/\{\d+\}$/, ''));
    const CH = 8;
    let wi;
    if (tw && tw.length === words.length) { wi = 0; for (let k = 0; k < tw.length; k++) if (T >= tw[k].s - 0.03) wi = k; }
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
