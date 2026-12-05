#!/usr/bin/env node
// IRWB-123 probe 02: can a domain declare a relation other than `exact` / `within`, and how do the framework's
// relations compose for a query language's observations (a bag of rows, a list of rows)? Uses the existing dist/
// build (no rebuild). `composeRelation` and `within` are not in the barrel (probe 01), so they are imported from
// dist/framework/relation.js directly: a probe may, a domain may not.
//   node ttmp/2026/12/01/IRWB-123--*/scripts/02-relations.mjs > .../scripts/02-relations.out.txt
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const imp = p => import(pathToFileURL(path.resolve(p)).href);
const F = await imp('dist/framework/index.js');
const R = await imp('dist/framework/relation.js');

const show = (label, f) => {
  try {
    const v = f();
    console.log(`${label}\n    -> ${v === undefined ? 'undefined' : JSON.stringify(v)}`);
    return v;
  } catch (e) {
    console.log(`${label}\n    -> throws ${e.constructor.name}: ${e.message}`);
  }
};

// a one-entity IR: a value { rows: [...] }, enough to build transformations and run a chain
const ToyIR = F.defineIR({
  id: 'probe.toy',
  version: '1',
  description: 'one value',
  validate: v => {
    if (!Array.isArray(v?.rows)) throw Error('rows');
  },
  entities: () => ['q'],
});
const adapter = F.defineAdapter({
  id: 'probe.toy.adapter',
  version: '1',
  description: 'one entity',
  kind: ToyIR.id,
  schemaVersion: ToyIR.version,
  relationKinds: {},
  entities: function* () {
    yield { id: 'q', kind: 'query', attributes: {} };
  },
  relations: function* () {},
  resolve: (_v, id) => (id === 'q' ? { id: 'q', kind: 'query', attributes: {} } : undefined),
  describe: (_v, id) => ({ label: id }),
});
const reverse = relation =>
  F.transformation({
    id: 'probe.reverse',
    version: '1',
    description: 'reverse the rows (bag-equal, not list-equal)',
    ir: ToyIR,
    adapter,
    writes: { entities: ['query'], relations: [] },
    relation,
    prepare: ({ before }) => ({ native: { rows: [...before.value.rows].reverse() }, correspondence: [{ from: ['q'], to: ['q'], relation: 'same' }] }),
  });

console.log('# Probe 02: relations for a query language\n');
console.log('## 1. what transformation() accepts as a relation');
show("relation: { kind: 'bag', observe: 'query.rows' }", () => reverse({ kind: 'bag', observe: 'query.rows' }).claimed);
show("relation: { kind: 'equivalence', observe: 'query.rows', equivalence: 'bag' }", () =>
  reverse({ kind: 'equivalence', observe: 'query.rows', equivalence: 'bag' }).claimed);
const bagExact = show("relation: exact('query.bag')  (bag equality as equality of a bag observation)", () => reverse(F.exact('query.bag')).claimed);
show("relation: 'exact' (the string spelling): the observation defaults to the IR id", () => reverse('exact').claimed);

console.log('\n## 2. composeRelation on the observations a query chain has');
show("exact('query.list') ; exact('query.bag')   (an ORDER BY query, then a bag-only rewrite)", () =>
  R.composeRelation(R.exact('query.list'), R.exact('query.bag')));
show("exact('query.bag') ; exact('query.list')", () => R.composeRelation(R.exact('query.bag'), R.exact('query.list')));
show("exact('query.bag') ; within('query.bag', 'sum-reorder')", () =>
  R.composeRelation(R.exact('query.bag'), R.within('query.bag', 'sum-reorder')));
show("within('query.bag', 'sum-reorder') ; exact('query.bag')", () =>
  R.composeRelation(R.within('query.bag', 'sum-reorder'), R.exact('query.bag')));
show("exact('query.bag') ; { kind: 'bag', observe: 'query.bag' }  (an unknown kind after exact)", () =>
  R.composeRelation(R.exact('query.bag'), { kind: 'bag', observe: 'query.bag', anchor: 'input' }));
show("{ kind: 'bag', observe: 'query.bag' } ; exact('query.bag')  (an unknown kind, then exact)", () =>
  R.composeRelation({ kind: 'bag', observe: 'query.bag', anchor: 'input' }, R.exact('query.bag')));
show("exact('query.logical') ; exact('query.physical')  (default observations of a rewrite and a lowering)", () =>
  R.composeRelation(R.exact('query.logical'), R.exact('query.physical')));

console.log('\n## 3. step() and the chain with a relation transformation() would refuse');
const t = reverse(F.exact('query.bag'));
const origin = F.createIRArtifact(adapter, 'q', { rows: [1, 2, 3] });
show("step(t, { relation: { kind: 'bag', ... } }).relation", () => F.step(t, { relation: { kind: 'bag', observe: 'query.bag', anchor: 'input' } }).relation);
const o = F.runSync(
  F.seq(F.step(t, { relation: { kind: 'bag', observe: 'query.bag', anchor: 'input' } }), F.step(t)),
  origin,
);
console.log(`runSync(seq(step(t, bag), step(t))): status ${o.status}; certificate.relation ${JSON.stringify(o.certificate.relation)}`);
console.log(`  evidence ${o.certificate.evidence.verdict}/${o.certificate.evidence.strength} (${o.certificate.evidence.method}); parts ${o.certificate.evidence.parts.map(p => `${p.claim}:${p.verdict}/${p.strength}/${p.method}`).join(', ')}`);
const o2 = F.runSync(F.seq(F.step(t, { relation: R.exact('query.list') }), F.step(t)), origin);
console.log(`runSync(seq(step(t, exact list), step(t, exact bag))): certificate.relation ${JSON.stringify(o2.certificate.relation)}`);
console.log(`  (undefined: the chain cannot state that list equality implies bag equality)`);
