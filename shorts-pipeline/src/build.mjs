// To'liq zanjir:  node src/build.mjs episodes/<epizod>.json [--still 12.5,20] [--skip-video]
//   1) TTS (ElevenLabs yoki placeholder)  2) audio + timeline + amplituda
//   3) Canvas kadrlarini yozish + FFmpeg -> out/<id>/<id>.mp4
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { synthesizeScenes } from './tts.mjs';
import { buildTimeline } from './audio.mjs';
import { renderVideo, renderStill } from './render.mjs';
import { mixSfx } from './sfx.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const epFile = args.find(a => a.endsWith('.json'));
if (!epFile) { console.error('Foydalanish: node src/build.mjs episodes/<epizod>.json'); process.exit(1); }
const flag = n => { const i = args.indexOf(n); return i >= 0 ? (args[i + 1] ?? true) : null; };

const episode = JSON.parse(await fs.readFile(epFile, 'utf8'));
const outDir = path.join(root, 'out', episode.id);
await fs.mkdir(outDir, { recursive: true });

const { files, words, mode } = await synthesizeScenes(episode, path.join(outDir, 'audio'));
const { timeline, voice } = await buildTimeline(files, episode, outDir, { fps: episode.format.fps, words, gap: episode.gap ?? 0.25, tail: episode.tail ?? 1.2 });
console.log(`Audio: ${timeline.duration.toFixed(2)} s, ${timeline.scenes.length} sahna (${mode})`);
for (const s of timeline.scenes) console.log(`  ${s.id.padEnd(8)} ${s.start.toFixed(2)} → ${s.end.toFixed(2)}`);

const still = flag('--still');
if (still) {
  for (const t of String(still).split(',').map(Number)) {
    const f = path.join(outDir, `still_${t.toFixed(1)}.png`);
    await renderStill({ episode, timeline, t, outFile: f, root });
    console.log('Kadr:', f);
  }
}
if (args.includes('--sfx-only') && (episode.music || episode.scenes.some(s => s.sfx))) await mixSfx({ episode, timeline, voice, outDir });
if (!args.includes('--skip-video') && !args.includes('--sfx-only')) {
  const outFile = path.join(outDir, `${episode.id}.mp4`);
  // SFX bo'lsa: ovoz + effektlar aralashmasi (og'iz harakati baribir faqat diktor ovozidan hisoblanadi)
  const audio = (episode.music || episode.scenes.some(s => s.sfx)) ? await mixSfx({ episode, timeline, voice, outDir }) : voice;
  await renderVideo({ episode, timeline, voice: audio, outFile, root });
  console.log('Tayyor:', outFile);
}
