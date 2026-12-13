# Water Leak & Theft Detective — simulator

CS3081 AI, Fall 2026, Effat University. Team: Rawad, Osama, Suhaib.

**Status: completed.** The agent, the simulator, the evaluation and the demo video (English and Arabic) are finished.

**[Try it live](https://rawadosabi.github.io/water-agent/)** · **[Watch the 1:50 demo video](https://rawadosabi.github.io/videos/water-agent-demo.mp4)** · [Project page](https://rawadosabi.github.io/project.html?p=water-agent)

![The simulator with three incidents: a leak in Al-Balad and thefts in Al-Salamah and Al-Safa, ranked as the top 3 suspects](docs/screenshot.jpg)

A 3D web simulator of the agent described in Reports 1–3: rules (R1–R4) turn noisy district readings into
facts, a Bayesian network infers the cause (normal, leak, theft) with a hidden tampered-meter node,
and the agent ranks the 20 Jeddah districts by 1 − P(normal).

## Run it

```
npm install
npm run dev        # open http://localhost:5173
npm run eval       # the 500-case × 5-seed evaluation in the terminal
```

## What is where

| File | Report section |
| --- | --- |
| `src/model/sim.js` | Inputs: 20 districts, mass-balance readings, noise, leak / illegal tap / tampered meters (30–70%) |
| `src/model/rules.js` | Step 1: rules R1–R4, limits calibrated from leak-free runs |
| `src/model/bn.js` | Step 2: Bayesian network, expert CPTs, exact inference, ±20% CPT stress test |
| `src/model/agent.js` | Step 3: decision (theft only if P ≥ 0.6), ranking, explanations, three baselines |
| `src/model/evaluate.js` | Step 5: 500 cases (40/35/25), 5 seeds, noise ±5/10/15%, metrics vs targets |
| `src/scene/city3d.js` | 3D blueprint of the network (Three.js) |
| `src/ui/main.js` | Dashboard: incidents, evidence chain, alerts, evaluation page |
| `scripts/capture.mjs` | Records deterministic 30 fps footage for the demo video |

## Results (this simulator, noise ±5%, mean of 5 seeds)

| Measure | Target | Agent | Threshold [6] | Rules only |
| --- | --- | --- | --- | --- |
| Correct labels | ≥ 85% | 93.8% | 73.0% | 90.6% |
| Thefts found | ≥ 80% | 80.7% | 0% | 78.3% |
| False theft accusations | < 10% | 1.1% | 0% | 3.3% |
| True district in top 3 | ≥ 80% | 99.7% | 99.6% (largest loss) | – |
| Accuracy drop, noise ±5→15% | ≤ 10 pts | 7.3 pts | | |
| Accuracy drop, CPTs ±20% | ≤ 10 pts | 2.5 pts | | |

Report 3 plans the final test on WNTR hydraulic simulations in Python; these numbers come from the
JavaScript mass-balance simulator here and may differ from that test.
