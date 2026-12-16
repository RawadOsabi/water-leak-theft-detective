# Water Leak & Theft Detective: Telling a Leak from Theft in Jeddah

CS3081 Artificial Intelligence, Effat College of Engineering, Fall 2026
Instructor: Dr Naila Marir
Group: 17, Section: 1

## Links

- GitHub: https://github.com/RawadOsabi/water-leak-theft-detective
- Video (5 minutes maximum): https://youtu.be/PNOv6nXKsQA
- Live 3D simulator (optional, runs in the browser): https://rawadosabi.github.io/water-agent/
- Project overview film (1:50, English): https://rawadosabi.github.io/videos/water-agent-demo.mp4. It explains the problem and how the agent reasons, then shows five scenarios in the 3D simulator and the results. It is a short overview, separate from the 5-minute course video above.

## About the project

Jeddah loses about 40% of the water in its network, through leaking pipes and through theft by illegal connections or tampered meters, and in flow data the two look the same. Our agent watches 20 simulated Jeddah districts: four forward-chaining rules turn noisy sensor readings into facts, and a Bayesian network with expert probabilities (including a hidden "tampered meter" node) infers whether each district has a leak, a theft or normal use, then ranks the districts. On 2,500 test cases it labels 93.8% correctly, against 73.0% for a fixed in-vs-out threshold, and finds 80.7% of thefts.

## How to install

```bash
pip install -r requirements.txt
```

Python 3.10 or newer.

## How to run the demo

```bash
python demo.py
```

You should see: the agent's reasoning for six scenarios, one after another. For each one it prints the top 3 suspect districts with P(normal), P(leak) and P(theft), which rules fired (R1–R4) and why, the verdict with its probability, a one-line explanation, and what the simple threshold method says. The scenarios are a normal day, a burst pipe in Al-Balad, tampered meters in Al-Salamah, an illegal connection in Al-Safa, a weekend, and the Al-Balad leak with its pressure sensor offline.

To run one scenario: `python demo.py --scenario tampered` (choices: normal, leak, tampered, illegal, weekend, missing).

To reproduce every number and figure in the report (about 20 seconds):

```bash
python run_experiments.py      # writes results/results.md, results/results.json and the figures
python -m pytest               # 4 checks, including exact inference against the full joint table
```

## Libraries

- matplotlib: figures in `run_experiments.py`
- pytest: tests

The agent itself (rules, Bayesian network, inference) uses only the Python standard library. All are in `requirements.txt`.

## What is where

| File | What it does |
|---|---|
| `water_agent/sim.py` | Environment: 20 Jeddah districts, mass-balance readings, noise, leak / illegal tap / tampered meters |
| `water_agent/rules.py` | Step 1: rules R1–R4 (forward chaining), limits from leak-free runs |
| `water_agent/bn.py` | Step 2: Bayesian network, expert probabilities, exact inference by variable elimination |
| `water_agent/agent.py` | Step 3: decision (theft only if P ≥ 0.6), ranking, explanations, and the baselines |
| `water_agent/evaluate.py` | Evaluation: 5 seeds × 500 cases, difficult cases, noise and ±20% probability tests |
| `demo.py`, `run_experiments.py`, `tests/` | Demo, all experiments, checks |
| `index.html`, `src/` | Optional 3D web simulator of the same agent (JavaScript, `npm install && npm run dev`) |

## Team

| Name | Student ID | What she or he did |
|---|---|---|
| Rawad Osabi | S24109230 | (~50%) The whole agent: the simulator of 20 Jeddah districts, rules R1–R4, the Bayesian network with exact inference, the decision step (theft only if P ≥ 0.6) and ranking, the demo, the tests, the GitHub repo and the 3D simulator. |
| Osama Bafaraj | S24109608 | (~25%) The research and the baselines: the problem and research question, the literature review and gaps, and the three comparison methods (fixed threshold, rules only, max-imbalance). |
| Suhaib Abdulqader | S23208892 | (~25%) The evaluation: the 2,500 test cases, the results table and figures, the robustness tests (noise and ±20% probabilities), the confusion matrix and the failure analysis. |
