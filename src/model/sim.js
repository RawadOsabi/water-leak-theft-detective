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
export const DISTRICTS = [
  { name: 'Obhur',          x: -5.5, z: -13.0, base: 820,  age: 'new' },
  { name: 'Al-Shati',       x: -6.0, z: -9.0,  base: 940,  age: 'new' },
  { name: 'Al-Muhammadiyah',x: -1.5, z: -10.5, base: 760,  age: 'new' },
  { name: 'Al-Basateen',    x: -2.5, z: -7.0,  base: 690,  age: 'new' },
  { name: 'Al-Naeem',       x:  2.0, z: -8.0,  base: 610,  age: 'new' },
  { name: 'Al-Zahra',       x: -5.0, z: -5.0,  base: 1050, age: 'old' },
  { name: 'Al-Rawdah',      x: -1.0, z: -3.5,  base: 980,  age: 'old' },
  { name: 'Al-Salamah',     x:  3.0, z: -4.5,  base: 1120, age: 'old' },
  { name: 'Al-Nahda',       x:  6.0, z: -6.0,  base: 540,  age: 'new' },
  { name: 'Al-Andalus',     x: -4.5, z: -1.0,  base: 870,  age: 'old' },
  { name: 'Al-Khalidiyah',  x: -1.0, z:  0.5,  base: 930,  age: 'old' },
  { name: 'Al-Faisaliyah',  x:  3.0, z: -0.5,  base: 1240, age: 'old' },
  { name: 'Al-Safa',        x:  6.5, z: -1.5,  base: 1010, age: 'new' },
  { name: 'Al-Marwah',      x:  6.5, z:  2.5,  base: 960,  age: 'new' },
  { name: 'Al-Hamra',       x: -4.0, z:  3.5,  base: 720,  age: 'old' },
  { name: 'Al-Rehab',       x:  2.5, z:  3.5,  base: 840,  age: 'old' },
  { name: 'Al-Sharafiyah',  x: -0.5, z:  6.0,  base: 660,  age: 'old' },
  { name: 'Al-Aziziyah',    x:  4.0, z:  7.0,  base: 1080, age: 'old' },
  { name: 'Al-Balad',       x: -3.0, z:  8.5,  base: 590,  age: 'old' },
  { name: 'Al-Ruwais',      x: -5.5, z:  6.5,  base: 650,  age: 'old' },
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
