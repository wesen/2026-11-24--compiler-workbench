#!/usr/bin/env bash
# Run each CPU suite file in its own process. Keep exact counts and failures in out/.
set -u
mkdir -p out/suites
status=0
for dir in typed framework workbench stdlib tensor; do
  for file in tests/"$dir"/*.test.mjs; do
    [[ "$file" == *-gpu.test.mjs ]] && continue
    log="out/suites/${dir}-${file##*/}.tap"
    node --test --test-reporter=tap "$file" > "$log" 2>&1 || status=1
  done
done
exit "$status"
