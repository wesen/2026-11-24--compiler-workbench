#!/usr/bin/env bash
# From the worktree root, after npm run build. Limit parallel tests on the shared host.
set -uo pipefail
status=0
for suite in typed framework workbench stdlib tensor; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    [[ $file == *-gpu.test.mjs ]] || files+=("$file")
  done
  echo "$suite"
  node --test --test-concurrency=2 --test-reporter=spec "${files[@]}" 2>&1 |
    awk '/^✖ failing tests/ {details=1} details {print; next} /^ℹ (tests|pass|fail|cancelled|skipped|todo|duration_ms) / || /^✖/ || /^ℹ exported names/ {print}'
  if [[ ${PIPESTATUS[0]} != 0 ]]; then status=1; fi
done
exit "$status"
