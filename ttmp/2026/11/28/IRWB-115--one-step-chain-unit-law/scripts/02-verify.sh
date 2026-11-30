#!/usr/bin/env bash
# Run from the worktree root after npm run build. Give stdout/stderr logs a dedicated directory.
set -u
shopt -s nullglob

logs=${1:?provide a log directory}
mkdir -p "$logs"
result=0

check() {
  local name=$1 code=0
  shift
  "$@" >"$logs/$name.log" 2>&1 || code=$?
  printf '%s %s\n' "$name" "$code" | tee -a "$logs/status"
  if ((code)); then result=1; fi
}

case ${2:?specify suites or build-checks} in
  suites)
    check law node --test --test-reporter=tap --test-name-pattern='bare-step unit law|both origin channels' tests/framework/c2-chain.test.mjs
    for suite in framework typed workbench stdlib tensor; do
      tests=()
      for file in tests/"$suite"/*.test.mjs; do
        [[ $file == *-gpu.test.mjs ]] || tests+=("$file")
      done
      check "$suite" node --test --test-reporter=tap "${tests[@]}"
    done
    ;;
  build-checks)
    check tsc npm run check
    check site node tools/build-site.mjs
    check format npm run format:check
    check baselines node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check
    ;;
  *) exit 2 ;;
esac
exit "$result"
