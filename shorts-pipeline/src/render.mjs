// 3-bosqich: HTML/Canvas sahnani kadr-bakadr yozib olib, FFmpeg'ga oqim sifatida uzatish.
// Kadrlar diskka yozilmaydi: JPEG'lar to'g'ridan-to'g'ri ffmpeg stdin'ga boradi.
import { spawn } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import fsp from 'node:fs/promises';
import { chromium } from 'playwright';

// Kichik lokal HTTP server: file:// dan yuklangan rasmlar canvas'ni "tainted" qiladi
// va toDataURL ishlamay qoladi, shuning uchun sahifa http://127.0.0.1 orqali ochiladi.
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.wav': 'audio/wav' };
function serve(root) {
  return new Promise(resolve => {
    const srv = http.createServer(async (req, res) => {
      const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const file = path.join(root, path.normalize(rel).replace(/^([/\\])+/, ''));
      if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
      try {
        const body = await fsp.readFile(file);
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' }).end(body);
      } catch { res.writeHead(404).end(); }
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

async function openPage(root, width, height, pagePath = 'web/index.html') {
  const browser = await launch();
  const { srv, url } = await serve(root);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('Sahifa xatosi:', e.message));
  await page.goto(`${url}/${pagePath}`);
  return { browser, page, close: async () => { await browser.close(); srv.close(); } };
}

async function launch() {
  const opts = { headless: true };
  if (process.env.CHROME_PATH) return chromium.launch({ ...opts, executablePath: process.env.CHROME_PATH });
  try { return await chromium.launch(opts); }
  catch { return chromium.launch({ ...opts, channel: 'chrome' }); }   // o'rnatilgan Google Chrome
}

export async function renderVideo({ episode, timeline, voice, outFile, root }) {
  const { width, height, fps } = episode.format;
  const { page, close } = await openPage(root, width, height, episode.page);
  const info = await page.evaluate(([episode, timeline]) => SHORTS.init({ episode, timeline }), [episode, timeline]);
  if (info.avatarPngs.length) console.log('Avatar rasmlari:', info.avatarPngs.join(', '));
  else console.log('Avatar: assets/avatar/*.png topilmadi -> chizilgan placeholder');

  const total = Math.ceil(timeline.duration * fps);
  const ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-i', voice,
    '-c:v', 'libx264', '-preset', process.env.X264_PRESET || 'medium', '-crf', '20',
    '-pix_fmt', 'yuv420p', '-r', String(fps),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
    '-shortest', '-movflags', '+faststart', outFile,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))));

  const t0 = Date.now();
  for (let f = 0; f < total; f++) {
    const b64 = await page.evaluate(t => { SHORTS.renderAt(t); return SHORTS.canvas.toDataURL('image/jpeg', 0.92); }, f / fps);
    const buf = Buffer.from(b64.slice(b64.indexOf(',') + 1), 'base64');
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (f % fps === 0) process.stdout.write(`\rKadr ${f}/${total}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  ff.stdin.end();
  await done;
  await close();
  process.stdout.write(`\rKadr ${total}/${total} — tayyor (${((Date.now() - t0) / 1000).toFixed(0)}s)\n`);
}

// Bitta kadrni PNG sifatida saqlash (tekshirish uchun): node src/build.mjs ep.json --still 12.5
export async function renderStill({ episode, timeline, t, outFile, root }) {
  const { width, height } = episode.format;
  const { page, close } = await openPage(root, width, height, episode.page);
  await page.evaluate(([episode, timeline]) => SHORTS.init({ episode, timeline }), [episode, timeline]);
  const b64 = await page.evaluate(t => { SHORTS.renderAt(t); return SHORTS.canvas.toDataURL('image/png'); }, t);
  const fs = await import('node:fs/promises');
  await fs.writeFile(outFile, Buffer.from(b64.split(',')[1], 'base64'));
  await close();
}
