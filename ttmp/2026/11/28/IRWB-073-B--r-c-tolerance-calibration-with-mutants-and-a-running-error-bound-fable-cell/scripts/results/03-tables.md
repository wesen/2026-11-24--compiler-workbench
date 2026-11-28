# IRWB-073-B: mutant tables

Produced by `scripts/03-tables.mjs` from `scripts/results/02-kills-*.json` (probe 2; shape draws per pool: attention 120, conv2d 24, layernorm 120, matmul 120, mlp 120, softmax 120).

## 0. The case sets

| program | set | cases | sampled by `fixed` (finite reference) | conclusive under `running` | origin's own f32 result rejected by `fixed` | by `running` |
|---|---|---|---|---|---|---|
| attention | today | 30 | 27 | 18 | 0 | 0 |
| attention | random | 360 | 360 | 360 | 0 | 0 |
| attention | scale | 480 | 480 | 152 | 1 | 0 |
| conv2d | today | 21 | 21 | 15 | 0 | 0 |
| conv2d | random | 33 | 33 | 33 | 0 | 0 |
| conv2d | scale | 60 | 60 | 60 | 9 | 0 |
| layernorm | today | 24 | 23 | 14 | 0 | 0 |
| layernorm | random | 314 | 314 | 314 | 0 | 0 |
| layernorm | scale | 416 | 416 | 416 | 70 | 0 |
| matmul | today | 27 | 27 | 18 | 0 | 0 |
| matmul | random | 360 | 360 | 360 | 0 | 0 |
| matmul | scale | 480 | 480 | 480 | 44 | 0 |
| mlp | today | 30 | 30 | 21 | 0 | 0 |
| mlp | random | 360 | 360 | 360 | 0 | 0 |
| mlp | scale | 480 | 480 | 480 | 21 | 0 |
| softmax | today | 24 | 24 | 15 | 0 | 0 |
| softmax | random | 360 | 360 | 360 | 0 | 0 |
| softmax | scale | 480 | 480 | 480 | 0 | 0 |

In every table below, a mutant counts as rejected on a case only if the same rule accepts the base (the legal `split-sum` output) on that case: a rule that rejects both tells nothing apart.

Gate verdicts against per-case verdicts on today's set: 0 inconsistencies (must be 0).

## 1. The population

| class | generated | invalid IR | equivalent | live |
|---|---|---|---|---|
| drop-term | 61 | 0 | 0 | 61 |
| dup-term | 21 | 0 | 0 | 21 |
| off-by-one | 166 | 0 | 0 | 166 |
| wrong-op | 55 | 0 | 0 | 55 |
| sign | 45 | 0 | 0 | 45 |
| swap | 135 | 0 | 2 | 133 |
| perturb | 420 | 0 | 34 | 386 |
| all | 903 | 0 | 36 | 867 |

Equivalent: the mutant's f64 result stays within 2^-20 of the bound of the origin's on every element of every case of all three sets.

## 2. Today's case set, judged by the gate itself (`meaningGate(origin, 'tolerance', { rule })`)

| class | live | missed by `fixed` | miss rate | missed by `running` | miss rate |
|---|---|---|---|---|---|
| drop-term | 61 | 2 | 3.3 % | 2 | 3.3 % |
| dup-term | 21 | 2 | 9.5 % | 2 | 9.5 % |
| off-by-one | 166 | 0 | 0.0 % | 0 | 0.0 % |
| wrong-op | 55 | 4 | 7.3 % | 4 | 7.3 % |
| sign | 45 | 4 | 8.9 % | 4 | 8.9 % |
| swap | 133 | 3 | 2.3 % | 3 | 2.3 % |
| perturb | 386 | 177 | 45.9 % | 75 | 19.4 % |
| all but perturb | 481 | 15 | 3.1 % | 15 | 3.1 % |
| all | 867 | 192 | 22.1 % | 90 | 10.4 % |

## 3. Miss rate (%) against the number of cases: the random pool

The gate's three streams over random shapes (every symbol 1..8). For a mutant rejected on k of the pool's P cases, the expected miss of a random N-case subset is C(P-k, N)/C(P, N); `all` is the whole pool.

At N = 64 and 128 the mean is over the five programs whose pool is that large (conv2d's pools have 33 and 60 cases).

| class | live | rule | N=1 | N=2 | N=4 | N=8 | N=16 | N=32 | N=64 | N=128 | N=all |
|---|---|---|---|---|---|---|---|---|---|---|---|
| drop-term | 61 | fixed | 11.4 | 5.4 | 3.5 | 3.3 | 3.3 | 3.3 | 3.6 | 3.6 | 3.3 |
| drop-term | 61 | running | 10.8 | 5.2 | 3.5 | 3.3 | 3.3 | 3.3 | 3.6 | 3.6 | 3.3 |
| dup-term | 21 | fixed | 33.7 | 22.8 | 13.8 | 10.0 | 9.5 | 9.5 | 11.1 | 11.1 | 9.5 |
| dup-term | 21 | running | 32.6 | 21.7 | 13.0 | 9.8 | 9.5 | 9.5 | 11.1 | 11.1 | 9.5 |
| off-by-one | 166 | fixed | 6.0 | 3.4 | 1.7 | 0.8 | 0.3 | 0.0 | 0.0 | 0.0 | 0.0 |
| off-by-one | 166 | running | 6.0 | 3.4 | 1.7 | 0.8 | 0.3 | 0.0 | 0.0 | 0.0 | 0.0 |
| wrong-op | 55 | fixed | 24.1 | 14.9 | 9.4 | 7.5 | 7.3 | 7.3 | 7.5 | 7.5 | 7.3 |
| wrong-op | 55 | running | 22.9 | 14.0 | 9.1 | 7.5 | 7.3 | 7.3 | 7.5 | 7.5 | 7.3 |
| sign | 45 | fixed | 11.3 | 9.2 | 8.9 | 8.9 | 8.9 | 8.9 | 9.3 | 9.3 | 8.9 |
| sign | 45 | running | 11.3 | 9.2 | 8.9 | 8.9 | 8.9 | 8.9 | 9.3 | 9.3 | 8.9 |
| swap | 133 | fixed | 11.4 | 4.3 | 2.6 | 2.3 | 2.3 | 2.3 | 2.3 | 2.3 | 2.3 |
| swap | 133 | running | 11.1 | 4.2 | 2.5 | 2.3 | 2.3 | 2.3 | 2.3 | 2.3 | 2.3 |
| perturb | 386 | fixed | 54.3 | 51.5 | 49.3 | 47.3 | 45.7 | 44.4 | 43.0 | 42.4 | 42.2 |
| perturb | 386 | running | 29.1 | 25.1 | 22.3 | 20.2 | 18.9 | 18.1 | 17.3 | 16.6 | 15.8 |
| all but perturb | 481 | fixed | 12.0 | 6.6 | 4.2 | 3.5 | 3.2 | 3.1 | 3.3 | 3.3 | 3.1 |
| all but perturb | 481 | running | 11.6 | 6.4 | 4.2 | 3.4 | 3.2 | 3.1 | 3.3 | 3.3 | 3.1 |

## 4. Miss rate (%) against the number of cases: the scale pool

Streams the fixed bound was not tuned on: `tiny` (×2^-20), `huge` (×2^20), `offset` (1024 + noise), `alternating` (±(1024 + noise)).

At N = 64 and 128 the mean is over the five programs whose pool is that large (conv2d's pools have 33 and 60 cases).

| class | live | rule | N=1 | N=2 | N=4 | N=8 | N=16 | N=32 | N=64 | N=128 | N=all |
|---|---|---|---|---|---|---|---|---|---|---|---|
| drop-term | 61 | fixed | 46.7 | 27.7 | 16.2 | 12.2 | 10.9 | 10.1 | 10.5 | 10.2 | 8.2 |
| drop-term | 61 | running | 36.9 | 27.0 | 20.2 | 16.5 | 14.6 | 13.7 | 14.4 | 14.3 | 13.1 |
| dup-term | 21 | fixed | 55.1 | 37.9 | 23.2 | 12.5 | 6.9 | 5.1 | 5.6 | 5.6 | 4.8 |
| dup-term | 21 | running | 47.6 | 36.3 | 26.3 | 19.5 | 15.6 | 13.2 | 13.5 | 12.0 | 9.5 |
| off-by-one | 166 | fixed | 11.7 | 3.7 | 0.9 | 0.1 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| off-by-one | 166 | running | 21.8 | 14.8 | 7.4 | 2.3 | 0.5 | 0.1 | 0.0 | 0.0 | 0.0 |
| wrong-op | 55 | fixed | 48.3 | 31.6 | 20.5 | 15.2 | 13.0 | 11.9 | 11.4 | 10.0 | 5.5 |
| wrong-op | 55 | running | 43.4 | 32.2 | 23.7 | 17.8 | 14.6 | 13.2 | 13.2 | 13.2 | 12.7 |
| sign | 45 | fixed | 34.1 | 15.0 | 5.8 | 3.5 | 2.8 | 2.3 | 2.3 | 2.3 | 2.2 |
| sign | 45 | running | 30.3 | 20.9 | 14.6 | 10.6 | 7.9 | 5.4 | 3.5 | 1.8 | 0.0 |
| swap | 133 | fixed | 27.4 | 10.3 | 2.7 | 0.8 | 0.3 | 0.1 | 0.0 | 0.0 | 0.0 |
| swap | 133 | running | 35.8 | 23.2 | 13.1 | 5.6 | 1.7 | 0.3 | 0.0 | 0.0 | 0.0 |
| perturb | 386 | fixed | 68.1 | 58.8 | 53.3 | 50.6 | 48.7 | 46.5 | 45.6 | 42.7 | 33.9 |
| perturb | 386 | running | 54.0 | 43.4 | 34.8 | 28.9 | 25.6 | 24.1 | 23.4 | 22.9 | 22.5 |
| all but perturb | 481 | fixed | 28.7 | 14.3 | 7.0 | 4.4 | 3.5 | 3.1 | 3.1 | 2.9 | 2.1 |
| all but perturb | 481 | running | 32.0 | 22.2 | 13.9 | 8.3 | 5.6 | 4.5 | 4.2 | 4.0 | 3.5 |

## 5. The detection threshold: `perturb` by magnitude (a value multiplied by 1 + 2^-k)

Miss rate (%) with every case of the set.

| k | relative change | live | today: fixed | today: running | random: fixed | random: running | scale: fixed | scale: running |
|---|---|---|---|---|---|---|---|---|
| 23 | 1.2e-7 | 38 | 100.0 | 86.8 | 100.0 | 78.9 | 71.1 | 76.3 |
| 22 | 2.4e-7 | 38 | 100.0 | 68.4 | 100.0 | 44.7 | 63.2 | 47.4 |
| 20 | 9.5e-7 | 38 | 100.0 | 23.7 | 100.0 | 18.4 | 50.0 | 13.2 |
| 18 | 3.8e-6 | 38 | 81.6 | 2.6 | 60.5 | 2.6 | 50.0 | 13.2 |
| 16 | 1.5e-5 | 38 | 65.8 | 0.0 | 50.0 | 0.0 | 42.1 | 13.2 |
| 14 | 6.1e-5 | 38 | 2.6 | 0.0 | 2.6 | 0.0 | 13.2 | 13.2 |
| 12 | 2.4e-4 | 38 | 0.0 | 0.0 | 0.0 | 0.0 | 15.8 | 13.2 |
| 10 | 9.8e-4 | 40 | 5.0 | 5.0 | 5.0 | 5.0 | 12.5 | 12.5 |
| 8 | 3.9e-3 | 40 | 5.0 | 5.0 | 5.0 | 5.0 | 12.5 | 12.5 |
| 4 | 6.3e-2 | 40 | 5.0 | 5.0 | 5.0 | 5.0 | 12.5 | 12.5 |

## 6. The miss rate against the tolerance: both bounds multiplied by a scale

Miss rate (%) with every case of the random pool, and the legal variants each rule then rejects (on at least one case of the random pool / of the scale pool). `running` below scale 1 is unsound; it is measured to show the slack. A row where a rule rejects legal variants on the random pool is not a usable setting, and its miss rate is not comparable with the others: a mutant counts as rejected only on cases where the rule accepts the base, and at such a scale it often does not.

| scale | fixed: miss, all but perturb | fixed: miss, perturb | fixed: legal rejected (random / scale) | running: miss, all but perturb | running: miss, perturb | running: legal rejected (random / scale) |
|---|---|---|---|---|---|---|
| 1/64 | 1.5 | 2.3 | 29 / 29 of 33 | 7.1 | 4.7 | 33 / 33 of 33 |
| 1/16 | 3.1 | 17.6 | 9 / 29 of 33 | 1.0 | 2.6 | 33 / 33 of 33 |
| 1/4 | 3.1 | 31.3 | 0 / 29 of 33 | 1.0 | 2.8 | 30 / 26 of 33 |
| 1/2 | 3.1 | 35.5 | 0 / 29 of 33 | 2.1 | 6.5 | 19 / 19 of 33 |
| 1 | 3.1 | 42.2 | 0 / 29 of 33 | 3.1 | 15.8 | 0 / 0 of 33 |
| 2 | 3.1 | 45.3 | 0 / 25 of 33 | 3.1 | 20.5 | 0 / 0 of 33 |
| 4 | 3.1 | 52.1 | 0 / 24 of 33 | 3.1 | 28.5 | 0 / 0 of 33 |
| 16 | 3.1 | 61.9 | 0 / 22 of 33 | 3.1 | 38.6 | 0 / 0 of 33 |
| 64 | 3.1 | 71.8 | 0 / 14 of 33 | 3.1 | 48.4 | 0 / 0 of 33 |
| 256 | 3.1 | 81.3 | 0 / 7 of 33 | 3.1 | 58.3 | 0 / 0 of 33 |

## 7. The legal class (must be accepted)

| variant | count | gate today: fixed | gate today: running | rejected cases, random pool: fixed | running | rejected cases, scale pool: fixed | running |
|---|---|---|---|---|---|---|---|
| pass:split-sum | 6 | 6/6 accepted | 6/6 accepted | 0/1787 | 0/1787 | 144/2396 | 0/2396 |
| pass:inline+split-sum | 6 | 6/6 accepted | 6/6 accepted | 0/1787 | 0/1787 | 144/2396 | 0/2396 |
| pass:split-sum+inline | 6 | 6/6 accepted | 6/6 accepted | 0/1787 | 0/1787 | 144/2396 | 0/2396 |
| split-one | 9 | 9/9 accepted | 9/9 accepted | 0/3148 | 0/3148 | 228/4192 | 0/4192 |
| distribute/ | 3 | 3/3 accepted | 3/3 accepted | 0/988 | 0/988 | 139/1312 | 0/1312 |
| reassoc* | 3 | 3/3 accepted | 3/3 accepted | 0/1080 | 0/1080 | 63/1440 | 0/1440 |

## 8. By operator

Miss rate (%): today (the gate), and every case of the random pool.

| class | operator | live | equivalent | today: fixed | today: running | random: fixed | random: running | scale: fixed | scale: running |
|---|---|---|---|---|---|---|---|---|---|
| drop-term | drop-divisor | 6 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 16.7 |
| drop-term | blocks-floor | 9 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 11.1 |
| drop-term | drop-factor-left | 14 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 21.4 | 21.4 |
| drop-term | drop-factor-right | 14 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 7.1 |
| drop-term | drop-subtrahend | 3 | 0 | 66.7 | 66.7 | 66.7 | 66.7 | 0.0 | 0.0 |
| drop-term | extent-1 | 3 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| drop-term | drop-addend-left | 6 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 16.7 | 16.7 |
| drop-term | drop-addend-right | 6 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 16.7 | 16.7 |
| dup-term | stride-3 | 9 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 11.1 |
| dup-term | dup-subtrahend | 3 | 0 | 66.7 | 66.7 | 66.7 | 66.7 | 0.0 | 0.0 |
| dup-term | extent+1 | 3 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| dup-term | dup-addend | 6 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 16.7 | 16.7 |
| off-by-one | stride-5 | 9 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| off-by-one | tail-full | 9 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| off-by-one | index+1 | 74 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| off-by-one | index-1 | 74 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| wrong-op | /to* | 6 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 16.7 |
| wrong-op | sum-to-max | 19 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 10.5 |
| wrong-op | *to/ | 14 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 21.4 | 21.4 |
| wrong-op | drop-sqrt | 2 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 50.0 |
| wrong-op | max-to-sum | 2 | 0 | 100.0 | 100.0 | 100.0 | 100.0 | 0.0 | 0.0 |
| wrong-op | drop-exp | 2 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| wrong-op | -to+ | 3 | 0 | 66.7 | 66.7 | 66.7 | 66.7 | 0.0 | 0.0 |
| wrong-op | +to- | 6 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| wrong-op | drop-tanh | 1 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| sign | negate-read | 41 | 0 | 9.8 | 9.8 | 9.8 | 9.8 | 2.4 | 0.0 |
| sign | negate-literal | 4 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| swap | swap-operands/ | 6 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| swap | swap-block-lane | 9 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| swap | transpose-read | 30 | 0 | 6.7 | 6.7 | 6.7 | 6.7 | 0.0 | 0.0 |
| swap | wrong-tensor | 85 | 2 | 1.2 | 1.2 | 1.2 | 1.2 | 0.0 | 0.0 |
| swap | swap-operands- | 3 | 0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |

## 9. What hides: the miss rate by the size of the bug

A mutant's effect is the largest |mutant f64 − origin f64| / bound over the elements of today's and the random pool's cases: its real change in units of the derived bound. Miss rate (%) with every case of today's set and the random pool together.

| effect | live (all classes) | missed by `fixed` | missed by `running` |
|---|---|---|---|
| (0, 1] | 84 | 84 (100.0 %) | 76 (90.5 %) |
| (1, 4] | 46 | 43 (93.5 %) | 0 (0.0 %) |
| (4, 16] | 38 | 24 (63.2 %) | 0 (0.0 %) |
| (16, 64] | 38 | 18 (47.4 %) | 0 (0.0 %) |
| (64, 1024] | 76 | 9 (11.8 %) | 0 (0.0 %) |
| (1024, 1048576] | 144 | 0 (0.0 %) | 0 (0.0 %) |
| (1048576, Infinity] | 441 | 0 (0.0 %) | 0 (0.0 %) |

## 10. Survivors: live mutants outside `perturb` that a rule never rejects on today's set and the random pool

### fixed: 15 of 481

| program | class | operator | site | effect (today + random) | rejected on the scale pool |
|---|---|---|---|---|---|
| attention | wrong-op | max-to-sum | shift#0 | 6.98e-10 | 308 of 480 |
| attention | sign | negate-read | shift#1 | 6.98e-10 | 349 of 480 |
| attention | swap | transpose-read | shift#1 | 6.98e-10 | 299 of 480 |
| attention | swap | wrong-tensor → q | shift#1 | 6.21e-10 | 359 of 480 |
| attention | drop-term | drop-subtrahend | e#1 | 6.98e-10 | 359 of 480 |
| attention | dup-term | dup-subtrahend | e#1 | 6.98e-10 | 359 of 480 |
| attention | wrong-op | -to+ | e#1 | 7.45e-10 | 359 of 480 |
| attention | sign | negate-read | e#3 | 7.45e-10 | 359 of 480 |
| softmax | wrong-op | max-to-sum | m#0 | 1.28e-9 | 304 of 480 |
| softmax | sign | negate-read | m#1 | 1.13e-9 | 256 of 480 |
| softmax | swap | transpose-read | m#1 | 1.13e-9 | 149 of 480 |
| softmax | drop-term | drop-subtrahend | e#1 | 1.13e-9 | 360 of 480 |
| softmax | dup-term | dup-subtrahend | e#1 | 1.27e-9 | 360 of 480 |
| softmax | wrong-op | -to+ | e#1 | 1.33e-9 | 360 of 480 |
| softmax | sign | negate-read | e#3 | 1.33e-9 | 360 of 480 |

### running: 15 of 481

| program | class | operator | site | effect (today + random) | rejected on the scale pool |
|---|---|---|---|---|---|
| attention | wrong-op | max-to-sum | shift#0 | 6.98e-10 | 30 of 480 |
| attention | sign | negate-read | shift#1 | 6.98e-10 | 29 of 480 |
| attention | swap | transpose-read | shift#1 | 6.98e-10 | 29 of 480 |
| attention | swap | wrong-tensor → q | shift#1 | 6.21e-10 | 32 of 480 |
| attention | drop-term | drop-subtrahend | e#1 | 6.98e-10 | 32 of 480 |
| attention | dup-term | dup-subtrahend | e#1 | 6.98e-10 | 32 of 480 |
| attention | wrong-op | -to+ | e#1 | 7.45e-10 | 32 of 480 |
| attention | sign | negate-read | e#3 | 7.45e-10 | 32 of 480 |
| softmax | wrong-op | max-to-sum | m#0 | 1.28e-9 | 304 of 480 |
| softmax | sign | negate-read | m#1 | 1.13e-9 | 256 of 480 |
| softmax | swap | transpose-read | m#1 | 1.13e-9 | 149 of 480 |
| softmax | drop-term | drop-subtrahend | e#1 | 1.13e-9 | 360 of 480 |
| softmax | dup-term | dup-subtrahend | e#1 | 1.27e-9 | 360 of 480 |
| softmax | wrong-op | -to+ | e#1 | 1.33e-9 | 360 of 480 |
| softmax | sign | negate-read | e#3 | 1.33e-9 | 360 of 480 |

## 11. Equivalent mutants (excluded)

| program | class | operator | site | largest effect |
|---|---|---|---|---|
| layernorm | swap | wrong-tensor → x | variance#4 | 1.51e-9 |
| layernorm | swap | wrong-tensor → x | variance#5 | 1.51e-9 |

plus 34 equivalent `perturb` mutants (a literal whose scaled value rounds to the same f32, or is the same double).
