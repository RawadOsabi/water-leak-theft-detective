"""Run every experiment in the report and save the numbers and figures.

    python run_experiments.py           # about 1 minute

Writes results/results.json, results/results.md and the figures in results/.
Every number in the report, slides and poster comes from this script.
"""
import json
import os
import sys
import time

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

from water_agent.evaluate import evaluate, robustness, tune_theft_threshold  # noqa: E402
from water_agent.rules import calibrate  # noqa: E402

OUT = "results"
NAMES = {"agent": "Our agent (rules + BN)", "rules": "Rules only", "threshold": "Fixed threshold [Sarangi]"}
COLORS = {"agent": "#1f6f8b", "rules": "#99a8b2", "threshold": "#e07a5f"}


def pct(x):
    return f"{100 * x['mean']:.1f} ± {100 * x['sd']:.1f}"


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    os.makedirs(OUT, exist_ok=True)
    started = time.time()

    print("Tuning the theft threshold on 100 separate cases ...")
    t = tune_theft_threshold(0.05)
    print(f"  theft threshold = {t}")

    print("Main test: 5 seeds x 500 cases, sensor noise +-5% ...")
    main_run = evaluate(0.05, t)
    print("Difficult case: target pressure sensor offline ...")
    missing = evaluate(0.05, t, missing_pressure=True)
    print("Robustness: more noise, and every probability changed by up to 20% ...")
    by_noise_all = {noise: evaluate(noise, t) for noise in (0.05, 0.10, 0.15)}
    _, cpt = robustness(t)

    results = {
        "theftThreshold": t,
        "limits": calibrate(0.05),
        "main": main_run,
        "missingPressure": missing,
        "byNoise": {str(k): v for k, v in by_noise_all.items()},
        "cptPlusMinus20": cpt,
    }
    with open(os.path.join(OUT, "results.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, indent=1)

    # ---- printed summary (also saved as results.md) ----
    lines = ["# Results (all from run_experiments.py)", "",
             f"Theft threshold tuned on 100 separate cases: {t}", "",
             "## Main test: 2,500 cases (5 seeds x 500), noise +-5%, mean ± SD over seeds", "",
             "| Method | Correct labels % | Thefts found % | Non-thefts called theft % | True district in top 3 % |",
             "|---|---|---|---|---|"]
    for m in ("threshold", "rules", "agent"):
        r = main_run[m]
        lines.append(f"| {NAMES[m]} | {pct(r['accuracy'])} | {pct(r['theftRecall'])} | "
                     f"{pct(r['falseTheft'])} | {pct(r['top3'])} |")
    lines += ["", f"Agent time per case (20 districts): {main_run['agent']['msPerCase']['mean']:.2f} ms", "",
              "## Difficult case 1: wrong data (tampered meters) - share of thefts found, by theft type", "",
              "| Theft type | Cases | Fixed threshold % | Rules only % | Our agent % |", "|---|---|---|---|---|"]
    for mode in ("tampered", "illegal"):
        r = main_run["theftByMode"][mode]
        lines.append(f"| {mode} | {r['count']} | {pct(r['threshold'])} | {pct(r['rules'])} | {pct(r['agent'])} |")
    lines += ["", "## Difficult case 2: missing data (target pressure sensor offline)", "",
              "| Method | Correct labels % | Thefts found % | Non-thefts called theft % | Top 3 % |",
              "|---|---|---|---|---|"]
    for m in ("threshold", "rules", "agent"):
        r = missing[m]
        lines.append(f"| {NAMES[m]} | {pct(r['accuracy'])} | {pct(r['theftRecall'])} | "
                     f"{pct(r['falseTheft'])} | {pct(r['top3'])} |")
    lines += ["", "## Robustness (our agent)", "",
              "| Setting | Correct labels % | Thefts found % | Non-thefts called theft % | Top 3 % |",
              "|---|---|---|---|---|"]
    for noise, r in by_noise_all.items():
        a = r["agent"]
        lines.append(f"| noise ±{int(noise * 100)}% | {pct(a['accuracy'])} | {pct(a['theftRecall'])} | "
                     f"{pct(a['falseTheft'])} | {pct(a['top3'])} |")
    lines.append(f"| all probabilities ±20% | {pct(cpt['accuracy'])} | {pct(cpt['theftRecall'])} | "
                 f"{pct(cpt['falseTheft'])} | {pct(cpt['top3'])} |")
    lines += ["", "## Confusion matrix of our agent (rows = truth, columns = verdict), 2,500 cases", "",
              "| truth \\ verdict | normal | leak | theft |", "|---|---|---|---|"]
    for truth, row in main_run["confusion"].items():
        lines.append(f"| {truth} | {row['normal']} | {row['leak']} | {row['theft']} |")
    text = "\n".join(lines) + "\n"
    with open(os.path.join(OUT, "results.md"), "w", encoding="utf-8") as f:
        f.write(text)
    print()
    print(text)

    make_figures(main_run, missing, by_noise_all)
    print(f"Done in {time.time() - started:.0f} s. Figures and tables are in {OUT}/")


def make_figures(main_run, missing, by_noise_all):
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10,
                         "axes.spines.top": False, "axes.spines.right": False})

    # Figure: our agent against the two simpler methods.
    measures = [("accuracy", "Correct\nlabels"), ("theftRecall", "Thefts\nfound"),
                ("falseTheft", "Non-thefts\ncalled theft")]
    fig, ax = plt.subplots(figsize=(3.6, 2.9))
    width = 0.27
    for k, m in enumerate(("threshold", "rules", "agent")):
        vals = [100 * main_run[m][key]["mean"] for key, _ in measures]
        errs = [100 * main_run[m][key]["sd"] for key, _ in measures]
        xs = [i + (k - 1) * width for i in range(len(measures))]
        bars = ax.bar(xs, vals, width, yerr=errs, capsize=2, color=COLORS[m], label=NAMES[m])
        for x, v, e in zip(xs, vals, errs):
            ax.text(x, v + e + 2, f"{v:.1f}", ha="center", fontsize=6.5, rotation=90, va="bottom")
        del bars
    ax.set_xticks(range(len(measures)), [lab for _, lab in measures])
    ax.set_ylabel("% of test cases")
    ax.set_ylim(0, 125)
    ax.set_yticks([0, 20, 40, 60, 80, 100])
    ax.legend(frameon=False, fontsize=7, loc="upper center", bbox_to_anchor=(0.5, -0.22), ncol=2)
    fig.tight_layout()
    for ext in ("pdf", "png"):
        fig.savefig(os.path.join(OUT, f"fig_methods.{ext}"), dpi=220)
    plt.close(fig)

    # Figure: accuracy as sensor noise grows.
    fig, ax = plt.subplots(figsize=(3.4, 2.6))
    noises = list(by_noise_all)
    for m in ("threshold", "rules", "agent"):
        ys = [100 * by_noise_all[n][m]["accuracy"]["mean"] for n in noises]
        ax.plot([100 * n for n in noises], ys, marker="o", color=COLORS[m], label=NAMES[m])
    ax.set_xlabel("Sensor noise (±%)")
    ax.set_ylabel("Correct labels (%)")
    ax.set_xticks([5, 10, 15])
    ax.set_ylim(60, 100)
    ax.legend(frameon=False, fontsize=7)
    fig.tight_layout()
    for ext in ("pdf", "png"):
        fig.savefig(os.path.join(OUT, f"fig_noise.{ext}"), dpi=220)
    plt.close(fig)

    # Figure: confusion matrix of our agent.
    labels = ["normal", "leak", "theft"]
    cm = [[main_run["confusion"][t][p] for p in labels] for t in labels]
    fig, ax = plt.subplots(figsize=(3.0, 2.6))
    ax.imshow(cm, cmap="Blues")
    for i in range(3):
        for j in range(3):
            total = sum(cm[i])
            ax.text(j, i, f"{cm[i][j]}\n{100 * cm[i][j] / total:.0f}%", ha="center", va="center",
                    fontsize=8, color="white" if cm[i][j] > 0.5 * max(map(max, cm)) else "black")
    ax.set_xticks(range(3), labels)
    ax.set_yticks(range(3), labels)
    ax.set_xlabel("Agent's verdict")
    ax.set_ylabel("True cause")
    for s in ax.spines.values():
        s.set_visible(False)
    fig.tight_layout()
    for ext in ("pdf", "png"):
        fig.savefig(os.path.join(OUT, f"fig_confusion.{ext}"), dpi=220)
    plt.close(fig)


if __name__ == "__main__":
    main()
