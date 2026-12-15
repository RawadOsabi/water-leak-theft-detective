"""Draw the architecture figure and the Bayesian network figure.

    python docs/make_figures.py      # writes results/fig_architecture.* and results/fig_bn.*
"""
import os

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Ellipse  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), "..", "results")
INK = "#1d2b36"
FILL = {"in": "#dcebf7", "rules": "#dff0e0", "bn": "#fde9cf", "dec": "#e8e0f3",
        "out": "#f1f1f1", "eval": "#fbf1cf", "kb": "#f9dcdc"}
EDGE = {"in": "#4a7fb0", "rules": "#5a9a5e", "bn": "#d08a2c", "dec": "#7d63a8",
        "out": "#8a8a8a", "eval": "#c9a227", "kb": "#c25454"}


def box(ax, x, y, w, h, kind, title, lines, dashed=False):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.08",
                                fc=FILL[kind], ec=EDGE[kind], lw=1.3, ls="--" if dashed else "-"))
    ax.text(x + w / 2, y + h - 0.17, title, ha="center", va="top", fontsize=9.5, weight="bold", color=INK)
    ax.text(x + 0.12, y + h - 0.52, "\n".join(lines), ha="left", va="top", fontsize=7.6,
            color=INK, linespacing=1.35)


def arrow(ax, a, b, dashed=False, color=INK):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle="-|>", mutation_scale=11, lw=1.1, color=color,
                                 ls="--" if dashed else "-", shrinkA=2, shrinkB=2))


def edge_point(center, half, toward):
    """Point on an ellipse's edge in the direction of another point."""
    import math
    (cx, cy), (a, b), (tx, ty) = center, half, toward
    dx, dy = tx - cx, ty - cy
    k = 1 / math.sqrt((dx / a) ** 2 + (dy / b) ** 2)
    return cx + k * dx, cy + k * dy


def link(ax, nodes, sizes, a, b):
    """Arrow from node a to node b that starts and ends on the ellipse edges."""
    start = edge_point(nodes[a], sizes[a], nodes[b])
    end = edge_point(nodes[b], sizes[b], nodes[a])
    arrow(ax, start, end, color="#8a5a1a")


def architecture():
    fig, ax = plt.subplots(figsize=(10, 4.3))
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4.3)
    ax.axis("off")
    box(ax, 0.1, 2.3, 2.7, 1.95, "in", "1. ENVIRONMENT (simulator)",
        ["Jeddah network, 20 districts", "Per district: inflow meter,", "pressure, night flow (2-4 am),",
         "customer meter total", "Injected: leak / illegal tap /", "tampered meters (30-70% low)",
         "Sensor noise ±5-15%"])
    box(ax, 3.3, 2.3, 2.9, 1.95, "rules", "2. RULES (logic, forward chaining)",
        ["R1 inflow - meters > 10%  → Imbalance", "R2 pressure < normal  → PressureDrop",
         "R3 night flow > normal  → NightFlow", "R4 meters < 30-day avg  → MeterLow",
         "", "Missing sensor → fact unknown"])
    box(ax, 6.7, 2.3, 3.2, 1.95, "bn", "3. BAYESIAN NETWORK", [])
    # small BN drawing inside box 3
    nodes = {"PipeAge": (8.3, 3.74), "Cause": (8.3, 3.3), "Imbalance": (7.22, 3.3),
             "PressureDrop": (7.22, 2.85), "NightFlow": (8.3, 2.85), "Tampered": (9.38, 3.3),
             "MeterLow": (9.38, 2.85), "LowDemand": (9.38, 2.45)}
    hidden = {"Cause", "Tampered"}
    sizes = {n: (0.46, 0.15) for n in nodes}
    for name, (x, y) in nodes.items():
        ax.add_patch(Ellipse((x, y), 0.92, 0.30, fc="white" if name in hidden else "#f6d6a8",
                             ec=EDGE["bn"], lw=1, ls="--" if name in hidden else "-"))
        ax.text(x, y, name, ha="center", va="center", fontsize=6.4, color=INK,
                weight="bold" if name == "Cause" else "normal")
    for a, b in [("PipeAge", "Cause"), ("Cause", "Imbalance"), ("Cause", "PressureDrop"),
                 ("Cause", "NightFlow"), ("Cause", "Tampered"), ("Tampered", "MeterLow"),
                 ("LowDemand", "MeterLow")]:
        link(ax, nodes, sizes, a, b)
    box(ax, 6.7, 0.05, 3.2, 1.55, "dec", "4. DECISION & RANKING",
        ["Label = most likely cause", "Theft only if P(theft) ≥ 0.6", "(tuned on 100 separate cases)",
         "Rank 20 districts by 1 - P(normal)"])
    box(ax, 3.3, 0.05, 2.9, 1.55, "out", "5. OUTPUTS (actions)",
        ["Verdict + probability per district", "Top-3 suspect districts", "Plain-language reasons",
         "Python demo and 3D web dashboard"])
    box(ax, 0.1, 0.05, 2.7, 1.55, "eval", "6. EVALUATION",
        ["2,500 cases (5 seeds × 500)", "40% normal, 35% leak, 25% theft",
         "Baselines: fixed threshold,", "rules only, max-imbalance", "Hard cases: tampered meters,",
         "offline pressure sensor"])
    arrow(ax, (2.8, 3.3), (3.3, 3.3))
    arrow(ax, (6.2, 3.3), (6.7, 3.3))
    arrow(ax, (8.3, 2.3), (8.3, 1.6))
    arrow(ax, (6.7, 0.85), (6.2, 0.85))
    arrow(ax, (3.3, 0.85), (2.8, 0.85))
    arrow(ax, (1.45, 2.3), (1.45, 1.6), dashed=True)
    ax.text(1.53, 1.92, "true labels", fontsize=7, style="italic", color=INK)
    ax.add_patch(FancyBboxPatch((3.65, 1.77), 2.2, 0.36, boxstyle="round,pad=0.02,rounding_size=0.06",
                                fc=FILL["kb"], ec=EDGE["kb"], lw=1.1, ls="--"))
    ax.text(4.75, 1.95, "Knowledge base: rule limits + expert CPTs", ha="center", va="center",
            fontsize=7, color=INK)
    arrow(ax, (4.75, 2.13), (4.75, 2.3), dashed=True, color=EDGE["kb"])
    arrow(ax, (5.85, 1.95), (6.7, 2.4), dashed=True, color=EDGE["kb"])
    ax.text(9.85, 2.15, "shaded = observed, white = hidden", ha="right", fontsize=6.3,
            style="italic", color=INK)
    fig.tight_layout(pad=0.2)
    for ext in ("pdf", "png"):
        fig.savefig(os.path.join(OUT, f"fig_architecture.{ext}"), dpi=220)
    plt.close(fig)


def bn_only():
    fig, ax = plt.subplots(figsize=(5.2, 3.4))
    ax.set_xlim(0, 5.2)
    ax.set_ylim(0, 3.4)
    ax.axis("off")
    nodes = {"PipeAge": (2.6, 3.0), "Cause\nleak / theft / normal": (2.6, 2.1),
             "Imbalance": (0.65, 1.2), "PressureDrop": (1.95, 1.2), "NightFlow": (3.25, 1.2),
             "Tampered": (4.5, 1.2), "MeterLow": (4.5, 0.35), "LowDemand\nweekend / holiday": (2.6, 0.35)}
    hidden = {"Cause\nleak / theft / normal", "Tampered"}
    for name, (x, y) in nodes.items():
        ax.add_patch(Ellipse((x, y), 1.25 if "\n" in name else 1.1, 0.52,
                             fc="white" if name in hidden else "#f6d6a8", ec=EDGE["bn"], lw=1.2,
                             ls="--" if name in hidden else "-"))
        ax.text(x, y, name, ha="center", va="center", fontsize=7.5, color=INK)
    edges = [("PipeAge", "Cause\nleak / theft / normal")] + [
        ("Cause\nleak / theft / normal", n) for n in ("Imbalance", "PressureDrop", "NightFlow", "Tampered")] + [
        ("Tampered", "MeterLow"), ("LowDemand\nweekend / holiday", "MeterLow")]
    sizes = {n: ((1.25 if "\n" in n else 1.1) / 2, 0.26) for n in nodes}
    for a, b in edges:
        link(ax, nodes, sizes, a, b)
    fig.tight_layout(pad=0.1)
    for ext in ("pdf", "png"):
        fig.savefig(os.path.join(OUT, f"fig_bn.{ext}"), dpi=240)
    plt.close(fig)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    architecture()
    bn_only()
