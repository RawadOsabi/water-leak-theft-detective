"""Simulated Jeddah water network: 20 district metered areas (DMAs).

Readings come from a mass-balance model with sensor noise and adversarial
theft. They are NOT generated from the Bayesian network, so the evaluation
does not simply test the network against itself.
"""
import math

MASK = 0xFFFFFFFF


class Rng:
    """Seeded random numbers (mulberry32).

    The same generator as the web simulator, so a seed gives the same
    cases in Python and in the browser.
    """

    def __init__(self, seed):
        self.a = seed & MASK

    def __call__(self):
        self.a = (self.a + 0x6D2B79F5) & MASK
        t = self.a
        t = ((t ^ (t >> 15)) * (t | 1)) & MASK
        t = (t ^ ((t + (((t ^ (t >> 7)) * (t | 61)) & MASK)) & MASK)) & MASK
        return ((t ^ (t >> 14)) & MASK) / 4294967296

    def uniform(self, lo, hi):
        return lo + (hi - lo) * self()

    def normal(self, mu=0.0, sd=1.0):
        u = max(self(), 1e-12)
        v = self()
        return mu + sd * math.sqrt(-2 * math.log(u)) * math.cos(2 * math.pi * v)


# Real Jeddah districts. base = average demand (m3/h); age = pipe age.
_DISTRICTS = [
    ("Obhur", 820, "new"), ("Al-Shati", 940, "new"), ("Al-Muhammadiyah", 760, "new"),
    ("Al-Basateen", 690, "new"), ("Al-Naeem", 610, "new"), ("Al-Zahra", 1050, "old"),
    ("Al-Rawdah", 980, "old"), ("Al-Salamah", 1120, "old"), ("Al-Nahda", 540, "new"),
    ("Al-Andalus", 870, "old"), ("Al-Khalidiyah", 930, "old"), ("Al-Faisaliyah", 1240, "old"),
    ("Al-Safa", 1010, "new"), ("Al-Marwah", 960, "new"), ("Al-Hamra", 720, "old"),
    ("Al-Rehab", 840, "old"), ("Al-Sharafiyah", 660, "old"), ("Al-Aziziyah", 1080, "old"),
    ("Al-Balad", 590, "old"), ("Al-Ruwais", 650, "old"),
]

DISTRICTS = [
    {
        "id": i, "name": name, "base": base, "age": age,
        "P0": 3.0 + ((i * 37) % 9) / 10,          # normal pressure (bar)
        "bg": 0.045 if age == "old" else 0.03,     # known background loss rate
    }
    for i, (name, base, age) in enumerate(_DISTRICTS)
]

NIGHT_SHARE = 0.22  # night (2-4 am) demand as a share of average demand


def read_district(d, event, noise=0.05, low_demand=False, rng=None):
    """Sensor readings for one district during one event.

    event: {"cause": "normal" | "leak" | "theft", ...}. A theft is either an
    illegal unmetered connection or tampered meters that under-report.
    """
    n = noise / 2  # +-noise is a 2-sigma band
    demand = d["base"] * (0.72 if low_demand else 1) * (1 + rng.normal(0, 0.025))
    bg_loss = d["base"] * d["bg"]
    inflow = demand + bg_loss
    metered = demand
    pressure = d["P0"] * (1 + rng.normal(0, 0.01))
    night = NIGHT_SHARE * demand + bg_loss

    if event["cause"] == "leak":
        leak = event["size"] * d["base"]
        inflow += leak
        night += leak                              # a leak runs all night
        pressure *= 1 - 0.55 * event["size"]       # bigger leak, bigger pressure loss
    elif event["cause"] == "theft":
        if event["mode"] == "tampered":
            metered *= 1 - event["f"] * event["u"]  # share f of meters read u% low
        else:
            stolen = event["size"] * d["base"]      # illegal connection, unmetered
            inflow += stolen
            night += 0.04 * stolen                  # little use at night
            pressure *= 1 - 0.025 * event["size"]

    return {
        "inflow": inflow * (1 + rng.normal(0, n)),
        "metered": metered * (1 + rng.normal(0, n / 2)),   # sum of many meters
        "pressure": pressure * (1 + rng.normal(0, n / 2)),
        "night": night * (1 + rng.normal(0, n)),
        "avg30": d["base"] * 0.96,                          # 30-day metered average
        "nightRef": NIGHT_SHARE * d["base"] + d["base"] * d["bg"],
        "P0": d["P0"],
        "pipeAge": d["age"],
        "lowDemand": low_demand,
    }


def random_event(cause, rng):
    """Random size and type for an event of the given cause."""
    if cause == "leak":
        return {"cause": cause, "size": rng.uniform(0.06, 0.32)}
    if cause == "theft":
        if rng() < 0.5:
            f = rng.uniform(0.35, 0.7)
            u = rng.uniform(0.3, 0.7)              # meters under-report by 30-70%
            return {"cause": cause, "mode": "tampered", "f": f, "u": u}
        return {"cause": cause, "mode": "illegal", "size": rng.uniform(0.12, 0.4)}
    return {"cause": "normal"}


def make_case(rng, noise, mix=(0.4, 0.35, 0.25)):
    """One test case: one target district has the event, the other 19 are normal."""
    x = rng()
    cause = "normal" if x < mix[0] else "leak" if x < mix[0] + mix[1] else "theft"
    if cause == "leak":  # leaks are twice as likely in old pipes
        weights = [2 if d["age"] == "old" else 1 for d in DISTRICTS]
        r = rng() * sum(weights)
        target = 0
        r -= weights[0]
        while r > 0:
            target += 1
            r -= weights[target]
    else:
        target = math.floor(rng() * len(DISTRICTS))
    low_demand = rng() < 2 / 7  # weekend or holiday
    event = random_event(cause, rng)
    readings = [
        read_district(d, event if d["id"] == target else {"cause": "normal"}, noise, low_demand, rng)
        for d in DISTRICTS
    ]
    return {"cause": cause, "event": event, "target": target, "lowDemand": low_demand, "readings": readings}
