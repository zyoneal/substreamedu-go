// Usage: node render.mjs <out-dir> <phrase-id...> [--still]   (--still: one PNG per scene instead of a video)
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { synthesize } from './audio.mjs';
import { CUES, DURATION, FPS } from './timeline.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const args = process.argv.slice(2);
const still = args.includes('--still');
const [outDir, ...ids] = args.filter((a) => a !== '--still');
const phrases = JSON.parse(await readFile(path.join(here, 'phrases.json'), 'utf8'));
if (!outDir || !ids.length) throw new Error('Usage: node render.mjs <out-dir> <phrase-id...> [--still]');

const TYPES = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const file = path.join(root, path.normalize(new URL(req.url, 'http://x').pathname));
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch();

async function openScene(phrase, index) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/social-reels/scene.html`);
  await page.waitForFunction(() => window.seek);
  await page.evaluate(([p, i]) => window.setup(p, i), [phrase, index]);
  return page;
}
const caption = (p) => [`${p.hook.replace('\n', ' ')} ${p.hook2}`, `${p.en}: ${p.uk}`, `«${p.dialogue.join(' ')}»`,
  'Зберігай фрази з відео, фільмів і пісень у SubstreamEdu: substreamedu.com', '#англійська #вчуанглійську #англійськаонлайн #ідіоми #substreamedu'].join('\n\n');
const shoot = async (page, phrase, t, options) => {
  await page.evaluate(([time, p]) => window.seek(time, p), [t, phrase]);
  return page.screenshot(options);
};

async function renderVideo(phrase, index) {
  const sound = path.join(outDir, `${phrase.id}.wav`);
  await writeFile(sound, synthesize(index, phrase.en.split(' ').length));
  const pages = await Promise.all([0, 1, 2, 3].map(() => openScene(phrase, index)));
  const ffmpeg = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-i', sound,
    '-vf', 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-af', 'loudnorm=I=-14:TP=-1.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-t', String(DURATION), '-movflags', '+faststart',
    path.join(outDir, `${phrase.id}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const finished = once(ffmpeg, 'close');
  for (let frame = 0; frame < DURATION * FPS; frame += pages.length) {
    const batch = await Promise.all(pages.map((page, i) => shoot(page, phrase, (frame + i) / FPS, { type: 'jpeg', quality: 95 })));
    for (const [i, image] of batch.entries()) if (frame + i < DURATION * FPS && !ffmpeg.stdin.write(image)) await once(ffmpeg.stdin, 'drain');
  }
  ffmpeg.stdin.end();
  const [code] = await finished;
  await Promise.all([rm(sound), ...pages.map((page) => page.close())]);
  if (code) throw new Error(`ffmpeg exited with ${code}`);
}

try {
  await mkdir(outDir, { recursive: true });
  for (const id of ids) {
    const index = phrases.findIndex((p) => p.id === id);
    if (index < 0) throw new Error(`No phrase "${id}" in phrases.json`);
    if (!still) { await renderVideo(phrases[index], index); await writeFile(path.join(outDir, `${id}.txt`), caption(phrases[index])); console.log(`${id}.mp4`); continue; }
    const page = await openScene(phrases[index], index);
    const starts = Object.values(CUES.scenes);
    for (const [i] of starts.entries()) await shoot(page, phrases[index], (starts[i + 1] ?? DURATION) - 0.05, { path: path.join(outDir, `${id}-${i}.png`) });
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
