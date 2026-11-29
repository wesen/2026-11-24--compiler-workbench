#!/usr/bin/env bash
# From the worktree root, pass one of the lane's five suite names.
set -eu
case "$1" in
  typed|framework|workbench|stdlib|tensor) ;;
  *) exit 2 ;;
esac
failed=0
for file in tests/"$1"/*.test.mjs; do
  case "$file" in *-gpu.test.mjs) continue ;; esac
  echo "$file"
  if output=$(node --test --test-isolation=none --test-reporter=tap "$file" 2>&1); then
    printf '%s\n' "$output" | awk '/^# (tests|pass|fail|skipped|todo|cancelled|exported names in src\/framework:) /'
  else
    printf '%s\n' "$output"
    failed=1
  fi
done
exit "$failed"
