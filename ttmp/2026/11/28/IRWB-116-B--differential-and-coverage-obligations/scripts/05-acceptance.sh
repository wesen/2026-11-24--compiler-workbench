#!/usr/bin/env bash
# Run from the repository root. Preserve failure output in this ticket.
set -eu -o pipefail
ticket="$(dirname "$0")/.."
npm run build
npm run check
node tools/build-site.mjs
node "$ticket/scripts/03-shared-batch.mjs"
./node_modules/.bin/tsc --strict --noEmit --skipLibCheck --module nodenext "$ticket/scripts/04-check-types.ts"
node ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check
bash "$ticket/scripts/02-cpu-suites.sh" "$ticket/various/final-cpu"
echo 'Acceptance complete'
