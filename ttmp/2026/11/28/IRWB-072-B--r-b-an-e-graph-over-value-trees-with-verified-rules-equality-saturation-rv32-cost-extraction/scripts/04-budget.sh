#!/bin/sh
# IRWB-072-B: the budget of one region. Runs a +egraph pipeline on the projects where eqsat rewrote something or
# stopped at a budget, once per budget, and prints instructions, budget stops and the pass body's time per budget.
#   sh 04-budget.sh <pipeline> <project...>
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../various/results/budget"
mkdir -p "$out"
pipe=$1; shift
for budget in "25 8" "50 8" "100 8" "300 8" "1000 8" "3000 8" "300 2" "300 4" "300 16"; do
  set -- "$@"
  nodes=${budget% *}; iters=${budget#* }
  EQSAT_NODES=$nodes EQSAT_ITERS=$iters node "$here/05-measure.mjs" "$pipe" "$out/$pipe-$nodes-$iters.json" "$@" 2>/dev/null
  node -e '
    const r = JSON.parse(require("fs").readFileSync(process.argv[1])), p = Object.values(r.projects);
    const s = k => p.reduce((n, x) => n + x.stats[k], 0);
    console.log(`${process.argv[2]} nodes ${process.argv[3].padStart(4)} iterations ${process.argv[4].padStart(2)}: instructions ${p.reduce((n, x) => n + x.instructions, 0)} / held-out ${p.reduce((n, x) => n + x.heldout, 0)}; rewritten ${s("rewritten")}, saturated ${s("saturated")} of ${s("regions")}, node stops ${s("hitNodes")}, iteration stops ${s("hitIterations")}; e-nodes ${s("nodes")}; pass body ${s("ms")} ms; rejected ${p.reduce((n, x) => n + x.rejected.length, 0)}`);
  ' "$out/$pipe-$nodes-$iters.json" "$pipe" "$nodes" "$iters"
done
