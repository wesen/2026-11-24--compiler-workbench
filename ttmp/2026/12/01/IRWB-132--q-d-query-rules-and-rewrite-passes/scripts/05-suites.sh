#!/usr/bin/env bash
# IRWB-132: the suites of the brief's acceptance (every tests/<dir>/*.test.mjs but the *-gpu ones), one node --test per
# directory, with the summary lines and any failing test.
#   bash ttmp/2026/12/01/IRWB-132--*/scripts/05-suites.sh
for d in typed framework workbench stdlib labs query tensor; do
  files=$(ls tests/$d/*.test.mjs | grep -v -- '-gpu.test.mjs')
  echo "== $d ($(echo $files | wc -w) files)"
  node --test $files 2>&1 | grep -E "^ℹ (tests|pass|fail|skipped)|^✖"
done
