#!/usr/bin/env bash
# IRWB-084: the acceptance suites, one file at a time (no *-gpu.test.mjs), with a pass/fail count per directory.
cd "$(dirname "$0")/../../../../../.." || exit 1
for d in typed framework workbench stdlib tensor labs; do
  pass=0; fail=0; failed=()
  for f in tests/$d/*.test.mjs; do
    case $f in *-gpu.test.mjs) continue;; esac
    out=$(node --test "$f" 2>&1)
    p=$(grep -E '^ℹ pass ' <<<"$out" | awk '{print $3}'); x=$(grep -E '^ℹ fail ' <<<"$out" | awk '{print $3}')
    pass=$((pass + ${p:-0})); fail=$((fail + ${x:-0}))
    if [ "${x:-1}" != 0 ]; then failed+=("$f"); fi
  done
  echo "$d: pass $pass fail $fail ${failed[*]}"
done
