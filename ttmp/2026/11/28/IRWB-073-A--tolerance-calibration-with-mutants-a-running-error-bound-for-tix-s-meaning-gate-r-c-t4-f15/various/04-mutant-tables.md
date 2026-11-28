# Mutant tables (IRWB-073-A)

Programs: attention (85 mutants, large set draws = 16, 222959 ms); layernorm (83 mutants, large set draws = 16, 65500 ms); matmul (27 mutants, large set draws = 16, 36699 ms); softmax (51 mutants, large set draws = 16, 32627 ms).

## A. Miss rate per class at scale 1

Miss rate = share of non-equivalent mutants the gate accepts. `today` is the gate as it runs (draws = 1); `large` adds draws and the tiny stream. Cells: today / large.

| class | mutants | equivalent | fixed | fixed+origin | running | running+origin |
|---|---|---|---|---|---|---|
| wrong-operator | 14 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| drop-last-term | 9 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| drop-first-term | 9 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| extent+1 | 7 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| duplicate-term | 7 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| swapped-accumulator | 7 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| off-by-one-index | 90 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| transposed-read | 16 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| sign-error | 23 | 4 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| shape+1 | 3 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| dropped-operand | 8 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-floor-blocks | 4 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-short-tail | 4 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-unclamped-tail | 4 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-wrong-stride | 4 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-no-block-offset | 4 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-swapped-address | 4 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-max-accumulator | 4 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| **all** | 221 | 14 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |

## The surviving mutants (scale 1, large set, any rule)

| program | class | site | fixed (killing cases today, large) | fixed+origin (killing cases today, large) | running (killing cases today, large) | running+origin (killing cases today, large) |
|---|---|---|---|---|---|---|

## The equivalent mutants (excluded from miss rates)

| program | class | site | accepted by |
|---|---|---|---|
| attention | extent+1 | attention/shift@root axis i4 | fixed, fixed+origin, running, running+origin |
| attention | swapped-accumulator | attention/shift@root | fixed, fixed+origin, running, running+origin |
| attention | transposed-read | attention/shift@body [0,1] | fixed, fixed+origin, running, running+origin |
| attention | sign-error | attention/shift@body | fixed, fixed+origin, running, running+origin |
| attention | wrong-operator | attention/e@0 -->+ | fixed, fixed+origin, running, running+origin |
| attention | dropped-operand | attention/e@0 keep 0 | fixed, fixed+origin, running, running+origin |
| attention | sign-error | attention/e@0.1 | fixed, fixed+origin, running, running+origin |
| softmax | extent+1 | softmax/m@root axis i1 | fixed, fixed+origin, running, running+origin |
| softmax | swapped-accumulator | softmax/m@root | fixed, fixed+origin, running, running+origin |
| softmax | transposed-read | softmax/m@body [0,1] | fixed, fixed+origin, running, running+origin |
| softmax | sign-error | softmax/m@body | fixed, fixed+origin, running, running+origin |
| softmax | wrong-operator | softmax/e@0 -->+ | fixed, fixed+origin, running, running+origin |
| softmax | dropped-operand | softmax/e@0 keep 0 | fixed, fixed+origin, running, running+origin |
| softmax | sign-error | softmax/e@0.1 | fixed, fixed+origin, running, running+origin |

## B. Miss rate against the number of cases (scale 1)

k cases drawn uniformly without replacement from each program's large set; the expected share of non-equivalent mutants with no killing case among them (coverage not required). For reference, today's set has attention 27, layernorm 23, matmul 27, softmax 24 decided cases (fixed rule).

| rule | k=1 | k=2 | k=4 | k=8 | k=16 | k=32 | k=64 | k=128 | k=256 | k=512 |
|---|---|---|---|---|---|---|---|---|---|---|
| fixed | 56.7% | 34.3% | 15.1% | 5.0% | 1.5% | 0.3% | 0.0% | 0.0% | 0.0% | 0.0% |
| fixed+origin | 59.3% | 37.2% | 17.1% | 5.8% | 1.7% | 0.3% | 0.0% | 0.0% | 0.0% | 0.0% |
| running | 56.6% | 33.9% | 14.5% | 4.7% | 1.3% | 0.2% | 0.0% | 0.0% | 0.0% | 0.0% |
| running+origin | 56.6% | 33.9% | 14.5% | 4.7% | 1.3% | 0.2% | 0.0% | 0.0% | 0.0% | 0.0% |

Per class, where any rule misses at k = 8:

| class | mutants | fixed (k = 1 · 8 · 32 · 512) | fixed+origin (k = 1 · 8 · 32 · 512) | running (k = 1 · 8 · 32 · 512) | running+origin (k = 1 · 8 · 32 · 512) |
|---|---|---|---|---|---|
| wrong-operator | 14 | 59.3% · 2.5% · 0.0% · 0.0% | 59.0% · 2.6% · 0.0% · 0.0% | 58.7% · 2.1% · 0.0% · 0.0% | 58.7% · 2.1% · 0.0% · 0.0% |
| drop-last-term | 9 | 66.7% · 10.2% · 0.3% · 0.0% | 68.9% · 11.7% · 0.5% · 0.0% | 62.4% · 10.5% · 0.5% · 0.0% | 62.4% · 10.5% · 0.5% · 0.0% |
| drop-first-term | 9 | 66.6% · 10.2% · 0.3% · 0.0% | 68.8% · 11.6% · 0.5% · 0.0% | 62.3% · 10.5% · 0.5% · 0.0% | 62.3% · 10.5% · 0.5% · 0.0% |
| extent+1 | 7 | 41.2% · 0.1% · 0.0% · 0.0% | 45.9% · 0.4% · 0.0% · 0.0% | 46.0% · 0.4% · 0.0% · 0.0% | 46.0% · 0.4% · 0.0% · 0.0% |
| duplicate-term | 7 | 57.7% · 2.3% · 0.0% · 0.0% | 60.4% · 3.4% · 0.0% · 0.0% | 51.7% · 2.4% · 0.0% · 0.0% | 51.7% · 2.4% · 0.0% · 0.0% |
| swapped-accumulator | 7 | 64.1% · 3.6% · 0.0% · 0.0% | 66.4% · 5.0% · 0.0% · 0.0% | 59.5% · 3.1% · 0.0% · 0.0% | 59.5% · 3.1% · 0.0% · 0.0% |
| off-by-one-index | 90 | 46.0% · 1.8% · 0.1% · 0.0% | 50.4% · 2.1% · 0.1% · 0.0% | 50.6% · 2.1% · 0.1% · 0.0% | 50.6% · 2.1% · 0.1% · 0.0% |
| transposed-read | 16 | 69.0% · 5.1% · 0.0% · 0.0% | 70.9% · 6.5% · 0.0% · 0.0% | 64.5% · 4.3% · 0.0% · 0.0% | 64.5% · 4.3% · 0.0% · 0.0% |
| sign-error | 23 | 61.1% · 3.0% · 0.0% · 0.0% | 62.5% · 4.1% · 0.0% · 0.0% | 56.3% · 2.5% · 0.0% · 0.0% | 56.3% · 2.5% · 0.0% · 0.0% |
| shape+1 | 3 | 67.0% · 4.3% · 0.0% · 0.0% | 67.4% · 4.6% · 0.0% · 0.0% | 67.1% · 5.5% · 0.0% · 0.0% | 67.1% · 5.5% · 0.0% · 0.0% |
| dropped-operand | 8 | 64.8% · 3.3% · 0.0% · 0.0% | 64.3% · 3.8% · 0.0% · 0.0% | 60.2% · 2.7% · 0.0% · 0.0% | 60.2% · 2.7% · 0.0% · 0.0% |
| split-floor-blocks | 4 | 64.7% · 4.1% · 0.0% · 0.0% | 64.1% · 4.1% · 0.0% · 0.0% | 57.4% · 1.4% · 0.0% · 0.0% | 57.4% · 1.4% · 0.0% · 0.0% |
| split-short-tail | 4 | 56.2% · 1.7% · 0.0% · 0.0% | 58.4% · 2.5% · 0.0% · 0.0% | 47.0% · 0.4% · 0.0% · 0.0% | 47.0% · 0.4% · 0.0% · 0.0% |
| split-unclamped-tail | 4 | 54.4% · 0.8% · 0.0% · 0.0% | 57.2% · 1.3% · 0.0% · 0.0% | 57.3% · 1.3% · 0.0% · 0.0% | 57.3% · 1.3% · 0.0% · 0.0% |
| split-wrong-stride | 4 | 90.4% · 45.7% · 5.1% · 0.0% | 91.0% · 47.6% · 5.6% · 0.0% | 87.9% · 37.9% · 2.9% · 0.0% | 87.9% · 37.9% · 2.9% · 0.0% |
| split-no-block-offset | 4 | 90.2% · 44.8% · 4.6% · 0.0% | 90.8% · 46.7% · 5.2% · 0.0% | 87.7% · 37.1% · 2.7% · 0.0% | 87.7% · 37.1% · 2.7% · 0.0% |
| split-swapped-address | 4 | 54.8% · 0.8% · 0.0% · 0.0% | 57.4% · 1.4% · 0.0% · 0.0% | 57.4% · 1.4% · 0.0% · 0.0% | 57.4% · 1.4% · 0.0% · 0.0% |
| split-max-accumulator | 4 | 83.7% · 27.9% · 1.6% · 0.0% | 84.6% · 29.5% · 2.1% · 0.0% | 81.5% · 24.3% · 1.1% · 0.0% | 81.5% · 24.3% · 1.1% · 0.0% |

## C. Miss rate and false rejections against the tolerance scale (large set)

A rule scaled by s accepts a case iff its margin ≤ s. Miss = non-equivalent mutants accepted; false rejections = legal mutants of the reassociation the bound covers (`legal-split`, `legal-permuted-axes`, `legal-commuted`) rejected; `legal-reassociated-op` (outside the bound's domain, design note §4.4) is counted separately.

| fixed | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 11/11 | 10/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

| fixed+origin | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 11/11 | 10/11 | 5/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

| running | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 11/11 | 11/11 | 11/11 | 7/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

| running+origin | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% | 0.0% |
| false rej. (covered) | 11/11 | 11/11 | 11/11 | 7/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 | 0/11 |
| rej. reassociated-op | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 | 0/0 |

## D. Legal mutants (must be accepted)

| program | class | site | fixed (largest margin today, large) | fixed+origin (largest margin today, large) | running (largest margin today, large) | running+origin (largest margin today, large) |
|---|---|---|---|---|---|---|
| attention | legal-split | inline + split-sum | 0.0147, 0.0182 | 0.0147, 0.0182 | 0.188, 0.189 | 0.188, 0.189 |
| attention | legal-commuted | attention/score@0.body | 0.0147, 0.0182 | 0.0147, 0.0182 | 0.188, 0.189 | 0.188, 0.189 |
| attention | legal-commuted | attention/out@body | 0.0147, 0.0182 | 0.0147, 0.0182 | 0.188, 0.189 | 0.188, 0.189 |
| layernorm | legal-split | inline + split-sum | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/variance@0.body | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/y@root | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/y@0 | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/y@0.0.1.0 | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| matmul | legal-split | inline + split-sum | 0.0289, 0.0348 | 0.0289, 0.0348 | 0.510, 0.833 | 0.510, 0.833 |
| matmul | legal-commuted | matmul/y@body | 0.0289, 0.0348 | 0.0289, 0.0348 | 0.510, 0.833 | 0.510, 0.833 |
| softmax | legal-split | inline + split-sum | 0.00471, 0.00504 | 0.00471, 0.00504 | 0.323, 0.411 | 0.323, 0.411 |
