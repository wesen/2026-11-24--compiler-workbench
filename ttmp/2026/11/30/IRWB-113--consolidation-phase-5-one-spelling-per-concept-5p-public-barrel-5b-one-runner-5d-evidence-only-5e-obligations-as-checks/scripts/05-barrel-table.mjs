// IRWB-113 probe 05: the guide's per-name barrel table (section 3.2), from probe 04's various/07-barrel-names.json.
// Prints markdown: one row per framework name a domain area imports, grouped by defining module, with the
// specifiers it is imported through today, the importing files per area, and what phase 5 proposes for it.
// Run from the repository root: node <ticket>/scripts/05-barrel-table.mjs > <ticket>/various/08-barrel-table.md
import fs from 'node:fs';
const ticket =
  'ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks';
const rows = JSON.parse(fs.readFileSync(`${ticket}/various/07-barrel-names.json`, 'utf8'));
// the guide's proposals (sections 6-8); every other name stays in the barrel unchanged
const fate = {
  'passes/bridge#passAlgorithm': '5B-3: moves to strategy/leaves.ts and runs on the chain (name kept)',
  'passes/transformation#applyTransformation': '5B: alias of a one-step chain (D 5B-2)',
  'passes/transformation#applyTransformationSync': '5B: alias of a one-step chain (D 5B-2)',
  'passes/transformation#applyOutcome': '5B: alias of a one-step chain (D 5B-2)',
  'passes/define-pass#PassResult': 'missed concept M3: one result type (TransformationResult)',
  'passes/transformation#Pass': 'missed concept M3: alias of Transformation, removed',
  'passes/transformation#Relation': 'missed concept M1: the record Relation of relation.ts',
  'contracts/types#CheckResult': '5D: input shape only, or removed (D 5D-1)',
  'contracts/differential#assuranceOf': '5D: removed (the workbench reads strength)',
  'check/evidence#toCheckResult': '5D: removed',
  'contracts/definitions#Check': '5D: renamed or removed (collides with check/evidence Check)',
  'check/application#contractCheck': '5E: leaves the domains (labs and tests only)',
  'contracts/definitions#defineTransformation': '5E: leaves Typed and Tix (labs keeps it)',
  'contracts/types#TransformationDefinition': '5E: leaves Typed (labs keeps it)',
  'contracts/analysis-manager#ContractError': '5E: leaves Tix (byCause deleted); labs keeps it',
  'strategy/editing#diff': 'collision with ir/diff: renamed in the barrel',
};
const areas = ['src/typed', 'src/tensor', 'src/workbench', 'src/labs', 'src/conformance', 'tools', 'site-src'];
const short = { 'src/typed': 'typed', 'src/tensor': 'tensor', 'src/workbench': 'workbench', 'src/labs': 'labs', 'src/conformance': 'conformance', tools: 'tools', 'site-src': 'site' };
const out = ['| Module | Name | V/T | Imported through today | Importing files | Tests | Phase 5 |', '|---|---|---|---|---|---:|---|'];
let last = '';
for (const r of [...rows].sort((a, b) => (a.module + '#' + a.name).localeCompare(b.module + '#' + b.name))) {
  const users = areas.filter(a => r.areas[a]).map(a => `${short[a]} ${r.areas[a]}`).join(', ');
  out.push(
    `| ${r.module === last ? '' : '`' + r.module + '`'} | \`${r.name}\` | ${r.value ? 'V' : 'T'} | ${r.through.map(s => '`' + s + '`').join(', ')} | ${users} | ${r.areas.tests ?? ''} | ${fate[`${r.module}#${r.name}`] ?? ''} |`,
  );
  last = r.module;
}
console.log(out.join('\n'));
