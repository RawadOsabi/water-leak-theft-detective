// Simulated Jeddah water network: 20 district metered areas (DMAs).
// Readings are generated from a mass-balance hydraulic model with noise and
// adversarial theft, NOT from the Bayesian network, so evaluation is fair.

export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.uniform = (lo, hi) => lo + (hi - lo) * next();
  next.normal = (mu = 0, sd = 1) => {
    const u = Math.max(next(), 1e-12), v = next();
    return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  return next;
}

// Real Jeddah district names; x/z are schematic map coordinates
// (west = Red Sea coast, north = Obhur). Desalination supply at the south (Shuaiba).
// Positions come from Google Maps (district centres), 1 unit = 1.05 km, north = -z.
// Pairs closer than 2.15 units were nudged apart by at most 0.3 units so towers don't overlap.
export const DISTRICTS = [
  { name: 'Obhur',          x: -1.97, z: -14.48, base: 820,  age: 'new' },
  { name: 'Al-Shati',       x: -5.32, z:   1.21,  base: 940,  age: 'new' },
  { name: 'Al-Muhammadiyah',x: -3.73, z:  -3.54, base: 760,  age: 'new' },
  { name: 'Al-Basateen',    x: -5.13, z:  -9.37,  base: 690,  age: 'new' },
  { name: 'Al-Naeem',       x: -1.76, z:  -1.12,  base: 610,  age: 'new' },
  { name: 'Al-Zahra',       x: -3.33, z:   2.44,  base: 1050, age: 'old' },
  { name: 'Al-Rawdah',      x: -1.04, z:   5.86,  base: 980,  age: 'old' },
  { name: 'Al-Salamah',     x: -1.22, z:   2.85,  base: 1120, age: 'old' },
  { name: 'Al-Nahda',       x: -3.71, z:  -0.21,  base: 540,  age: 'new' },
  { name: 'Al-Andalus',     x: -3.78, z:   7.90,  base: 870,  age: 'old' },
  { name: 'Al-Khalidiyah',  x: -3.19, z:   5.83,  base: 930,  age: 'old' },
  { name: 'Al-Faisaliyah',  x:  1.62, z:   4.89,  base: 1240, age: 'old' },
  { name: 'Al-Safa',        x:  4.24, z:   3.44,  base: 1010, age: 'new' },
  { name: 'Al-Marwah',      x:  3.04, z:  -0.70,  base: 960,  age: 'new' },
  { name: 'Al-Hamra',       x: -0.56, z:   8.80,  base: 720,  age: 'old' },
  { name: 'Al-Rehab',       x:  6.18, z:   6.55,  base: 840,  age: 'old' },
  { name: 'Al-Sharafiyah',  x:  2.58, z:   9.64,  base: 660,  age: 'old' },
  { name: 'Al-Aziziyah',    x:  2.90, z:   6.62,  base: 1080, age: 'old' },
  { name: 'Al-Balad',       x:  2.01, z:  13.59,  base: 590,  age: 'old' },
  { name: 'Al-Ruwais',      x:  0.64, z:  10.58,  base: 650,  age: 'old' },
].map((d, i) => ({
  ...d,
  id: i,
  P0: 3.0 + ((i * 37) % 9) / 10,        // nominal pressure, bar
  bg: d.age === 'old' ? 0.045 : 0.03,    // known background real loss rate
}));

export const NIGHT_SHARE = 0.22; // night (2-4 am) demand as share of average hourly demand

// Event: { cause: 'normal'|'leak'|'theft', mode?: 'illegal'|'tampered', size }
export function readDistrict(d, event, { noise = 0.05, lowDemand = false }, R) {
  const n = noise / 2; // ±noise is treated as a 2-sigma band
  const demand = d.base * (lowDemand ? 0.72 : 1) * (1 + R.normal(0, 0.025));
  const bgLoss = d.base * d.bg;
  let inflow = demand + bgLoss;
  let metered = demand;
  let pressure = d.P0 * (1 + R.normal(0, 0.01));
  let night = NIGHT_SHARE * demand + bgLoss;

  if (event.cause === 'leak') {
    const L = event.size * d.base;
    inflow += L;
    night += L;                                   // leaks run 24h
    pressure *= 1 - 0.55 * event.size;             // head loss grows with leak size
  } else if (event.cause === 'theft') {
    if (event.mode === 'tampered') {
      // a share f of customer meters under-report by u (30-70%)
      metered *= 1 - event.f * event.u;
    } else {
      const S = event.size * d.base;              // illegal connection, unmetered
      inflow += S;
      night += 0.04 * S;                          // little night use
      pressure *= 1 - 0.025 * event.size;
    }
  }

  return {
    inflow: inflow * (1 + R.normal(0, n)),
    metered: metered * (1 + R.normal(0, n / 2)),   // aggregate of many meters
    pressure: pressure * (1 + R.normal(0, n / 2)),
    night: night * (1 + R.normal(0, n)),
    avg30: d.base * 0.96,                          // 30-day average of metered use
    nightRef: NIGHT_SHARE * d.base + d.base * d.bg,
    P0: d.P0,
    pipeAge: d.age,
    lowDemand,
  };
}

export function randomEvent(cause, R) {
  if (cause === 'leak') return { cause, size: R.uniform(0.06, 0.32) };
  if (cause === 'theft') {
    if (R() < 0.5) return { cause, mode: 'tampered', f: R.uniform(0.35, 0.7), u: R.uniform(0.3, 0.7) };
    return { cause, mode: 'illegal', size: R.uniform(0.12, 0.4) };
  }
  return { cause: 'normal' };
}

// One test case: one target district carries the event; the other 19 are normal.
export function makeCase(R, { noise, mix = { normal: 0.4, leak: 0.35, theft: 0.25 } }) {
  const x = R();
  const cause = x < mix.normal ? 'normal' : x < mix.normal + mix.leak ? 'leak' : 'theft';
  // leaks are twice as likely in old pipes
  let target;
  if (cause === 'leak') {
    const w = DISTRICTS.map((d) => (d.age === 'old' ? 2 : 1));
    let r = R() * w.reduce((a, b) => a + b), i = 0;
    while ((r -= w[i]) > 0) i++;
    target = i;
  } else target = Math.floor(R() * DISTRICTS.length);
  const lowDemand = R() < 2 / 7; // weekend / holiday
  const event = randomEvent(cause, R);
  const readings = DISTRICTS.map((d) =>
    readDistrict(d, d.id === target ? event : { cause: 'normal' }, { noise, lowDemand }, R));
  return { cause, event, target, lowDemand, readings };
}
