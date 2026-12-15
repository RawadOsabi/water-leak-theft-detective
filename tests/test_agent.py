"""Checks that the agent does what the report says.  Run:  python -m pytest"""
import itertools

from water_agent.agent import decide, run_agent
from water_agent.bn import CAUSES, DEFAULT_CPT, bern, infer
from water_agent.evaluate import score_run
from water_agent.rules import calibrate
from water_agent.sim import DISTRICTS, Rng, read_district


def brute_force(evidence, cpt=DEFAULT_CPT):
    """P(Cause | evidence) by summing the full joint table (no shortcuts)."""
    scores = {c: 0.0 for c in CAUSES}
    for c, t in itertools.product(CAUSES, (True, False)):
        key = ("T" if t else "F") + ("," + ("LD" if evidence["lowDemand"] else "-"))
        p = (cpt["cause"][evidence["pipeAge"]][c] * bern(cpt["tampered"][c], t)
             * bern(cpt["imbalance"][c], evidence["Imbalance"])
             * bern(cpt["pressureDrop"][c], evidence["PressureDrop"])
             * bern(cpt["nightFlow"][c], evidence["NightFlow"])
             * bern(cpt["meterLow"][key], evidence["MeterLow"]))
        scores[c] += p
    z = sum(scores.values())
    return {c: v / z for c, v in scores.items()}


def all_evidence():
    for vals in itertools.product((True, False, None), repeat=4):
        for age, ld in itertools.product(("old", "new"), (True, False)):
            yield dict(zip(("Imbalance", "PressureDrop", "NightFlow", "MeterLow"), vals),
                       pipeAge=age, lowDemand=ld)


def test_inference_matches_full_joint():
    for ev in all_evidence():
        post, _ = infer(ev)
        exact = brute_force(ev)
        assert abs(sum(post.values()) - 1) < 1e-12
        for c in CAUSES:
            assert abs(post[c] - exact[c]) < 1e-12


def test_theft_needs_threshold():
    assert decide({"normal": 0.3, "leak": 0.15, "theft": 0.55}) == "normal"
    assert decide({"normal": 0.3, "leak": 0.1, "theft": 0.6}) == "theft"


def test_burst_pipe_is_called_a_leak():
    limits = calibrate(0.05)
    rng = Rng(8)
    target = next(d for d in DISTRICTS if d["name"] == "Al-Balad")
    readings = [read_district(d, {"cause": "leak", "size": 0.25} if d is target else {"cause": "normal"},
                              0.05, False, rng) for d in DISTRICTS]
    districts, ranking = run_agent(readings, limits)
    assert districts[target["id"]]["label"] == "leak"
    assert ranking[0] == target["id"]


def test_same_seed_same_numbers():
    a = score_run(11, 0.05, n=50)
    b = score_run(11, 0.05, n=50)
    assert a["agent"]["accuracy"] == b["agent"]["accuracy"]
    assert a["confusion"] == b["confusion"]
