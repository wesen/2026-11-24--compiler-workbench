#!/bin/sh
# IRWB-140 script 04: the CPU suites the brief lists, one directory at a time, files passed explicitly (no *-gpu).
# Usage: sh 04-suites.sh <label>   (from the worktree root, after npm run build); writes 04-suite-<dir>-<label>.out.txt
D=ttmp/2026/12/01/IRWB-140--c1-framework-follow-ups-to-choose/scripts
for dir in typed framework workbench stdlib labs query tensor; do
  files=$(ls tests/$dir/*.test.mjs | grep -v -- '-gpu\.test\.mjs$')
  node --test $files > $D/04-suite-$dir-$1.out.txt 2>&1
  echo "$dir exit=$? $(grep -E '^ℹ (pass|fail) ' $D/04-suite-$dir-$1.out.txt | tr '\n' ' ')"
done
