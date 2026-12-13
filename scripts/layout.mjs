import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, defaultViewport: { width: 1920, height: 1080 } });
const p = await b.newPage();
await p.evaluateOnNewDocument(() => { window.__CAPTURE = true; });
await p.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
const out = await p.evaluate(async () => {
  await document.fonts.ready;
  const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [Math.round(r.x), Math.round(r.y), Math.round(r.right), Math.round(r.bottom)] : null; };
  const res = {};
  window.__state.bnOpen = true; window.__inject('tampered', 7);
  res.tamper = { verdict: box('.verdict.big'), rules: box('.rules'), post: box('.post'), bn: box('#bnBox svg') };
  window.__state.bnOpen = false; window.__inject('leak', 18);
  res.leak = { verdict: box('.verdict.big'), rules: box('.rules'), post: box('.post') };
  res.ranking = box('#ranking');
  return res;
});
console.log(JSON.stringify(out)); await b.close();
