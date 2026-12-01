#!/usr/bin/env bash
# Run in this worktree, with one log per suite. Preserve suite failures and still check the other lanes.
set -euo pipefail
result=0
out=$(dirname "$0")/../various
mkdir -p "$out"
npm run check
npm run build
node tools/build-site.mjs
wc -c dist/site/app.js
for suite in workbench framework typed stdlib labs query tensor; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    [[ "$file" == *-gpu.test.mjs ]] || files+=("$file")
  done
  echo "Running $suite"
  if node --test "${files[@]}" > "$out/$suite.log" 2>&1; then echo "$suite passed"; else echo "$suite failed"; result=1; fi
  tail -9 "$out/$suite.log"
done
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check | tee "$out/baselines.log"
exit "$result"
