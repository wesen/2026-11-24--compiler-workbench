#!/usr/bin/env bash
# IRWB-137: every CPU suite the brief names, one node --test per suite with explicit files (no *-gpu files).
# Usage (worktree root, after npm run build): bash ttmp/2026/12/01/IRWB-137--*/scripts/04-cpu-suites.sh <logdir>
set -u
out=${1:?log dir}
mkdir -p "$out"
for suite in typed framework workbench stdlib labs query tensor; do
  files=$(ls tests/$suite/*.test.mjs | grep -v -- '-gpu\.test\.mjs$')
  node --test $files > "$out/$suite.log" 2>&1
  echo "$suite exit=$? $(grep -E '^ℹ (pass|fail|skipped) ' "$out/$suite.log" | tr '\n' ' ')"
done
