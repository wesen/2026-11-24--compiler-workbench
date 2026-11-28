#!/bin/sh
# IRWB-069: corpus compile time, one build per process, the builds alternating (which goes first alternates too).
#   sh 17-corpus-compile-rounds.sh [rounds=5] > out.jsonl        run from the repository root, after npm run build
here=$(dirname "$0")
rounds=${1:-5}
i=0
while [ "$i" -lt "$rounds" ]; do
  if [ $((i % 2)) -eq 0 ]; then order="base new"; else order="new base"; fi
  for build in $order; do node "$here/16-corpus-compile-one-build.mjs" "$build" "$i" || exit 1; done
  i=$((i + 1))
done
