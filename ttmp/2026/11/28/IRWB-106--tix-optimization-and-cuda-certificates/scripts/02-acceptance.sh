#!/usr/bin/env bash
set -eu
cd "$(git rev-parse --show-toplevel)"

run_suite() {
  local name=$1
  shift
  printf '\n## %s\n' "$name"
  local output status=0
  output=$(node --test "$@" 2>&1) || status=$?
  if (( status )); then
    printf '%s\n' "$output"
    return "$status"
  fi
  printf '%s\n' "$output" | sed -n '/^ℹ /p'
}

npm run build
npm run check
node_modules/.bin/prettier --check src/tensor/{chain,cuda-contract,index,passes}.ts tests/tensor/{chain,run-checked-gpu}.test.mjs

printf '\n## Source lines\n'
for area in framework typed tensor; do
  printf '%s ' "$area"
  find "src/$area" -name '*.ts' -type f -print0 | xargs -0 cat | wc -l
done

printf '\n## Baselines\n'
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check

run_suite Typed tests/typed/*.test.mjs
run_suite Framework tests/framework/*.test.mjs
run_suite Workbench tests/workbench/*.test.mjs
run_suite Stdlib tests/stdlib/*.test.mjs

tensor=()
for file in tests/tensor/*.test.mjs; do
  case "$file" in *-gpu.test.mjs) continue ;; esac
  tensor+=("$file")
done
run_suite Tix "${tensor[@]}"
