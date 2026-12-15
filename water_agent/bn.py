"""Step 2: Bayesian network with expert probabilities (not learned).

    PipeAge -> Cause
    Cause -> Imbalance, PressureDrop, NightFlow, Tampered
    Tampered, LowDemand -> MeterLow

Hidden: Cause and Tampered. Observed: the rest. Inference is exact.
"""
import copy

CAUSES = ["normal", "leak", "theft"]

DEFAULT_CPT = {
    "cause": {  # P(Cause | PipeAge)
        "old": {"normal": 0.50, "leak": 0.32, "theft": 0.18},
        "new": {"normal": 0.58, "leak": 0.17, "theft": 0.25},
    },
    "tampered": {"normal": 0.02, "leak": 0.02, "theft": 0.5},       # P(Tampered | Cause)
    "imbalance": {"normal": 0.08, "leak": 0.85, "theft": 0.9},      # P(Imbalance | Cause)
    "pressureDrop": {"normal": 0.06, "leak": 0.8, "theft": 0.1},    # P(PressureDrop | Cause)
    "nightFlow": {"normal": 0.06, "leak": 0.85, "theft": 0.15},     # P(NightFlow | Cause)
    "meterLow": {  # P(MeterLow | Tampered, LowDemand)
        "T,LD": 0.97, "T,-": 0.92, "F,LD": 0.65, "F,-": 0.06,
    },
}


def bern(p, value):
    """P(X = value) for a yes/no variable with P(X = yes) = p.

    value None means the sensor is missing: the factor sums to 1.
    """
    if value is None:
        return 1.0
    return p if value else 1 - p


def infer(evidence, cpt=DEFAULT_CPT):
    """Posterior P(Cause | evidence) and P(Tampered | evidence).

    Variable elimination: for each cause, Tampered is summed out first
    (the message tau), then the result is normalised.
    """
    joint, p_tampered_given = {}, {}
    for c in CAUSES:
        factor = (cpt["cause"][evidence["pipeAge"]][c]
                  * bern(cpt["imbalance"][c], evidence["Imbalance"])
                  * bern(cpt["pressureDrop"][c], evidence["PressureDrop"])
                  * bern(cpt["nightFlow"][c], evidence["NightFlow"]))
        tau, with_t = 0.0, 0.0
        for t in (True, False):
            key = ("T" if t else "F") + ("," + ("LD" if evidence["lowDemand"] else "-"))
            term = bern(cpt["tampered"][c], t) * bern(cpt["meterLow"][key], evidence["MeterLow"])
            tau += term
            if t:
                with_t = term
        joint[c] = factor * tau
        p_tampered_given[c] = with_t / tau
    z = sum(joint.values())
    posterior = {c: joint[c] / z for c in CAUSES}
    p_tampered = sum(posterior[c] * p_tampered_given[c] for c in CAUSES)
    return posterior, p_tampered


def perturb_cpt(rng, s=0.2, base=DEFAULT_CPT):
    """Stress test: multiply every probability by a random factor in [1-s, 1+s]."""
    def jiggle(p):
        return min(0.99, max(0.01, p * (1 + rng.uniform(-s, s))))
    out = copy.deepcopy(base)
    for age in ("old", "new"):
        for c in CAUSES:
            out["cause"][age][c] = jiggle(out["cause"][age][c])
        total = sum(out["cause"][age].values())
        for c in CAUSES:
            out["cause"][age][c] /= total
    for key in ("tampered", "imbalance", "pressureDrop", "nightFlow"):
        for c in CAUSES:
            out[key][c] = jiggle(out[key][c])
    for key in out["meterLow"]:
        out["meterLow"][key] = jiggle(out["meterLow"][key])
    return out
