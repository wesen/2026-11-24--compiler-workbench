## speed+egraph against speed (50 projects; budget {"rules":"all"})

| project | speed | speed+egraph | change | held-out speed | held-out speed+egraph | change | eqsat edits |
|---|---:|---:|---:|---:|---:|---:|---:|
| call-chain | 330 | 270 | -18.18% | 660 | 540 | -18.18% | 2 |
| chess-search | 278850 | 274876 | -1.43% | 555142 | 547189 | -1.43% | 50 |
| constants | 70 | 60 | -14.29% | 140 | 120 | -14.29% | 1 |
| f32-dsp | 45209 | 43445 | -3.90% | 77583 | 74715 | -3.70% | 17 |
| first-steps | 80 | 70 | -12.50% | 160 | 140 | -12.50% | 1 |
| my-first-pass | 50 | 50 | 0.00% | 100 | 100 | 0.00% | 1 |
| regex-nfa | 31587 | 31380 | -0.66% | 56713 | 56371 | -0.60% | 2 |
| sha-chacha | 111277 | 109497 | -1.60% | 219171 | 215611 | -1.62% | 19 |
| **all 50** | 789710 | 781905 | -0.99% | 1764291 | 1749408 | -0.84% | 93 |

seed 7: 7 projects better, 0 worse, 43 unchanged; held-out: 7 better, 0 worse, 43 unchanged.
runs at the step limit: my-analysis

compile time (one run each, not interleaved): speed 700606 ms, speed+egraph 347784 ms; of which eqsat applications 22070 ms (pass body 6901 ms, the rest is the runner's checks)

meaning checks: 10 eqsat applications changed a program; 10 agreed on every case.
rejected applications: speed+egraph none; speed none.

saturation: 6836 regions, 52394 e-nodes (7.7 per region); 6797 saturated, 36 stopped at the node budget, 3 at the iteration budget; 93 rewritten.

rules cited by eqsat's edits: fold/fold-add 53, algebra/sub-as-add 45, algebra/add-comm 39, fold/fold-mul 36, algebra/mul-assoc 31, algebra/add-assoc 30, algebra/add-assoc-left 30, algebra/mul-add-dist 29, fold/fold-shl 23, algebra/shl-add-dist 23, algebra/shl-amount-32 11, simplify/one-mul 10, identities/shl-shl-one 8, algebra/add-as-sub 7, algebra/shru-amount-32 5, algebra/mul-comm 4, algebra/mul-add-factor 2, algebra/mul-assoc-left 2, algebra/and-xor-factor 2, simplify/mul-one 1, algebra/and-comm 1, simplify/and-ones 1, algebra/and-xor-dist 1, algebra/xor-assoc-left 1, algebra/xor-assoc 1

value edits of speed by the weakest evidence among the rules each cites

| pass | edits | proof | exhaustive | by-construction | reduced-width+argument | no rule (a pass decision) | proof or exhaustive | proof, exhaustive or by construction |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| other passes | 1943 | 0 | 0 | 0 | 0 | 1943 | 0.0% | 0.0% |
| simplify | 258 | 174 | 1 | 0 | 83 | 0 | 67.8% | 67.8% |
| fold | 104 | 0 | 0 | 104 | 0 | 0 | 0.0% | 100.0% |
| identities | 21 | 4 | 17 | 0 | 0 | 0 | 100.0% | 100.0% |
| **rule passes** | 383 | 178 | 18 | 104 | 83 | 0 | 51.2% | 78.3% |

value edits of speed+egraph by the weakest evidence among the rules each cites

| pass | edits | proof | exhaustive | by-construction | reduced-width+argument | no rule (a pass decision) | proof or exhaustive | proof, exhaustive or by construction |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| other passes | 1935 | 0 | 0 | 0 | 0 | 1935 | 0.0% | 0.0% |
| simplify | 258 | 174 | 1 | 0 | 83 | 0 | 67.8% | 67.8% |
| fold | 104 | 0 | 0 | 104 | 0 | 0 | 0.0% | 100.0% |
| eqsat | 93 | 26 | 0 | 67 | 0 | 0 | 28.0% | 100.0% |
| identities | 17 | 0 | 17 | 0 | 0 | 0 | 100.0% | 100.0% |
| **rule passes** | 472 | 200 | 18 | 171 | 83 | 0 | 46.2% | 82.4% |
