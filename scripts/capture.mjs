// Records deterministic 30 fps footage of the real simulator, shot by shot.
// Usage: node scripts/capture.mjs <outDir> [shotName]
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] || 'footage');
const ONLY = process.argv[3];
const URL = 'http://localhost:5173/';
const FPS = 30;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const CLEAN = `header.top,.left,.right,.ranking,.legend,.overview{display:none!important}
main{grid-template-columns:1fr!important;height:100vh!important}`;

const ui = (page) => ({
  inject: (id, kind) => page.evaluate((id, kind) => { const s = document.querySelector('#district'); s.value = String(id); document.querySelector(`[data-inject="${kind}"]`).click(); }, id, kind),
  js: (code) => page.evaluate(code),
});

const SHOTS = {
  cityClean: { secs: 8, clean: true, seed: 8, at: { 0: (u) => u.js(`window.__city.overview(); window.__city.setAutoRotate(true)`) } },
  leakUI: { secs: 9, seed: 8, at: {
    0: (u) => u.js(`window.__city.overview()`),
    1.2: (u) => u.inject(18, 'leak') } },
  leakClean: { secs: 6, clean: true, at: {
    0: async (u) => { await u.inject(18, 'leak'); await u.js(`window.__city.camera.position.set(7,6,22.5); window.__city.controls.target.set(2,1,13.6)`); } } },
  tamperUI: { secs: 13, at: {
    0: (u) => u.js(`window.__city.overview(); window.__state.bnOpen = true`),
    1.0: (u) => u.inject(7, 'tampered') } },
  illegalUI: { secs: 9, seed: 1, at: {
    0: async (u) => { await u.js(`window.__city.overview(); document.querySelector('#pause').click()`); },
    1.0: (u) => u.inject(12, 'illegal') } },
  weekendUI: { secs: 9, at: {
    0: async (u) => { await u.js(`document.querySelector('#weekend').click(); window.__select(6)`); } } },
  rankingUI: { secs: 7, seed: 1, at: {
    0: async (u) => { await u.js(`document.querySelector('#pause').click()`); await u.inject(12, 'illegal'); await u.inject(18, 'leak'); await u.inject(7, 'tampered'); await u.js(`window.__city.overview()`); } } },
  rankingClean: { secs: 8, clean: true, seed: 1, at: {
    0: async (u) => { await u.js(`document.querySelector('#pause').click()`); await u.inject(12, 'illegal'); await u.inject(18, 'leak'); await u.inject(7, 'tampered'); await u.js(`window.__city.overview(); window.__city.setAutoRotate(true)`); } } },
  evalUI: { secs: 6, at: {
    0: async (u) => { await u.js(`window.__showView('eval'); window.__runEval()`); await new Promise((r) => setTimeout(r, 6000)); } } },
};

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ['--window-size=1920,1080', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
});
fs.mkdirSync(OUT, { recursive: true });

for (const [name, shot] of Object.entries(SHOTS)) {
  if (ONLY && !ONLY.split(',').includes(name)) continue;
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((seed) => { window.__CAPTURE = true; if (seed) window.__SEED = seed; }, shot.seed || 0);
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  if (shot.clean) await page.addStyleTag({ content: CLEAN });
  // settle: let layout + camera reach their state
  for (let i = 0; i < 20; i++) await page.evaluate(() => window.__step(1 / 30));
  const dir = path.join(OUT, `${name}_frames`);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const u = ui(page);
  const triggers = Object.entries(shot.at).map(([t, fn]) => [Math.round(+t * FPS), fn]);
  const N = shot.secs * FPS;
  for (let f = 0; f < N; f++) {
    for (const [tf, fn] of triggers) if (tf === f) await fn(u);
    await page.evaluate(() => window.__step(1 / 30));
    await page.screenshot({ path: path.join(dir, `${String(f).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
  }
  await page.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%04d.jpg'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-preset', 'medium', '-movflags', '+faststart', path.join(OUT, `${name}.mp4`)]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('captured', name, `${shot.secs}s`);
}
await browser.close();
