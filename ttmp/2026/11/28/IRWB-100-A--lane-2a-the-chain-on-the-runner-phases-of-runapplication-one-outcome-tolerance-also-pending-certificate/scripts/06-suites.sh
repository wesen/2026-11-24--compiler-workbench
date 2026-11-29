#!/usr/bin/env bash
# IRWB-100-A: the acceptance suites, one file at a time (Node 24 takes files, not a directory), without the GPU
# files; prints each file's pass/fail counts and a total. Run from the repository root after `npm run build`.
tp=0; tf=0; failed=()
for d in typed framework workbench stdlib tensor; do
  for f in tests/$d/*.test.mjs; do
    case $f in *-gpu.test.mjs) continue;; esac
    out=$(node --test "$f" 2>&1)
    p=$(grep -E '^ℹ pass' <<<"$out" | awk '{print $3}'); fl=$(grep -E '^ℹ fail' <<<"$out" | awk '{print $3}')
    tp=$((tp + ${p:-0})); tf=$((tf + ${fl:-0}))
    [ "${fl:-1}" != 0 ] && failed+=("$f")
    echo "$f pass=${p:-?} fail=${fl:-?}"
  done
done
echo "TOTAL pass=$tp fail=$tf"
echo "FAILED: ${failed[*]}"
