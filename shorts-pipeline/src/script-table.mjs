// Ssenariy jadvali (Markdown): node src/script-table.mjs episodes/<epizod>.json
// timeline.json bo'lsa haqiqiy vaqtlar, bo'lmasa so'z soniga qarab taxminiy vaqtlar ishlatiladi.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ep = JSON.parse(await fs.readFile(process.argv[2], 'utf8'));
let tl = null;
try { tl = JSON.parse(await fs.readFile(path.join(root, 'out', ep.id, 'timeline.json'), 'utf8')); } catch {}
const MOOD = { talking: 'talking (gapiryapti)', pointing: 'pointing (ko‘rsatyapti)', surprised: 'surprised (hayron)', laughing: 'laughing (kulyapti)' };
let t = 0;
const rows = ep.scenes.map((s, n) => {
  let a, b;
  if (tl) ({ start: a, end: b } = tl.scenes[n]);
  else { a = t; b = t + s.text.split(/\s+/).length * 0.42 + 0.4; t = b; }
  const esc = x => String(x).replace(/\|/g, '\\|');
  return `| ${n + 1} | ${a.toFixed(1)}–${b.toFixed(1)} s | ${MOOD[s.avatar] || s.avatar} | ${esc(s.text)} | ${esc(s.visual || '')} | ${esc((s.subtitle || s.text).replace(/\{\d+\}/g, ''))} |`;
});
console.log(`| # | Vaqt | Personaj holati | ${ep.voice?.provider === 'kokoro' ? 'Ovoz matni (Kokoro)' : 'ElevenLabs ovoz matni'} | Ekrandagi vizual | Subtitr |\n|---|---|---|---|---|---|\n${rows.join('\n')}`);
