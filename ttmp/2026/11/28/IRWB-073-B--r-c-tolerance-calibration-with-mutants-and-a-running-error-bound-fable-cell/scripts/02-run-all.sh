#!/bin/sh
# IRWB-073-B: probe 2 for every corpus program, three at a time (the machine is shared).
# Run from the worktree root after `npm run build`. Usage: sh <this> [shapes=120]
# conv2d gets a fifth of the shape draws: one of its cases costs about 40 ms in the interpreter (the others under
# 1 ms), and 120 draws did not finish in 17 minutes on the loaded machine.
D="$(dirname "$0")"
N="${1:-120}"
node "$D/02-mutant-kills.mjs" attention "$N" &
node "$D/02-mutant-kills.mjs" conv2d "$((N / 5))" &
node "$D/02-mutant-kills.mjs" layernorm "$N" &
wait
node "$D/02-mutant-kills.mjs" matmul "$N" &
node "$D/02-mutant-kills.mjs" mlp "$N" &
node "$D/02-mutant-kills.mjs" softmax "$N" &
wait
