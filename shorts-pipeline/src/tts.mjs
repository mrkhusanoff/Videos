// 1-bosqich: har bir sahna matnini ovozga aylantirish.
// ELEVENLABS_API_KEY bo'lsa -> ElevenLabs (/with-timestamps: har bir so'zning aniq vaqti ham olinadi);
// bo'lmasa -> sintetik "g'o'ng'illash" (faqat sinov uchun: og'iz sinxronizatsiyasi va vaqtlar ishlashini ko'rsatadi).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { run } from './util.mjs';

const API = 'https://api.elevenlabs.io/v1/text-to-speech';

export async function synthesizeScenes(episode, outDir) {
  const key = process.env.ELEVENLABS_API_KEY;
  const voice = process.env.ELEVENLABS_VOICE_ID || episode.voice?.id || 'pqHfZKP75CvOlQylNhV4';
  const model = process.env.ELEVENLABS_MODEL || episode.voice?.model || 'eleven_v4';
  const language = episode.voice?.language || 'uz';
  const settings = episode.voice?.settings || { stability: 0.5, similarity_boost: 0.75, style: 0.35 };
  const tempo = Number(process.env.VOICE_TEMPO || episode.voice?.tempo || 1);   // ffmpeg atempo (kredit sarflamaydi)
  const lead = 0.04, trail = 0.12;                                              // so'zlardan oldin/keyin qoldiriladigan sukunat
  await fs.mkdir(outDir, { recursive: true });

  if (episode.voice?.provider === 'edge') return synthesizeEdge(episode, outDir, { tempo, lead, trail });
  const mode = key ? 'elevenlabs' : 'placeholder';
  console.log(key
    ? `TTS: ElevenLabs (model=${model}, voice=${voice}, til=${language}, tempo=${tempo})`
    : 'TTS: ELEVENLABS_API_KEY topilmadi -> sintetik placeholder ovoz ishlatiladi');

  const files = [], words = [];
  for (const [n, scene] of episode.scenes.entries()) {
    const base = path.join(outDir, `scene_${String(n).padStart(2, '0')}`);
    const wav = `${base}.wav`;
    if (key) {
      // script: "cyrillic" -> matn ovozga o'zbek kirill yozuvida yuboriladi: ingliz tilli ovozlar x/h/q/r ni
      // lotin yozuvida ko'pincha yutib yuboradi, kirillda (х, ҳ, қ, р) ancha aniq aytadi. Subtitr lotinda qoladi.
      // speech: ovoz uchun alohida matn (masalan ba'zi -> ba‘zi, raqamlar so'z bilan); subtitr text/subtitle'dan olinadi
      const say = scene.speech || scene.text;
      const spoken = episode.voice?.script === 'cyrillic' ? toCyrillic(say) : say;
      const hash = crypto.createHash('sha1').update(JSON.stringify([spoken, voice, model, language, settings])).digest('hex').slice(0, 12);
      const mp3 = `${base}_${hash}.mp3`, align = `${base}_${hash}.json`;   // kesh: matn o'zgarmasa qayta pul to'lanmaydi
      if (!(await exists(mp3)) || !(await exists(align))) {
        const res = await fetch(`${API}/${voice}/with-timestamps?output_format=mp3_44100_128`, {
          method: 'POST',
          headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: spoken, model_id: model, language_code: language, voice_settings: settings }),
        });
        if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 500)}`);
        const j = await res.json();
        await fs.writeFile(mp3, Buffer.from(j.audio_base64, 'base64'));
        await fs.writeFile(align, JSON.stringify(j.alignment));
        console.log(`  ✓ ${scene.id}`);
      }
      const ws = wordsFromAlignment(JSON.parse(await fs.readFile(align, 'utf8')));
      // Boshidagi va oxiridagi ortiqcha sukunatni kesamiz, so'z vaqtlarini shunga siljitamiz
      const from = Math.max(0, ws[0].start - lead), to = ws[ws.length - 1].end + trail;
      const af = [`atrim=start=${from.toFixed(3)}:end=${to.toFixed(3)}`, 'asetpts=PTS-STARTPTS'];
      if (tempo !== 1) af.push(`atempo=${tempo}`);
      af.push('afade=t=in:d=0.02', `afade=t=out:st=${Math.max(0, (to - from) / tempo - 0.06).toFixed(3)}:d=0.06`);
      await run('ffmpeg', ['-y', '-i', mp3, '-af', af.join(','), '-ac', '1', '-ar', '44100', wav]);
      words.push(ws.map(w => ({ ...w, start: +((w.start - from) / tempo).toFixed(3), end: +((w.end - from) / tempo).toFixed(3) })));
    } else {
      const wc = scene.text.split(/\s+/).length;
      const dur = (wc * 0.40 + 0.5).toFixed(2);
      // Pushti shovqin + bo'g'in ritmidagi konvert: nutqqa o'xshash amplituda beradi
      await run('ffmpeg', ['-y', '-f', 'lavfi', '-i',
        `anoisesrc=d=${dur}:c=pink:a=0.5:seed=${n + 1}`,
        '-af', [
          'bandpass=f=550:w=500',
          `volume='0.04+0.96*pow(abs(sin(2*PI*2.6*t)*sin(2*PI*0.7*t+${n})),1.5)':eval=frame`,
          'afade=t=in:d=0.08', `afade=t=out:st=${(dur - 0.15).toFixed(2)}:d=0.15`,
          'volume=0.6',
        ].join(','),
        '-ac', '1', '-ar', '44100', wav]);
      words.push(null);
    }
    files.push(wav);
  }
  return { files, words, mode };
}

// Microsoft neyron ovozi (edge-tts): ElevenLabs kvotasi tugaganda o'zbekcha muqobil (uz-UZ-SardorNeural).
// Emotsiya sahna bo'yicha beriladi: scene.prosody = {rate: "+8%", pitch: "+4Hz", volume: "+0%"} (episode.voice dagi standartlar ustidan).
async function synthesizeEdge(episode, outDir, { tempo, lead, trail }) {
  const v = episode.voice, voice = v.id || 'uz-UZ-SardorNeural';
  console.log(`TTS: Microsoft neyron (edge-tts, voice=${voice}, tempo=${tempo})`);
  const files = [], words = [];
  for (const [n, scene] of episode.scenes.entries()) {
    const base = path.join(outDir, `scene_${String(n).padStart(2, '0')}`), wav = `${base}.wav`;
    const say = scene.speech || scene.text;
    const pr = { rate: v.rate || '+0%', pitch: v.pitch || '+0Hz', volume: v.volume || '+0%', ...(scene.prosody || {}) };
    const hash = crypto.createHash('sha1').update(JSON.stringify([say, voice, pr])).digest('hex').slice(0, 12);
    const mp3 = `${base}_${hash}.mp3`, wj = `${base}_${hash}.json`, txt = `${base}_${hash}.txt`;
    if (!(await exists(mp3)) || !(await exists(wj))) {
      await fs.writeFile(txt, say);
      await run('python3', ['-I', path.join(path.dirname(new URL(import.meta.url).pathname), 'ms_tts.py'), txt, voice, pr.rate, pr.pitch, pr.volume, mp3, wj]);
      console.log(`  ✓ ${scene.id}`);
    }
    const ws = alignTokens(say, JSON.parse(await fs.readFile(wj, 'utf8')));
    const from = Math.max(0, ws[0].start - lead), to = ws[ws.length - 1].end + trail;
    const af = [`atrim=start=${from.toFixed(3)}:end=${to.toFixed(3)}`, 'asetpts=PTS-STARTPTS'];
    if (tempo !== 1) af.push(`atempo=${tempo}`);
    af.push('afade=t=in:d=0.02', `afade=t=out:st=${Math.max(0, (to - from) / tempo - 0.06).toFixed(3)}:d=0.06`);
    await run('ffmpeg', ['-y', '-i', mp3, '-af', af.join(','), '-ac', '1', '-ar', '44100', wav]);
    words.push(ws.map(w => ({ ...w, start: +((w.start - from) / tempo).toFixed(3), end: +((w.end - from) / tempo).toFixed(3) })));
    files.push(wav);
  }
  return { files, words, mode: 'edge' };
}

// TTS so'z vaqtlarini matndagi bo'sh joy bilan ajratilgan so'zlarga moslash (tinish belgilari, «—» va h.k. saqlanadi)
function alignTokens(text, bw) {
  const times = new Array(text.length).fill(null);
  let cur = 0;
  for (const b of bw) {
    const k = text.indexOf(b.w, cur);
    if (k < 0) continue;
    for (let j = k; j < k + b.w.length; j++) times[j] = [b.start, b.end];
    cur = k + b.w.length;
  }
  const out = []; let prevEnd = 0;
  for (const m of text.matchAll(/\S+/g)) {
    const ts = times.slice(m.index, m.index + m[0].length).filter(Boolean);
    const w = ts.length ? { w: m[0], start: Math.min(...ts.map(t => t[0])), end: Math.max(...ts.map(t => t[1])) } : { w: m[0], start: prevEnd, end: prevEnd };
    out.push(w); prevEnd = w.end;
  }
  return out;
}

// ElevenLabs belgi-vaqtlari -> so'zlar [{w, start, end}]
export function wordsFromAlignment(a) {
  const out = []; let cur = null;
  a.characters.forEach((ch, i) => {
    if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = null; } return; }
    const s = a.character_start_times_seconds[i], e = a.character_end_times_seconds[i];
    if (!cur) cur = { w: '', start: s, end: e };
    cur.w += ch; cur.end = e;
  });
  if (cur) out.push(cur);
  return out;
}

// O'zbek lotin -> kirill (oddiy qoidalar; bo'sh joylar saqlanadi, shuning uchun so'zlar soni o'zgarmaydi)
export function toCyrillic(text) {
  const s = text.replace(/['ʻ`]/g, '‘');
  const pairs = [['o‘', 'ў'], ['g‘', 'ғ'], ['O‘', 'Ў'], ['G‘', 'Ғ'], ['sh', 'ш'], ['Sh', 'Ш'], ['SH', 'Ш'], ['ch', 'ч'], ['Ch', 'Ч'],
    ['yo', 'ё'], ['Yo', 'Ё'], ['yu', 'ю'], ['Yu', 'Ю'], ['ya', 'я'], ['Ya', 'Я'], ['ye', 'е'], ['Ye', 'Е']];
  const lat = 'abdefghijklmnopqrstuvxyzABDEFGHIJKLMNOPQRSTUVXYZ', cyr = 'абдефгҳижклмнопқрстувхйзАБДЕФГҲИЖКЛМНОПҚРСТУВХЙЗ';
  let out = '';
  for (let i = 0; i < s.length;) {
    const pr = pairs.find(([a]) => s.startsWith(a, i));
    if (pr) { out += pr[1]; i += pr[0].length; continue; }
    const c = s[i], prevAlpha = i > 0 && /\p{L}/u.test(s[i - 1]);
    if ((c === 'e' || c === 'E') && !prevAlpha) out += c === 'e' ? 'э' : 'Э';
    else if (c === '’') out += '';               // Nou’da -> Ноуда
    else if (c === '‘') out += 'ъ';              // tutuq belgisi
    else { const k = lat.indexOf(c); out += k >= 0 ? cyr[k] : c; }
    i++;
  }
  return out;
}

async function exists(f) { try { await fs.access(f); return true; } catch { return false; } }
