#!/usr/bin/env bash
# Run from the repository root after building. Deliberately enumerate CPU test files.
set -u -o pipefail
status=0
for suite in typed framework workbench stdlib labs query tensor; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    [[ "$file" == *-gpu.test.mjs ]] || files+=("$file")
  done
  echo "Suite $suite"
  node --test --test-reporter=spec "${files[@]}" | awk '/^✖|^ℹ (tests|pass|fail|cancelled|skipped|duration_ms|framework declarations|public barrel names)|^  Error|^  AssertionError|EPERM/{print} /^✖ failing tests:/{detail=1} detail{if ($0 !~ /^✖/) print}'
  code=$?
  (( code == 0 )) || status=$code
done
echo "Exit $status"
exit "$status"
