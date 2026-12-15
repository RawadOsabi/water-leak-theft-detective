"""Demo: watch the agent reason about one day in Jeddah's 20 districts.

    python demo.py                      # all scenarios, one after another
    python demo.py --scenario leak      # one scenario
    python demo.py --scenario missing   # difficult case: a pressure sensor is offline

Scenarios: normal, leak, tampered, illegal, weekend, missing.
"""
import argparse
import sys

from water_agent.agent import baseline_threshold, run_agent
from water_agent.rules import calibrate
from water_agent.sim import DISTRICTS, Rng, read_district

NOISE = 0.05

# name -> (district, event, weekend?, pressure sensor offline?, what we inject)
SCENARIOS = {
    "normal": (None, None, False, False,
               "A normal weekday: nothing is injected."),
    "leak": ("Al-Balad", {"cause": "leak", "size": 0.25}, False, False,
             "A burst pipe in Al-Balad losing 25% of its demand."),
    "tampered": ("Al-Salamah", {"cause": "theft", "mode": "tampered", "f": 0.6, "u": 0.5},
                 False, False,
                 "Difficult case (wrong data): 60% of Al-Salamah's meters under-report by 50%."),
    "illegal": ("Al-Safa", {"cause": "theft", "mode": "illegal", "size": 0.3}, False, False,
                "An illegal connection in Al-Safa taking 30% extra water."),
    "weekend": (None, None, True, False,
                "A weekend: every district uses less water. Nobody should be accused."),
    "missing": ("Al-Balad", {"cause": "leak", "size": 0.25}, False, True,
                "Difficult case (missing data): the same Al-Balad leak, but its pressure sensor is offline."),
}


def build_readings(scenario, seed):
    """Sensor readings for all 20 districts in one scenario."""
    name, event, weekend, offline, _ = SCENARIOS[scenario]
    rng = Rng(seed)
    readings = []
    for d in DISTRICTS:
        ev = event if d["name"] == name else {"cause": "normal"}
        r = read_district(d, ev, NOISE, weekend, rng)
        if offline and d["name"] == name:
            r["pressure"] = None
        readings.append(r)
    return readings


def show(scenario, seed, limits):
    target, _, weekend, _, story = SCENARIOS[scenario]
    readings = build_readings(scenario, seed)
    districts, ranking = run_agent(readings, limits)

    print("=" * 78)
    print(f"SCENARIO: {scenario}   {story}")
    print("=" * 78)
    flagged = [d for d in districts if d["label"] != "normal"]
    print(f"{len(flagged)} of 20 districts flagged."
          + ("  (weekend)" if weekend else ""))

    print("\nTop 3 suspects (ranked by 1 - P(normal)):")
    print(f"  {'district':<16}{'P(normal)':>10}{'P(leak)':>9}{'P(theft)':>10}  verdict")
    for i in ranking[:3]:
        d = districts[i]
        p = d["posterior"]
        print(f"  {DISTRICTS[i]['name']:<16}{p['normal']:>10.2f}{p['leak']:>9.2f}{p['theft']:>10.2f}  {d['label']}")

    focus = next((d for d in districts if DISTRICTS[d["id"]]["name"] == target), districts[ranking[0]])
    name = DISTRICTS[focus["id"]]["name"]
    print(f"\nWhy, for {name}:")
    s = focus["stats"]
    shown = {
        "R1 Imbalance   ": ("imbalance", "inflow - meters = {:.1%} of inflow"),
        "R2 PressureDrop": ("pressureRatio", "pressure at {:.1%} of normal"),
        "R3 NightFlow   ": ("nightRatio", "night flow at {:.1%} of normal"),
        "R4 MeterLow    ": ("meterRatio", "meters at {:.1%} of 30-day average"),
    }
    for label, (key, text) in shown.items():
        fact = focus["facts"][label[3:].strip()]
        mark = "?" if fact is None else ("YES" if fact else "no")
        value = "sensor offline, fact unknown" if s[key] is None else text.format(s[key])
        print(f"  {label} {mark:>3}   {value}")
    print(f"  Verdict: {focus['label'].upper()}  "
          f"(P = {focus['posterior'][focus['label']]:.0%}, P(tampered meter) = {focus['pTampered']:.0%})")
    print(f"  {focus['why']}")
    print(f"  Simple threshold method says: {baseline_threshold(readings[focus['id']]).upper()}")
    print()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--scenario", choices=list(SCENARIOS) + ["all"], default="all")
    parser.add_argument("--seed", type=int, default=8, help="random seed for sensor noise")
    args = parser.parse_args()
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    limits = calibrate(NOISE)
    print(f"Rule limits from leak-free runs: imbalance > {limits['imbalance']:.1%}, "
          f"pressure < {limits['pressure']:.1%}, night flow > {limits['night']:.1%}, "
          f"meters < {limits['meter']:.1%}\n")
    for name in (SCENARIOS if args.scenario == "all" else [args.scenario]):
        show(name, args.seed, limits)


if __name__ == "__main__":
    main()
