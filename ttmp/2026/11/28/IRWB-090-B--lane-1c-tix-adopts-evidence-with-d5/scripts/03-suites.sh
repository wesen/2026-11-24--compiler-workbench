#!/usr/bin/env bash
# IRWB-090-B: one test file at a time (Node 24: a bare directory is not a test), the suites the brief names, with
# the GPU files skipped (this round has no GPU; the coordinator runs them at merge). Prints one line per suite.
#   bash ttmp/2026/11/28/IRWB-090-B--*/scripts/03-suites.sh   (from the repository root, after `npm run build`)
set -u
cd "$(dirname "$0")/../../../../../.."
for dir in typed framework workbench stdlib tensor; do
  pass=0 fail=0 skipped=0 files=0 failed=""
  for f in tests/$dir/*.test.mjs; do
    case $f in *-gpu.test.mjs) continue;; esac
    [ -e "$f" ] || continue
    files=$((files + 1))
    out=$(node --test "$f" 2>&1)
    p=$(printf '%s\n' "$out" | sed -n 's/^ℹ pass \([0-9]*\)$/\1/p' | tail -1)
    q=$(printf '%s\n' "$out" | sed -n 's/^ℹ fail \([0-9]*\)$/\1/p' | tail -1)
    s=$(printf '%s\n' "$out" | sed -n 's/^ℹ skipped \([0-9]*\)$/\1/p' | tail -1)
    pass=$((pass + ${p:-0})) fail=$((fail + ${q:-0})) skipped=$((skipped + ${s:-0}))
    case "${q:-0}" in 0) ;; *) failed="$failed $f";; esac
  done
  echo "tests/$dir: $files files, pass $pass, fail $fail, skipped $skipped${failed:+  FAILED:$failed}"
done
