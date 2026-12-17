// Shorts sahnasi: taktik maydon + avatar + subtitr.
// Deterministik: renderAt(t) faqat t (soniya) ga bog'liq, shuning uchun
// Playwright har bir kadrni aniq vaqtda chizdira oladi.

(() => {
  const W = 1080, H = 1920;
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const FONT = 'Inter, "DejaVu Sans", sans-serif';

  // ---------- Layout (Shorts xavfsiz zonalari hisobga olingan) ----------
  const PITCH = { x: 140, y: 310, w: 800 };
  PITCH.h = Math.round(PITCH.w * 105 / 68);          // 68 x 105 m nisbat
  // frame: 'circle' (doira) yoki 'card' (to'rtburchak kartochka, butun personaj ko'rinadi)
  const LAYOUTS = {
    circle: { avatar: { x: 205, y: 1520, r: 150 }, caption: { x: 380, bottom: 1660, w: 650 } },
    card:   { avatar: { x: 30, y: 1250, w: 340, h: 396 }, caption: { x: 395, bottom: 1646, w: 655 } },
  };
  let AVATAR, CAPTION;

  let EP = null, TL = null, IMG = {}, KIT = {};

  // ---------- Yordamchi funksiyalar ----------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const lerp2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
  const P = ([mx, my]) => [PITCH.x + mx / 68 * PITCH.w, PITCH.y + my / 105 * PITCH.h];
  const S = m => m / 68 * PITCH.w;

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ---------- Vaqt -> sahna ----------
  function sceneAt(t) {
    const sc = TL.scenes;
    for (let i = 0; i < sc.length; i++) if (t < sc[i].end || i === sc.length - 1) {
      const s = sc[i], a = s.anchor;
      // anchor: sahna ichidagi animatsiya vaqtini bo'lakli-chiziqli cho'zish (gol aynan hisob aytilganda)
      if (a) return { i, p: t < a.t
        ? clamp(a.p * (t - s.start) / Math.max(0.001, a.t - s.start))
        : clamp(a.p + (1 - a.p) * (t - a.t) / Math.max(0.001, s.end - a.t)) };
      return { i, p: clamp((t - s.start) / Math.max(0.001, s.end - s.start)) };
    }
  }

  function ampAt(t) {
    const a = TL.amp; if (!a || !a.length) return 0;
    const f = t * TL.ampFps, i = Math.floor(f);
    const v0 = a[clamp(i, 0, a.length - 1)], v1 = a[clamp(i + 1, 0, a.length - 1)];
    return lerp(v0, v1, f - i);
  }

  // ---------- O'yinchilar ----------
  // Sahnada "setup" bo'lsa, maydon shu holatga qayta o'rnatiladi (yangi epizod/gol).
  // Aks holda oldingi sahnalarning "moves" lari ketma-ket qo'llanadi.
  function lastSetup(i) {
    for (let k = i; k >= 0; k--) if (EP.scenes[k].setup) return k;
    return -1;
  }

  function stateAtSceneStart(i) {
    const k0 = lastSetup(i), pos = {};
    if (k0 < 0) for (const [id, p] of Object.entries(EP.players)) pos[id] = p.pos;
    else Object.assign(pos, EP.scenes[k0].setup);
    for (let k = Math.max(0, k0); k < i; k++) for (const [id, v] of Object.entries(EP.scenes[k].moves || {})) if (id in pos) pos[id] = v;
    return pos;
  }

  function playerPos(id, i, p) {
    const from = stateAtSceneStart(i)[id];
    if (!from) return null;
    const mv = EP.scenes[i].moves || {};
    const to = mv[id] || from;
    const win = EP.scenes[i].moveWindow || [0, 1];
    return lerp2(from, to, ease(clamp((p - win[0]) / (win[1] - win[0]))));
  }

  function ballHolderBefore(i) {
    const k0 = lastSetup(i);
    let h = k0 < 0 ? EP.ballStart : EP.scenes[k0].ballStart ?? null;
    for (let k = Math.max(0, k0); k < i; k++) for (const e of EP.scenes[k].ball || []) h = e.to;
    return h;
  }

  const resolve = (ref, i, p) => Array.isArray(ref) ? ref : playerPos(ref, i, p);
  const offsetBall = ([x, y]) => [x + 1.2, y - 1.4];
  const LIFT = { pass: 1, cross: 3.2, shot: 0.6, header: 0.3 };

  function bez(a, b, curve, k) {
    if (!curve) return lerp2(a, b, k);
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const c = [mx - dy / L * curve, my + dx / L * curve];
    const u = 1 - k;
    return [u * u * a[0] + 2 * u * k * c[0] + k * k * b[0], u * u * a[1] + 2 * u * k * c[1] + k * k * b[1]];
  }

  function ballPos(i, p) {
    const evs = EP.scenes[i].ball || [];
    let holder = ballHolderBefore(i);
    for (const e of evs) {
      const [a, b] = e.p;
      if (p < a) break;
      if (p <= b) {
        const k = (p - a) / (b - a);
        if (e.type === 'dribble') return { pos: offsetBall(resolve(e.to, i, p)) };
        const start = resolve(e.from, i, a);
        const end = Array.isArray(e.to) ? e.to : playerPos(e.to, i, b);
        const fast = e.type === 'shot' || e.type === 'header';
        const kk = fast ? k * k * (3 - 2 * k) : ease(k);
        return { pos: bez(start, end, e.curve, kk), lift: Math.sin(Math.PI * k) * (e.lift ?? LIFT[e.type] ?? 1) };
      }
      holder = e.to;
    }
    if (holder == null) return null;
    if (Array.isArray(holder)) return { pos: holder };
    const hp = resolve(holder, i, p);
    return hp ? { pos: offsetBall(hp) } : null;
  }

  // ---------- Hisob ----------
  // scene.header: sarlavhani shu sahnadan boshlab almashtiradi (masalan 1-o'yin -> 2-o'yin);
  // scene.scoreStart: hisob shu sahnadan qaytadan sanaladi
  const headerAt = i => { let h = EP.header; for (let k = 0; k <= i; k++) if (EP.scenes[k].header) h = { ...EP.header, ...EP.scenes[k].header }; return h; };
  function scoreAt(i, p) {
    let k0 = 0;
    for (let k = 0; k <= i; k++) if (EP.scenes[k].scoreStart) k0 = k;
    const s = { ...(EP.scenes[k0].scoreStart || EP.header.startScore) };
    let last = null;
    for (let k = k0; k <= i; k++) for (const g of goalsOf(k)) {
      if (k < i || p >= g.p) { s[g.team] += 1; last = { k, g }; }
    }
    return { s, last };
  }
  const goalsOf = k => EP.scenes[k].goals || (EP.scenes[k].goalAt != null ? [{ p: EP.scenes[k].goalAt, team: 'home' }] : []);

  // ---------- Chizish: fon va sarlavha ----------
  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1222'); g.addColorStop(1, '#060a14');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function drawHeader(t, i, p) {
    const h = headerAt(i), sc = EP.scenes[i];
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0, 0, W, 10);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(0, 0, W * clamp(t / TL.duration), 10);

    ctx.font = `800 30px ${FONT}`;
    const tw = ctx.measureText(h.tag).width + 44;
    rr(60, 70, tw, 56, 28); ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.fillStyle = '#0a1222'; ctx.textBaseline = 'middle'; ctx.fillText(h.tag, 82, 99);
    const minute = sc.minute || h.minute;
    if (minute) {
      ctx.font = `900 30px ${FONT}`;
      const mw = ctx.measureText(minute).width + 40;
      rr(60 + tw + 14, 70, mw, 56, 28); ctx.fillStyle = '#e63946'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(minute, 60 + tw + 34, 99);
    }

    ctx.fillStyle = '#fff'; ctx.font = `900 60px ${FONT}`;
    ctx.textBaseline = 'alphabetic'; ctx.fillText(h.title, 60, 200);
    ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.font = `600 30px ${FONT}`;
    ctx.fillText(h.subtitle, 60, 246);

    // Hisob
    const { s, last } = scoreAt(i, p);
    const justScored = last && last.k === i ? p - last.g.p : 9;
    const pulse = 1 + 0.15 * Math.max(0, 1 - justScored * 4);
    ctx.save(); ctx.translate(880, 150); ctx.scale(pulse, pulse);
    rr(-150, -55, 300, 110, 24); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 26px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(h.home.code, -105, 0); ctx.fillText(h.away.code, 105, 0);
    ctx.font = `900 54px ${FONT}`; ctx.fillStyle = '#fff';
    ctx.fillText(`${s.home} : ${s.away}`, 0, 2);
    ctx.restore();
    if (h.firstLeg) {
      const ah = h.firstLeg.home + s.home, aa = h.firstLeg.away + s.away;
      ctx.font = `700 26px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = ah > aa ? '#ffd23f' : 'rgba(255,255,255,0.6)';
      ctx.fillText(`${h.aggregateLabel || 'Umumiy'}: ${ah} : ${aa}`, 880, 238);
    } else if (h.note) {
      ctx.font = `700 26px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd23f'; ctx.fillText(h.note, 880, 238);
    }
    ctx.textAlign = 'left';
  }

  // ---------- Maydon ----------
  let pitchCache = null;
  function drawPitch() {
    if (!pitchCache) {
      pitchCache = document.createElement('canvas'); pitchCache.width = W; pitchCache.height = H;
      const c = pitchCache.getContext('2d');
      const { x, y, w, h } = PITCH;
      c.save();
      c.beginPath(); c.roundRect(x - 20, y - 20, w + 40, h + 40, 28); c.clip();
      for (let k = 0; k < 14; k++) {
        c.fillStyle = k % 2 ? '#1d6b3a' : '#1a6235';
        c.fillRect(x - 20, y - 20 + k * (h + 40) / 14, w + 40, (h + 40) / 14 + 1);
      }
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 4;
      const L = (a, b) => { c.beginPath(); c.moveTo(...P(a)); c.lineTo(...P(b)); c.stroke(); };
      const R = (x0, y0, x1, y1) => { const [ax, ay] = P([x0, y0]), [bx, by] = P([x1, y1]); c.strokeRect(ax, ay, bx - ax, by - ay); };
      R(0, 0, 68, 105); L([0, 52.5], [68, 52.5]);
      c.beginPath(); c.arc(...P([34, 52.5]), S(9.15), 0, Math.PI * 2); c.stroke();
      for (const top of [true, false]) {
        const yy = v => top ? v : 105 - v;
        R(13.84, yy(0), 54.16, yy(16.5)); R(24.84, yy(0), 43.16, yy(5.5));
        c.beginPath(); c.arc(...P([34, yy(11)]), 5, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
        // jarima maydoni yoyi
        const a = Math.acos(5.5 / 9.15);
        c.beginPath();
        if (top) c.arc(...P([34, 11]), S(9.15), Math.PI / 2 - a, Math.PI / 2 + a);
        else c.arc(...P([34, 94]), S(9.15), -Math.PI / 2 - a, -Math.PI / 2 + a);
        c.stroke();
        const [gx, gy] = P([30.34, yy(0)]); c.fillStyle = 'rgba(255,255,255,0.9)';
        c.fillRect(gx, top ? gy - 14 : gy, S(7.32), 14);
      }
      c.beginPath(); c.arc(...P([34, 52.5]), 5, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    }
    ctx.drawImage(pitchCache, 0, 0);
  }

  function drawZones(i, p, t) {
    for (const z of EP.scenes[i].zones || []) {
      const [a, b] = z.p; if (p < a || p > b) continue;
      const k = clamp((p - a) / 0.08);
      const [cx, cy] = P([z.x, z.y]);
      const pulse = 1 + 0.05 * Math.sin(t * 6);
      ctx.save(); ctx.globalAlpha = k;
      ctx.beginPath(); ctx.ellipse(cx, cy, S(z.rx) * pulse, S(z.ry) * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,210,63,0.20)'; ctx.fill();
      ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 40;
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 5; ctx.stroke(); ctx.setLineDash([]);
      if (z.label) {
        ctx.font = `900 30px ${FONT}`;
        const tw = ctx.measureText(z.label).width + 32;
        const lx = clamp(cx - tw / 2, PITCH.x + 10, PITCH.x + PITCH.w - tw - 10);
        const ly = z.labelBelow ? cy + S(z.ry) + 14 : cy - S(z.ry) - 60;
        rr(lx, ly, tw, 46, 12); ctx.fillStyle = '#ffd23f'; ctx.fill();
        ctx.fillStyle = '#0a1222'; ctx.textBaseline = 'middle'; ctx.fillText(z.label, lx + 16, ly + 24);
      }
      ctx.restore();
    }
  }

  function arrow(pts, k, color, dashed) {
    const n = Math.max(2, Math.round(pts.length * k));
    const sp = pts.slice(0, n).map(P);
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 6; ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([16, 12]);
    ctx.beginPath(); ctx.moveTo(...sp[0]); for (const q of sp.slice(1)) ctx.lineTo(...q); ctx.stroke(); ctx.setLineDash([]);
    const [bx, by] = sp[sp.length - 1], [ax, ay] = sp[sp.length - 2];
    const ang = Math.atan2(by - ay, bx - ax);
    ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.lineTo(bx - 26 * Math.cos(ang - 0.45), by - 26 * Math.sin(ang - 0.45));
    ctx.lineTo(bx - 26 * Math.cos(ang + 0.45), by - 26 * Math.sin(ang + 0.45));
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // Joriy (va setup bo'lmasa oldingi) sahnalardagi uzatma chiziqlari
  function drawPassLines(i, p) {
    const k0 = Math.max(lastSetup(i), i - 2, 0);
    for (let k = k0; k <= i; k++) {
      for (const e of EP.scenes[k].ball || []) {
        if (e.type === 'dribble') continue;
        const [a, b] = e.p;
        if (k === i && p < a) continue;
        const prog = k === i ? clamp((p - a) / (b - a)) : 1;
        const alpha = k === i ? 1 : clamp(1 - ((i - k) + p) * 0.45, 0.15, 1);
        const start = resolve(e.from, k, a);
        const end = Array.isArray(e.to) ? e.to : playerPos(e.to, k, b);
        if (!start || !end) continue;
        const pts = []; for (let s = 0; s <= 24; s++) pts.push(bez(start, end, e.curve, s / 24));
        ctx.save(); ctx.globalAlpha = alpha;
        const shot = e.type === 'shot' || e.type === 'header';
        arrow(pts, prog, shot ? '#ff4d6d' : '#ffd23f', !shot);
        ctx.restore();
      }
    }
  }

  // Forma: 'stripes' (vertikal chiziqlar) yoki 'center' (markazda bitta chiziq)
  function kitDisc(x, y, r, c) {
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = c.fill; ctx.fill();
    ctx.clip();
    if (c.pattern === 'stripes') {
      const n = 5, sw = (2 * r) / n;
      for (let s = 0; s < n; s++) { ctx.fillStyle = s % 2 ? c.stripe : c.fill; ctx.fillRect(x - r + s * sw, y - r, sw + 0.5, 2 * r); }
    } else if (c.pattern === 'center') {
      ctx.fillStyle = c.edge || '#fff'; ctx.fillRect(x - r * 0.36, y - r, r * 0.72, 2 * r);
      ctx.fillStyle = c.stripe; ctx.fillRect(x - r * 0.26, y - r, r * 0.52, 2 * r);
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = 5; ctx.strokeStyle = c.ring || '#fff'; ctx.stroke();
  }

  function drawPlayers(i, p) {
    const sc = EP.scenes[i], involved = new Set(sc.labels || []);
    for (const e of sc.ball || []) { if (typeof e.from === 'string') involved.add(e.from); if (typeof e.to === 'string') involved.add(e.to); }
    const start = stateAtSceneStart(i);
    const ids = Object.keys(start).filter(id => EP.players[id]).sort((a, b) => (involved.has(a) ? 1 : 0) - (involved.has(b) ? 1 : 0));
    for (const id of ids) {
      const pl = EP.players[id], c = EP.teams[pl.team];
      const [x, y] = P(playerPos(id, i, p));
      ctx.beginPath(); ctx.ellipse(x, y + 26, 26, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      kitDisc(x, y, 30, c);
      if (pl.num != null) {
        ctx.font = `900 28px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(pl.num, x, y + 1);
        ctx.fillStyle = c.text || '#fff'; ctx.fillText(pl.num, x, y + 1);
      }
      if (pl.name && involved.has(id)) {
        ctx.font = `800 24px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const tw = ctx.measureText(pl.name).width + 20;
        rr(x - tw / 2, y + 38, tw, 34, 10); ctx.fillStyle = 'rgba(6,10,20,0.8)'; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(pl.name, x, y + 56);
      }
      ctx.textAlign = 'left';
    }
  }

  function drawBall(i, p) {
    const b = ballPos(i, p); if (!b) return;
    const [x, y] = P(b.pos);
    const lift = (b.lift || 0) * 14;
    ctx.beginPath(); ctx.ellipse(x, y + 12, 12, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - lift, 14 + lift * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#111'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - lift, 5, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
  }

  function drawGoalFlash(i, p) {
    for (const g of goalsOf(i)) {
      if (p < g.p) continue;
      const k = (p - g.p) / Math.max(0.05, 1 - g.p);
      const a = k < 0.1 ? k / 0.1 : clamp(1 - (k - 0.65) / 0.35);
      const away = g.team === 'away';
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = away ? 'rgba(230,57,70,0.18)' : 'rgba(255,210,63,0.18)';
      ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
      const sc = 1 + 0.25 * Math.max(0, 1 - k * 5);
      ctx.translate(W / 2, PITCH.y + PITCH.h * 0.42); ctx.scale(sc, sc); ctx.rotate(-0.06);
      const label = g.label || 'GOL!';
      ctx.font = `900 ${label.length > 6 ? 150 : 200}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 18; ctx.strokeStyle = '#0a1222'; ctx.strokeText(label, 0, 0);
      ctx.fillStyle = away ? '#ff5a67' : '#ffd23f'; ctx.fillText(label, 0, 0);
      if (g.sub) {
        ctx.font = `900 60px ${FONT}`; ctx.lineWidth = 12;
        ctx.strokeText(g.sub, 0, 130); ctx.fillStyle = '#fff'; ctx.fillText(g.sub, 0, 130);
      }
      ctx.restore();
    }
  }

  function dimPitch(alpha) {
    ctx.fillStyle = `rgba(6,10,20,${alpha})`;
    rr(PITCH.x - 20, PITCH.y - 20, PITCH.w + 40, PITCH.h + 40, 28); ctx.fill();
  }

  // Katta sarlavha kartochkasi (intro / kontekst / yakun)
  function drawCard(i, p) {
    const c = EP.scenes[i].card; if (!c) return;
    const k = ease(clamp(p / 0.12));
    dimPitch(0.72 * k);
    ctx.save(); ctx.globalAlpha = k; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let y = PITCH.y + (c.top ?? (c.kits ? 170 : 330));
    if (c.kicker) {
      ctx.font = `800 34px ${FONT}`; ctx.fillStyle = '#ffd23f'; ctx.fillText(c.kicker, W / 2, y); y += 50 + (c.titleSize || 96) * 0.55;
    }
    ctx.font = `900 ${c.titleSize || 96}px ${FONT}`; ctx.fillStyle = '#fff';
    for (const ln of [].concat(c.title ?? [])) { ctx.fillText(ln, W / 2, y); y += (c.titleSize || 96) * 1.1; }
    if (c.sub) {
      y += 20; ctx.font = `700 40px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (const ln of [].concat(c.sub)) { ctx.fillText(ln, W / 2, y); y += 54; }
    }
    if (c.crest) {
      const k2 = ease(clamp((p - 0.08) / 0.14));
      ctx.save(); ctx.globalAlpha = k * k2; drawCrest(W / 2, y + 20 + c.crest.size * 120, c.crest.size * lerp(0.6, 1, k2), c.crest); ctx.restore();
    }
    if (c.kits) {
      // Jamoa formalari (foydalanuvchi rasmlari)
      const kw = 300, kh = 400, gap = 60, top = y + 40;
      c.kits.forEach((name, n) => {
        const im = KIT[name]; if (!im) return;
        const x0 = W / 2 - kw - gap / 2 + n * (kw + gap);
        const slide = (1 - ease(clamp((p - 0.1 - n * 0.08) / 0.15))) * 80;
        ctx.save(); ctx.translate(0, slide);
        rr(x0, top, kw, kh, 26); ctx.fillStyle = '#fff'; ctx.fill(); ctx.save(); ctx.clip();
        const s = Math.max(kw / im.width, kh / im.height);
        ctx.drawImage(im, x0 + kw / 2 - im.width * s / 2, top + kh / 2 - im.height * s / 2, im.width * s, im.height * s);
        ctx.restore(); ctx.restore();
      });
      if (c.vs) {
        ctx.font = `900 64px ${FONT}`; ctx.lineWidth = 10; ctx.strokeStyle = '#0a1222';
        ctx.strokeText(c.vs, W / 2, top + kh / 2); ctx.fillStyle = '#ffd23f'; ctx.fillText(c.vs, W / 2, top + kh / 2);
      }
    }
    ctx.restore(); ctx.textAlign = 'left';
  }

  function drawSummary(i, p) {
    const s = EP.scenes[i]; if (!s.summary) return;
    if (!s.card) dimPitch(0.6 * ease(clamp(p / 0.08)));
    s.summary.forEach((txt, n) => {
      const k = ease(clamp((p - 0.05 - n * 0.08) / 0.12));
      if (k <= 0) return;
      const y = PITCH.y + (s.summaryTop ?? 300) + n * 130;
      ctx.save(); ctx.globalAlpha = k; ctx.translate(lerp(-300, 0, k), 0);
      ctx.font = `900 58px ${FONT}`;
      const tw = ctx.measureText(txt).width + 60;
      rr(W / 2 - tw / 2, y, tw, 96, 22); ctx.fillStyle = 'rgba(6,10,20,0.88)'; ctx.fill();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, W / 2, y + 50); ctx.restore();
    });
  }

  // Kichik banner (masalan "YANA 3 GOL KERAK")
  function drawBadge(i, p, t) {
    const b = EP.scenes[i].badge; if (!b) return;
    const a = b.word != null ? startP(i, b) : (b.p || [0, 1])[0], z = (b.p || [0, 1])[1]; if (p < a || p > z) return;
    const k = ease(clamp((p - a) / 0.06));
    ctx.save(); ctx.globalAlpha = k;
    const y = b.y ?? PITCH.y + PITCH.h * 0.62;
    ctx.translate(W / 2, y); ctx.scale(1 + 0.03 * Math.sin(t * 8), 1 + 0.03 * Math.sin(t * 8));
    ctx.font = `900 54px ${FONT}`;
    const tw = ctx.measureText(b.text).width + 70;
    rr(-tw / 2, -48, tw, 96, 48); ctx.fillStyle = b.color || '#e63946'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.text, 0, 3);
    if (b.icon === 'comment') drawCommentIcon(-tw / 2 - 70, -4, t);
    if (b.icon === 'bell') drawBell(-tw / 2 - 72, -2, t);
    if (b.tap) {
      // Barmoq tugmani bosadi: tugma bir zum qorayadi
      const tp = (t * 0.9) % 1, down = tp > 0.45 && tp < 0.6;
      const hx = tw / 2 - 40, hy = 20 + (down ? 0 : 30 * Math.min(1, Math.abs(tp - 0.52) * 5));
      if (down) { rr(-tw / 2, -48, tw, 96, 48); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill(); }
      // bosish to'lqini
      if (tp > 0.45) { const r = (tp - 0.45) * 260; ctx.beginPath(); ctx.arc(hx, 10, r, 0, Math.PI * 2); ctx.lineWidth = 6; ctx.strokeStyle = `rgba(255,255,255,${Math.max(0, 1 - (tp - 0.45) * 2)})`; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(hx, hy + 10, 22, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#0a1222'; ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- Subtitr (so'zma-so'z ajratish) ----------
  function drawCaption(i, p, t) {
    const sc = EP.scenes[i], tw = TL.scenes[i].words;
    // "1/8{2}": {n} belgisi faqat vaqt uchun (audio.mjs), ekranda ko'rinmaydi
    const words = (sc.subtitle || sc.text).split(/\s+/).map(w => w.replace(/\{\d+\}$/, ''));
    const CH = 5;
    let wi;
    if (tw && tw.length === words.length) {
      // ElevenLabs so'z vaqtlari: aytilayotgan so'z sariq, so'zlar orasida oxirgisi yonib turadi
      wi = 0; for (let k = 0; k < tw.length; k++) if (t >= tw[k].s - 0.03) wi = k;
    } else wi = Math.min(words.length - 1, Math.floor(p * 1.06 * words.length));
    const c0 = Math.floor(wi / CH) * CH, chunk = words.slice(c0, c0 + CH);
    ctx.save();
    ctx.font = `900 50px ${FONT}`; ctx.textBaseline = 'alphabetic';
    const lines = [[]]; let lw = 0; const maxW = CAPTION.w - 60, sp = ctx.measureText(' ').width;
    chunk.forEach((w, n) => {
      const ww = ctx.measureText(w).width;
      if (lw + ww > maxW && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
      lines[lines.length - 1].push({ w, n: c0 + n, ww }); lw += ww + sp;
    });
    const lh = 64, boxH = lines.length * lh + 50, top = CAPTION.bottom - boxH;
    rr(CAPTION.x, top, CAPTION.w, boxH, 26); ctx.fillStyle = 'rgba(6,10,20,0.86)'; ctx.fill();
    lines.forEach((ln, li) => {
      let x = CAPTION.x + 30;
      for (const o of ln) {
        const on = o.n === wi;
        ctx.fillStyle = on ? '#ffd23f' : o.n < wi ? '#ffffff' : 'rgba(255,255,255,0.55)';
        ctx.fillText(o.w, x, top + 25 + 48 + li * lh); x += o.ww + sp;
      }
    });
    ctx.restore();
  }

  // ---------- Avatar ----------
  function drawAvatar(t, i, p) {
    const state = EP.scenes[i].avatar || 'talking';
    const amp = ampAt(t);
    const cfg = EP.avatar || {};
    const png = IMG[state + (amp > 0.35 && IMG[state + '_open'] ? '_open' : '')] || IMG[state];
    if (png && cfg.frame === 'card') return drawAvatarCard(png, state, amp, t, cfg);
    drawAvatarCircle(png, state, amp, t);
  }

  // Foydalanuvchi rasmi kartochkada: bosh harakati, ovozga mos "nafas", og'iz qoplamasi
  function drawAvatarCard(img, state, amp, t, cfg) {
    const { x, y, w, h } = AVATAR;
    const bob = Math.sin(t * 2.2) * 3 + amp * 8;
    ctx.save();
    // ovoz to'lqini ramkasi
    rr(x - 8 - amp * 10, y - 8 - amp * 10, w + 16 + amp * 20, h + 16 + amp * 20, 34);
    ctx.fillStyle = `rgba(255,210,63,${0.18 + amp * 0.45})`; ctx.fill();
    rr(x - 6, y - 6, w + 12, h + 12, 30); ctx.fillStyle = '#ffd23f'; ctx.fill();
    rr(x, y, w, h, 26); ctx.save(); ctx.clip();
    const sc = 1.04 + amp * 0.025;
    const tilt = Math.sin(t * 1.3) * 0.012 + (state === 'laughing' ? Math.sin(t * 16) * 0.02 * amp : 0);
    const iw = w * sc, ih = iw * img.height / img.width;
    ctx.translate(x + w / 2, y + h / 2 - bob + (ih - h) * 0.0); ctx.rotate(tilt);
    ctx.drawImage(img, -iw / 2, -ih / 2 + 6, iw, ih);
    // og'iz: ovoz balandligiga qarab ochilib-yopiladi (gapirish/ko'rsatish holatlarida)
    const m = (cfg.mouth || {})[state];
    if (m) {
      const open = clamp(amp * 1.3);
      if (open > 0.04) {
        const mx = -iw / 2 + m[0] * iw, my = -ih / 2 + 6 + m[1] * ih, mw = m[2] * iw;
        ctx.beginPath(); ctx.ellipse(mx, my + open * mw * 0.12, mw / 2 * (0.85 + open * 0.1), mw * (0.05 + open * 0.15), 0, 0, Math.PI * 2);
        ctx.fillStyle = '#461414'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(mx, my - mw * 0.02, mw / 2 * 0.8, mw * 0.05, 0, 0, Math.PI); ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
      }
    }
    ctx.restore();
    // pastki ism plashkasi
    if (cfg.name) {
      ctx.font = `900 30px ${FONT}`; const tw = ctx.measureText(cfg.name).width + 36;
      rr(x + w / 2 - tw / 2, y + h - 26, tw, 50, 25); ctx.fillStyle = '#e63946'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(cfg.name, x + w / 2, y + h + 0);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function drawAvatarCircle(png, state, amp, t) {
    const { x, y, r } = AVATAR;
    const bob = Math.sin(t * 2.2) * 4 + amp * 10;
    const tilt = Math.sin(t * 1.3) * 0.03 + (state === 'laughing' ? Math.sin(t * 18) * 0.05 * amp : 0);
    ctx.save();
    ctx.beginPath(); ctx.arc(x, y, r + 10, 0, Math.PI * 2); ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#16213a'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r + 18 + amp * 22, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255,210,63,${0.15 + amp * 0.5})`; ctx.lineWidth = 6; ctx.stroke();
    if (png) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      ctx.translate(x, y - bob); ctx.rotate(tilt); const sc = 1 + amp * 0.03; ctx.scale(sc, sc);
      const s = (r * 2.1) / Math.max(png.width, png.height);
      ctx.drawImage(png, -png.width * s / 2, -png.height * s / 2 + 20, png.width * s, png.height * s);
      ctx.restore(); return;
    }
    // Placeholder personaj (canvas'da chizilgan)
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#2b3f6b';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.8, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(x - 22, y + r * 0.42); ctx.lineTo(x + 22, y + r * 0.42); ctx.lineTo(x, y + r * 0.75); ctx.fill();
    if (state === 'pointing') {
      const wave = Math.sin(t * 5) * 0.08;
      ctx.save(); ctx.translate(x + r * 0.45, y + r * 0.6); ctx.rotate(-0.9 + wave);
      ctx.fillStyle = '#2b3f6b'; rr(0, -18, r * 0.75, 36, 18); ctx.fill();
      ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(r * 0.78, 0, 20, 0, Math.PI * 2); ctx.fill();
      rr(r * 0.78, -6, 34, 12, 6); ctx.fill();
      ctx.restore();
    }
    ctx.translate(x, y - 20 - bob); ctx.rotate(tilt);
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.48, r * 0.56, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b2416';
    ctx.beginPath(); ctx.ellipse(0, -r * 0.4, r * 0.5, r * 0.24, 0, Math.PI, 0); ctx.fill();
    const blink = (t % 3.7) < 0.12 ? 0.15 : 1;
    const eyeR = state === 'surprised' ? 13 : 10;
    ctx.fillStyle = '#1a1a1a'; ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      if (state === 'laughing') {
        ctx.beginPath(); ctx.arc(s * 26, -8, 11, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.ellipse(s * 26, -8, eyeR * 0.8, eyeR * blink, 0, 0, Math.PI * 2); ctx.fill();
      }
      const browY = state === 'surprised' ? -42 - amp * 6 : -32 - amp * 4;
      ctx.beginPath(); ctx.moveTo(s * 14, browY + (state === 'surprised' ? -2 : 2)); ctx.lineTo(s * 40, browY); ctx.stroke();
    }
    const open = clamp(amp * 1.25);
    ctx.fillStyle = '#5a1a1a';
    if (state === 'surprised') {
      ctx.beginPath(); ctx.ellipse(0, 42, 12 + open * 6, 10 + open * 20, 0, 0, Math.PI * 2); ctx.fill();
    } else if (state === 'laughing') {
      ctx.beginPath(); ctx.moveTo(-34, 30); ctx.quadraticCurveTo(0, 62 + open * 26, 34, 30); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(-26, 30, 52, 7);
    } else {
      ctx.beginPath(); ctx.ellipse(0, 40, 24, 3 + open * 20, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Qo'shimcha effektlar (ixtiyoriy, epizod JSON'dagi maydonlar bilan yoqiladi) ----------
  // So'z indeksi yoki ulush (p) -> sahna ichidagi ulush. Kalit so'zlar ovoz bilan bir vaqtda chiqishi uchun.
  function pOfWord(i, k) {
    const s = TL.scenes[i], w = s.words && s.words[Math.min(k, s.words.length - 1)];
    if (!w) return null;
    const a = s.anchor, t = w.s;
    if (a) return t < a.t ? a.p * (t - s.start) / Math.max(0.001, a.t - s.start) : a.p + (1 - a.p) * (t - a.t) / Math.max(0.001, s.end - a.t);
    return (t - s.start) / Math.max(0.001, s.end - s.start);
  }
  const startP = (i, e) => e.word != null ? (pOfWord(i, e.word) ?? e.p ?? 0) : (e.p ?? 0);

  // Kamera: cam: [[p, x, y, zoom], ...] (metrda). Maydon ichida yaqin plan / umumiy plan almashinadi.
  function cameraAt(i, p) {
    const c = EP.scenes[i].cam; if (!c || !c.length) return null;
    if (p <= c[0][0]) return c[0].slice(1);
    for (let k = 1; k < c.length; k++) if (p <= c[k][0]) {
      const a = c[k - 1], b = c[k], e = ease(clamp((p - a[0]) / Math.max(0.001, b[0] - a[0])));
      return [lerp(a[1], b[1], e), lerp(a[2], b[2], e), lerp(a[3], b[3], e)];
    }
    return c[c.length - 1].slice(1);
  }
  function applyCamera(i, p) {
    const cam = cameraAt(i, p); if (!cam) return false;
    const [cx, cy, z] = cam, [px, py] = P([cx, cy]);
    const zx = PITCH.x + PITCH.w / 2, zy = PITCH.y + PITCH.h / 2;
    ctx.save();
    rr(PITCH.x - 20, PITCH.y - 20, PITCH.w + 40, PITCH.h + 40, 28); ctx.clip();
    ctx.fillStyle = '#123d22'; ctx.fillRect(PITCH.x - 20, PITCH.y - 20, PITCH.w + 40, PITCH.h + 40);
    ctx.translate(zx, zy); ctx.scale(z, z); ctx.translate(-px, -py);
    return true;
  }

  // Futbolka silueti (neon yoritilgan)
  function drawShirt(x, y, s, c, glow) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s / 100, s / 100);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(-28, -50); ctx.quadraticCurveTo(0, -36, 28, -50); ctx.lineTo(62, -36); ctx.lineTo(84, -2);
      ctx.lineTo(60, 12); ctx.lineTo(48, -6); ctx.lineTo(46, 58); ctx.lineTo(-46, 58); ctx.lineTo(-48, -6);
      ctx.lineTo(-60, 12); ctx.lineTo(-84, -2); ctx.lineTo(-62, -36); ctx.closePath();
    };
    ctx.shadowColor = glow; ctx.shadowBlur = 50; path(); ctx.fillStyle = c.fill; ctx.fill(); ctx.shadowBlur = 0;
    ctx.save(); path(); ctx.clip();
    if (c.pattern === 'stripes') for (let k = -5; k < 6; k += 2) { ctx.fillStyle = c.stripe; ctx.fillRect(k * 16, -60, 16, 130); }
    ctx.restore();
    path(); ctx.lineWidth = 6; ctx.strokeStyle = glow; ctx.stroke();
    ctx.restore();
  }

  // Klub nishoni: faqat forma ranglaridan yasalgan qalqon + klub nomi (haqiqiy logotip emas)
  function drawCrest(x, y, s, c) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const path = () => {
      ctx.beginPath(); ctx.moveTo(-90, -110); ctx.lineTo(90, -110); ctx.lineTo(90, 10);
      ctx.quadraticCurveTo(90, 85, 0, 125); ctx.quadraticCurveTo(-90, 85, -90, 10); ctx.closePath();
    };
    path(); ctx.fillStyle = c.fill; ctx.shadowColor = c.glow || c.ring || '#fff'; ctx.shadowBlur = 45; ctx.fill(); ctx.shadowBlur = 0;
    ctx.save(); path(); ctx.clip();
    if (c.pattern === 'stripes') for (let k = -5; k < 6; k += 2) { ctx.fillStyle = c.stripe; ctx.fillRect(k * 18, -120, 18, 260); }
    else if (c.pattern === 'center') {
      ctx.fillStyle = c.edge || '#fff'; ctx.fillRect(-34, -120, 68, 260);
      ctx.fillStyle = c.stripe; ctx.fillRect(-24, -120, 48, 260);
    } else if (c.stripe) { ctx.fillStyle = c.stripe; ctx.fillRect(-120, -110, 240, 26); }
    ctx.fillStyle = 'rgba(6,10,20,0.82)'; ctx.fillRect(-120, -28, 240, 64);
    ctx.restore();
    path(); ctx.lineWidth = 9; ctx.strokeStyle = c.ring || '#fff'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    const name = c.name || '';
    ctx.font = `900 ${name.length > 5 ? 34 : 46}px ${FONT}`; ctx.fillText(name, 0, 5);
    if (c.sub) { ctx.font = `800 20px ${FONT}`; ctx.fillStyle = c.subColor || c.ring || '#fff'; ctx.fillText(c.sub, 0, 70); }
    ctx.restore();
  }

  // Chaqmoq: ekran oq bo'lib chaqnaydi + siniq chiziq
  function drawLightning(i, p) {
    for (const lp of EP.scenes[i].lightning || []) {
      const k = (p - lp) / 0.035; if (k < 0 || k > 1) continue;
      const a = k < 0.3 ? 1 : 1 - (k - 0.3) / 0.7;
      ctx.save(); ctx.globalAlpha = 0.55 * a; ctx.fillStyle = '#eaf2ff'; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.shadowColor = '#9fc4ff'; ctx.shadowBlur = 40; ctx.lineWidth = 9;
      let x = 300 + (lp * 7919 % 1) * 480, y = PITCH.y - 40; ctx.beginPath(); ctx.moveTo(x, y);
      for (let n = 1; n <= 7; n++) { x += Math.sin(n * 12.9898 + lp * 78.233) * 70; y += 95; ctx.lineTo(x, y); }
      ctx.stroke(); ctx.restore();
    }
  }

  // LED tablo (hook): kamera keskin yaqinlashadi
  function drawBoard(i, p, t) {
    const c = EP.scenes[i].card, b = c && c.board; if (!b) return;
    const z = lerp(0.55, 1, ease(clamp((p - 0.06) / 0.14))) * (1 + 0.012 * Math.sin(t * 7));
    const cy = PITCH.y + 470;
    ctx.save(); ctx.translate(W / 2, cy); ctx.scale(z, z); ctx.globalAlpha = clamp(p / 0.06);
    rr(-390, -150, 780, 300, 36); ctx.fillStyle = '#05070d'; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = '#e63946'; ctx.shadowColor = '#ff2d3d'; ctx.shadowBlur = 40; ctx.stroke(); ctx.shadowBlur = 0;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // board.seq: [{word|p, score, sub}] — tablo hisobi ovoz bilan almashadi (0:1 -> 3:1)
    let cur = b, flash = 9;
    for (const e of b.seq || []) { const a = startP(i, e); if (p >= a) { cur = { ...b, ...e }; flash = p - a; } }
    ctx.font = `800 52px ${FONT}`; ctx.fillStyle = b.homeColor || '#ff6b75'; ctx.fillText(b.home, -260, -10);
    ctx.fillStyle = b.awayColor || '#7fb2ff'; ctx.fillText(b.away, 260, -10);
    const fz = 1 + 0.35 * Math.max(0, 1 - flash * 14);
    ctx.save(); ctx.scale(fz, fz);
    ctx.font = `900 190px ${FONT}`; ctx.fillStyle = flash < 0.03 ? '#ffffff' : '#ffd23f'; ctx.shadowColor = '#ffb100'; ctx.shadowBlur = 36 + 60 * Math.max(0, 1 - flash * 10);
    ctx.fillText(cur.score, 0, 8); ctx.shadowBlur = 0; ctx.restore();
    if (cur.sub) { ctx.font = `800 32px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText(cur.sub, 0, 118); }
    ctx.restore();
    for (const [n, cr] of (c.crests || []).entries()) {
      const k = ease(clamp((p - 0.12 - n * 0.05) / 0.12));
      ctx.save(); ctx.globalAlpha = k;
      drawCrest(W / 2 + (n ? 1 : -1) * lerp(420, 230, k), cy + 330, 1, cr);
      ctx.restore();
    }
    for (const [n, sh] of (c.shirts || []).entries()) {
      const k = ease(clamp((p - 0.12 - n * 0.05) / 0.12));
      ctx.save(); ctx.globalAlpha = k;
      drawShirt(W / 2 + (n ? 1 : -1) * lerp(420, 230, k), cy + 330, 190, sh, sh.glow);
      ctx.restore();
    }
    if (c.vs) {
      ctx.save(); ctx.globalAlpha = ease(clamp((p - 0.25) / 0.1));
      ctx.font = `900 72px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = '#0a1222'; ctx.strokeText(c.vs, W / 2, cy + 330);
      ctx.fillStyle = '#ffd23f'; ctx.fillText(c.vs, W / 2, cy + 330); ctx.restore();
    }
  }

  // Ikki ustunli taqqoslash: "Nazorat — Liverpulda" vs "Natija — Portuda"
  function drawVersus(i, p) {
    const v = EP.scenes[i].versus; if (!v) return;
    const top = PITCH.y + (EP.scenes[i].versusTop ?? 420);
    v.forEach((c, n) => {
      const k = ease(clamp((p - 0.04 - n * 0.12) / 0.14)); if (k <= 0) return;
      const x = W / 2 + (n ? 1 : -1) * 222, w = 340, h = 430;
      ctx.save(); ctx.globalAlpha = k; ctx.translate(x, top + (1 - k) * 120);
      rr(-w / 2, 0, w, h, 30); ctx.fillStyle = 'rgba(6,10,20,0.9)'; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = c.color; ctx.shadowColor = c.color; ctx.shadowBlur = 30; ctx.stroke(); ctx.shadowBlur = 0;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `800 34px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText(c.label, 0, 60);
      ctx.font = `900 112px ${FONT}`; ctx.fillStyle = c.color; ctx.fillText(c.big, 0, 200);
      ctx.font = `900 46px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText(c.team, 0, 330);
      if (c.small) { ctx.font = `700 28px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillText(c.small, 0, 385); }
      ctx.restore();
    });
    const k = ease(clamp((p - 0.3) / 0.1));
    if (k > 0 && EP.scenes[i].versusVs) {
      ctx.save(); ctx.globalAlpha = k; ctx.font = `900 52px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 10; ctx.strokeStyle = '#0a1222'; ctx.strokeText('VS', W / 2, top + 215);
      ctx.fillStyle = '#ffd23f'; ctx.fillText('VS', W / 2, top + 215); ctx.restore();
    }
  }

  // Yirik kalit so'zlar: pops: [{word|p, text, color, dur, y}]
  function drawPops(i, p, t) {
    for (const e of EP.scenes[i].pops || []) {
      const a = startP(i, e), d = e.dur ?? 0.3;
      if (p < a || p > a + d) continue;
      const k = (p - a) / d;
      const sc = k < 0.12 ? lerp(1.8, 1, ease(k / 0.12)) : 1 + 0.02 * Math.sin(t * 10);
      const al = k > 0.85 ? (1 - k) / 0.15 : 1;
      ctx.save(); ctx.globalAlpha = al; ctx.translate(W / 2, e.y ?? PITCH.y + 190); ctx.scale(sc, sc); ctx.rotate(e.rot ?? -0.04);
      const size = e.size ?? (e.text.length > 10 ? 96 : 130);
      ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = size * 0.16; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0a1222'; ctx.strokeText(e.text, 0, 0);
      ctx.fillStyle = e.color || '#ffd23f'; ctx.shadowColor = e.color || '#ffd23f'; ctx.shadowBlur = 24; ctx.fillText(e.text, 0, 0);
      ctx.restore();
    }
  }

  // Taymer: clock: {from, to, p:[a,b], hot} — daqiqalar sanaladi, "hot" dan keyin qizarib lipillaydi
  function drawClock(i, p, t) {
    const c = EP.scenes[i].clock; if (!c) return;
    const [a, b] = c.p || [0, 1]; if (p < a || p > b) return;
    const k = clamp((p - a) / Math.max(0.001, (c.count ?? 0.5) * (b - a)));
    const m = Math.round(lerp(c.from, c.to, ease(k)));
    const hot = m >= (c.hot ?? 85);
    const fade = clamp((p - a) / 0.03) * clamp((b - p) / 0.04);
    const pulse = hot ? 1 + 0.06 * Math.max(0, Math.sin(t * 9)) : 1;
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(W / 2, PITCH.y + 120); ctx.scale(pulse, pulse);
    rr(-170, -70, 340, 140, 30); ctx.fillStyle = hot ? '#b3101e' : 'rgba(6,10,20,0.9)'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = hot ? '#ff5a67' : '#ffd23f'; if (hot) { ctx.shadowColor = '#ff2d3d'; ctx.shadowBlur = 40; } ctx.stroke(); ctx.shadowBlur = 0;
    ctx.font = `900 100px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.fillText(`${m}'`, 0, 6); ctx.restore();
  }

  // Olovli iz: harakatlanayotgan o'yinchilar ortidan
  function drawTrails(i, p) {
    const sc = EP.scenes[i]; if (!sc.trails) return;
    const start = stateAtSceneStart(i);
    for (const id of Object.keys(sc.moves || {})) {
      const pl = EP.players[id]; if (!pl || !start[id]) continue;
      if (sc.trailTeams && !sc.trailTeams.includes(pl.team)) continue;
      const a = P(start[id]), b = P(playerPos(id, i, p));
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 8) continue;
      const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
      const warm = sc.trails === '#ff3b1f';   // qizil jamoa: olovli (to'q sariq -> qizil), boshqalar: bir rangli neon iz
      g.addColorStop(0, warm ? 'rgba(255,170,0,0)' : sc.trails + '00'); g.addColorStop(0.6, warm ? 'rgba(255,140,0,0.6)' : sc.trails + '88'); g.addColorStop(1, sc.trails);
      ctx.save(); ctx.strokeStyle = g; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.shadowColor = sc.trails; ctx.shadowBlur = 26;
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.restore();
    }
  }

  // Gol paytida stadion ranglari bilan "portlash" (goal.color) va kadr silkinishi (goal.shake)
  function drawBurst(i, p) {
    for (const g of goalsOf(i)) {
      if (!g.color || p < g.p) continue;
      const k = (p - g.p) / 0.25; if (k > 1) continue;
      ctx.save(); ctx.globalAlpha = (1 - k) * 0.7;
      const r = lerp(100, 1500, ease(k));
      const gr = ctx.createRadialGradient(W / 2, PITCH.y + PITCH.h * 0.4, 0, W / 2, PITCH.y + PITCH.h * 0.4, r);
      gr.addColorStop(0, g.color); gr.addColorStop(0.6, g.color + '88'); gr.addColorStop(1, g.color + '00');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
  }
  function shakeAt(i, p, t) {
    for (const g of goalsOf(i)) if (g.shake && p >= g.p && p < g.p + 0.08) {
      const k = 1 - (p - g.p) / 0.08;
      return [Math.sin(t * 91) * 14 * k, Math.cos(t * 77) * 10 * k];
    }
    return [0, 0];
  }
  // Sekinlashtirish vinyeti: slowmo: [a, b]
  function drawSlowmo(i, p) {
    const s = EP.scenes[i].slowmo; if (!s || p < s[0] || p > s[1]) return;
    const k = clamp((p - s[0]) / 0.04) * clamp((s[1] - p) / 0.04);
    ctx.save(); ctx.globalAlpha = k;
    const g = ctx.createRadialGradient(W / 2, PITCH.y + PITCH.h / 2, 200, W / 2, PITCH.y + PITCH.h / 2, 900);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = g; ctx.fillRect(PITCH.x - 20, PITCH.y - 20, PITCH.w + 40, PITCH.h + 40);
    ctx.font = `900 40px ${FONT}`; ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText('SLOW-MO ▶▶', PITCH.x + PITCH.w - 20, PITCH.y + 20); ctx.restore();
  }
  // Qo'ng'iroqcha (obuna): tebranadi
  function drawBell(x, y, t) {
    ctx.save(); ctx.translate(x, y - 30); ctx.rotate(Math.sin(t * 12) * 0.3);
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(-30, 40); ctx.quadraticCurveTo(-28, -8, 0, -12); ctx.quadraticCurveTo(28, -8, 30, 40); ctx.lineTo(38, 50); ctx.lineTo(-38, 50); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 58, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -16, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Izoh belgisi (CTA): badge.icon === 'comment'
  function drawCommentIcon(x, y, t) {
    ctx.save(); ctx.translate(x, y + Math.sin(t * 6) * 6);
    rr(-46, -38, 92, 70, 20); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-18, 30); ctx.lineTo(-30, 54); ctx.lineTo(4, 30); ctx.closePath(); ctx.fill();
    for (let n = 0; n < 3; n++) {
      const on = Math.floor(t * 4) % 3 === n;
      ctx.beginPath(); ctx.arc(-24 + n * 24, -3, on ? 9 : 7, 0, Math.PI * 2); ctx.fillStyle = on ? '#e63946' : '#0a1222'; ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Asosiy kadr ----------
  function renderAt(t) {
    t = clamp(t, 0, TL.duration);
    const { i, p } = sceneAt(t);
    const [sx, sy] = shakeAt(i, p, t);
    ctx.save(); if (sx || sy) ctx.translate(sx, sy);
    drawBackground();
    drawHeader(t, i, p);
    drawPitch();
    const cam = applyCamera(i, p);
    if (cam) drawPitch();
    drawZones(i, p, t);
    drawTrails(i, p);
    drawPassLines(i, p);
    drawPlayers(i, p);
    drawBall(i, p);
    if (cam) ctx.restore();
    drawSlowmo(i, p);
    drawBurst(i, p);
    drawGoalFlash(i, p);
    drawClock(i, p, t);
    drawCard(i, p);
    drawBoard(i, p, t);
    drawVersus(i, p);
    drawSummary(i, p);
    drawPops(i, p, t);
    drawBadge(i, p, t);
    drawLightning(i, p);
    ctx.restore();
    drawCaption(i, p, t);
    drawAvatar(t, i, p);
    if (EP.note) {
      ctx.font = `500 22px ${FONT}`; ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.textAlign = 'center'; ctx.fillText(EP.note, W / 2, 1765); ctx.textAlign = 'left';
    }
  }

  function loadImg(src) {
    return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  }

  async function init({ episode, timeline, assetBase = '../' }) {
    EP = episode; TL = timeline;
    EP.header.startScore = EP.header.startScore || { home: EP.header.home.score || 0, away: EP.header.away.score || 0 };
    const cfg = EP.avatar || {};
    const L = LAYOUTS[cfg.frame] || LAYOUTS.circle;
    AVATAR = L.avatar; CAPTION = L.caption;
    const dir = assetBase + (cfg.dir || 'assets/avatar') + '/';
    for (const s of ['talking', 'surprised', 'pointing', 'laughing']) {
      for (const suf of ['', '_open']) {
        const im = await loadImg(`${dir}${s}${suf}.png`);
        if (im) IMG[s + suf] = im;
      }
    }
    for (const [name, src] of Object.entries(EP.kits || {})) {
      const im = await loadImg(assetBase + src); if (im) KIT[name] = im;
    }
    if (document.fonts) await document.fonts.ready;
    renderAt(0);
    return { duration: TL.duration, avatarPngs: Object.keys(IMG), kits: Object.keys(KIT) };
  }

  window.SHORTS = { init, renderAt, canvas };
})();
