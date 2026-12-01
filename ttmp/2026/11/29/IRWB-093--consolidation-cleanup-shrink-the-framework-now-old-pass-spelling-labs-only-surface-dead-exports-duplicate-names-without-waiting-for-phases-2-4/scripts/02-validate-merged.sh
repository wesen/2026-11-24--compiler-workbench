#!/usr/bin/env bash
# IRWB-093: validate the merged branch (build, tsc, every suite, baselines, site, surface; GPU with --gpu).
# Run from the repository root:  bash <ticket>/scripts/02-validate-merged.sh [--gpu]
set -u
O=ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library
rm -rf dist && npm run -s build && npm run -s check && echo "build+tsc ok" || { echo "build or tsc FAILED"; exit 1; }
rc=0
for d in typed framework workbench tensor stdlib labs query; do
  files=$(ls tests/$d/*.test.mjs | grep -v -- '-gpu.test.mjs')
  out=$(node --test $files 2>&1)
  p=$(grep -E '^ℹ pass' <<<"$out" | awk '{print $3}'); f=$(grep -E '^ℹ fail' <<<"$out" | awk '{print $3}'); t=$(grep -E '^ℹ todo' <<<"$out" | awk '{print $3}')
  echo "$d: pass=$p fail=$f todo=$t"
  [ "$f" = 0 ] || { rc=1; grep -E '^not ok|✖' <<<"$out" | head -10; }
done
node $O/scripts/02-baselines.mjs check || rc=1
node tools/build-site.mjs >/dev/null 2>&1 && echo "site ok" || { echo "site FAILED"; rc=1; }
node --test tests/framework/c0-laws.test.mjs 2>&1 | grep -oE '(framework declarations|public barrel names|exported names in src/framework): [0-9]+'
if [ "${1:-}" = --gpu ]; then
  for f in tests/tensor/*-gpu.test.mjs; do
    out=$(node --test "$f" 2>&1); echo "gpu $(basename "$f" .test.mjs): pass=$(grep -E '^ℹ pass' <<<"$out" | awk '{print $3}') fail=$(grep -E '^ℹ fail' <<<"$out" | awk '{print $3}')"
  done
fi
exit $rc
