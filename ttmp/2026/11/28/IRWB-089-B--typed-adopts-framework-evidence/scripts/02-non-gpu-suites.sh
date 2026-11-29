#!/usr/bin/env bash
set -u
shopt -s nullglob
status=0
for suite in typed framework workbench stdlib tensor; do
  files=()
  for file in "tests/$suite/"*.test.mjs; do
    if [[ $file != *-gpu.test.mjs ]]; then
      files+=("$file")
    fi
  done
  if (( ${#files[@]} == 0 )); then
    printf '%s: no test files\n' "$suite" >&2
    status=1
    continue
  fi
  printf '%s (%s files)\n' "$suite" "${#files[@]}"
  node --test --test-concurrency=1 --test-reporter=tap "${files[@]}" |
    awk '/^not ok / { print; context=1; next } context && /^ok / { context=0 } context || /^# (tests|pass|fail|cancelled|skipped|todo) / { print }'
  if (( PIPESTATUS[0] != 0 )); then status=1; fi
done
exit "$status"
