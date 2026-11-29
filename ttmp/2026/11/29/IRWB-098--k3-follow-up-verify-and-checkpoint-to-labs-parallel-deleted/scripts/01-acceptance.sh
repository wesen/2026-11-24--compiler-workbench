#!/usr/bin/env bash
# IRWB-098 acceptance. Run from the repository root after `npm ci`.
# Usage: bash <ticket>/scripts/01-acceptance.sh [receipt-dir]
# Every command runs even when an earlier one fails; summary.txt lists each exit status
# and each suite's TAP totals.
set -u
ticket=ttmp/2026/11/29/IRWB-098--k3-follow-up-verify-and-checkpoint-to-labs-parallel-deleted
log=${1:-"$ticket/various/acceptance"}
mkdir -p "$log"
summary="$log/summary.txt"
: > "$summary"
step() { # name, command...
  local name=$1
  shift
  "$@" > "$log/$name.log" 2>&1
  echo "$name exit=$?" >> "$summary"
}
step check npm run check
step build npm run build
step site node tools/build-site.mjs
step baselines node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
echo "baselines last line: $(tail -n 1 "$log/baselines.log")" >> "$summary"
for suite in typed framework workbench tensor stdlib labs; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    case "$file" in *-gpu.test.mjs) continue ;; esac
    files+=("$file")
  done
  node --test --test-reporter=tap "${files[@]}" > "$log/$suite.tap" 2>&1
  status=$?
  counts=$(grep -E '^# (tests|pass|fail|skipped|todo) ' "$log/$suite.tap" | awk '{printf "%s=%s ", $2, $3}')
  echo "$suite exit=$status $counts" >> "$summary"
done
grep -h 'exported names in src/framework' "$log/framework.tap" | sed 's/^[# ]*//' >> "$summary"
cat "$summary"
