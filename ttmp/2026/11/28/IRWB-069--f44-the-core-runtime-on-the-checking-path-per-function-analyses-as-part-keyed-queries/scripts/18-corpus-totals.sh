#!/bin/zsh
# IRWB-069: whole-process totals of the corpus compile (every project under O2 and under `speed`), one build per
# process, the builds alternating and the first build alternating by round. Two series: the 49 projects other
# than chess-search (about 17 s of CPU per process), and chess-search alone (about 35 s), which is two thirds of
# the corpus and would hide the other 49.
#   zsh 18-corpus-totals.sh [rounds=10] [chess rounds=5] > totals.jsonl      from the repository root
# The output has script 16's line per compile as well as its totals line per process (zsh sends stdout to both
# redirections); 19-summarize-totals.mjs reads the totals lines.
here=${0:A:h}
rounds=${1:-10}
chess=${2:-5}
small=($(node -e "import('./tools/corpus.mjs').then(m=>console.log(m.projectIds().filter(x=>x!=='chess-search').join(' ')))"))
run() { # series, round, build, projects...
  local series=$1 round=$2 build=$3; shift 3
  local dist=dist; [ $build = base ] && dist=out/base/dist
  GC=1 node $here/16-corpus-compile-one-build.mjs $build $round $dist "$@" 2>&1 >/dev/null |
    sed "s/^{/{\"series\":\"$series\",\"round\":$round,/"
}
for ((i = 0; i < rounds; i++)); do
  if ((i % 2)); then order=(new base); else order=(base new); fi
  for b in $order; do run small $i $b $small; done
done
for ((i = 0; i < chess; i++)); do
  if ((i % 2)); then order=(new base); else order=(base new); fi
  for b in $order; do run chess $i $b chess-search; done
done
