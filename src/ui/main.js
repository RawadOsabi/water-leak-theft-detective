import { DISTRICTS, readDistrict, rng } from '../model/sim.js';
import { calibrate } from '../model/rules.js';
import { runAgent } from '../model/agent.js';
import { evaluate, robustness } from '../model/evaluate.js';
import { createCity } from '../scene/city3d.js';

const $ = (s) => document.querySelector(s);
const R = rng(window.__CAPTURE ? (window.__SEED || 20261213) : Date.now() & 0xffffffff);

const state = {
  noise: 0.05, theftThreshold: 0.6, lowDemand: false, paused: false,
  events: DISTRICTS.map(() => ({ cause: 'normal' })),
  selected: -1, limits: calibrate(0.05), result: null, readings: null, alerted: new Map(),
};
window.__state = state; // used by the video capture script

const city = createCity($('#stage'), { onSelect: select });

// ---------- controls ----------
const sel = $('#district');
DISTRICTS.forEach((d) => sel.add(new Option(d.name, d.id)));
sel.value = 18;

function inject(kind, id = +sel.value) {
  const e = kind === 'leak' ? { cause: 'leak', size: R.uniform(0.12, 0.3) }
    : kind === 'illegal' ? { cause: 'theft', mode: 'illegal', size: R.uniform(0.18, 0.38) }
    : kind === 'tampered' ? { cause: 'theft', mode: 'tampered', f: R.uniform(0.45, 0.7), u: R.uniform(0.4, 0.7) }
    : { cause: 'normal' };
  state.events[id] = e;
  state.alerted.delete(id);
  city.setEvents(state.events);
  tick(true);
  if (kind !== 'clear') select(id);
}
window.__inject = inject;

document.querySelectorAll('[data-inject]').forEach((b) => b.addEventListener('click', () => inject(b.dataset.inject)));
$('#random').addEventListener('click', () => {
  const id = Math.floor(R() * DISTRICTS.length);
  sel.value = id; inject(R.pick(['leak', 'illegal', 'tampered']), id);
});
function resetCity() {
  state.events = DISTRICTS.map(() => ({ cause: 'normal' })); state.alerted.clear();
  setWeekend(false); city.setEvents(state.events); tick(true);
}
$('#clearAll').addEventListener('click', () => { resetCity(); state.selected = -1; city.overview(); render(); });
function setWeekend(on) { $('#weekend').checked = on; state.lowDemand = on; }

// One-click scenarios for first-time visitors
const SCENARIOS = {
  leak: () => inject('leak', 18),
  tampered: () => inject('tampered', 7),
  illegal: () => inject('illegal', 12),
  weekend: () => { setWeekend(true); tick(true); select(6); },
  mix: () => { inject('leak', 18); inject('tampered', 7); inject('illegal', 12); state.selected = -1; city.overview(); render(); },
};
function runScenario(name) {
  resetCity();
  SCENARIOS[name]();
  document.querySelectorAll('.scn').forEach((b) => b.setAttribute('aria-pressed', b.dataset.scn === name));
}
document.querySelectorAll('.scn').forEach((b) => b.addEventListener('click', () => runScenario(b.dataset.scn)));

// Welcome card, shown once
const welcome = $('#welcome');
const closeWelcome = () => { welcome.hidden = true; try { localStorage.setItem('jwa-welcomed', '1'); } catch {} };
if (!window.__CAPTURE && !localStorage.getItem('jwa-welcomed')) welcome.hidden = false;
$('#welcomeGo').addEventListener('click', () => { closeWelcome(); runScenario('leak'); });
$('#welcomeClose').addEventListener('click', closeWelcome);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!welcome.hidden) closeWelcome(); else { state.selected = -1; city.overview(); render(); }
});
$('#noise').addEventListener('input', (e) => {
  state.noise = e.target.value / 100; $('#noiseOut').textContent = `±${e.target.value}%`;
  state.limits = calibrate(state.noise); tick(true);
});
$('#thr').addEventListener('input', (e) => {
  state.theftThreshold = +e.target.value; $('#thrOut').textContent = `${Math.round(e.target.value * 100)}%`; tick(true);
});
$('#weekend').addEventListener('change', (e) => { state.lowDemand = e.target.checked; tick(true); });
$('#truth').addEventListener('change', (e) => { city.setShowTruth(e.target.checked); render(); });
$('#pause').addEventListener('change', (e) => { state.paused = e.target.checked; });
$('#overview').addEventListener('click', () => { state.selected = -1; city.overview(); render(); });

document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
function showView(v) {
  document.querySelectorAll('.tabs button').forEach((x) => x.setAttribute('aria-selected', x.dataset.view === v));
  $('#evalPage').hidden = v !== 'eval';
  $('#howPage').hidden = v !== 'how';
}
window.__showView = showView;

if (matchMedia('(prefers-reduced-motion: reduce)').matches) city.setAutoRotate(false);

// ---------- live loop ----------
function tick(force = false) {
  if (state.paused && !force && state.readings) return;
  state.readings = DISTRICTS.map((d) => readDistrict(d, state.events[d.id], { noise: state.noise, lowDemand: state.lowDemand }, R));
  state.result = runAgent(state.readings, state.limits, { theftThreshold: state.theftThreshold });
  city.update(state.result, state.readings);
  logAlerts();
  render();
}
if (!window.__CAPTURE) setInterval(tick, 1400);
// Deterministic capture: advance the app by a fixed step per video frame.
let capClock = 0, lastTick = 0;
window.__step = (dt) => { capClock += dt; if (capClock - lastTick >= 1.4) { lastTick = capClock; tick(); } city.step(dt); };
window.__city = city;

function select(id) {
  state.selected = id; sel.value = id; city.select(id); render();
}
window.__select = select;

const colorOf = (label) => `var(--${label})`;
const LABEL = { normal: 'Normal use', leak: 'Leak', theft: 'Theft' };
const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function logAlerts() {
  const log = $('#log');
  state.streak = state.streak || {};
  state.result.districts.forEach((d) => {
    const prev = state.alerted.get(d.id);
    const s = state.streak[d.id] || { label: 'normal', n: 0 };
    const cur = d.risk > 0.5 && d.label !== 'normal' ? d.label : 'normal';
    state.streak[d.id] = s.label === cur ? { label: cur, n: s.n + 1 } : { label: cur, n: 1 };
    const confirmed = cur !== 'normal' && state.streak[d.id].n >= 2;
    if (confirmed && !prev) {
      state.alerted.set(d.id, d.label);
      log.querySelector('.empty')?.remove();
      const li = document.createElement('li');
      li.style.setProperty('--c', colorOf(d.label));
      li.innerHTML = `<time>${now()}</time><b>${DISTRICTS[d.id].name}</b>: ${LABEL[d.label].toLowerCase()} suspected, ${Math.round(d.posterior[d.label] * 100)}% sure`;
      li.addEventListener('click', () => select(d.id));
      log.prepend(li);
      while (log.children.length > 12) log.lastChild.remove();
    } else if (cur === 'normal' && state.streak[d.id].n >= 3 && prev) state.alerted.delete(d.id);
  });
}

function render() {
  if (!state.result) return;
  renderRanking();
  const top = state.result.ranking[0];
  if (state.selected < 0 && state.result.districts[top].risk <= 0.5) {
    $('#detail').innerHTML = `<div class="empty-state"><h2>All 20 districts look normal</h2>
      <p>The water going in matches what customers' meters record, so the agent has nothing to report.</p>
      <p>Pick a scenario on the left to create a problem, or click any district on the map to see what the agent checks.</p></div>`;
    return;
  }
  renderDetail(state.selected >= 0 ? state.selected : top);
}

function renderRanking() {
  const { districts, ranking } = state.result;
  const top = ranking.slice(0, 3).map((id, k) => {
    const d = districts[id];
    const lab = d.risk > 0.5 ? d.label === 'normal' ? (d.posterior.leak >= d.posterior.theft ? 'leak' : 'theft') : d.label : 'normal';
    return `<button class="suspect" style="--c:${colorOf(lab)}" data-id="${id}">
      <small>Suspect ${k + 1}</small><strong>${DISTRICTS[id].name}</strong>
      <em>${Math.round(d.risk * 100)}% chance of a problem${d.risk > 0.5 ? ` · ${LABEL[d.label].toLowerCase()}` : ''}</em></button>`;
  }).join('');
  const bars = districts.map((d) => {
    const lab = d.risk > 0.5 ? d.label === 'normal' ? (d.posterior.leak >= d.posterior.theft ? 'leak' : 'theft') : d.label : 'normal';
    return `<i style="height:${Math.max(4, d.risk * 100)}%;--c:${colorOf(lab)}" title="${DISTRICTS[d.id].name}: ${Math.round(d.risk * 100)}%" data-id="${d.id}"></i>`;
  }).join('');
  $('#ranking').innerHTML = `${top}<div class="strip"><small>All 20 districts, ranked by 1 − P(normal)</small><div class="bars">${bars}</div></div>`;
  $('#ranking').querySelectorAll('[data-id]').forEach((el) => el.addEventListener('click', () => select(+el.dataset.id)));
}

function renderDetail(id) {
  const dist = DISTRICTS[id];
  const d = state.result.districts[id];
  const r = state.readings[id];
  const ev = state.events[id];
  const truth = $('#truth').checked;
  const truthText = ev.cause === 'leak' ? `Burst pipe losing ${Math.round(ev.size * 100)}% of demand`
    : ev.cause === 'theft' ? ev.mode === 'tampered' ? `${Math.round(ev.f * 100)}% of meters tampered, under-reading by ${Math.round(ev.u * 100)}%` : `Illegal connection taking ${Math.round(ev.size * 100)}% of demand`
    : 'No incident';
  const truthColor = ev.cause === 'normal' ? 'var(--mute)' : colorOf(ev.cause);
  const label = d.label;
  const unsure = label === 'normal' && d.risk > 0.5;
  const head = unsure ? 'Water is going missing' : { normal: 'Everything looks normal', leak: 'Probably a leak', theft: 'Probably theft' }[label];
  const sure = Math.round((unsure ? d.risk : d.posterior[label]) * 100);
  const tone = unsure ? (d.posterior.leak >= d.posterior.theft ? 'leak' : 'theft') : label;
  const why = unsure ? `The agent sees a loss, but it is only ${Math.round(d.posterior.theft * 100)}% sure it is theft, below the ${Math.round(state.theftThreshold * 100)}% it needs before accusing anyone.` : d.why;
  const PLAIN = {
    R1: ['More water goes in than the meters record', 'The water balance adds up'],
    R2: ['Pressure is lower than usual', 'Pressure is normal'],
    R3: ['Water is flowing at night, 2–4 am', 'Night flow is normal'],
    R4: ['Meters read lower than this district’s usual', 'Meters read about as usual'],
  };
  $('#detail').innerHTML = `
    <div class="d-head">
      <h2>${dist.name}</h2>
      <p>${dist.age === 'old' ? 'Old pipes' : 'Newer pipes'}, ${dist.base} m³/h on an average day${r.lowDemand ? ', low-demand day' : ''}</p>
    </div>
    <div class="verdict big" style="--c:${colorOf(tone)}">
      <small>The agent's verdict</small>
      <strong>${head}</strong>
      <em>${sure}% sure</em>
      <p>${why}</p>
    </div>
    ${truth ? `<p class="truth" style="--c:${truthColor}">What really happened: ${truthText}</p>` : ''}
    <div class="block"><h3>Why the agent thinks so</h3>
      <ul class="rules">${d.fired.map((f) => `<li class="${f.on ? 'on' : ''}"><b aria-label="${f.on ? 'yes' : 'no'}">${f.on ? '✓' : '–'}</b><span><strong>${PLAIN[f.id][f.on ? 0 : 1]}</strong><small>${f.id}: ${f.text}</small></span></li>`).join('')}</ul></div>
    <div class="block"><h3>How likely is each cause</h3>
      <div class="post">${['normal', 'leak', 'theft'].map((c) => `
        <div class="p" style="--c:${colorOf(c)}"><span>${LABEL[c].replace(' use', '')}</span>
          <div class="track"><div class="fill" style="width:${(d.posterior[c] * 100).toFixed(1)}%"></div>${c === 'theft' ? `<i class="thr" style="left:${state.theftThreshold * 100}%" title="Needed to say theft"></i>` : ''}</div>
          <b>${(d.posterior[c] * 100).toFixed(0)}%</b></div>`).join('')}
      </div>
      <p class="note-s">Dashed mark: how sure the agent must be before it says “theft”.</p></div>
    <details class="block more" id="bnBox" ${state.bnOpen ? 'open' : ''}><summary>Show the Bayesian network</summary>${bnSVG(d, r)}</details>
    <details class="block more" id="rdBox" ${state.rdOpen ? 'open' : ''}><summary>Show raw sensor readings</summary>
      <div class="readings">
        <div><small>Water in (inflow meter)</small><b>${r.inflow.toFixed(0)} m³/h</b></div>
        <div><small>Customer meters</small><b>${r.metered.toFixed(0)} m³/h</b></div>
        <div><small>Pressure</small><b>${r.pressure.toFixed(2)} bar</b></div>
        <div><small>Night flow, 2–4 am</small><b>${r.night.toFixed(0)} m³/h</b></div>
      </div><p class="note-s">Sensor noise ±${Math.round(state.noise * 100)}%.</p></details>`;
  $('#bnBox').addEventListener('toggle', (e) => { state.bnOpen = e.target.open; });
  $('#rdBox').addEventListener('toggle', (e) => { state.rdOpen = e.target.open; });
}

function bnSVG(d, r) {
  const f = d.facts;
  const node = (x, y, name, kind, val) => {
    const on = kind === 'obs' && val === true;
    const w = Math.max(76, name.length * 7.4 + 18);
    const fill = on ? '#9fe8ff' : kind === 'cause' ? 'rgba(207,227,238,0.08)' : 'transparent';
    const stroke = kind === 'hidden' || kind === 'cause' ? 'stroke-dasharray="4 3"' : '';
    const txt = on ? '#12324a' : '#f4f8fa';
    const sub = kind === 'obs' ? (typeof val === 'boolean' ? (val ? 'true' : 'false') : val) : '';
    return `<g><rect x="${x - w / 2}" y="${y - 14}" width="${w}" height="28" rx="14" fill="${fill}" stroke="#cfe3ee" stroke-opacity=".7" ${stroke}/>
      <text x="${x}" y="${y + (sub ? -1 : 4)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="${txt}">${name}</text>
      ${sub ? `<text x="${x}" y="${y + 10}" text-anchor="middle" font-size="9" fill="${txt}" opacity=".8">${sub}</text>` : ''}</g>`;
  };
  const edge = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#cfe3ee" stroke-opacity=".45" marker-end="url(#ar)"/>`;
  const p = d.posterior;
  const pie = ['normal', 'leak', 'theft'].map((c, i) => `<rect x="${158 + i * 22}" y="${132 - p[c] * 26}" width="16" height="${p[c] * 26}" fill="${{ normal: '#6fd3c1', leak: '#f2a93b', theft: '#e0457b' }[c]}"/>`).join('');
  return `<svg viewBox="0 0 360 250" role="img" aria-label="Bayesian network with current evidence">
    <defs><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#cfe3ee" fill-opacity=".6"/></marker></defs>
    ${edge(190, 38, 190, 84)}${edge(150, 108, 112, 62)}${edge(140, 116, 116, 116)}${edge(150, 126, 112, 168)}
    ${edge(232, 112, 262, 112)}${edge(300, 128, 300, 182)}${edge(222, 216, 254, 204)}
    ${node(190, 24, 'PipeAge', 'obs', r.pipeAge)}
    <g><rect x="134" y="84" width="112" height="56" rx="10" fill="rgba(207,227,238,0.07)" stroke="#cfe3ee" stroke-dasharray="4 3" stroke-opacity=".8"/>
      <text x="190" y="100" text-anchor="middle" font-size="12" font-weight="700" fill="#f4f8fa">Cause</text>${pie}</g>
    ${node(62, 52, 'Imbalance', 'obs', f.Imbalance)}
    ${node(62, 116, 'PressureDrop', 'obs', f.PressureDrop)}
    ${node(62, 178, 'NightFlow', 'obs', f.NightFlow)}
    ${node(305, 112, 'Tampered', 'hidden')}
    <text x="305" y="141" text-anchor="middle" font-size="10" fill="#e0457b">P = ${(d.pTampered * 100).toFixed(0)}%</text>
    ${node(300, 196, 'MeterLow', 'obs', f.MeterLow)}
    ${node(180, 222, 'LowDemand', 'obs', r.lowDemand)}
    <text x="10" y="246" font-size="9.5" fill="#8fb2c7">Filled = observed true · outline = observed false · dashed = hidden, inferred</text>
  </svg>`;
}

// ---------- evaluation page ----------
const pct = (o) => `${(o.mean * 100).toFixed(1)}%`;
const sd = (o) => `± ${(o.sd * 100).toFixed(1)}`;

$('#runEval').addEventListener('click', () => {
  const out = $('#evalOut');
  out.innerHTML = '<p class="muted">Running 2,500 test cases and the stress tests…</p>';
  $('#runEval').disabled = true;
  setTimeout(() => {
    const e = evaluate({ noise: 0.05, theftThreshold: state.theftThreshold });
    const rob = robustness({ theftThreshold: state.theftThreshold });
    window.__eval = { e, rob };
    renderEval(e, rob);
    $('#runEval').disabled = false; $('#runEval').textContent = 'Run again';
  }, 60);
});
window.__runEval = () => $('#runEval').click();

function renderEval(e, rob) {
  const a = e.agent;
  const base = rob.byNoise[0].accuracy.mean;
  const drop = Math.max(...rob.byNoise.map((x) => base - x.accuracy.mean));
  const cptDrop = base - rob.cpt.accuracy.mean;
  const row = (name, target, val, pass, th, ru) => `<tr><td>${name}</td><td>${target}</td>
    <td class="agent ${pass ? 'ok' : 'no'}">${val} ${pass ? '✓' : '✗'}</td><td>${th}</td><td>${ru}</td></tr>`;
  const bar = (items, max = 1) => {
    const h = 34;
    return `<svg viewBox="0 0 460 ${items.length * h + 10}">${items.map((it, i) => `
      <text x="0" y="${i * h + 21}" font-size="12.5" fill="#cfe3ee">${it.name}</text>
      <rect x="150" y="${i * h + 8}" width="${(it.v / max) * 260}" height="18" fill="${it.c}"/>
      <text x="${156 + (it.v / max) * 260}" y="${i * h + 21}" font-size="12.5" font-weight="600" fill="#f4f8fa">${(it.v * 100).toFixed(1)}%</text>`).join('')}
      ${items.target ? `<line x1="${150 + items.target * 260}" x2="${150 + items.target * 260}" y1="0" y2="${items.length * h + 6}" stroke="#f4f8fa" stroke-dasharray="3 3"/>` : ''}</svg>`;
  };
  const accItems = [
    { name: 'Rules + Bayes agent', v: a.accuracy.mean, c: '#9fe8ff' },
    { name: 'Rules only', v: e.rules.accuracy.mean, c: '#5f8fae' },
    { name: 'In-vs-out threshold [6]', v: e.threshold.accuracy.mean, c: '#5f8fae' },
  ]; accItems.target = 0.85;
  const locItems = [
    { name: 'Agent, top 3 of 20', v: a.top3.mean, c: '#9fe8ff' },
    { name: 'Largest loss, top 3', v: e.threshold.top3.mean, c: '#5f8fae' },
    { name: 'Random guess', v: 0.15, c: '#3c6584' },
  ]; locItems.target = 0.8;
  const cm = e.confusion; const maxc = Math.max(...Object.values(cm).flatMap((x) => Object.values(x)));
  const pts = rob.byNoise.map((x, i) => [60 + i * 160, 170 - (x.accuracy.mean - 0.6) / 0.4 * 150]);
  $('#evalOut').innerHTML = `
    <table class="targets">
      <thead><tr><th>Measure</th><th>Target (Report 1)</th><th>Agent</th><th>Threshold [6]</th><th>Rules only</th></tr></thead>
      <tbody>
      ${row('Correct labels', '≥ 85%', `${pct(a.accuracy)} <small class="muted">${sd(a.accuracy)}</small>`, a.accuracy.mean >= 0.85, pct(e.threshold.accuracy), pct(e.rules.accuracy))}
      ${row('Thefts found', '≥ 80%', `${pct(a.theftRecall)} <small class="muted">${sd(a.theftRecall)}</small>`, a.theftRecall.mean >= 0.8, pct(e.threshold.theftRecall), pct(e.rules.theftRecall))}
      ${row('False theft accusations', '< 10%', `${pct(a.falseTheft)} <small class="muted">${sd(a.falseTheft)}</small>`, a.falseTheft.mean < 0.1, pct(e.threshold.falseTheft), pct(e.rules.falseTheft))}
      ${row('True district in top 3', '≥ 80%', `${pct(a.top3)} <small class="muted">${sd(a.top3)}</small>`, a.top3.mean >= 0.8, `${pct(e.threshold.top3)} (largest loss)`, '–')}
      ${row('Accuracy drop, noise ±5→15%', '≤ 10 pts', `${(drop * 100).toFixed(1)} pts`, drop <= 0.1, '–', '–')}
      ${row('Accuracy drop, CPTs ±20%', '≤ 10 pts', `${(cptDrop * 100).toFixed(1)} pts`, cptDrop <= 0.1, '–', '–')}
      </tbody></table>
    <div class="grid2">
      <div class="card"><h3>Correct labels by method</h3><p>Dashed line: 85% target. Threshold cannot name theft, so it calls every loss a leak.</p>${bar(accItems)}</div>
      <div class="card"><h3>Finding the district</h3><p>Dashed line: 80% target. Random guessing scores 15%.</p>${bar(locItems)}</div>
      <div class="card"><h3>What the agent said, seed 1</h3><p>Rows are the true cause; columns are the agent's label.</p>
        <div class="confusion"><div></div><div class="h">Normal</div><div class="h">Leak</div><div class="h">Theft</div>
        ${['normal', 'leak', 'theft'].map((t) => `<div class="h">${LABEL[t]}</div>${['normal', 'leak', 'theft'].map((p) => `<div class="c" style="--a:${(cm[t][p] / maxc) * 0.75 + 0.04}">${cm[t][p]}</div>`).join('')}`).join('')}</div></div>
      <div class="card"><h3>Accuracy as sensors get worse</h3><p>Mean over 5 seeds. Dashed: 10-point allowed drop from ±5%.</p>
        <svg viewBox="0 0 420 200">
          <line x1="40" x2="400" y1="${170 - (base - 0.1 - 0.6) / 0.4 * 150}" y2="${170 - (base - 0.1 - 0.6) / 0.4 * 150}" stroke="#e0457b" stroke-dasharray="4 4"/>
          <polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#9fe8ff" stroke-width="2.5"/>
          ${pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#9fe8ff"/><text x="${p[0]}" y="${p[1] - 12}" text-anchor="middle" font-size="13" font-weight="600" fill="#f4f8fa">${(rob.byNoise[i].accuracy.mean * 100).toFixed(1)}%</text><text x="${p[0]}" y="192" text-anchor="middle" font-size="12" fill="#8fb2c7">±${[5, 10, 15][i]}% noise</text>`).join('')}
        </svg></div>
    </div>
    <p class="note">These numbers come from this browser simulator, a mass-balance model of 20 districts with background loss, demand variation and sensor noise. Report 3 plans the final test on WNTR hydraulic simulations in Python, so the final figures may differ. Rule limits are recalibrated from leak-free runs at each noise level; the theft threshold (${state.theftThreshold.toFixed(2)}) was tuned on 100 separate cases.</p>`;
}

tick(true);
