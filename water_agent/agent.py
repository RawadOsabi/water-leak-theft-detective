"""Step 3: decision and ranking, plus the simpler methods we compare with."""
from .bn import DEFAULT_CPT, infer
from .rules import apply_rules


def decide(posterior, theft_threshold=0.6):
    """Most likely cause, but say "theft" only if P(theft) >= the threshold."""
    order = sorted(posterior.items(), key=lambda kv: kv[1], reverse=True)
    label = order[0][0]
    if label == "theft" and posterior["theft"] < theft_threshold:
        label = order[1][0]
    return label


def explain(label, facts, p_tampered, low_demand):
    """One plain sentence a crew can act on."""
    if label == "leak":
        why = [w for f, w in (("PressureDrop", "pressure fell"),
                              ("NightFlow", "water keeps flowing at 2-4 am")) if facts.get(f)]
        return ("Water is lost and " + (" and ".join(why) or "the balance is off")
                + ": the signature of a burst or leaking pipe.")
    if label == "theft":
        if p_tampered > 0.5:
            return ("Meters read below their 30-day average while inflow is unchanged: "
                    "customer meters are likely tampered.")
        return ("Water goes missing at normal pressure with no night flow: "
                "an unmetered illegal connection is likely.")
    if facts.get("MeterLow") and low_demand:
        return "Meters are low, but it is a weekend or holiday, which explains the lower use."
    return "Inflow matches what the meters record: normal use."


def run_agent(readings, limits, cpt=DEFAULT_CPT, theft_threshold=0.6):
    """Rules -> Bayesian network -> decision for every district, then rank them."""
    districts = []
    for i, r in enumerate(readings):
        facts, s = apply_rules(r, limits)
        evidence = dict(facts, pipeAge=r["pipeAge"], lowDemand=r["lowDemand"])
        posterior, p_tampered = infer(evidence, cpt)
        label = decide(posterior, theft_threshold)
        districts.append({
            "id": i, "facts": facts, "stats": s, "posterior": posterior,
            "pTampered": p_tampered, "label": label, "risk": 1 - posterior["normal"],
            "why": explain(label, facts, p_tampered, r["lowDemand"]),
        })
    ranking = [d["id"] for d in sorted(districts, key=lambda d: d["risk"], reverse=True)]
    return districts, ranking


# ---- Simpler methods (baselines) -------------------------------------------

def baseline_threshold(r):
    """(a) Fixed in-vs-out limit, as in Sarangi (2020): any loss above 10% is a leak."""
    return "leak" if (r["inflow"] - r["metered"]) / r["inflow"] > 0.10 else "normal"


def baseline_rules(r, limits):
    """(b) The same four rules in a fixed order, without probabilities."""
    f, _ = apply_rules(r, limits)
    if f["Imbalance"] and (f["PressureDrop"] or f["NightFlow"]):
        return "leak"
    if f["Imbalance"] or (f["MeterLow"] and not r["lowDemand"]):
        return "theft"
    return "normal"


def rank_by_imbalance(readings):
    """(c) Rank districts by the biggest share of missing water."""
    loss = [((r["inflow"] - r["metered"]) / r["inflow"], i) for i, r in enumerate(readings)]
    return [i for _, i in sorted(loss, key=lambda x: x[0], reverse=True)]
