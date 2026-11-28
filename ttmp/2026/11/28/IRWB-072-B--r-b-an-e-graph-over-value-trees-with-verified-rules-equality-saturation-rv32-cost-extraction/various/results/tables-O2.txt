## O2+egraph against O2 (50 projects; budget {"rules":"all"})

| project | O2 | O2+egraph | change | held-out O2 | held-out O2+egraph | change | eqsat edits |
|---|---:|---:|---:|---:|---:|---:|---:|
| chess-search | 423077 | 419174 | -0.92% | 843129 | 835311 | -0.93% | 13 |
| constants | 70 | 60 | -14.29% | 140 | 120 | -14.29% | 1 |
| f32-dsp | 49030 | 47074 | -3.99% | 85060 | 81888 | -3.73% | 17 |
| my-first-pass | 50 | 50 | 0.00% | 100 | 100 | 0.00% | 1 |
| sha-chacha | 232820 | 221880 | -4.70% | 461965 | 440085 | -4.74% | 4 |
| **all 50** | 1090271 | 1073462 | -1.54% | 2366832 | 2333942 | -1.39% | 36 |

seed 7: 4 projects better, 0 worse, 46 unchanged; held-out: 4 better, 0 worse, 46 unchanged.
runs at the step limit: my-analysis

compile time (one run each, not interleaved): O2 128573 ms, O2+egraph 67779 ms; of which eqsat applications 7994 ms (pass body 3096 ms, the rest is the runner's checks)

meaning checks: 5 eqsat applications changed a program; 5 agreed on every case.
rejected applications: O2+egraph none; O2 none.

saturation: 4317 regions, 30593 e-nodes (7.1 per region); 4297 saturated, 19 stopped at the node budget, 1 at the iteration budget; 36 rewritten.

rules cited by eqsat's edits: fold/fold-add 22, algebra/add-assoc 16, fold/fold-shl 14, algebra/shl-add-dist 14, algebra/sub-as-add 13, algebra/add-comm 9, fold/fold-mul 9, algebra/add-assoc-left 8, algebra/mul-add-dist 8, algebra/mul-assoc 8, identities/shl-shl-one 8, simplify/one-mul 4, algebra/add-as-sub 3, algebra/mul-comm 3, algebra/mul-assoc-left 2, algebra/and-xor-factor 2, algebra/mul-add-factor 1, algebra/shl-amount-32 1, algebra/and-comm 1, simplify/and-ones 1, algebra/and-xor-dist 1, algebra/xor-assoc-left 1, algebra/xor-assoc 1, algebra/shru-amount-32 1

value edits of O2 by the weakest evidence among the rules each cites

| pass | edits | proof | exhaustive | by-construction | reduced-width+argument | no rule (a pass decision) | proof or exhaustive | proof, exhaustive or by construction |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| other passes | 309 | 0 | 0 | 0 | 0 | 309 | 0.0% | 0.0% |
| simplify | 140 | 71 | 0 | 0 | 69 | 0 | 50.7% | 50.7% |
| fold | 43 | 0 | 0 | 43 | 0 | 0 | 0.0% | 100.0% |
| **rule passes** | 183 | 71 | 0 | 43 | 69 | 0 | 38.8% | 62.3% |

value edits of O2+egraph by the weakest evidence among the rules each cites

| pass | edits | proof | exhaustive | by-construction | reduced-width+argument | no rule (a pass decision) | proof or exhaustive | proof, exhaustive or by construction |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| other passes | 305 | 0 | 0 | 0 | 0 | 305 | 0.0% | 0.0% |
| simplify | 140 | 71 | 0 | 0 | 69 | 0 | 50.7% | 50.7% |
| fold | 43 | 0 | 0 | 43 | 0 | 0 | 0.0% | 100.0% |
| eqsat | 36 | 11 | 0 | 25 | 0 | 0 | 30.6% | 100.0% |
| **rule passes** | 219 | 82 | 0 | 68 | 69 | 0 | 37.4% | 68.5% |
