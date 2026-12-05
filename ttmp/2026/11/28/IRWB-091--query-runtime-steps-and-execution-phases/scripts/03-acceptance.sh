#!/usr/bin/env bash
# Run from the worktree root. Each test file gets a fresh Node process and reports its own test counts.
set -euo pipefail
npm run build
npm run check
# The receipt keeps site contents and oracle verdicts. Timings vary with host load.
node tools/build-site.mjs | sed -E 's#^dist/site built in [0-9]+ ms: .*, ([0-9]+ projects, [0-9]+ chapters, [0-9]+ source files).*#dist/site built: \1#'
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check | sed '/^timing: inline on attention /d'
for suite in framework typed workbench stdlib tensor labs; do
  pass=0 fail=0 skip=0 todo=0
  for file in tests/"$suite"/*.test.mjs; do
    case "$file" in *-gpu.test.mjs) continue ;; esac
    if ! result=$(node --test --test-isolation=none --test-reporter=tap "$file" 2>&1); then
      echo "$result"
      exit 1
    fi
    read -r p f s t < <(awk '/^# pass / {p=$3} /^# fail / {f=$3} /^# skipped / {s=$3} /^# todo / {t=$3} END {print p,f,s,t}' <<< "$result")
    if [[ -z "$p" || -z "$t" ]]; then echo "$result"; exit 1; fi
    pass=$((pass+p)) fail=$((fail+f)) skip=$((skip+s)) todo=$((todo+t))
    echo "$file  pass=$p fail=$f skip=$s todo=$t"
    if [[ "$file" == */c0-laws.test.mjs ]]; then
      awk '/exported names in src\/framework: [0-9]+/' <<< "$result"
    fi
  done
  echo "SUITE $suite  pass=$pass fail=$fail skip=$skip todo=$todo"
done
echo 'Acceptance complete'
