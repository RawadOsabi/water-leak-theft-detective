"""Step 5: evaluation, as planned in Report 3.

500 cases per seed (40% normal, 35% leak, 25% theft, half of the thefts
with tampered meters), 5 seeds, mean and standard deviation.
"""
import math
import time

from .agent import baseline_rules, baseline_threshold, rank_by_imbalance, run_agent
from .bn import DEFAULT_CPT, perturb_cpt
from .rules import calibrate
from .sim import Rng, make_case

SEEDS = [11, 22, 33, 44, 55]
METHODS = ["agent", "threshold", "rules"]
CAUSE_LIST = ["normal", "leak", "theft"]


def _metrics(pairs):
    """Accuracy, share of thefts found, and share of non-thefts called theft."""
    thefts = [p for t, p in pairs if t == "theft"]
    others = [p for t, p in pairs if t != "theft"]
    return {
        "accuracy": sum(t == p for t, p in pairs) / len(pairs),
        "theftRecall": sum(p == "theft" for p in thefts) / len(thefts) if thefts else math.nan,
        "falseTheft": sum(p == "theft" for p in others) / len(others) if others else math.nan,
    }


def score_run(seed, noise, n=500, cpt=DEFAULT_CPT, theft_threshold=0.6, missing_pressure=False):
    """Run every method on n cases from one seed.

    missing_pressure=True is the difficult case: the target district's
    pressure sensor is offline, so its reading is missing.
    """
    rng = Rng(seed)
    limits = calibrate(noise)
    pairs = {m: [] for m in METHODS}
    by_mode = {"tampered": [], "illegal": []}
    top3 = top3_imb = losses = 0
    confusion = {t: {p: 0 for p in CAUSE_LIST} for t in CAUSE_LIST}
    agent_time = 0.0
    for _ in range(n):
        case = make_case(rng, noise)
        readings = case["readings"]
        if missing_pressure:
            readings[case["target"]] = dict(readings[case["target"]], pressure=None)
        start = time.perf_counter()
        districts, ranking = run_agent(readings, limits, cpt, theft_threshold)
        agent_time += time.perf_counter() - start
        r = readings[case["target"]]
        truth, label = case["cause"], districts[case["target"]]["label"]
        confusion[truth][label] += 1
        pairs["agent"].append((truth, label))
        pairs["threshold"].append((truth, baseline_threshold(r)))
        pairs["rules"].append((truth, baseline_rules(r, limits)))
        if truth == "theft":
            by_mode[case["event"]["mode"]].append({
                "agent": label == "theft",
                "threshold": baseline_threshold(r) == "theft",
                "rules": baseline_rules(r, limits) == "theft",
            })
        if truth != "normal":
            losses += 1
            top3 += case["target"] in ranking[:3]
            top3_imb += case["target"] in rank_by_imbalance(readings)[:3]
    out = {m: _metrics(pairs[m]) for m in METHODS}
    out["agent"]["top3"] = top3 / losses
    out["threshold"]["top3"] = out["rules"]["top3"] = top3_imb / losses
    out["agent"]["msPerCase"] = 1000 * agent_time / n
    out["confusion"] = confusion
    out["theftByMode"] = {
        mode: {m: sum(x[m] for x in rows) / len(rows) for m in METHODS} | {"count": len(rows)}
        for mode, rows in by_mode.items()
    }
    return out


def mean_sd(xs):
    m = sum(xs) / len(xs)
    sd = math.sqrt(sum((x - m) ** 2 for x in xs) / max(1, len(xs) - 1))
    return {"mean": m, "sd": sd}


def summarize(runs):
    out = {}
    for m in METHODS:
        keys = [k for k in runs[0][m]]
        out[m] = {k: mean_sd([r[m][k] for r in runs]) for k in keys}
    out["confusion"] = {t: {p: sum(r["confusion"][t][p] for r in runs) for p in CAUSE_LIST}
                        for t in CAUSE_LIST}
    out["theftByMode"] = {
        mode: {m: mean_sd([r["theftByMode"][mode][m] for r in runs]) for m in METHODS}
        | {"count": sum(r["theftByMode"][mode]["count"] for r in runs)}
        for mode in ("tampered", "illegal")
    }
    return out


def tune_theft_threshold(noise=0.05):
    """Pick the theft threshold on 100 separate cases (seed 7777, not a test seed)."""
    best_t, best_score = 0.6, -1.0
    t = 0.4
    while t <= 0.85 + 1e-9:
        r = score_run(7777, noise, n=100, theft_threshold=t)
        score = r["agent"]["accuracy"] - (1 if r["agent"]["falseTheft"] > 0.1 else 0)
        if score > best_score:
            best_t, best_score = round(t, 2), score
        t += 0.05
    return best_t


def evaluate(noise=0.05, theft_threshold=0.6, n=500, missing_pressure=False):
    return summarize([score_run(s, noise, n, DEFAULT_CPT, theft_threshold, missing_pressure)
                      for s in SEEDS])


def robustness(theft_threshold=0.6, n=500):
    """Accuracy when sensors get noisier, and when every probability is off by up to 20%."""
    by_noise = {noise: evaluate(noise, theft_threshold, n)["agent"] for noise in (0.05, 0.10, 0.15)}
    rng = Rng(2026)
    cpt_runs = [score_run(s, 0.05, n, perturb_cpt(rng, 0.2), theft_threshold) for s in SEEDS]
    return by_noise, summarize(cpt_runs)["agent"]
