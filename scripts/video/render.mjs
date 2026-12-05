#!/usr/bin/env node
// Assemble the teaser from record.mjs output:
//   node scripts/video/render.mjs --in <dir> --preview   -> <dir>/preview-*.png (busiest moments, captions on)
//   node scripts/video/render.mjs --in <dir>             -> docs/demo-30s.mp4 + docs/demo-30s.gif
// MP4: 1280x720, 30 fps, H.264 CRF 23, no audio, exactly 30 s. GIF: 480 px wide, 12 fps.
// Captions: white text in a dark pill (caption.html -> transparent PNG), 200 ms fade in/out, burned in.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright } from './pw.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const IN = path.resolve(arg('in', path.join(ROOT, '.video-build')));
const PREVIEW = process.argv.includes('--preview');
const MP4 = path.join(ROOT, 'docs', 'demo-30s.mp4');
const GIF = path.join(ROOT, 'docs', 'demo-30s.gif');
const TOTAL = 30;
const FADE = 0.2;
const { scenes, captions, capStart = [] } = JSON.parse(fs.readFileSync(path.join(IN, 'captions.json'), 'utf8'));
// FFMPEG=<path> overrides the binary (e.g. when ffmpeg sits in a folder Node may not spawn from)
const ff = (args) => execFileSync(process.env.FFMPEG || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });

// ---------------------------------------------------------------- caption PNGs (transparent 1280x720)
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const capFiles = [];
for (const [i, text] of captions.entries()) {
  // set the text in the page: a hash-only URL change would not reload caption.html (every PNG had caption 1)
  if (i === 0) await page.goto(pathToFileURL(path.join(HERE, 'caption.html')).href);
  await page.evaluate((t) => { document.getElementById('t').textContent = t; }, text);
  const f = path.join(IN, `cap${i}.png`);
  await page.screenshot({ path: f, omitBackground: true });
  const lines = await page.evaluate(() => { const e = document.getElementById('t'); const cs = getComputedStyle(e); return Math.round((e.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / parseFloat(cs.lineHeight)); });
  console.log(`caption ${i + 1}: ${lines} line(s) — ${text}`);
  capFiles.push(f);
}
await browser.close();

// caption i is shown from scene start + 0.25 s (or the recorded start, e.g. when Autopsy is clicked) to scene end - 0.15 s
const capTimes = scenes.map(([, s, d], i) => [s + Math.max(0.25, capStart[i] ?? 0), s + d - 0.15]);

// ---------------------------------------------------------------- frame timeline (concat demuxer)
const lines = [];
let last = null;
for (const [name, , dur] of scenes) {
  const { frames } = JSON.parse(fs.readFileSync(path.join(IN, 'frames', name, 'index.json'), 'utf8'));
  const fr = frames.filter((x) => x.t < dur);
  fr.forEach((x, i) => {
    const next = i + 1 < fr.length ? fr[i + 1].t : dur;
    const p = path.join(IN, 'frames', name, x.f).replace(/\\/g, '/');
    lines.push(`file '${p}'`, `duration ${Math.max(0.001, next - (i === 0 ? 0 : x.t)).toFixed(4)}`);
    last = p;
  });
}
lines.push(`file '${last}'`);
fs.writeFileSync(path.join(IN, 'frames.txt'), lines.join('\n') + '\n');

// ---------------------------------------------------------------- filter graph: base + captions with fades
const inputs = ['-f', 'concat', '-safe', '0', '-i', path.join(IN, 'frames.txt')];
let graph = '[0:v]fps=30,scale=1280:720:flags=lanczos:out_range=tv,format=yuv420p,trim=duration=30,setpts=PTS-STARTPTS[b0];';
capFiles.forEach((f, i) => {
  const [a, b] = capTimes[i];
  const d = (b - a).toFixed(3);
  inputs.push('-loop', '1', '-framerate', '30', '-t', d, '-i', f);
  graph += `[${i + 1}:v]format=rgba,fade=t=in:st=0:d=${FADE}:alpha=1,fade=t=out:st=${(b - a - FADE).toFixed(3)}:d=${FADE}:alpha=1,setpts=PTS-STARTPTS+${a.toFixed(3)}/TB[c${i}];`;
  graph += `[b${i}][c${i}]overlay=0:0:eof_action=pass:format=auto[b${i + 1}];`;
});
graph += `[b${capFiles.length}]scale=out_range=tv,format=yuv420p[v]`;

if (PREVIEW) {
  // the busiest moments: result + caption, peak zoom on the finding, sources open, Blink confirmation zoom
  const tmp = path.join(IN, 'preview.mp4');
  ff([...inputs, '-filter_complex', graph, '-map', '[v]', '-t', String(TOTAL), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', tmp]);
  for (const t of [4.7, 9.0, 17.5, 24.5]) ff(['-ss', String(t), '-i', tmp, '-frames:v', '1', path.join(IN, `preview-${t}.png`)]);
  console.log('previews:', fs.readdirSync(IN).filter((f) => f.startsWith('preview-')).join(', '));
  process.exit(0);
}

ff([...inputs, '-filter_complex', graph, '-map', '[v]', '-t', String(TOTAL), '-r', '30',
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart', MP4]);
ff(['-i', MP4, '-filter_complex',
  'fps=12,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
  GIF]);
for (const f of [MP4, GIF]) console.log(`${path.relative(ROOT, f)}: ${(fs.statSync(f).size / 1048576).toFixed(2)} MB`);
