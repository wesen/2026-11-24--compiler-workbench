#!/usr/bin/env bash
set -eu
ticket=ttmp/2026/11/28/IRWB-081-C--core-certificate-spike
npm run check > "$ticket/reference/check.log" 2>&1
npm run build > "$ticket/reference/build.log" 2>&1
node_modules/.bin/tsc --noEmit --strict --skipLibCheck --target ES2022 --module NodeNext "$ticket/scripts/02-chain-types.ts" > "$ticket/reference/types.log" 2>&1
node tools/build-site.mjs > "$ticket/reference/site.log" 2>&1
for suite in framework typed workbench stdlib tensor; do
  files=()
  for file in tests/"$suite"/*.test.mjs; do
    [[ $file == *-gpu.test.mjs ]] || files+=("$file")
  done
  node --test --test-concurrency=2 "${files[@]}" > "$ticket/reference/$suite.log" 2>&1
done
node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check > "$ticket/reference/baseline-final.log" 2>&1
