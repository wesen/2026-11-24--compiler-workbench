#!/usr/bin/env bash
# Run from the repository root. Each suite uses Node's normal process isolation.
set -eu
ticket=ttmp/2026/11/28/IRWB-096--strategy-interpreter-handlers
log=${1:-"$ticket/various"}
mkdir -p "$log"
npm run check > "$log/check.log" 2>&1
npm run build > "$log/build.log" 2>&1
node tools/build-site.mjs > "$log/site.log" 2>&1
node ttmp/2026/11/27/IRWB-039*/scripts/02-baselines.mjs check > "$log/baselines.log" 2>&1
for suite in framework typed workbench stdlib tensor labs; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    case "$file" in *-gpu.test.mjs) continue ;; esac
    files+=("$file")
  done
  node --test --test-concurrency=1 --test-reporter=tap "${files[@]}" > "$log/$suite.tap" 2>&1
done
echo 'All acceptance commands exited successfully.' > "$log/acceptance.log"
