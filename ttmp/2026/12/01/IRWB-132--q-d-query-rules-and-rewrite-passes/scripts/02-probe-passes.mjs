#!/usr/bin/env node
// IRWB-132 probe 02: every corpus module through the four rewrite passes, one at a time, with the origin as anchor:
// each pass's status, the rules that fired, the evidence per query (method and strength), and the final plans.
//   node ttmp/2026/12/01/IRWB-132--*/scripts/02-probe-passes.mjs
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const imp = p => import(pathToFileURL(path.resolve(p)).href);
const F = await imp('dist/framework/index.js');
const { bindQuery } = await imp('dist/query/bind.js');
const { parseQuery } = await imp('dist/query/parser.js');
const { logicalAdapter } = await imp('dist/query/ir.js');
const { printLogicalQuery } = await imp('dist/query/print.js');
const { REWRITE_PASSES } = await imp('dist/query/passes.js');

for (const schema of ['shop', 'uni', 'graph']) {
  const r0 = F.createIRArtifact(logicalAdapter, schema, bindQuery(parseQuery(readFileSync(`corpus/query/${schema}/main.sql`, 'utf8'))));
  let at = r0;
  console.log(`# ${schema}`);
  for (const pass of REWRITE_PASSES) {
    const t = performance.now();
    const r = F.runSync(F.step(pass), at, { origin: r0 });
    const ms = (performance.now() - t).toFixed(0);
    const steps = r.certificate?.steps?.[0];
    const rules = r.result?.derivation?.steps?.map(s => `${s.consumes[0]}:${s.by.rule}`) ?? [];
    console.log(`  ${pass.id}: ${r.status} (${ms} ms)`);
    if (r.status === 'accepted') {
      const parts = r.certificate.evidence;
      const flat = [];
      (function walk(e) { if (e.method === 'normal-form' || e.method === 'sampled') flat.push(`${e.claim} ${e.verdict}/${e.strength}/${e.method}`); (e.parts ?? []).forEach(walk); })(parts);
      console.log(`    evidence ${parts.verdict}/${parts.strength}; ${flat.filter(x => !/normal-form/.test(x) || /holds/.test(x)).length} decisions`);
      for (const x of flat) if (!/holds\/proved\/normal-form/.test(x)) console.log(`      ${x}`);
      at = r.result.artifact;
    } else if (r.status !== 'unchanged') console.log(JSON.stringify(r.evidence ?? r, null, 1).slice(0, 2000));
    if (rules.length) console.log(`    fired: ${rules.join(', ')}`);
  }
}
