// Step 5 - Evaluation exactly as in Report 3 section 5.
import { rng, makeCase } from './sim.js';
import { calibrate } from './rules.js';
import { runAgent, baselineThreshold, baselineRules, rankByImbalance } from './agent.js';
import { DEFAULT_CPT, perturbCPT } from './bn.js';

function scoreRun({ seed, noise, n = 500, cpt = DEFAULT_CPT, theftThreshold = 0.6, limits }) {
  const R = rng(seed);
  limits = limits || calibrate(noise);
  const methods = { agent: [], threshold: [], rules: [] };
  let top3 = 0, top3Imb = 0, losses = 0;
  const confusion = { normal: { normal: 0, leak: 0, theft: 0 }, leak: { normal: 0, leak: 0, theft: 0 }, theft: { normal: 0, leak: 0, theft: 0 } };
  for (let k = 0; k < n; k++) {
    const c = makeCase(R, { noise });
    const out = runAgent(c.readings, limits, { cpt, theftThreshold });
    const r = c.readings[c.target];
    const a = out.districts[c.target].label;
    confusion[c.cause][a]++;
    methods.agent.push([c.cause, a]);
    methods.threshold.push([c.cause, baselineThreshold(r)]);
    methods.rules.push([c.cause, baselineRules(r, limits)]);
    if (c.cause !== 'normal') {
      losses++;
      if (out.ranking.slice(0, 3).includes(c.target)) top3++;
      if (rankByImbalance(c.readings).slice(0, 3).includes(c.target)) top3Imb++;
    }
  }
  const metric = (pairs) => {
    const acc = pairs.filter(([t, p]) => t === p).length / pairs.length;
    const thefts = pairs.filter(([t]) => t === 'theft');
    const nonThefts = pairs.filter(([t]) => t !== 'theft');
    return {
      accuracy: acc,
      theftRecall: thefts.filter(([, p]) => p === 'theft').length / thefts.length,
      falseTheft: nonThefts.filter(([, p]) => p === 'theft').length / nonThefts.length,
    };
  };
  return {
    agent: { ...metric(methods.agent), top3: top3 / losses },
    threshold: { ...metric(methods.threshold), top3: top3Imb / losses },
    rules: { ...metric(methods.rules), top3: top3Imb / losses },
    confusion,
  };
}

const meanSd = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1));
  return { mean: m, sd };
};

export function summarize(runs) {
  const out = {};
  for (const m of ['agent', 'threshold', 'rules']) {
    out[m] = {};
    for (const k of ['accuracy', 'theftRecall', 'falseTheft', 'top3'])
      out[m][k] = meanSd(runs.map((r) => r[m][k]));
  }
  out.confusion = runs[0].confusion;
  return out;
}

// Tune the theft threshold on 100 separate cases (different seed from test).
export function tuneTheftThreshold(noise = 0.05) {
  let best = { t: 0.6, acc: -1 };
  for (let t = 0.4; t <= 0.85 + 1e-9; t += 0.05) {
    const r = scoreRun({ seed: 7777, noise, n: 100, theftThreshold: t });
    const score = r.agent.accuracy - (r.agent.falseTheft > 0.1 ? 1 : 0);
    if (score > best.acc) best = { t: +t.toFixed(2), acc: score };
  }
  return best.t;
}

export const SEEDS = [11, 22, 33, 44, 55];

export function evaluate({ noise = 0.05, theftThreshold = 0.6, n = 500 } = {}) {
  return summarize(SEEDS.map((seed) => scoreRun({ seed, noise, n, theftThreshold })));
}

export function robustness({ theftThreshold = 0.6, n = 500 } = {}) {
  const byNoise = [0.05, 0.10, 0.15].map((noise) => ({ noise, ...evaluate({ noise, theftThreshold, n }).agent }));
  const R = rng(2026);
  const cptRuns = SEEDS.map((seed) => scoreRun({ seed, noise: 0.05, n, theftThreshold, cpt: perturbCPT(R, 0.2) }));
  return { byNoise, cpt: summarize(cptRuns).agent };
}

export { scoreRun };
