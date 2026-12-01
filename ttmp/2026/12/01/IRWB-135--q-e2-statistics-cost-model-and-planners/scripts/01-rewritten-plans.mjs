#!/usr/bin/env node
// IRWB-135 probe 01: every corpus query after Q-D's four rewrite passes, printed as an algebra tree, so that the
// SPJ blocks the join-order planner sees are visible (joins, conjunct placement, arithmetic, ordered blocks).
//   node ttmp/2026/12/01/IRWB-135--*/scripts/01-rewritten-plans.mjs > .../scripts/01-rewritten-plans.out.txt
import { readFileSync } from 'node:fs';
import { createIRArtifact, runSync, step } from '../../../../../../dist/framework/index.js';
import { bindQuery } from '../../../../../../dist/query/bind.js';
import { logicalAdapter } from '../../../../../../dist/query/ir.js';
import { parseQuery } from '../../../../../../dist/query/parser.js';
import { REWRITE_PASSES } from '../../../../../../dist/query/passes.js';
import { printLogicalQuery } from '../../../../../../dist/query/print.js';

for (const schema of ['shop', 'uni', 'graph']) {
  const r0 = createIRArtifact(
    logicalAdapter,
    schema,
    bindQuery(parseQuery(readFileSync(`corpus/query/${schema}/main.sql`, 'utf8'))),
  );
  let a = r0;
  for (const pass of REWRITE_PASSES) a = runSync(step(pass), a, { origin: r0 }).result.artifact;
  console.log(`# ${schema}`);
  for (const q of a.value.queries) console.log(printLogicalQuery(q), '\n');
}
