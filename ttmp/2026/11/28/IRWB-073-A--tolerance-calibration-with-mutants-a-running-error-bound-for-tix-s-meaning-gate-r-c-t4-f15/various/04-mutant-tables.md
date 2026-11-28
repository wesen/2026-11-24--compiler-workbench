# Mutant tables (IRWB-073-A)

Programs: attention (121 mutants, large set draws = 16, 301625 ms); conv2d (12 mutants, large set draws = 4, 408259 ms); conv2d (12 mutants, large set draws = 4, 411178 ms); conv2d (12 mutants, large set draws = 4, 412543 ms); conv2d (11 mutants, large set draws = 4, 379506 ms); layernorm (123 mutants, large set draws = 16, 61780 ms); matmul (35 mutants, large set draws = 16, 28463 ms); mlp (164 mutants, large set draws = 16, 532440 ms); softmax (75 mutants, large set draws = 16, 28086 ms).

## A. Miss rate per class at scale 1

Miss rate = share of non-equivalent mutants the gate accepts. `today` is the gate as it runs (draws = 1); `large` adds draws and the tiny stream. Cells: today / large.

| class | mutants | equivalent | fixed | fixed+origin | running | running+origin |
|---|---|---|---|---|---|---|
| wrong-operator | 27 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| drop-last-term | 14 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| drop-first-term | 14 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| extent+1 | 12 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| duplicate-term | 10 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| swapped-accumulator | 10 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| off-by-one-index | 142 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| transposed-read | 30 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| sign-error | 35 | 4 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| scaled-read+1ulp | 35 | 4 | 100.0% / 100.0% | 100.0% / 100.0% | 88.6% / 80.0% | 88.6% / 80.0% |
| scaled-read+8ulp | 35 | 4 | 100.0% / 100.0% | 100.0% / 85.7% | 37.1% / 37.1% | 37.1% / 37.1% |
| scaled-read+64ulp | 35 | 4 | 65.7% / 51.4% | 65.7% / 51.4% | 8.6% / 8.6% | 8.6% / 8.6% |
| scaled-read+512ulp | 35 | 4 | 8.6% / 0.0% | 8.6% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| shape+1 | 3 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| dropped-operand | 16 | 2 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-floor-blocks | 5 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-short-tail | 5 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-unclamped-tail | 5 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-wrong-stride | 5 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-no-block-offset | 5 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-swapped-address | 5 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| split-max-accumulator | 5 | 0 | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| constant+1ulp | 4 | 0 | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| constant+8ulp | 4 | 0 | 100.0% / 100.0% | 100.0% / 100.0% | 50.0% / 50.0% | 50.0% / 50.0% |
| constant+64ulp | 4 | 0 | 50.0% / 25.0% | 50.0% / 25.0% | 25.0% / 25.0% | 25.0% / 25.0% |
| constant+512ulp | 4 | 0 | 25.0% / 0.0% | 25.0% / 0.0% | 0.0% / 0.0% | 0.0% / 0.0% |
| **all** | 504 | 30 | 21.2% / 19.2% | 21.2% / 18.3% | 10.7% / 10.1% | 10.7% / 10.1% |

## The surviving mutants (scale 1, large set, any rule)

| program | class | site | fixed (killing cases today, large) | fixed+origin (killing cases today, large) | running (killing cases today, large) | running+origin (killing cases today, large) |
|---|---|---|---|---|---|---|
| attention | scaled-read+1ulp | attention/score@0.body.0 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+8ulp | attention/score@0.body.0 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+64ulp | attention/score@0.body.0 | 0/27, 0/441 | 0/30, 0/490 | 7/30, 51/490 | 7/30, 51/490 |
| attention | scaled-read+1ulp | attention/score@0.body.1 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+8ulp | attention/score@0.body.1 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+64ulp | attention/score@0.body.1 | 0/27, 0/441 | 0/30, 0/490 | 7/30, 52/490 | 7/30, 52/490 |
| attention | scaled-read+1ulp | attention/e@0.0 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+8ulp | attention/e@0.0 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+64ulp | attention/e@0.0 | 0/27, 0/441 | 0/30, 0/490 | 7/30, 52/490 | 7/30, 52/490 |
| attention | scaled-read+1ulp | attention/z@body | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+8ulp | attention/z@body | 0/27, 0/441 | 0/30, 0/490 | 6/30, 95/490 | 6/30, 95/490 |
| attention | scaled-read+64ulp | attention/z@body | 0/27, 0/441 | 0/30, 0/490 | 15/30, 245/490 | 15/30, 245/490 |
| attention | scaled-read+1ulp | attention/out@body.0.0 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+8ulp | attention/out@body.0.0 | 0/27, 0/441 | 0/30, 0/490 | 6/30, 95/490 | 6/30, 95/490 |
| attention | scaled-read+64ulp | attention/out@body.0.0 | 0/27, 0/441 | 0/30, 0/490 | 15/30, 245/490 | 15/30, 245/490 |
| attention | scaled-read+1ulp | attention/out@body.0.1 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+8ulp | attention/out@body.0.1 | 0/27, 0/441 | 0/30, 0/490 | 6/30, 96/490 | 6/30, 96/490 |
| attention | scaled-read+64ulp | attention/out@body.0.1 | 0/27, 0/441 | 0/30, 0/490 | 15/30, 245/490 | 15/30, 245/490 |
| attention | scaled-read+1ulp | attention/out@body.1 | 0/27, 0/441 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| attention | scaled-read+8ulp | attention/out@body.1 | 0/27, 0/441 | 0/30, 0/490 | 6/30, 95/490 | 6/30, 95/490 |
| attention | scaled-read+64ulp | attention/out@body.1 | 0/27, 0/441 | 0/30, 0/490 | 15/30, 245/490 | 15/30, 245/490 |
| conv2d | scaled-read+8ulp | conv2d/out@body.0 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 |
| conv2d | scaled-read+8ulp | conv2d/out@body.1 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 |
| conv2d | scaled-read+64ulp | conv2d/out@body.0 | 0/21, 0/91 | 0/21, 0/91 | 12/21, 52/91 | 12/21, 52/91 |
| conv2d | scaled-read+64ulp | conv2d/out@body.1 | 0/21, 0/91 | 0/21, 0/91 | 12/21, 52/91 | 12/21, 52/91 |
| conv2d | scaled-read+1ulp | conv2d/out@body.0 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 |
| conv2d | scaled-read+1ulp | conv2d/out@body.1 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 | 0/21, 0/91 |
| layernorm | scaled-read+1ulp | layernorm/mean@0.body | 0/23, 0/309 | 0/24, 0/392 | 0/24, 9/392 | 0/24, 9/392 |
| layernorm | scaled-read+8ulp | layernorm/mean@0.body | 0/23, 0/309 | 0/24, 0/392 | 13/24, 116/392 | 13/24, 116/392 |
| layernorm | scaled-read+1ulp | layernorm/centered@0 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 10/392 | 0/24, 10/392 |
| layernorm | scaled-read+8ulp | layernorm/centered@0 | 0/23, 0/309 | 0/24, 2/392 | 14/24, 122/392 | 14/24, 122/392 |
| layernorm | scaled-read+1ulp | layernorm/centered@1 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 10/392 | 0/24, 10/392 |
| layernorm | scaled-read+8ulp | layernorm/centered@1 | 0/23, 0/309 | 0/24, 0/392 | 13/24, 116/392 | 13/24, 116/392 |
| layernorm | scaled-read+1ulp | layernorm/variance@0.body.0 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+8ulp | layernorm/variance@0.body.0 | 0/23, 0/309 | 0/24, 1/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+1ulp | layernorm/variance@0.body.1 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+8ulp | layernorm/variance@0.body.1 | 0/23, 0/309 | 0/24, 1/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+1ulp | layernorm/y@0.0.0 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+8ulp | layernorm/y@0.0.0 | 0/23, 0/309 | 0/24, 0/392 | 10/24, 60/392 | 10/24, 60/392 |
| layernorm | scaled-read+1ulp | layernorm/y@0.0.1.0.0 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+8ulp | layernorm/y@0.0.1.0.0 | 0/23, 0/309 | 0/24, 1/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+1ulp | layernorm/y@0.0.1.0.1 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+8ulp | layernorm/y@0.0.1.0.1 | 0/23, 0/309 | 0/24, 1/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+1ulp | layernorm/y@0.1 | 0/23, 0/309 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| layernorm | scaled-read+8ulp | layernorm/y@0.1 | 0/23, 0/309 | 0/24, 0/392 | 10/24, 59/392 | 10/24, 59/392 |
| layernorm | scaled-read+1ulp | layernorm/y@1 | 0/23, 0/309 | 0/24, 0/392 | 7/24, 95/392 | 7/24, 95/392 |
| layernorm | scaled-read+8ulp | layernorm/y@1 | 0/23, 0/309 | 0/24, 0/392 | 14/24, 170/392 | 14/24, 170/392 |
| matmul | scaled-read+1ulp | matmul/y@body.0 | 0/27, 0/441 | 0/27, 0/441 | 6/27, 96/441 | 6/27, 96/441 |
| matmul | scaled-read+8ulp | matmul/y@body.0 | 0/27, 0/441 | 0/27, 0/441 | 15/27, 245/441 | 15/27, 245/441 |
| matmul | scaled-read+64ulp | matmul/y@body.0 | 0/27, 0/441 | 0/27, 0/441 | 15/27, 245/441 | 15/27, 245/441 |
| matmul | scaled-read+1ulp | matmul/y@body.1 | 0/27, 0/441 | 0/27, 0/441 | 6/27, 103/441 | 6/27, 103/441 |
| matmul | scaled-read+8ulp | matmul/y@body.1 | 0/27, 0/441 | 0/27, 0/441 | 15/27, 245/441 | 15/27, 245/441 |
| matmul | scaled-read+64ulp | matmul/y@body.1 | 0/27, 0/441 | 0/27, 0/441 | 15/27, 245/441 | 15/27, 245/441 |
| mlp | scaled-read+1ulp | mlp/h@0.body.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/h@0.body.0 | 0/30, 0/490 | 0/30, 0/490 | 5/30, 38/490 | 5/30, 38/490 |
| mlp | scaled-read+1ulp | mlp/h@0.body.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/h@0.body.1 | 0/30, 0/490 | 0/30, 0/490 | 5/30, 38/490 | 5/30, 38/490 |
| mlp | scaled-read+1ulp | mlp/h@1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/h@1 | 0/30, 0/490 | 0/30, 0/490 | 10/30, 79/490 | 10/30, 79/490 |
| mlp | constant+1ulp | mlp/y@0.body.0.0.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | constant+8ulp | mlp/y@0.body.0.0.0 | 0/30, 0/490 | 0/30, 0/490 | 11/30, 94/490 | 11/30, 94/490 |
| mlp | scaled-read+1ulp | mlp/y@0.body.0.0.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/y@0.body.0.0.1 | 0/30, 0/490 | 0/30, 0/490 | 11/30, 94/490 | 11/30, 94/490 |
| mlp | constant+1ulp | mlp/y@0.body.0.1.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | constant+8ulp | mlp/y@0.body.0.1.0 | 0/30, 0/490 | 0/30, 0/490 | 6/30, 65/490 | 6/30, 65/490 |
| mlp | constant+1ulp | mlp/y@0.body.0.1.1.0.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | constant+8ulp | mlp/y@0.body.0.1.1.0.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+1ulp | mlp/y@0.body.0.1.1.0.1.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/y@0.body.0.1.1.0.1.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | constant+1ulp | mlp/y@0.body.0.1.1.0.1.1.0.0.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | constant+8ulp | mlp/y@0.body.0.1.1.0.1.1.0.0.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | constant+64ulp | mlp/y@0.body.0.1.1.0.1.1.0.0.0 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+1ulp | mlp/y@0.body.0.1.1.0.1.1.0.0.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/y@0.body.0.1.1.0.1.1.0.0.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+64ulp | mlp/y@0.body.0.1.1.0.1.1.0.0.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+1ulp | mlp/y@0.body.0.1.1.0.1.1.0.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/y@0.body.0.1.1.0.1.1.0.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+64ulp | mlp/y@0.body.0.1.1.0.1.1.0.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+1ulp | mlp/y@0.body.0.1.1.0.1.1.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/y@0.body.0.1.1.0.1.1.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+64ulp | mlp/y@0.body.0.1.1.0.1.1.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+1ulp | mlp/y@0.body.1 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 | 0/30, 0/490 |
| mlp | scaled-read+8ulp | mlp/y@0.body.1 | 0/30, 0/490 | 0/30, 0/490 | 10/30, 98/490 | 10/30, 98/490 |
| mlp | scaled-read+1ulp | mlp/y@1 | 0/30, 0/490 | 0/30, 0/490 | 4/30, 152/490 | 4/30, 152/490 |
| mlp | scaled-read+8ulp | mlp/y@1 | 0/30, 0/490 | 0/30, 0/490 | 13/30, 249/490 | 13/30, 249/490 |
| softmax | scaled-read+1ulp | softmax/e@0.0 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| softmax | scaled-read+8ulp | softmax/e@0.0 | 0/24, 0/392 | 0/24, 0/392 | 10/24, 94/392 | 10/24, 94/392 |
| softmax | scaled-read+64ulp | softmax/e@0.0 | 0/24, 0/392 | 0/24, 0/392 | 12/24, 132/392 | 12/24, 132/392 |
| softmax | scaled-read+1ulp | softmax/s@body | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| softmax | scaled-read+8ulp | softmax/s@body | 0/24, 0/392 | 0/24, 0/392 | 15/24, 245/392 | 15/24, 245/392 |
| softmax | scaled-read+64ulp | softmax/s@body | 0/24, 0/392 | 0/24, 0/392 | 15/24, 245/392 | 15/24, 245/392 |
| softmax | scaled-read+1ulp | softmax/y@0 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| softmax | scaled-read+8ulp | softmax/y@0 | 0/24, 0/392 | 0/24, 0/392 | 15/24, 245/392 | 15/24, 245/392 |
| softmax | scaled-read+64ulp | softmax/y@0 | 0/24, 0/392 | 0/24, 0/392 | 15/24, 245/392 | 15/24, 245/392 |
| softmax | scaled-read+1ulp | softmax/y@1 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 | 0/24, 0/392 |
| softmax | scaled-read+8ulp | softmax/y@1 | 0/24, 0/392 | 0/24, 0/392 | 15/24, 245/392 | 15/24, 245/392 |
| softmax | scaled-read+64ulp | softmax/y@1 | 0/24, 0/392 | 0/24, 0/392 | 15/24, 245/392 | 15/24, 245/392 |

## The equivalent mutants (excluded from miss rates)

| program | class | site | accepted by |
|---|---|---|---|
| attention | extent+1 | attention/shift@root axis i4 | fixed, fixed+origin, running, running+origin |
| attention | swapped-accumulator | attention/shift@root | fixed, fixed+origin, running, running+origin |
| attention | transposed-read | attention/shift@body [0,1] | fixed, fixed+origin, running, running+origin |
| attention | sign-error | attention/shift@body | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+1ulp | attention/shift@body | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+8ulp | attention/shift@body | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+64ulp | attention/shift@body | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+512ulp | attention/shift@body | fixed, fixed+origin, running, running+origin |
| attention | wrong-operator | attention/e@0 -->+ | fixed, fixed+origin, running, running+origin |
| attention | dropped-operand | attention/e@0 keep 0 | fixed, fixed+origin, running, running+origin |
| attention | sign-error | attention/e@0.1 | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+1ulp | attention/e@0.1 | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+8ulp | attention/e@0.1 | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+64ulp | attention/e@0.1 | fixed, fixed+origin, running, running+origin |
| attention | scaled-read+512ulp | attention/e@0.1 | fixed, fixed+origin, running, running+origin |
| softmax | extent+1 | softmax/m@root axis i1 | fixed, fixed+origin, running, running+origin |
| softmax | swapped-accumulator | softmax/m@root | fixed, fixed+origin, running, running+origin |
| softmax | transposed-read | softmax/m@body [0,1] | fixed, fixed+origin, running, running+origin |
| softmax | sign-error | softmax/m@body | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+1ulp | softmax/m@body | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+8ulp | softmax/m@body | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+64ulp | softmax/m@body | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+512ulp | softmax/m@body | fixed, fixed+origin, running, running+origin |
| softmax | wrong-operator | softmax/e@0 -->+ | fixed, fixed+origin, running, running+origin |
| softmax | dropped-operand | softmax/e@0 keep 0 | fixed, fixed+origin, running, running+origin |
| softmax | sign-error | softmax/e@0.1 | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+1ulp | softmax/e@0.1 | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+8ulp | softmax/e@0.1 | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+64ulp | softmax/e@0.1 | fixed, fixed+origin, running, running+origin |
| softmax | scaled-read+512ulp | softmax/e@0.1 | fixed, fixed+origin, running, running+origin |

## B. Miss rate against the number of cases (scale 1)

k cases drawn uniformly without replacement from each program's large set; the expected share of non-equivalent mutants with no killing case among them (coverage not required). For reference, today's set has attention 27, conv2d 21, layernorm 23, matmul 27, mlp 30, softmax 24 decided cases (fixed rule).

| rule | k=1 | k=2 | k=4 | k=8 | k=16 | k=32 | k=64 | k=128 | k=256 | k=512 |
|---|---|---|---|---|---|---|---|---|---|---|
| fixed | 66.6% | 49.2% | 34.3% | 26.3% | 23.1% | 21.5% | 20.8% | 20.3% | 19.8% | 19.2% |
| fixed+origin | 67.8% | 50.6% | 35.2% | 26.5% | 22.8% | 21.0% | 20.2% | 19.7% | 19.0% | 18.3% |
| running | 60.2% | 40.1% | 23.3% | 14.8% | 11.6% | 10.5% | 10.2% | 10.1% | 10.1% | 10.1% |
| running+origin | 60.2% | 40.1% | 23.3% | 14.8% | 11.6% | 10.5% | 10.2% | 10.1% | 10.1% | 10.1% |

Per class, where any rule misses at k = 8:

| class | mutants | fixed (k = 1 · 8 · 32 · 512) | fixed+origin (k = 1 · 8 · 32 · 512) | running (k = 1 · 8 · 32 · 512) | running+origin (k = 1 · 8 · 32 · 512) |
|---|---|---|---|---|---|
| wrong-operator | 27 | 57.0% · 1.8% · 0.0% · 0.0% | 56.8% · 1.9% · 0.0% · 0.0% | 54.2% · 1.4% · 0.0% · 0.0% | 54.2% · 1.4% · 0.0% · 0.0% |
| drop-last-term | 14 | 65.1% · 7.3% · 0.2% · 0.0% | 66.5% · 8.2% · 0.3% · 0.0% | 57.1% · 7.0% · 0.3% · 0.0% | 57.1% · 7.0% · 0.3% · 0.0% |
| drop-first-term | 14 | 64.7% · 7.2% · 0.2% · 0.0% | 66.1% · 8.1% · 0.3% · 0.0% | 57.0% · 7.0% · 0.3% · 0.0% | 57.0% · 7.0% · 0.3% · 0.0% |
| extent+1 | 12 | 39.4% · 0.1% · 0.0% · 0.0% | 42.2% · 0.2% · 0.0% · 0.0% | 42.2% · 0.2% · 0.0% · 0.0% | 42.2% · 0.2% · 0.0% · 0.0% |
| duplicate-term | 10 | 55.6% · 1.7% · 0.0% · 0.0% | 57.5% · 2.5% · 0.0% · 0.0% | 47.9% · 1.8% · 0.0% · 0.0% | 47.9% · 1.8% · 0.0% · 0.0% |
| swapped-accumulator | 10 | 61.6% · 2.9% · 0.0% · 0.0% | 63.2% · 3.9% · 0.0% · 0.0% | 54.9% · 2.4% · 0.0% · 0.0% | 54.9% · 2.4% · 0.0% · 0.0% |
| off-by-one-index | 142 | 44.6% · 1.2% · 0.0% · 0.0% | 47.3% · 1.4% · 0.1% · 0.0% | 47.5% · 1.4% · 0.1% · 0.0% | 47.5% · 1.4% · 0.1% · 0.0% |
| transposed-read | 30 | 66.7% · 4.1% · 0.0% · 0.0% | 67.7% · 4.9% · 0.0% · 0.0% | 60.1% · 3.3% · 0.0% · 0.0% | 60.1% · 3.3% · 0.0% · 0.0% |
| sign-error | 35 | 60.9% · 2.6% · 0.0% · 0.0% | 61.8% · 3.3% · 0.0% · 0.0% | 54.4% · 2.0% · 0.0% · 0.0% | 54.4% · 2.0% · 0.0% · 0.0% |
| scaled-read+1ulp | 35 | 100.0% · 100.0% · 100.0% · 100.0% | 100.0% · 100.0% · 100.0% · 100.0% | 96.9% · 88.2% · 83.7% · 80.0% | 96.9% · 88.2% · 83.7% · 80.0% |
| scaled-read+8ulp | 35 | 100.0% · 100.0% · 100.0% · 100.0% | 100.0% · 99.7% · 98.6% · 85.7% | 80.4% · 46.1% · 37.6% · 37.1% | 80.4% · 46.1% · 37.6% · 37.1% |
| scaled-read+64ulp | 35 | 97.5% · 84.1% · 66.4% · 51.4% | 97.2% · 82.3% · 61.5% · 51.4% | 64.9% · 17.0% · 9.0% · 8.6% | 64.9% · 17.0% · 9.0% · 8.6% |
| scaled-read+512ulp | 35 | 72.0% · 21.1% · 9.4% · 0.0% | 73.1% · 21.2% · 8.9% · 0.0% | 59.9% · 5.2% · 0.0% · 0.0% | 59.9% · 5.2% · 0.0% · 0.0% |
| shape+1 | 3 | 67.0% · 4.3% · 0.0% · 0.0% | 67.4% · 4.6% · 0.0% · 0.0% | 67.1% · 5.5% · 0.0% · 0.0% | 67.1% · 5.5% · 0.0% · 0.0% |
| dropped-operand | 16 | 62.3% · 2.5% · 0.0% · 0.0% | 62.0% · 2.8% · 0.0% · 0.0% | 54.9% · 1.9% · 0.0% · 0.0% | 54.9% · 1.9% · 0.0% · 0.0% |
| split-floor-blocks | 5 | 65.1% · 4.0% · 0.0% · 0.0% | 64.6% · 4.0% · 0.0% · 0.0% | 56.1% · 1.2% · 0.0% · 0.0% | 56.1% · 1.2% · 0.0% · 0.0% |
| split-short-tail | 5 | 57.1% · 1.7% · 0.0% · 0.0% | 58.9% · 2.3% · 0.0% · 0.0% | 46.0% · 0.3% · 0.0% · 0.0% | 46.0% · 0.3% · 0.0% · 0.0% |
| split-unclamped-tail | 5 | 53.5% · 0.7% · 0.0% · 0.0% | 55.8% · 1.1% · 0.0% · 0.0% | 55.8% · 1.2% · 0.0% · 0.0% | 55.8% · 1.2% · 0.0% · 0.0% |
| split-wrong-stride | 5 | 89.7% · 43.0% · 4.2% · 0.0% | 90.2% · 44.5% · 4.7% · 0.0% | 86.4% · 33.7% · 2.4% · 0.0% | 86.4% · 33.7% · 2.4% · 0.0% |
| split-no-block-offset | 5 | 89.5% · 42.1% · 3.9% · 0.0% | 89.9% · 43.6% · 4.3% · 0.0% | 86.2% · 33.1% · 2.1% · 0.0% | 86.2% · 33.1% · 2.1% · 0.0% |
| split-swapped-address | 5 | 53.9% · 0.7% · 0.0% · 0.0% | 55.9% · 1.2% · 0.0% · 0.0% | 55.9% · 1.2% · 0.0% · 0.0% | 55.9% · 1.2% · 0.0% · 0.0% |
| split-max-accumulator | 5 | 80.4% · 23.1% · 1.3% · 0.0% | 81.0% · 24.3% · 1.7% · 0.0% | 77.3% · 19.8% · 0.9% · 0.0% | 77.3% · 19.8% · 0.9% · 0.0% |
| constant+1ulp | 4 | 100.0% · 100.0% · 100.0% · 100.0% | 100.0% · 100.0% · 100.0% · 100.0% | 100.0% · 100.0% · 100.0% · 100.0% | 100.0% · 100.0% · 100.0% · 100.0% |
| constant+8ulp | 4 | 100.0% · 100.0% · 100.0% · 100.0% | 100.0% · 100.0% · 100.0% · 100.0% | 91.9% · 62.4% · 50.2% · 50.0% | 91.9% · 62.4% · 50.2% · 50.0% |
| constant+64ulp | 4 | 96.7% · 78.7% · 53.9% · 25.0% | 96.7% · 78.7% · 53.9% · 25.0% | 73.7% · 28.4% · 25.0% · 25.0% | 73.7% · 28.4% · 25.0% · 25.0% |
| constant+512ulp | 4 | 80.1% · 36.2% · 23.9% · 0.0% | 80.1% · 36.2% · 23.9% · 0.0% | 68.9% · 15.6% · 2.5% · 0.0% | 68.9% · 15.6% · 2.5% · 0.0% |

## C. Miss rate and false rejections against the tolerance scale (large set)

A rule scaled by s accepts a case iff its margin ≤ s. Miss = non-equivalent mutants accepted; false rejections = legal mutants of the reassociation the bound covers (`legal-split`, `legal-permuted-axes`, `legal-commuted`) rejected; `legal-reassociated-op` (outside the bound's domain, design note §4.4) is counted separately.

| fixed | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.4% | 8.5% | 17.7% | 19.2% | 20.6% | 27.0% | 31.0% | 31.0% | 31.0% |
| false rej. (covered) | 27/27 | 26/27 | 3/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 |
| rej. reassociated-op | 4/4 | 4/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 |

| fixed+origin | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.4% | 7.1% | 15.9% | 18.3% | 19.4% | 26.0% | 30.0% | 31.0% | 31.0% |
| false rej. (covered) | 27/27 | 26/27 | 8/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 |
| rej. reassociated-op | 4/4 | 4/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 |

| running | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 1.6% | 10.1% | 11.5% | 17.9% | 25.4% | 30.2% | 31.0% |
| false rej. (covered) | 27/27 | 27/27 | 27/27 | 20/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 |
| rej. reassociated-op | 4/4 | 4/4 | 4/4 | 4/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 |

| running+origin | s=0.001 | s=0.01 | s=0.1 | s=0.5 | s=1 | s=2 | s=10 | s=100 | s=1000 | s=10000 |
|---|---|---|---|---|---|---|---|---|---|---|
| miss | 0.0% | 0.0% | 0.0% | 1.6% | 10.1% | 11.5% | 17.9% | 25.4% | 30.2% | 31.0% |
| false rej. (covered) | 27/27 | 27/27 | 27/27 | 20/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 | 0/27 |
| rej. reassociated-op | 4/4 | 4/4 | 4/4 | 4/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 | 0/4 |

## D. Legal mutants (must be accepted)

| program | class | site | fixed (largest margin today, large) | fixed+origin (largest margin today, large) | running (largest margin today, large) | running+origin (largest margin today, large) |
|---|---|---|---|---|---|---|
| attention | legal-split | inline + split-sum | 0.0147, 0.0182 | 0.0147, 0.0182 | 0.188, 0.189 | 0.188, 0.189 |
| attention | legal-commuted | attention/score@0.body | 0.0147, 0.0182 | 0.0147, 0.0182 | 0.188, 0.189 | 0.188, 0.189 |
| attention | legal-commuted | attention/out@body | 0.0147, 0.0182 | 0.0147, 0.0182 | 0.188, 0.189 | 0.188, 0.189 |
| conv2d | legal-split | inline + split-sum | 0.247, 0.376 | 0.247, 0.376 | 0.172, 0.158 | 0.172, 0.158 |
| conv2d | legal-permuted-axes | conv2d/out@root | 0.185, 0.227 | 0.185, 0.227 | 0.141, 0.159 | 0.141, 0.159 |
| conv2d | legal-commuted | conv2d/out@body | 0.247, 0.376 | 0.247, 0.376 | 0.172, 0.158 | 0.172, 0.158 |
| layernorm | legal-split | inline + split-sum | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/variance@0.body | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/y@root | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/y@0 | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| layernorm | legal-commuted | layernorm/y@0.0.1.0 | 0.0230, 0.0885 | 0.0230, 0.211 | 0.355, 0.971 | 0.355, 0.971 |
| matmul | legal-split | inline + split-sum | 0.0289, 0.0348 | 0.0289, 0.0348 | 0.510, 0.833 | 0.510, 0.833 |
| matmul | legal-commuted | matmul/y@body | 0.0289, 0.0348 | 0.0289, 0.0348 | 0.510, 0.833 | 0.510, 0.833 |
| mlp | legal-split | inline + split-sum | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/h@root | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/h@0.body | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@root | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-reassociated-op | mlp/y@0.body | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-reassociated-op | mlp/y@0.body.0 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0.0 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0.1 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0.1.1.0 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0.1.1.0.1 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0.1.1.0.1.1 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-reassociated-op | mlp/y@0.body.0.1.1.0.1.1 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0.1.1.0.1.1.0 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-reassociated-op | mlp/y@0.body.0.1.1.0.1.1.0 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| mlp | legal-commuted | mlp/y@0.body.0.1.1.0.1.1.0.0 | 0.0586, 0.0775 | 0.0586, 0.0775 | 0.231, 0.968 | 0.231, 0.968 |
| softmax | legal-split | inline + split-sum | 0.00471, 0.00504 | 0.00471, 0.00504 | 0.323, 0.411 | 0.323, 0.411 |
