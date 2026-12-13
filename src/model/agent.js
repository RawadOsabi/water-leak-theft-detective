// Step 3 - Decision & ranking; plus the three baselines from Report 3.
import { applyRules } from './rules.js';
import { infer, DEFAULT_CPT } from './bn.js';

export function decide(posterior, theftThreshold = 0.6) {
  const order = Object.entries(posterior).sort((a, b) => b[1] - a[1]);
  let label = order[0][0];
  if (label === 'theft' && posterior.theft < theftThreshold) label = order[1][0];
  return label;
}

export function explain(label, facts, pTampered, lowDemand) {
  if (label === 'leak') {
    const why = [facts.PressureDrop && 'pressure fell', facts.NightFlow && 'water keeps flowing at 2–4 am']
      .filter(Boolean).join(' and ');
    return `Water is lost and ${why || 'the balance is off'}: the signature of a burst or leaking pipe.`;
  }
  if (label === 'theft') {
    if (pTampered > 0.5) return 'Meters read below their 30-day average while inflow is unchanged: customer meters are likely tampered.';
    return 'Water goes missing at normal pressure with no night flow: an unmetered illegal connection is likely.';
  }
  if (facts.MeterLow && lowDemand) return 'Meters are low, but this is a weekend or holiday, which explains the lower use.';
  return 'Inflow matches what the meters record: normal use.';
}

export function runAgent(readings, limits, { cpt = DEFAULT_CPT, theftThreshold = 0.6 } = {}) {
  const districts = readings.map((r, id) => {
    const { facts, stats, fired } = applyRules(r, limits);
    const { posterior, pTampered } = infer({ ...facts, pipeAge: r.pipeAge, lowDemand: r.lowDemand }, cpt);
    const label = decide(posterior, theftThreshold);
    return { id, facts, stats, fired, posterior, pTampered, label, risk: 1 - posterior.normal,
      why: explain(label, facts, pTampered, r.lowDemand) };
  });
  const ranking = [...districts].sort((a, b) => b.risk - a.risk).map((d) => d.id);
  return { districts, ranking };
}

// Baseline (a): fixed in-vs-out threshold [6] - any loss is called a leak.
export const baselineThreshold = (r) => ((r.inflow - r.metered) / r.inflow > 0.10 ? 'leak' : 'normal');

// Baseline (b): the same rules, hand-ordered, no probabilities.
export function baselineRules(r, limits) {
  const { facts: f } = applyRules(r, limits);
  if (f.Imbalance && (f.PressureDrop || f.NightFlow)) return 'leak';
  if (f.Imbalance || (f.MeterLow && !r.lowDemand)) return 'theft';
  return 'normal';
}

// Baseline (c): rank districts by the biggest loss.
export const rankByImbalance = (readings) =>
  readings.map((r, id) => ({ id, v: (r.inflow - r.metered) / r.inflow }))
    .sort((a, b) => b.v - a.v).map((d) => d.id);
