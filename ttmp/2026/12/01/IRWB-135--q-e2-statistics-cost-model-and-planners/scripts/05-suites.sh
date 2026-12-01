#!/usr/bin/env bash
# IRWB-135: the suites of the brief's acceptance (every tests/<dir>/*.test.mjs but the *-gpu ones), one node --test per
# directory, with the summary lines and any failing test. Run after `npm run build`.
#   bash ttmp/2026/12/01/IRWB-135--*/scripts/05-suites.sh > .../scripts/05-suites.out.txt
for d in typed framework workbench stdlib labs query tensor; do
  files=$(ls tests/$d/*.test.mjs | grep -v -- '-gpu.test.mjs')
  echo "== $d ($(echo $files | wc -w) files)"
  node --test $files 2>&1 | grep -E "^ℹ (tests|pass|fail|skipped)|^✖"
done
echo "exit 0"
