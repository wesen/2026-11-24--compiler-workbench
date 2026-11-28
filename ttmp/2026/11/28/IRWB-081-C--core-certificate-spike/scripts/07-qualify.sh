#!/usr/bin/env bash
set -eu
ticket=ttmp/2026/11/28/IRWB-081-C--core-certificate-spike
npm run build
node "$ticket/scripts/01-r0-cost.mjs" > "$ticket/reference/cost-final.jsonl"
node "$ticket/scripts/06-corpus-certificates.mjs" > "$ticket/reference/corpus.log"
bash "$ticket/scripts/03-acceptance.sh"
echo 'Qualification complete'
