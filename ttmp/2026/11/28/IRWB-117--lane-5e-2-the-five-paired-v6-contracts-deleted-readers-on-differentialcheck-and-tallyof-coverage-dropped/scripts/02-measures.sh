#!/usr/bin/env bash
# IRWB-117: the lane's numbers: c0-laws' framework declarations and public barrel size (its diagnostics), and
# lines of src/framework + src/typed + src/tensor (*.ts, `find ... | xargs cat | wc -l`). Needs `npm run build`.
cd "$(dirname "$0")/../../../../../.." || exit 1
node --test tests/framework/c0-laws.test.mjs 2>&1 | grep -E 'framework declarations|public barrel names'
for d in src/framework src/typed src/tensor; do printf '%s %s\n' "$d" "$(find $d -name '*.ts' | xargs cat | wc -l)"; done
echo "total $(find src/framework src/typed src/tensor -name '*.ts' | xargs cat | wc -l)"
