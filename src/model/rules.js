// Step 1 - Knowledge base rules R1-R4, applied by forward chaining.
// Limits are calibrated from leak-free runs at the current noise level.
import { DISTRICTS, readDistrict, rng } from './sim.js';

export const stats = (r) => ({
  imbalance: (r.inflow - r.metered) / r.inflow,
  pressureRatio: r.pressure / r.P0,
  nightRatio: r.night / r.nightRef,
  meterRatio: r.metered / r.avg30,
});

const quantile = (arr, q) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
};

export function calibrate(noise, seed = 99) {
  const R = rng(seed);
  const S = { imbalance: [], pressureRatio: [], nightRatio: [], meterRatio: [] };
  for (let k = 0; k < 30; k++) {
    for (const d of DISTRICTS) {
      const s = stats(readDistrict(d, { cause: 'normal' }, { noise, lowDemand: false }, R));
      for (const key in S) S[key].push(s[key]);
    }
  }
  return {
    noise,
    imbalance: Math.max(0.10, quantile(S.imbalance, 0.95)), // R1: report's 10% floor
    pressure: quantile(S.pressureRatio, 0.05),
    night: quantile(S.nightRatio, 0.95),
    meter: quantile(S.meterRatio, 0.05),
  };
}

export function applyRules(r, limits) {
  const s = stats(r);
  const facts = {
    Imbalance: s.imbalance > limits.imbalance,
    PressureDrop: s.pressureRatio < limits.pressure,
    NightFlow: s.nightRatio > limits.night,
    MeterLow: s.meterRatio < limits.meter,
  };
  const pct = (v) => `${(v * 100).toFixed(1)}%`;
  const fired = [
    { id: 'R1', fact: 'Imbalance', on: facts.Imbalance,
      text: `inflow − meters = ${pct(s.imbalance)} of inflow (limit ${pct(limits.imbalance)})` },
    { id: 'R2', fact: 'PressureDrop', on: facts.PressureDrop,
      text: `pressure at ${pct(s.pressureRatio)} of normal (limit ${pct(limits.pressure)})` },
    { id: 'R3', fact: 'NightFlow', on: facts.NightFlow,
      text: `night flow at ${pct(s.nightRatio)} of normal (limit ${pct(limits.night)})` },
    { id: 'R4', fact: 'MeterLow', on: facts.MeterLow,
      text: `meters at ${pct(s.meterRatio)} of 30-day average (limit ${pct(limits.meter)})` },
  ];
  return { facts, stats: s, fired };
}
