// Step 2 - Bayesian network (expert CPTs, not learned).
//   PipeAge -> Cause ;  Cause -> Imbalance, PressureDrop, NightFlow, Tampered
//   Tampered, LowDemand -> MeterLow
// Hidden: Cause, Tampered. Observed: everything else. Exact inference.

export const CAUSES = ['normal', 'leak', 'theft'];

export const DEFAULT_CPT = {
  cause: { // P(Cause | PipeAge)
    old: { normal: 0.50, leak: 0.32, theft: 0.18 },
    new: { normal: 0.58, leak: 0.17, theft: 0.25 },
  },
  tampered: { normal: 0.02, leak: 0.02, theft: 0.5 },          // P(T | Cause)
  imbalance: { normal: 0.08, leak: 0.85, theft: 0.9 },         // P(Imb | Cause)
  pressureDrop: { normal: 0.06, leak: 0.8, theft: 0.1 },       // P(PD | Cause)
  nightFlow: { normal: 0.06, leak: 0.85, theft: 0.15 },        // P(NF | Cause)
  meterLow: { // P(MeterLow | Tampered, LowDemand)
    'T,LD': 0.97, 'T,-': 0.92, 'F,LD': 0.65, 'F,-': 0.06,
  },
};

const bern = (p, v) => (v ? p : 1 - p);

// Variable elimination on this graph: sum out Tampered inside each Cause term.
export function infer(evidence, cpt = DEFAULT_CPT) {
  const { Imbalance, PressureDrop, NightFlow, MeterLow, pipeAge, lowDemand } = evidence;
  const joint = {};
  let Z = 0;
  for (const c of CAUSES) {
    const prior = cpt.cause[pipeAge][c];
    const fImb = bern(cpt.imbalance[c], Imbalance);
    const fPD = bern(cpt.pressureDrop[c], PressureDrop);
    const fNF = bern(cpt.nightFlow[c], NightFlow);
    let tau = 0; // message from Tampered: sum_t P(t|c) P(MeterLow|t,LD)
    let pT = 0;
    for (const t of [true, false]) {
      const key = `${t ? 'T' : 'F'},${lowDemand ? 'LD' : '-'}`;
      const term = bern(cpt.tampered[c], t) * bern(cpt.meterLow[key], MeterLow);
      tau += term;
      if (t) pT = term;
    }
    joint[c] = { p: prior * fImb * fPD * fNF * tau, pTampered: pT / tau };
    Z += joint[c].p;
  }
  const post = {};
  let tamper = 0;
  for (const c of CAUSES) {
    post[c] = joint[c].p / Z;
    tamper += post[c] * joint[c].pTampered;
  }
  return { posterior: post, pTampered: tamper };
}

// Stress test: multiply every probability by a random factor in [1-s, 1+s].
export function perturbCPT(R, s = 0.2, base = DEFAULT_CPT) {
  const j = (p) => Math.min(0.99, Math.max(0.01, p * (1 + R.uniform(-s, s))));
  const out = JSON.parse(JSON.stringify(base));
  for (const age of ['old', 'new']) {
    let sum = 0;
    for (const c of CAUSES) sum += (out.cause[age][c] = j(out.cause[age][c]));
    for (const c of CAUSES) out.cause[age][c] /= sum;
  }
  for (const k of ['tampered', 'imbalance', 'pressureDrop', 'nightFlow'])
    for (const c of CAUSES) out[k][c] = j(out[k][c]);
  for (const k in out.meterLow) out.meterLow[k] = j(out.meterLow[k]);
  return out;
}
