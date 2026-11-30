#!/usr/bin/env bash
# Run each requested suite in its own process and retain per-suite counts.
set -u
ticket=$(cd "$(dirname "$0")/.." && pwd)
failed=0
: > "$ticket/reference/suite-exits.log"
for suite in framework workbench tensor stdlib typed; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    case "$file" in *-gpu.test.mjs) continue;; esac
    files+=("$file")
  done
  node --test --test-concurrency=2 "${files[@]}" > "$ticket/reference/$suite.log" 2>&1
  code=$?
  if ((code)); then failed=1; fi
  echo "$suite $code" >> "$ticket/reference/suite-exits.log"
done
exit "$failed"
