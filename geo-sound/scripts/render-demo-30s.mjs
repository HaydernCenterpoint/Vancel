import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { GeoSoundEngine } from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_PLAYGROUND = path.join(ROOT, 'dist-playground');
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function createStaticServer(rootDir) {
  return http.createServer(async (req, res) => {
    try {
      const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
      const fullPath = path.resolve(rootDir, rel);
      if (!fullPath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const data = await fs.readFile(fullPath);
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
}

function loadPuppeteer() {
  const pkgPath = path.resolve(ROOT, '..', 'PDoomVideo', 'package.json');
  const req = createRequire(pkgPath);
  return req('puppeteer-core');
}

function decodeDataUrl(dataUrl) {
  const idx = dataUrl.indexOf(',');
  return Buffer.from(dataUrl.slice(idx + 1), 'base64');
}

async function runFfmpegPipe({ fps, wavPath, outPath, totalFrames, getFrameBuffer }) {
  const args = [
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-r', String(fps),
    '-i', '-',
    '-i', wavPath,
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', 'fast',
    '-crf', '18',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    '-af', 'loudnorm=I=-14.0:TP=-1.5:LRA=6.5',
    '-shortest',
    '-y',
    outPath,
  ];
  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (c) => (stderr += c.toString()));

  const exitPromise = new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}\n${stderr.slice(-1500)}`));
    });
  });

  for (let f = 0; f < totalFrames; f++) {
    const buf = await getFrameBuffer(f);
    if (!proc.stdin.write(buf)) {
      await new Promise((r) => proc.stdin.once('drain', r));
    }
    if ((f + 1) % 180 === 0 || f + 1 === totalFrames) {
      console.log(`Rendered frame ${f + 1}/${totalFrames}`);
    }
  }
  proc.stdin.end();
  await exitPromise;
}

async function main() {
  const isSheet = process.argv.includes('--sheet');
  const outMp4 = path.join(ROOT, 'renders', 'geo-sound-30s.mp4');
  const outWav = path.join(ROOT, 'renders', 'geo-sound-30s-sfx.wav');
  const outAudit = path.join(ROOT, 'renders', 'geo-sound-30s-audit.json');
  const outSheet = path.join(ROOT, 'out', 'geo-sound-30s_sheet.jpg');

  await fs.mkdir(path.dirname(outMp4), { recursive: true });
  await fs.mkdir(path.dirname(outSheet), { recursive: true });

  const server = createStaticServer(DIST_PLAYGROUND);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const puppeteer = loadPuppeteer();
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    page.on('pageerror', (err) => console.error('[demo30 pageerror]', err));

    await page.goto(`${baseUrl}/index.html?demo30=1`, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => Boolean(window.__geoDemo && window.__geoDemo.ready), { timeout: 25000 });

    const { duration, fps } = await page.evaluate(() => ({
      duration: window.__geoDemo.duration,
      fps: window.__geoDemo.fps,
    }));
    const totalFrames = Math.round(duration * fps);

    if (isSheet) {
      const sheetFrames = Array.from({ length: 16 }, (_, i) =>
        Math.min(totalFrames - 1, Math.round((i / 15) * (totalFrames - 1)))
      );
      const sheetDataUrl = await page.evaluate((targets) => {
        const cols = 4, rows = 4, cellW = 480, cellH = 270;
        const sheet = document.createElement('canvas');
        sheet.width = cols * cellW;
        sheet.height = rows * cellH;
        const sctx = sheet.getContext('2d');
        sctx.fillStyle = '#08080a';
        sctx.fillRect(0, 0, sheet.width, sheet.height);

        const imgCanvas = document.createElement('canvas');
        imgCanvas.width = 1920;
        imgCanvas.height = 1080;

        for (let i = 0; i < targets.length; i++) {
          const f = targets[i];
          const url = window.__geoDemo.renderFrame(f);
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = col * cellW;
          const y = row * cellH;

          // Draw synchronously from three-canvas + hud-overlay directly
          const gl = document.getElementById('three-canvas');
          const hud = document.getElementById('hud-overlay');
          sctx.drawImage(gl, x, y, cellW, cellH);
          sctx.drawImage(hud, x, y, cellW, cellH);
          sctx.strokeStyle = 'rgba(255,255,255,0.16)';
          sctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);

          sctx.fillStyle = 'rgba(8,8,12,0.75)';
          sctx.fillRect(x + 8, y + 8, 66, 22);
          sctx.fillStyle = '#e5c07b';
          sctx.font = '600 13px ui-monospace, Consolas, monospace';
          sctx.textBaseline = 'middle';
          sctx.fillText(`${(f / 60).toFixed(2)}s`, x + 15, y + 19);
        }
        return sheet.toDataURL('image/jpeg', 0.92);
      }, sheetFrames);

      await fs.writeFile(outSheet, decodeDataUrl(sheetDataUrl));
      console.log(`Wrote 4x4 contact sheet -> ${path.relative(ROOT, outSheet)}`);

      const events = await page.evaluate(() => window.__geoDemo.getEvents());
      const engine = new GeoSoundEngine({ realtime: false, seed: 2026 });
      const mix = engine.renderOffline({ duration, events });
      await fs.writeFile(outWav, mix.wav);
      await fs.writeFile(outAudit, JSON.stringify({ eventCount: mix.eventCount, audit: mix.audit }, null, 2));
      console.log(`Wrote offline audio check -> ${path.relative(ROOT, outWav)} (events=${mix.eventCount}, pass=${mix.audit.pass})`);
    } else {
      // Pipe all 1800 frames to ffmpeg; collect events after full simulation
      // First render frames in browser, then synthesize deterministic WAV in Node before finalizing?
      // Wait: ffmpeg needs WAV input concurrently OR we pre-collect events or mux in 2 quick steps!
      // Step A: render video-only frames to temp mp4 while collecting events; Step B: synthesize WAV + fast mux!
      const tmpVid = path.join(ROOT, 'renders', '_geo30_video_tmp.mp4');
      const vidArgs = [
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-r', String(fps),
        '-i', '-',
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-preset', 'fast',
        '-crf', '18',
        '-y',
        tmpVid,
      ];
      const proc = spawn('ffmpeg', vidArgs, { stdio: ['pipe', 'inherit', 'pipe'] });
      let stderr = '';
      proc.stderr.on('data', (c) => (stderr += c.toString()));
      const vidDone = new Promise((res, rej) => {
        proc.on('error', rej);
        proc.on('close', (code) => (code === 0 ? res() : rej(new Error(stderr.slice(-1500)))));
      });

      for (let f = 0; f < totalFrames; f++) {
        const dataUrl = await page.evaluate((idx) => window.__geoDemo.renderFrame(idx), f);
        const buf = decodeDataUrl(dataUrl);
        if (!proc.stdin.write(buf)) {
          await new Promise((r) => proc.stdin.once('drain', r));
        }
        if ((f + 1) % 180 === 0 || f + 1 === totalFrames) {
          console.log(`Rendered frame ${f + 1}/${totalFrames}`);
        }
      }
      proc.stdin.end();
      await vidDone;

      const events = await page.evaluate(() => window.__geoDemo.getEvents());
      const engine = new GeoSoundEngine({ realtime: false, seed: 2026 });
      const mix = engine.renderOffline({ duration, events });
      await fs.writeFile(outWav, mix.wav);
      await fs.writeFile(outAudit, JSON.stringify({ eventCount: mix.eventCount, audit: mix.audit, events }, null, 2));
      console.log(`Offline audio: events=${mix.eventCount}, pass=${mix.audit.pass}, peak=${mix.audit.peak_dbfs} dBFS`);

      // Mux video + loudnormed audio
      await new Promise((res, rej) => {
        const mux = spawn(
          'ffmpeg',
          [
            '-i', tmpVid,
            '-i', outWav,
            '-c:v', 'copy',
            '-c:a', 'aac',
            '-b:a', '192k',
            '-ar', '48000',
            '-af', 'loudnorm=I=-14.0:TP=-1.5:LRA=6.5',
            '-shortest',
            '-y',
            outMp4,
          ],
          { stdio: 'inherit' }
        );
        mux.on('close', (code) => (code === 0 ? res() : rej(new Error(`mux failed ${code}`))));
      });
      await fs.unlink(tmpVid).catch(() => {});
      console.log(`Exported 30s demo MP4 -> ${path.relative(ROOT, outMp4)}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
