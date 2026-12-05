#!/usr/bin/env bash
# Run from the root after npm run build. Keep per-suite TAP and inspect exact counts.
set -u
output=$(dirname "$0")/../various
status=0
for suite in typed framework workbench stdlib labs query tensor; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    [[ "$file" == *-gpu.test.mjs ]] || files+=("$file")
  done
  if node --test --test-concurrency=2 "${files[@]}" > "$output/$suite.log" 2>&1; then
    # Successful suites need only their counts and the framework census. Leave any failure in full.
    sed -i -n -E '/^ℹ (tests |pass |fail |cancelled |skipped |todo |framework declarations:|public barrel names:)/p' "$output/$suite.log"
  else
    status=1
  fi
  echo "$suite"
  tail -8 "$output/$suite.log"
done
exit "$status"
