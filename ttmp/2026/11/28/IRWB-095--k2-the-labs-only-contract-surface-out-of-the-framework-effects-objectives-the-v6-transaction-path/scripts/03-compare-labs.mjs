// IRWB-095: what each IR lab run records about its contract executions, for comparing the base build with this
// lane's. Usage: node 03-compare-labs.mjs <dist-dir>   (prints one JSON summary; diff two of them)
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const dist = path.resolve(process.argv[2] ?? 'dist');
const labs = await import(pathToFileURL(`${dist}/labs/index.js`).href);
const out = {};
for (const { id } of labs.IR_LAB_DOMAINS) {
  for (const [label, options] of [['default', undefined], ['warm', { warm: true }]]) {
    const r = await labs.runIRLab(id, options);
    const executions = r.contracts.executions;
    out[`${id}/${label}`] = {
      after: r.after?.revision ?? r.summary,
      executions: executions.length,
      // ids in the order they were recorded, and as a set (the pass-level execution moves after its edits')
      order: executions.map(e => `${e.id.replace(/^.*?\//, '')}:${e.status}${e.cached ? ':cached' : ''}`),
      set: executions.map(e => `${e.id.replace(/^.*?\//, '')}:${e.status}:${e.checks.length}:${e.facts.length}`).sort(),
      facts: r.contracts.facts.length,
      analyses: r.contracts.analyses.length,
      definitions: r.contracts.definitions.map(d => `${d.category}:${d.id}`),
      events: r.contracts.events.length,
    };
  }
}
console.log(JSON.stringify(out, null, 1));
