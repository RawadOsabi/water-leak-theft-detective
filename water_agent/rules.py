"""Step 1: knowledge-base rules R1-R4, applied by forward chaining.

Each rule turns a number into a yes/no fact. The limits are set from
leak-free runs at the current noise level. A missing sensor gives the
fact None (unknown), which the Bayesian network then sums out.
"""
from .sim import DISTRICTS, Rng, read_district


def stats(r):
    """Ratios the rules look at. A missing reading gives None."""
    def ratio(a, b):
        return None if a is None or b is None else a / b
    imbalance = None
    if r["inflow"] is not None and r["metered"] is not None:
        imbalance = (r["inflow"] - r["metered"]) / r["inflow"]
    return {
        "imbalance": imbalance,
        "pressureRatio": ratio(r["pressure"], r["P0"]),
        "nightRatio": ratio(r["night"], r["nightRef"]),
        "meterRatio": ratio(r["metered"], r["avg30"]),
    }


def _quantile(values, q):
    s = sorted(values)
    i = int(q * (len(s) - 1))
    return s[min(len(s) - 1, max(0, i))]


def calibrate(noise, seed=99):
    """Set the rule limits from 30 leak-free days of all 20 districts."""
    rng = Rng(seed)
    seen = {"imbalance": [], "pressureRatio": [], "nightRatio": [], "meterRatio": []}
    for _ in range(30):
        for d in DISTRICTS:
            s = stats(read_district(d, {"cause": "normal"}, noise, False, rng))
            for key in seen:
                seen[key].append(s[key])
    return {
        "noise": noise,
        "imbalance": max(0.10, _quantile(seen["imbalance"], 0.95)),  # R1 never below 10%
        "pressure": _quantile(seen["pressureRatio"], 0.05),
        "night": _quantile(seen["nightRatio"], 0.95),
        "meter": _quantile(seen["meterRatio"], 0.05),
    }


# (rule id, fact it proves, ratio it reads, test against the limit)
RULES = [
    ("R1", "Imbalance", "imbalance", lambda v, lim: v > lim["imbalance"]),
    ("R2", "PressureDrop", "pressureRatio", lambda v, lim: v < lim["pressure"]),
    ("R3", "NightFlow", "nightRatio", lambda v, lim: v > lim["night"]),
    ("R4", "MeterLow", "meterRatio", lambda v, lim: v < lim["meter"]),
]


def apply_rules(r, limits):
    """Forward chaining: fire every rule whose reading is available."""
    s = stats(r)
    facts = {}
    for _, fact, key, test in RULES:
        facts[fact] = None if s[key] is None else bool(test(s[key], limits))
    return facts, s
