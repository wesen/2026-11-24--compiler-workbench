#!/usr/bin/env bash
# IRWB-078-A script 06: the acceptance suites, one file at a time (no *-gpu.test.mjs), with a pass/fail line each.
#   bash scripts/06-run-suites.sh > results/06-suites.txt   (from the worktree root)
for f in tests/typed/*.test.mjs tests/framework/*.test.mjs tests/workbench/*.test.mjs tests/stdlib/*.test.mjs tests/tensor/*.test.mjs; do
  case "$f" in *-gpu.test.mjs) continue ;; esac
  out=$(node --test "$f" 2>&1)
  pass=$(echo "$out" | grep -E '^ℹ pass ' | awk '{print $3}')
  fail=$(echo "$out" | grep -E '^ℹ fail ' | awk '{print $3}')
  echo "$f pass=$pass fail=$fail"
  if [ "$fail" != "0" ]; then echo "$out" | grep -E '^✖|Error' | head -20; fi
done
