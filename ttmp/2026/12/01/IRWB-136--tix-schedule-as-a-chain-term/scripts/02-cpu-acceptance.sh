#!/usr/bin/env bash
# Run from the worktree root with a current dist/ build.
set -o pipefail
shopt -s nullglob

result=0
for suite in typed framework workbench stdlib labs query tensor; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    [[ $file == *-gpu.test.mjs ]] || files+=("$file")
  done
  if (("${#files[@]}" == 0)); then
    printf 'Missing CPU test files for %s\n' "$suite" >&2
    result=1
    continue
  fi
  printf '\n%s\n' "$suite"
  node --test "${files[@]}" | awk '
    { output = output $0 ORS }
    /^ℹ (pass|fail|skipped|cancelled|framework declarations:|public barrel names:)/ { print }
    /^ℹ fail [1-9]|^ℹ cancelled [1-9]/ { failed = 1 }
    END { if (failed) printf "%s", output > "/dev/stderr" }
  ' || result=1
done
exit "$result"
