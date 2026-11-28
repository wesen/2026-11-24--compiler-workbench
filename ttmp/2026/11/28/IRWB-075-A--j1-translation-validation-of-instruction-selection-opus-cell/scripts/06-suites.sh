#!/usr/bin/env bash
# IRWB-075-A: run the acceptance suites one file at a time (no *-gpu.test.mjs), printing each file's pass/fail counts
# and the totals per directory.   bash <ticket>/scripts/06-suites.sh   (from the worktree root, after npm run build)
for dir in typed framework workbench stdlib tensor; do
  p=0; f=0
  for t in tests/$dir/*.test.mjs; do
    case "$t" in *-gpu.test.mjs) continue;; esac
    out=$(node --test "$t" 2>&1)
    tp=$(echo "$out" | grep -E '^ℹ pass ' | awk '{print $3}'); tf=$(echo "$out" | grep -E '^ℹ fail ' | awk '{print $3}')
    p=$((p + ${tp:-0})); f=$((f + ${tf:-0}))
    [ "${tf:-0}" != 0 ] || [ -z "$tp" ] && echo "  FAIL $t (pass ${tp:-?}, fail ${tf:-?})"
  done
  echo "tests/$dir: pass $p, fail $f"
done
