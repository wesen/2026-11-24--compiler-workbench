#!/bin/sh
# IRWB-073-B: probe 2 for every corpus program, three at a time. Usage: sh <this> [shapes=120]
cd "$(dirname "$0")/../../../../../.." || exit 1
for p in attention conv2d layernorm matmul mlp softmax; do
  node "$(dirname "$0")/02-mutant-kills.mjs" "$p" "${1:-120}" &
  # three at a time (the machine is shared)
  case $p in layernorm) wait ;; esac
done
wait
