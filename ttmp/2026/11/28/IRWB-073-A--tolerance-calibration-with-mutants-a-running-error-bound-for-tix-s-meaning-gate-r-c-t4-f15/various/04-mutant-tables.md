# Mutant tables (IRWB-073-A)

Programs: matmul (27 mutants, large set draws = 16, 14607 ms).

## A. Miss rate per class at scale 1

Miss rate = share of non-equivalent mutants the gate accepts. `today` is the gate as it runs (draws = 1); `large` adds draws and the tiny stream. Cells: today / large.

| class | mutants | equivalent | fixed | fixed+origin | running | running+origin |
|---|---|---|---|---|---|---|
| drop-last-term | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| drop-first-term | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| extent+1 | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| duplicate-term | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| swapped-accumulator | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| wrong-operator | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| off-by-one-index | 8 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| transposed-read | 2 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| sign-error | 2 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-floor-blocks | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-short-tail | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-unclamped-tail | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-wrong-stride | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-no-block-offset | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-swapped-address | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-max-accumulator | 1 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| **all** | 25 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |

## The surviving mutants (scale 1, large set, any rule)

| program | class | site | fixed (killing cases today, large) | fixed+origin (killing cases today, large) | running (killing cases today, large) | running+origin (killing cases today, large) |
|---|---|---|---|---|---|---|

## The equivalent mutants (excluded from miss rates)

| program | class | site | accepted by |
|---|---|---|---|

## B. Miss rate against the number of cases (scale 1)

k cases drawn uniformly without replacement from each program's large set; the expected share of non-equivalent mutants with no killing case among them (coverage not required). For reference, today's set has matmul 27 decided cases (fixed rule).

| rule | k=1 | k=2 | k=4 | k=8 | k=16 | k=32 | k=64 | k=128 | k=256 | k=512 |
|---|---|---|---|---|---|---|---|---|---|---|
| fixed | 57.7% | 35.6% | 16.4% | 6.4% | 2.5% | 0.6% | 0.0% | 0.0% | 0.0% | 0.0% |
| fixed+origin | 57.7% | 35.6% | 16.4% | 6.4% | 2.5% | 0.6% | 0.0% | 0.0% | 0.0% | 0.0% |
| running | 50.7% | 27.7% | 10.8% | 3.9% | 1.3% | 0.2% | 0.0% | 0.0% | 0.0% | 0.0% |
| running+origin | 50.7% | 27.7% | 10.8% | 3.9% | 1.3% | 0.2% | 0.0% | 0.0% | 0.0% | 0.0% |

Per class, where any rule misses at k = 8:

| class | mutants | fixed (k = 1 · 8 · 32 · 512) | fixed+origin (k = 1 · 8 · 32 · 512) | running (k = 1 · 8 · 32 · 512) | running+origin (k = 1 · 8 · 32 · 512) |
|---|---|---|---|---|---|
| drop-last-term | 1 | 63.0% · 2.4% · 0.0% · 0.0% | 63.0% · 2.4% · 0.0% · 0.0% | 44.7% · 0.1% · 0.0% · 0.0% | 44.7% · 0.1% · 0.0% · 0.0% |
| drop-first-term | 1 | 62.6% · 2.3% · 0.0% · 0.0% | 62.6% · 2.3% · 0.0% · 0.0% | 44.4% · 0.1% · 0.0% · 0.0% | 44.4% · 0.1% · 0.0% · 0.0% |
| extent+1 | 1 | 33.3% · 0.0% · 0.0% · 0.0% | 33.3% · 0.0% · 0.0% · 0.0% | 33.3% · 0.0% · 0.0% · 0.0% | 33.3% · 0.0% · 0.0% · 0.0% |
| duplicate-term | 1 | 51.5% · 0.5% · 0.0% · 0.0% | 51.5% · 0.5% · 0.0% · 0.0% | 33.3% · 0.0% · 0.0% · 0.0% | 33.3% · 0.0% · 0.0% · 0.0% |
| swapped-accumulator | 1 | 59.9% · 1.6% · 0.0% · 0.0% | 59.9% · 1.6% · 0.0% · 0.0% | 44.9% · 0.2% · 0.0% · 0.0% | 44.9% · 0.2% · 0.0% · 0.0% |
| wrong-operator | 1 | 44.7% · 0.1% · 0.0% · 0.0% | 44.7% · 0.1% · 0.0% · 0.0% | 44.7% · 0.1% · 0.0% · 0.0% | 44.7% · 0.1% · 0.0% · 0.0% |
| off-by-one-index | 8 | 44.4% · 0.1% · 0.0% · 0.0% | 44.4% · 0.1% · 0.0% · 0.0% | 44.4% · 0.1% · 0.0% · 0.0% | 44.4% · 0.1% · 0.0% · 0.0% |
| transposed-read | 2 | 68.3% · 4.7% · 0.0% · 0.0% | 68.3% · 4.7% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% |
| sign-error | 2 | 62.6% · 2.3% · 0.0% · 0.0% | 62.6% · 2.3% · 0.0% · 0.0% | 44.4% · 0.1% · 0.0% · 0.0% | 44.4% · 0.1% · 0.0% · 0.0% |
| split-floor-blocks | 1 | 70.3% · 5.8% · 0.0% · 0.0% | 70.3% · 5.8% · 0.0% · 0.0% | 55.8% · 0.9% · 0.0% · 0.0% | 55.8% · 0.9% · 0.0% · 0.0% |
| split-short-tail | 1 | 63.0% · 2.4% · 0.0% · 0.0% | 63.0% · 2.4% · 0.0% · 0.0% | 44.7% · 0.1% · 0.0% · 0.0% | 44.7% · 0.1% · 0.0% · 0.0% |
| split-unclamped-tail | 1 | 55.6% · 0.9% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% |
| split-wrong-stride | 1 | 92.7% · 54.5% · 8.2% · 0.0% | 92.7% · 54.5% · 8.2% · 0.0% | 89.1% · 39.5% · 2.2% · 0.0% | 89.1% · 39.5% · 2.2% · 0.0% |
| split-no-block-offset | 1 | 92.5% · 53.4% · 7.5% · 0.0% | 92.5% · 53.4% · 7.5% · 0.0% | 88.9% · 38.7% · 2.0% · 0.0% | 88.9% · 38.7% · 2.0% · 0.0% |
| split-swapped-address | 1 | 55.6% · 0.9% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% | 55.6% · 0.9% · 0.0% · 0.0% |
| split-max-accumulator | 1 | 81.6% · 19.4% · 0.1% · 0.0% | 81.6% · 19.4% · 0.1% · 0.0% | 78.0% · 13.5% · 0.0% · 0.0% | 78.0% · 13.5% · 0.0% · 0.0% |

## C. Miss rate and false rejections against the tolerance scale (large set)

A rule scaled by s accepts a case iff its margin ≤ s. Miss = non-equivalent mutants accepted; false rejections = legal mutants of the reassociation the bound covers (`legal-split`, `legal-permuted-axes`, `legal-commuted`) rejected; `legal-reassociated-op` (outside the bound's domain, design note §4.4) is counted separately.

| fixed | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 2/2 | 2/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

| fixed+origin | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 2/2 | 2/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

| running | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 2/2 | 2/2 | 2/2 | 2/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

| running+origin | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 2/2 | 2/2 | 2/2 | 2/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 | 0/2 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

## D. Legal mutants (must be accepted)

| program | class | site | fixed (largest margin today, large) | fixed+origin (largest margin today, large) | running (largest margin today, large) | running+origin (largest margin today, large) |
|---|---|---|---|---|---|---|
| matmul | legal-split | inline + split-sum | 0.0289, 0.0348 | 0.0289, 0.0348 | 0.510, 0.833 | 0.510, 0.833 |
| matmul | legal-commuted | matmul/y@body | 0.0289, 0.0348 | 0.0289, 0.0348 | 0.510, 0.833 | 0.510, 0.833 |
