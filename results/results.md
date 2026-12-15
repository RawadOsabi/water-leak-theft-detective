# Results (all from run_experiments.py)

Theft threshold tuned on 100 separate cases: 0.6

## Main test: 2,500 cases (5 seeds x 500), noise +-5%, mean ± SD over seeds

| Method | Correct labels % | Thefts found % | Non-thefts called theft % | True district in top 3 % |
|---|---|---|---|---|
| Fixed threshold [Sarangi] | 73.0 ± 3.6 | 0.0 ± 0.0 | 0.0 ± 0.0 | 99.6 ± 0.4 |
| Rules only | 90.6 ± 1.6 | 78.3 ± 4.6 | 3.3 ± 0.3 | 99.6 ± 0.4 |
| Our agent (rules + BN) | 93.8 ± 1.5 | 80.7 ± 4.5 | 1.1 ± 0.5 | 99.7 ± 0.3 |

Agent time per case (20 districts): 1.15 ms

## Difficult case 1: wrong data (tampered meters) - share of thefts found, by theft type

| Theft type | Cases | Fixed threshold % | Rules only % | Our agent % |
|---|---|---|---|---|
| tampered | 293 | 0.0 ± 0.0 | 91.7 ± 2.3 | 96.5 ± 3.3 |
| illegal | 322 | 0.0 ± 0.0 | 66.0 ± 8.1 | 66.3 ± 7.8 |

## Difficult case 2: missing data (target pressure sensor offline)

| Method | Correct labels % | Thefts found % | Non-thefts called theft % | Top 3 % |
|---|---|---|---|---|
| Fixed threshold [Sarangi] | 73.0 ± 3.6 | 0.0 ± 0.0 | 0.0 ± 0.0 | 99.6 ± 0.4 |
| Rules only | 91.8 ± 1.2 | 84.1 ± 4.1 | 3.8 ± 0.5 | 99.6 ± 0.4 |
| Our agent (rules + BN) | 90.6 ± 1.7 | 73.3 ± 5.8 | 1.4 ± 0.7 | 99.7 ± 0.4 |

## Robustness (our agent)

| Setting | Correct labels % | Thefts found % | Non-thefts called theft % | Top 3 % |
|---|---|---|---|---|
| noise ±5% | 93.8 ± 1.5 | 80.7 ± 4.5 | 1.1 ± 0.5 | 99.7 ± 0.3 |
| noise ±10% | 91.4 ± 2.0 | 86.0 ± 4.8 | 4.0 ± 1.2 | 96.9 ± 1.2 |
| noise ±15% | 86.5 ± 1.7 | 79.6 ± 2.8 | 4.1 ± 1.0 | 92.4 ± 1.1 |
| all probabilities ±20% | 91.3 ± 3.5 | 71.0 ± 10.6 | 1.0 ± 0.6 | 99.3 ± 0.3 |

## Confusion matrix of our agent (rows = truth, columns = verdict), 2,500 cases

| truth \ verdict | normal | leak | theft |
|---|---|---|---|
| normal | 993 | 6 | 21 |
| leak | 8 | 857 | 0 |
| theft | 7 | 113 | 495 |
