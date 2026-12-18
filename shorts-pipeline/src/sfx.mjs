// 2b-bosqich: ovoz effektlari (SFX). Hammasi kod bilan sintez qilinadi (mualliflik huquqi muammosiz).
// Epizod sahnasida: "sfx": [{ "type": "kick", "p": 0.4 } | { "type": "roar", "word": 5, "dur": 3, "gain": 0.8 }]
// p — sahna ichidagi ulush (gol "anchor"i hisobga olinadi), word — subtitrdagi so'z indeksi (o'sha so'z aytilgan payt).
// Natija: voice.wav + SFX (ovoz baland joylarda SFX pasaytiriladi) -> mix.wav
import fs from 'node:fs/promises';
import path from 'node:path';
import { run } from './util.mjs';

const SR = 44100;

// Sahna ulushi -> absolyut vaqt (player.js dagi sceneAt ning teskarisi)
function timeOf(sc, p) {
  const a = sc.anchor;
  if (a) return p <= a.p ? sc.start + p / a.p * (a.t - sc.start) : a.t + (p - a.p) / (1 - a.p) * (sc.end - a.t);
  return sc.start + p * (sc.end - sc.start);
}

// Deterministik tasodifiy sonlar
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; }

// --- Sintezatorlar: har biri Float32Array qaytaradi ---
function noise(n, seed, color = 'white') {
  const r = rng(seed), out = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < n; i++) {
    const w = r();
    if (color === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; out[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    else if (color === 'brown') { br = (br + 0.02 * w) / 1.02; out[i] = br * 3.5; }
    else out[i] = w;
  }
  return out;
}
function lowpass(x, fc) { const a = 1 - Math.exp(-2 * Math.PI * fc / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; } return x; }
function highpass(x, fc) { const a = Math.exp(-2 * Math.PI * fc / SR); let yp = 0, xp = 0; for (let i = 0; i < x.length; i++) { const y = a * (yp + x[i] - xp); xp = x[i]; yp = y; x[i] = y; } return x; }
const sec = d => Math.max(1, Math.round(d * SR));

function thump(f0, f1, d, decay) {
  const n = sec(d), out = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR, f = f1 + (f0 - f1) * Math.exp(-t * 18); ph += 2 * Math.PI * f / SR; out[i] = Math.sin(ph) * Math.exp(-t / decay); }
  return out;
}
function add(dst, src, at, g = 1) { const o = Math.round(at * SR); for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += src[i] * g; }

const SYNTH = {
  // stadion shovqini (uzun), oxiri keskin kesiladi
  crowd(d, seed) {
    const n = sec(d), x = highpass(lowpass(noise(n, seed, 'pink'), 1400), 180), r = rng(seed + 7);
    let m = 0.6; const fadeIn = sec(0.15);
    for (let i = 0; i < n; i++) { if (i % 2205 === 0) m = 0.55 + 0.45 * Math.abs(r()); x[i] *= 1.6 * m * Math.min(1, i / fadeIn); }
    return x;
  },
  // olomon hayqirig'i: tez ko'tariladi, sekin so'nadi
  roar(d, seed) {
    const n = sec(d), x = highpass(lowpass(noise(n, seed, 'pink'), 2600), 250);
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= 2.6 * Math.min(1, t / 0.25) * Math.exp(-Math.max(0, t - 0.6) / (d * 0.45)); }
    return x;
  },
  heartbeat(d) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0; t < d - 0.3; t += 0.82) { add(out, thump(90, 48, 0.25, 0.07), t, 1.4); add(out, thump(80, 45, 0.22, 0.06), t + 0.2, 1.0); }
    return out;
  },
  whistle() {
    const d = 0.65, n = sec(d), out = new Float32Array(n), r = rng(3); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, f = 2900 + 120 * Math.sin(2 * Math.PI * 34 * t); ph += 2 * Math.PI * f / SR; const env = Math.min(1, t / 0.02) * Math.min(1, (d - t) / 0.05); out[i] = (Math.sin(ph) * 0.5 + r() * 0.06) * env; }
    return out;
  },
  kick() {
    const k = thump(160, 55, 0.25, 0.06), c = highpass(noise(sec(0.03), 11), 2000);
    for (let i = 0; i < c.length; i++) k[i] += c[i] * 0.5 * (1 - i / c.length);
    return k;
  },
  net() {
    const n = sec(0.6), x = highpass(noise(n, 21), 900);
    for (let i = 0; i < n; i++) x[i] *= 0.7 * Math.exp(-i / SR / 0.13);
    add(x, thump(110, 60, 0.3, 0.08), 0, 0.9);
    return x;
  },
  boom(d = 1.8) {
    const n = sec(d), x = lowpass(noise(n, 31, 'brown'), 260);
    for (let i = 0; i < n; i++) x[i] *= 2.2 * Math.exp(-i / SR / 0.45);
    add(x, thump(70, 34, d, 0.5), 0, 1.3);
    for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * 1.4);
    return x;
  },
  bassdrop(d = 1.6) {
    const n = sec(d), out = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, f = 32 + 140 * Math.exp(-t * 2.8); ph += 2 * Math.PI * f / SR; out[i] = Math.tanh(1.8 * Math.sin(ph)) * Math.exp(-t / (d * 0.5)) * 0.9; }
    return out;
  },
  whoosh(d = 0.55) {
    const n = sec(d), x = noise(n, 41); let y = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, k = t / d, fc = 300 + 4000 * Math.sin(Math.PI * k), a = 1 - Math.exp(-2 * Math.PI * fc / SR); y += a * (x[i] - y); x[i] = y * Math.sin(Math.PI * k) * 0.9; }
    return x;
  },
  thunder(d = 2.2) {
    const n = sec(d), crack = highpass(noise(sec(0.08), 51), 1500), rum = lowpass(noise(n, 52, 'brown'), 180);
    for (let i = 0; i < n; i++) { const t = i / SR; rum[i] *= 3 * Math.min(1, t / 0.05) * Math.exp(-t / 0.7); }
    add(rum, crack, 0, 0.9);
    return rum;
  },
  steps(d) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0, k = 0; t < d - 0.1; t += 0.24, k++) add(out, lowpass(thump(140, 70, 0.09, 0.025), 900), t, k % 2 ? 0.55 : 0.75);
    return out;
  },
  tick(d) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0, k = 0; t < d; t += 0.5, k++) { const c = thump(k % 2 ? 1600 : 2100, 1500, 0.04, 0.008); add(out, c, t, 0.6); }
    return out;
  },
  // sekinlashtirilgan zarba: past, cho'ziq "dum" + teskari shovqin
  slowhit() {
    const d = 1.4, n = sec(d), x = new Float32Array(n), w = lowpass(noise(sec(0.5), 61), 1500);
    for (let i = 0; i < w.length; i++) w[i] *= (i / w.length) ** 2;
    add(x, w, 0, 0.7);
    add(x, thump(90, 38, 0.9, 0.3), 0.5, 1.3);
    return x;
  },
  // --- Kasblar videosi uchun qo'shimcha effektlar ---
  chime() {
    const d = 1.2, n = sec(d), out = new Float32Array(n);
    for (const [f, at] of [[1318.5, 0], [1760, 0.09], [2637, 0.18]]) {
      const o = Math.round(at * SR);
      for (let i = 0; i + o < n; i++) { const t = i / SR; out[i + o] += Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.35) * 0.4; }
    }
    return out;
  },
  hiss(d = 1) {
    const n = sec(d), x = highpass(noise(n, 71), 3500);
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= 0.6 * Math.min(1, t / 0.08) * Math.min(1, (d - t) / 0.25); }
    return x;
  },
  bubble(d = 2) {
    const n = sec(d), out = new Float32Array(n), r = rng(81);
    for (let t = 0; t < d - 0.15; t += 0.09 + Math.abs(r()) * 0.16) {
      const f0 = 300 + Math.abs(r()) * 500, m = sec(0.08); let ph = 0;
      for (let i = 0; i < m; i++) { const tt = i / SR; ph += 2 * Math.PI * f0 * (1 + tt * 12) / SR; const o = Math.round(t * SR) + i; if (o < n) out[o] += Math.sin(ph) * Math.exp(-tt / 0.025) * 0.5; }
    }
    return out;
  },
  pop() { const x = thump(700, 180, 0.12, 0.03); return x; },
  drip(d = 2) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0, k = 0; t < d - 0.2; t += 0.42, k++) { const m = sec(0.12); let ph = 0; for (let i = 0; i < m; i++) { const tt = i / SR; ph += 2 * Math.PI * (900 + 1400 * tt / 0.12 + k * 40) / SR; const o = Math.round(t * SR) + i; if (o < n) out[o] += Math.sin(ph) * Math.exp(-tt / 0.03) * 0.5; } }
    return out;
  },
  zap(d = 1.2) {
    const n = sec(d), out = new Float32Array(n), r = rng(91); let ph = 0, on = 1;
    for (let i = 0; i < n; i++) { const t = i / SR; if (i % 1800 === 0) on = Math.abs(r()) > 0.35 ? 1 : 0.15; ph += 2 * Math.PI * (120 + 60 * Math.sin(t * 40)) / SR; const saw = (ph / (2 * Math.PI)) % 1 * 2 - 1; out[i] = (saw * 0.35 + r() * 0.25) * on * Math.min(1, (d - t) / 0.1); }
    return highpass(out, 200);
  },
  coin(d = 1) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0, k = 0; t < d - 0.2; t += 0.16, k++) for (const f of [1975, 2637]) { const m = sec(0.25), o = Math.round(t * SR) + (f > 2000 ? sec(0.05) : 0); for (let i = 0; i < m && o + i < n; i++) { const tt = i / SR; out[o + i] += Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt / 0.06) * 0.3; } }
    return out;
  },
  crack() {
    const n = sec(0.35), x = highpass(noise(n, 101), 1800), r = rng(102);
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= (Math.abs(r()) > 0.97 ? 1.4 : 0.25) * Math.exp(-t / 0.07); }
    add(x, thump(400, 200, 0.08, 0.02), 0, 0.5);
    return x;
  },
  servo(d = 1) {
    const n = sec(d), out = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (220 + 160 * Math.sin(Math.PI * t / d)) / SR; out[i] = Math.sign(Math.sin(ph)) * 0.15 * Math.min(1, t / 0.05) * Math.min(1, (d - t) / 0.1); }
    return lowpass(out, 1800);
  },
  buzz() {
    const d = 0.55, n = sec(d), out = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * 110 / SR; out[i] = Math.sign(Math.sin(ph)) * 0.3 * (t < 0.22 || t > 0.3 ? 1 : 0) * Math.min(1, (d - t) / 0.05); }
    return lowpass(out, 1500);
  },
  engine(d = 3) {
    const n = sec(d), out = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR; ph += 2 * Math.PI * (48 + 18 * Math.min(1, t / 1.5)) / SR; out[i] = (Math.sin(ph) + 0.5 * Math.sin(ph * 2)) * 0.35 * Math.min(1, t / 0.3) * Math.min(1, (d - t) / 0.5); }
    const x = lowpass(noise(n, 111, 'brown'), 300); for (let i = 0; i < n; i++) out[i] += x[i] * 0.6 * Math.min(1, (d - i / SR) / 0.5);
    return out;
  },
  waves(d = 5) {
    const n = sec(d), x = lowpass(noise(n, 121, 'pink'), 900);
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= 1.4 * (0.35 + 0.65 * Math.pow(Math.sin(Math.PI * t / 2.6) ** 2, 1.5)) * Math.min(1, t / 0.6) * Math.min(1, (d - t) / 0.8); }
    return x;
  },
  thud() { const x = thump(150, 60, 0.3, 0.07); add(x, lowpass(noise(sec(0.05), 131), 800), 0, 0.6); return x; },
  crickets(d = 5) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0; t < d - 0.4; t += 0.75) for (let k = 0; k < 3; k++) { const m = sec(0.035), o = Math.round((t + k * 0.06) * SR); for (let i = 0; i < m && o + i < n; i++) out[o + i] += Math.sin(2 * Math.PI * 4400 * i / SR) * 0.18 * Math.sin(Math.PI * i / m); }
    return out;
  },
  squish(d = 2) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0, k = 0; t < d - 0.2; t += 0.38, k++) add(out, lowpass(thump(260 - k * 10, 120, 0.12, 0.04), 700), t, 0.6);
    return out;
  },
  snore(d = 2.5) {
    const n = sec(d), x = lowpass(noise(n, 141, 'brown'), 400); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, c = (t % 1.6) / 1.6, env = c < 0.55 ? Math.sin(Math.PI * c / 0.55) : 0; ph += 2 * Math.PI * 70 / SR; x[i] = (x[i] * 2 + Math.sin(ph) * 0.3) * env * (0.5 + 0.5 * Math.sign(Math.sin(ph * 0.5))); }
    return x;
  },
  beep(d = 4) {
    const n = sec(d), out = new Float32Array(n);
    for (let t = 0; t < d - 0.2; t += 0.9) { const m = sec(0.1), o = Math.round(t * SR); for (let i = 0; i < m && o + i < n; i++) out[o + i] += Math.sin(2 * Math.PI * 1000 * i / SR) * 0.25 * Math.min(1, (m - i) / 200); }
    return out;
  },
};

// Fon musiqasi: kod bilan sintez qilingan yengil lo-fi akkordlar + bas + yumshoq zarb (mualliflik huquqi muammosiz)
// mood: "dark" — dramatik hikoya uchun: sekin minor akkordlar (Am F Dm E), past drone va og'ir zarb, hi-hat yo'q
function darkBed(n) {
  const out = new Float32Array(n), bar = 60 / 70 * 4;
  const prog = [[45, 57, 60, 64], [41, 57, 60, 65], [38, 57, 62, 65], [40, 56, 59, 64]];
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  for (let b = 0; b * bar < n / SR; b++) {
    const t0 = b * bar, o0 = Math.round(t0 * SR), m = Math.min(sec(bar + 1.2), n - o0);
    prog[b % 4].forEach((note, j) => {
      const f = mf(note), amp = j === 0 ? 0.11 : 0.04;
      for (let i = 0; i < m; i++) { const t = i / SR, e = Math.min(1, t / 1.2) * Math.min(1, (bar + 1.2 - t) / 1.2);
        out[o0 + i] += (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * f * 2.003 * t) + (j ? 0.15 * Math.sin(2 * Math.PI * f * 0.997 * t) : 0)) * amp * e; }
    });
    add(out, thump(70, 38, 0.6, 0.15), t0, 0.5);
    add(out, thump(70, 38, 0.6, 0.15), t0 + bar * 0.625, 0.3);
  }
  return out;
}

function musicBed(n, seed = 7) {
  const out = new Float32Array(n), bpm = 96, beat = 60 / bpm, bar = beat * 4;
  const prog = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]];   // Am7 Fmaj7 Cmaj7 G7
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  const total = n / SR;
  for (let b = 0; b * bar < total; b++) {
    const ch = prog[b % 4], t0 = b * bar, m = Math.min(sec(bar + 0.6), n - Math.round(t0 * SR));
    for (const note of ch) { const f = mf(note); for (let i = 0; i < m; i++) { const t = i / SR; const o = Math.round(t0 * SR) + i; if (o >= n) break; out[o] += (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * 0.05 * Math.min(1, t / 0.4) * Math.exp(-t / 2.4); } }
    const fb = mf(ch[0] - 12);
    for (let q = 0; q < 4; q++) {
      const tb = t0 + q * beat, ob = Math.round(tb * SR);
      if (q % 2 === 0) add(out, thump(110, 50, 0.25, 0.08), tb, 0.35);
      else { const h = highpass(noise(sec(0.06), seed + b * 4 + q), 5000); for (let i = 0; i < h.length; i++) h[i] *= Math.exp(-i / SR / 0.02); add(out, h, tb, 0.25); }
      for (let i = 0; i < sec(beat) && ob + i < n; i++) { const t = i / SR; out[ob + i] += Math.sin(2 * Math.PI * fb * t) * 0.12 * Math.exp(-t / 0.35); }
    }
  }
  return out;
}

export async function mixSfx({ episode, timeline, voice, outDir }) {
  const raw = await run('ffmpeg', ['-v', 'error', '-i', voice, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
  const v = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const fx = new Float32Array(v.length);
  let count = 0;
  for (const [n, scene] of episode.scenes.entries()) {
    const sc = timeline.scenes[n];
    for (const e of scene.sfx || []) {
      const at = e.word != null && sc.words?.[e.word] ? sc.words[e.word].s + (e.offset ?? 0) : timeOf(sc, e.p ?? 0) + (e.offset ?? 0);
      const d = e.dur ?? (e.until != null ? timeOf(sc, e.until) - at : e.untilWord != null && sc.words?.[e.untilWord] ? sc.words[e.untilWord].s - at : 2);
      const gen = SYNTH[e.type]; if (!gen) { console.warn('  ! noma\'lum SFX:', e.type); continue; }
      add(fx, gen(Math.max(0.05, d), 1000 + n * 17 + count), Math.max(0, at), e.gain ?? 0.5);
      count++;
    }
  }
  // Ducking: diktor gapirganda SFX pasayadi (lekin yo'qolmaydi)
  const win = sec(0.03); let env = 0;
  const out = new Int16Array(v.length);
  const fxGain = episode.sfxGain ?? 0.55;
  const bed = episode.music ? (episode.music.mood === 'dark' ? darkBed(v.length) : musicBed(v.length)) : null, bedGain = episode.music?.gain ?? 0.1;
  if (bed) for (let i = 0; i < v.length; i++) { const t = i / SR, f = Math.min(1, t / 1.5, (v.length / SR - t) / 2.5); fx[i] += bed[i] * bedGain / fxGain * Math.max(0, f); }
  for (let i = 0; i < v.length; i++) {
    const a = Math.abs(v[i]);
    env = a > env ? env + (a - env) * 0.02 : env + (a - env) / (win * 6);
    const duck = 1 - 0.55 * Math.min(1, env * 6);
    const s = Math.tanh((v[i] * 1.0 + fx[i] * fxGain * duck) * 1.1) * 0.95;
    out[i] = Math.round(s * 32767);
  }
  const file = path.join(outDir, 'mix.wav');
  await fs.writeFile(file, wav16(out));
  console.log(`SFX: ${count} ta effekt -> ${file}`);
  return file;
}

function wav16(pcm) {
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40);
  Buffer.from(pcm.buffer).copy(b, 44);
  return b;
}
