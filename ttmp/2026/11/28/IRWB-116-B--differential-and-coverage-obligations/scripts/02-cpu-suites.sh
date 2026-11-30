#!/usr/bin/env bash
# A fresh Node process per file keeps registries and global vendor state isolated.
set -u
results="${1:-$(dirname "$0")/../various/cpu}"
mkdir -p "$results"
status=0
for suite in framework stdlib tensor workbench typed; do
  for file in tests/"$suite"/*.test.mjs; do
    [[ "$file" == *-gpu.test.mjs ]] && continue
    log="$results/$suite-${file##*/}.tap"
    if ! node --test --test-isolation=none --test-reporter=tap "$file" > "$log" 2>&1; then
      status=1
      echo "FAIL $file"
    fi
    echo "Finished $file"
  done
done
echo "exit $status"
exit "$status"
