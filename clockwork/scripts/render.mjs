import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createClockworkServer } from './dev-server.mjs';
import { blendAudioTracks, mixTimeline, mixVoiceoverMaster, readWavFile, writeMixWav } from '../src/sfx/Mixer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHROME_CANDIDATES = {
  linux: ['/home/ubuntu/.local/bin/google-chrome', '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium'],
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
  win32: ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'],
};
const CHROME_PATH =
  process.env.CHROME_PATH ||
  (CHROME_CANDIDATES[process.platform] || CHROME_CANDIDATES.linux).find((p) => existsSync(p)) ||
  CHROME_CANDIDATES.linux[0];

function parseArgs(argv) {
  const opts = {
    scene: 'demo-showcase',
    fps: null,
    sheet: false,
    out: null,
  };
  for (const arg of argv) {
    if (arg.startsWith('--scene=')) opts.scene = arg.slice('--scene='.length);
    else if (arg.startsWith('--fps=')) opts.fps = Number(arg.slice('--fps='.length)) || null;
    else if (arg === '--sheet') opts.sheet = true;
    else if (arg.startsWith('--out=')) opts.out = arg.slice('--out='.length);
  }
  return opts;
}

function loadPuppeteer() {
  const pkgPath = path.resolve(ROOT, '..', 'PDoomVideo', 'package.json');
  const req = createRequire(pkgPath);
  return req('puppeteer-core');
}

function decodeDataUrlToBuffer(dataUrl) {
  const idx = dataUrl.indexOf(',');
  if (idx === -1) throw new Error('Invalid JPEG data URL');
  return Buffer.from(dataUrl.slice(idx + 1), 'base64');
}

async function runFfmpegPipe({ fps, sfxWavPath, outPath, totalFrames, renderFrame, skipLoudnorm = false }) {
  const args = [
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-r', String(fps),
    '-i', '-',
    '-i', sfxWavPath,
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-preset', 'fast',
    '-crf', '18',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '48000',
    ...(skipLoudnorm ? [] : ['-af', 'loudnorm=I=-14.0:TP=-1.5:LRA=6.5']),
    '-shortest',
    '-y',
    outPath,
  ];

  const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString();
  });

  const exitPromise = new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}\n${stderr.slice(-1500)}`));
    });
  });

  for (let f = 0; f < totalFrames; f++) {
    const buf = await renderFrame(f / fps);
    if (!proc.stdin.write(buf)) {
      await new Promise((r) => proc.stdin.once('drain', r));
    }
    if ((f + 1) % 120 === 0 || f + 1 === totalFrames) {
      console.log(`Rendered frame ${f + 1}/${totalFrames}`);
    }
  }
  proc.stdin.end();
  await exitPromise;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const outPath = opts.out
    ? path.resolve(ROOT, opts.out)
    : path.resolve(ROOT, 'renders', `${opts.scene}.mp4`);
  const sfxWavPath = path.resolve(ROOT, 'renders', `${opts.scene}-sfx.wav`);
  const auditPath = path.resolve(ROOT, 'renders', `${opts.scene}-audit.json`);
  const sheetPath = path.resolve(ROOT, 'snapshots', `${opts.scene}_sheet.jpg`);

  await fs.mkdir(path.dirname(sfxWavPath), { recursive: true });
  await fs.mkdir(path.dirname(sheetPath), { recursive: true });
  await fs.mkdir(path.dirname(outPath), { recursive: true });

  const server = createClockworkServer(ROOT);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const puppeteer = loadPuppeteer();
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    page.on('pageerror', (err) => console.error('[browser pageerror]', err));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error('[browser console.error]', msg.text());
    });

    const fpsQuery = opts.fps ? `&fps=${opts.fps}` : '';
    const url = `${baseUrl}/index.html?render=1&scene=${encodeURIComponent(opts.scene)}${fpsQuery}`;
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForFunction(() => Boolean(window.__clockwork && window.__clockwork.ready));

    const info = await page.evaluate(() => window.__clockwork.getInfo());
    const duration = Number(info.duration) || 10;
    const fps = opts.fps || info.fps || 60;
    const cues = info.cues || [];
    const geoCues = info.geoCues || [];
    const music = info.music || null;
    const voiceover = info.voiceover || null;
    const ambient = info.ambient || null;

    console.log(
      `Scene "${opts.scene}" | duration=${duration.toFixed(2)}s | fps=${fps} | cues=${cues.length} | geoCues=${geoCues.length}` +
        (music ? ` | bpm=${music.bpm}` : '') +
        (voiceover ? ` | vo=${voiceover}` : '')
    );

    if (opts.sheet) {
      const sheetDataUrl = await page.evaluate((dur, totalFps) => {
        const cols = 4;
        const rows = 4;
        const cellW = 480;
        const cellH = 270;
        const sheet = document.createElement('canvas');
        sheet.width = cols * cellW;
        sheet.height = rows * cellH;
        const sctx = sheet.getContext('2d');
        sctx.fillStyle = '#080808';
        sctx.fillRect(0, 0, sheet.width, sheet.height);

        const stage = document.getElementById('stage');
        const maxT = Math.max(0.01, dur - 1 / totalFps);
        for (let i = 0; i < cols * rows; i++) {
          const t = (i / (cols * rows - 1)) * maxT;
          window.__clockwork.player.renderAt(t);
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = col * cellW;
          const y = row * cellH;
          sctx.drawImage(stage, x, y, cellW, cellH);

          sctx.strokeStyle = 'rgba(255,255,255,0.16)';
          sctx.lineWidth = 1;
          sctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);

          sctx.fillStyle = 'rgba(8,8,8,0.72)';
          sctx.fillRect(x + 8, y + 8, 66, 22);
          sctx.fillStyle = '#e5c07b';
          sctx.font = '600 13px ui-monospace, Consolas, monospace';
          sctx.textBaseline = 'middle';
          sctx.fillText(`${t.toFixed(2)}s`, x + 15, y + 19);
        }
        return sheet.toDataURL('image/jpeg', 0.92);
      }, duration, fps);

      await fs.writeFile(sheetPath, decodeDataUrlToBuffer(sheetDataUrl));
      console.log(`Wrote 4x4 contact sheet -> ${path.relative(ROOT, sheetPath)}`);
    } else {
      // Mix SFX timeline (+ optional voiceover, beatless AmbientPad, @clockwork/geo-sound, or procedural beat music)
      const sfxMix = await mixTimeline({ cues, duration, sr: 48000 });
      let finalMix = sfxMix;
      let geoMix = null;
      let musicMix = null;
      let ambientMix = null;

      if (voiceover) {
        const voPath = path.resolve(ROOT, voiceover);
        const voMix = readWavFile(voPath, 48000);
        if (geoCues.length > 0) {
          const { renderGeoCues } = await import('../src/sfx/geoSound.js');
          geoMix = renderGeoCues(geoCues, duration, {
            seed: 314159,
            sampleRate: 48000,
            maxVoicesPerWindow: 64,
            cooldownMs: 30,
            reverbWet: 0.22,
          });
        }
        if (ambient) {
          const { renderAmbientPad } = await import('../src/sfx/AmbientPad.js');
          ambientMix = renderAmbientPad({
            duration,
            sr: 48000,
            key: ambient.key || 'D',
            seed: ambient.seed ?? 314159,
            melody: ambient.melody ?? true,
          });
        }
        finalMix = mixVoiceoverMaster({
          vo: voMix,
          ambient: ambientMix,
          sfx: sfxMix,
          geo: geoMix,
          duration,
          sr: 48000,
          ambientDb: ambient?.db ?? -23,
          sfxGain: ambient?.sfxGain ?? 0.44,
          geoGain: 0.52,
          ceilingDb: ambient?.targetLufs != null ? -1.0 : -2.0,
          targetLufs: ambient?.targetLufs ?? null,
        });
      } else if (geoCues.length > 0 || music) {
        const tracks = [];
        if (music) {
          const startAt = Number(music.startAt) || 0;
          const musicDur = Math.max(0.5, duration - startAt);
          const { renderProceduralTrack } = await import('../src/sfx/ProceduralTrack.js');
          musicMix = renderProceduralTrack({
            duration: musicDur,
            sr: 48000,
            ...music,
          });
          tracks.push({ mix: musicMix, gain: music.gain ?? 0.42, offsetSec: startAt });
        }
        tracks.push({ mix: sfxMix, gain: music ? 0.68 : 0.74 });
        if (geoCues.length > 0) {
          const { renderGeoCues } = await import('../src/sfx/geoSound.js');
          geoMix = renderGeoCues(geoCues, duration, {
            seed: 314159,
            sampleRate: 48000,
            maxVoicesPerWindow: 64,
            cooldownMs: 30,
            reverbWet: 0.22,
          });
          tracks.push({ mix: geoMix, gain: music ? 0.92 : 0.88 });
        }
        finalMix = blendAudioTracks(tracks, { ceilingDb: -2.0, duration });
      }
      const audit = await writeMixWav(sfxWavPath, finalMix);
      await fs.writeFile(
        auditPath,
        JSON.stringify(
          {
            scene: opts.scene,
            duration,
            fps,
            musicBpm: music?.bpm ?? null,
            voiceover,
            speechSeparationDb: finalMix.speechSeparationDb ?? null,
            cuesCount: cues.length,
            geoCuesCount: geoCues.length,
            geoEventsTriggered: geoMix?.eventCount ?? geoMix?.events?.length ?? 0,
            audit: audit || finalMix.audit,
            resolvedCues: finalMix.resolvedCues,
          },
          null,
          2
        ),
        'utf8'
      );
      console.log(`Wrote SFX mix -> ${path.relative(ROOT, sfxWavPath)}`);

      const totalFrames = Math.max(1, Math.round(duration * fps));
      console.log(`Rendering ${totalFrames} frames -> ${path.relative(ROOT, outPath)}`);
      await runFfmpegPipe({
        fps,
        sfxWavPath,
        outPath,
        totalFrames,
        skipLoudnorm: ambient?.targetLufs != null,
        renderFrame: async (t) => {
          const dataUrl = await page.evaluate((time) => window.__clockwork.renderAt(time), t);
          return decodeDataUrlToBuffer(dataUrl);
        },
      });
      console.log(`Exported MP4 -> ${path.relative(ROOT, outPath)}`);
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
