import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const p = await b.newPage();
const found = { illegal: null, ranking: null };
for (let seed = 1; seed < 60 && (!found.illegal || !found.ranking); seed++) {
  await p.evaluateOnNewDocument((s) => { window.__CAPTURE = true; window.__SEED = s; }, seed);
  await p.goto('http://localhost:5173/', { waitUntil: 'networkidle0' });
  const r = await p.evaluate(() => {
    for (let i = 0; i < 20; i++) window.__step(1 / 30);
    document.querySelector('#pause').click();
    const inj = (id, k) => { document.querySelector('#district').value = String(id); document.querySelector(`[data-inject="${k}"]`).click(); };
    inj(12, 'illegal');
    const a = window.__state.result.districts[12];
    const one = a.label === 'theft' && a.posterior.theft > 0.6;
    inj(18, 'leak'); inj(7, 'tampered');
    const d = window.__state.result.districts, rk = window.__state.result.ranking.slice(0, 3).sort().join();
    const all = d[18].label === 'leak' && d[7].label === 'theft' && d[12].label === 'theft' && rk === [7, 12, 18].sort().join();
    return { one, all, p12: a.posterior };
  });
  if (r.one && !found.illegal) found.illegal = seed;
  if (r.all && !found.ranking) found.ranking = seed;
}
console.log(found); await b.close();
