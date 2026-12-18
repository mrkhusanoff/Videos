// 2-bosqich: sahna audiolarini bitta trekka yig'ish, uzunliklarni o'lchash
// va har bir video kadri uchun ovoz balandligini (RMS amplituda) hisoblash.
import fs from 'node:fs/promises';
import path from 'node:path';
import { run, durationOf } from './util.mjs';

export async function buildTimeline(sceneWavs, episode, outDir, { gap = 0.25, tail = 1.2, fps = 30, words = [] } = {}) {
  const scenes = [];
  let t = 0.3;                                            // boshida qisqa pauza
  const parts = [`anullsrc=r=44100:cl=mono:d=${t}`];
  for (const [n, wav] of sceneWavs.entries()) {
    const d = await durationOf(wav);
    const pad = n === sceneWavs.length - 1 ? tail : (episode.scenes[n].pause ?? gap);
    const sc = { id: episode.scenes[n].id, start: +t.toFixed(3), end: +(t + d + pad).toFixed(3), speechEnd: +(t + d).toFixed(3) };
    const ws = words[n];
    if (ws) {
      // Subtitr so'zlari (sc.subtitle) ovoz matni bilan bir xil sonda bo'lsa, vaqtlar 1:1 ko'chiriladi
      // Subtitr so'zi "{n}" bilan tugasa, u n ta aytilgan so'zga to'g'ri keladi: "1/8{2}" = "sakkizdan bir"
      const spans = [];
      const sub = (episode.scenes[n].subtitle || episode.scenes[n].text).split(/\s+/).map(w => {
        const m = w.match(/^(.*)\{(\d+)\}$/); spans.push(m ? +m[2] : 1); return m ? m[1] : w;
      });
      const spoken = spans.reduce((a, b) => a + b, 0);
      if (spoken === ws.length) {
        let acc = 0;
        sc.words = sub.map((w, k) => {
          const a = ws[acc], z = ws[acc + spans[k] - 1]; acc += spans[k];
          return { w, s: +(t + a.start).toFixed(3), e: +(t + z.end).toFixed(3) };
        });
      } else {
        console.warn(`  ! ${sc.id}: subtitr ${spoken} so'z, ovoz ${ws.length} so'z — vaqtlar ulush bo'yicha taqsimlanadi`);
        sc.words = sub.map((w, k) => {
          const src = ws[Math.min(ws.length - 1, Math.floor(k * ws.length / sub.length))];
          return { w, s: +(t + src.start).toFixed(3), e: +(t + src.end).toFixed(3) };
        });
      }
      // Gol animatsiyasini hisob aytilgan paytga bog'lash: "Bir-nol!" / "1:0!" so'zidan biroz oldin to'p to'rga kiradi
      const goal = episode.scenes[n].goals?.[0];
      // anchorWord: qaysi so'zga bog'lash (-1 = bog'lamaslik, p ulushlari to'g'ri chiziqli qoladi)
      const k = episode.scenes[n].anchorWord ?? sub.findIndex(w => /\d+:\d+/.test(w));
      if (goal && k >= 0) {
        const at = Math.min(sc.end - 0.2, Math.max(sc.start + 0.4, sc.words[k].s - (episode.goalLead ?? 0.35)));
        sc.anchor = { t: +at.toFixed(3), p: goal.p };
      }
    }
    scenes.push(sc);
    t += d + pad;
  }
  const voice = path.join(outDir, 'voice.wav');
  // concat filter: [sukunat][s0][pauza][s1][pauza]...
  const inputs = [], filters = [];
  let idx = 0, labels = [];
  inputs.push('-f', 'lavfi', '-i', parts[0]); labels.push(`[${idx++}:a]`);
  for (const [n, wav] of sceneWavs.entries()) {
    inputs.push('-i', wav); labels.push(`[${idx++}:a]`);
    const pad = n === sceneWavs.length - 1 ? tail : (episode.scenes[n].pause ?? gap);
    inputs.push('-f', 'lavfi', '-i', `anullsrc=r=44100:cl=mono:d=${pad}`); labels.push(`[${idx++}:a]`);
  }
  filters.push(`${labels.join('')}concat=n=${labels.length}:v=0:a=1,aresample=44100[out]`);
  await run('ffmpeg', ['-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[out]', '-ac', '1', voice]);

  const duration = await durationOf(voice);
  const amp = await amplitudeEnvelope(voice, fps);
  const timeline = { duration: +duration.toFixed(3), fps, ampFps: fps, scenes, amp };
  await fs.writeFile(path.join(outDir, 'timeline.json'), JSON.stringify(timeline));
  return { timeline, voice };
}

// RMS -> 0..1 (95-persentil bo'yicha normallashtirilgan, yumshatilgan)
async function amplitudeEnvelope(file, fps) {
  const SR = 16000;
  const raw = await run('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-']);
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const hop = SR / fps, out = [];
  for (let i = 0; i * hop < pcm.length; i++) {
    let s = 0, n = 0;
    for (let j = Math.floor(i * hop); j < Math.min(pcm.length, (i + 1) * hop); j++, n++) s += pcm[j] * pcm[j];
    out.push(Math.sqrt(s / Math.max(1, n)));
  }
  const sorted = [...out].sort((a, b) => a - b);
  const ref = sorted[Math.floor(sorted.length * 0.95)] || 1;
  let prev = 0;
  return out.map(v => {
    let x = Math.min(1, v / ref);
    x = x < 0.08 ? 0 : x;                                  // shovqin darvozasi
    prev = x > prev ? prev + (x - prev) * 0.7 : prev + (x - prev) * 0.35; // tez ochilish, sekin yopilish
    return +prev.toFixed(3);
  });
}
