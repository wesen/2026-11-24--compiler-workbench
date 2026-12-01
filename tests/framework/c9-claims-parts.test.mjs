// IRWB-142 (round 7 wave 6, lane Q-G): two framework additions.
//   claims    a transformation whose relation depends on its application declares `claims({ before, params })`
//             beside its (weakest) `relation`; the chain resolves a step's relation on its actual input and
//             parameters (fixed, decided by `bind`, or the run's), the obligations see that claim, the spelling
//             follows it, and a claim that does not refine the declared relation is a fault;
//   eachPart  a term run on each independent part of an artifact: one step whose relation is the product of the
//             parts', whose evidence is their conjunction (counts in unit `part`), whose correspondence is their
//             union, with the parts' certificates and labelled choices; refusals, unchanged parts, the origin's
//             parts, and the fused and store restrictions.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyTransformationSync,
  attemptStep,
  bind,
  choose,
  createIRArtifact,
  defineAdapter,
  defineIR,
  eachPart,
  exact,
  exactCost,
  IRStore,
  run,
  runSync,
  seq,
  step,
  transformation,
  within,
} from '../../dist/framework/index.js';
import { productRelation, refines } from '../../dist/framework/relation.js';

// A toy IR: named integer cells. A cell's observation is its value; the whole's is the tuple of its cells'.
function cellsIR(id) {
  const validate = v => {
    if (!v || typeof v.cells !== 'object') throw new Error(`${id}: cells`);
  };
  const ir = defineIR({
    id,
    version: '1',
    description: id,
    validate,
    entities: v => Object.keys(v.cells).map(k => `cell/${k}`),
  });
  const adapter = defineAdapter({
    id: `${id}.adapter`,
    version: '1',
    description: id,
    kind: id,
    schemaVersion: '1',
    validate,
    relationKinds: {},
    *entities(v) {
      for (const [k, n] of Object.entries(v.cells))
        yield { id: `cell/${k}`, kind: 'cell', attributes: { n } };
    },
    *relations() {},
    resolve: (v, k) =>
      k.slice(5) in v.cells ? { id: k, kind: 'cell', attributes: { n: v.cells[k.slice(5)] } } : undefined,
    describe: (_, k) => ({ label: k }),
  });
  return { ir, adapter };
}
const Cells = cellsIR('c9.cells');
const Wide = cellsIR('c9.wide');
const cells = (id, value) => createIRArtifact(Cells.adapter, id, { cells: value });
const input = cells('m', { a: 1, b: 2, c: 3 });

const seen = [];
const record = {
  id: 'c9.record',
  check: ({ relation, claimed }) => {
    seen.push(claimed);
    return { ok: true };
  },
};
// `add` claims exact when it adds 0, else within the bound 'add-bound': its declared relation is the weaker one.
const addSpec = {
  id: 'c9.add',
  version: '1',
  description: 'add params to every cell',
  ir: Cells.ir,
  adapter: Cells.adapter,
  writes: { entities: ['cell'], relations: [] },
  relation: within('c9.obs', 'add-bound'),
  claims: ({ before, params }) => {
    assert.ok(before.value.cells);
    return params === 0 ? exact('c9.obs', 'origin') : within('c9.obs', 'add-bound');
  },
  prepare: ({ before, params }) => ({
    native: {
      cells: Object.fromEntries(Object.entries(before.value.cells).map(([k, n]) => [k, n + params + 1])),
    },
    correspondence: [],
  }),
  obligations: { ensures: [record] },
};
const add = transformation(addSpec);

test('claims: the relation of a step is resolved on its application (fixed, decided and run params)', () => {
  seen.length = 0;
  const fixed0 = runSync(step(add, { params: 0 }), input);
  const fixed5 = runSync(step(add, { params: 5 }), input);
  assert.deepEqual(fixed0.certificate.relation, exact('c9.obs', 'origin'));
  assert.deepEqual(fixed5.certificate.relation, within('c9.obs', 'add-bound'));
  assert.deepEqual([fixed0.result.relation, fixed5.result.relation], ['exact', 'tolerance']);
  // the obligations were checked against the resolved claim
  assert.deepEqual(seen, [exact('c9.obs', 'origin'), within('c9.obs', 'add-bound')]);

  const zero = { id: 'c9.zero', version: '1', decide: () => 0 };
  const decided = runSync(bind(zero, add), input);
  assert.deepEqual(decided.certificate.relation, exact('c9.obs', 'origin'));
  assert.equal(decided.certificate.steps[0].decided.by, 'c9.zero@1');

  const byRun = runSync(step(add), input, { params: 0 });
  assert.deepEqual(byRun.certificate.relation, exact('c9.obs', 'origin'));
  assert.equal(applyTransformationSync(add, input, { params: 0 }).relation, 'exact');
  assert.equal(applyTransformationSync(add, input, { params: 2 }).relation, 'tolerance');

  // the term carries the declared (weakest) relation until it runs; an explicit relation is not re-derived
  assert.deepEqual(step(add, { params: 0 }).relation, within('c9.obs', 'add-bound'));
  const explicit = runSync(step(add, { params: 0, relation: within('c9.obs', 'add-bound') }), input);
  assert.deepEqual(explicit.certificate.relation, within('c9.obs', 'add-bound'));
  // an observation given to the step applies to the resolved claim
  assert.deepEqual(runSync(step(add, { params: 0, observe: 'c9.other' }), input).certificate.relation, {
    ...exact('c9.obs', 'origin'),
    observe: 'c9.other',
  });
  // seq composition follows the resolved claims: exact then within is within, exact then exact stays exact
  assert.deepEqual(
    runSync(seq(step(add, { params: 0 }), step(add, { params: 0 })), input).certificate.relation,
    exact('c9.obs', 'origin'),
  );
  assert.deepEqual(
    runSync(seq(step(add, { params: 0 }), step(add, { params: 1 })), input).certificate.relation,
    within('c9.obs', 'add-bound'),
  );
});

test('claims: a claim that does not refine the declared relation is a fault; no claims, no change', () => {
  const overclaim = transformation({
    ...addSpec,
    id: 'c9.over',
    relation: exact('c9.obs'),
    claims: () => within('c9.obs', 'b'),
  });
  assert.throws(() => runSync(step(overclaim, { params: 1 }), input), /c9\.over claims .* does not refine/);
  const elsewhere = transformation({ ...addSpec, id: 'c9.elsewhere', claims: () => exact('c9.other') });
  assert.throws(() => runSync(step(elsewhere, { params: 1 }), input), /does not refine/);
  assert.throws(
    () => transformation({ ...addSpec, id: 'c9.bad', claims: 'exact' }),
    /claims must be a function/,
  );
  const plain = transformation({ ...addSpec, id: 'c9.plain', claims: undefined });
  const s = step(plain, { params: 0 });
  assert.equal(s.claims, undefined);
  const r = runSync(s, input);
  assert.deepEqual(r.certificate.relation, within('c9.obs', 'add-bound'));
  assert.equal(r.result.relation, 'tolerance');
});

test('refines and productRelation', () => {
  const e = exact('o'),
    eo = exact('o', 'origin'),
    w = within('o', 'b'),
    v = within('o', 'c');
  assert.deepEqual(
    [refines(e, w), refines(e, eo), refines(w, w), refines(w, e), refines(w, v), refines(exact('p'), w)],
    [true, true, true, false, false, false],
  );
  assert.equal(refines({ kind: 'bag', observe: 'o' }, w), false);
  assert.deepEqual(productRelation([eo, eo]), eo);
  assert.deepEqual(productRelation([e, eo]), eo);
  assert.deepEqual(productRelation([e, e]), e);
  assert.deepEqual(productRelation([eo, w, eo]), w);
  assert.equal(productRelation([w, v]), undefined);
  assert.equal(productRelation([e, exact('p')]), undefined);
  assert.equal(productRelation([e, { kind: 'bag', observe: 'o' }]), undefined);
  assert.equal(productRelation([]), undefined);
});

// Parts: one cell per part; the assembled whole widens to another IR when every part was lowered.
const byCell = {
  id: 'c9.by-cell',
  version: '1',
  adapter: Cells.adapter,
  split: ({ id, value }) =>
    Object.entries(value.cells).map(([k, n]) => ({ name: k, artifact: cells(`${id}/${k}`, { [k]: n }) })),
  assemble: (input, results) => {
    const kind = results[0].artifact.kind;
    assert.ok(results.every(r => r.artifact.kind === kind));
    const adapter = kind === Wide.ir.id ? Wide.adapter : Cells.adapter;
    return createIRArtifact(adapter, kind === Wide.ir.id ? `${input.id}.wide` : input.id, {
      cells: Object.assign({}, ...results.map(r => r.artifact.value.cells)),
    });
  },
};
const widen = transformation({
  id: 'c9.widen',
  version: '1',
  description: 'to the wide IR, times ten',
  from: { ir: Cells.ir, adapter: Cells.adapter },
  to: { ir: Wide.ir, adapter: Wide.adapter },
  relation: exact('c9.obs', 'origin'),
  eligible: ({ before }) => ({ ok: !('x' in before.value.cells), reason: 'no x' }),
  prepare: ({ before }) => ({
    output: { cells: Object.fromEntries(Object.entries(before.value.cells).map(([k, n]) => [k, n * 10])) },
    outputId: `${before.id}.wide`,
    correspondence: Object.keys(before.value.cells).map(k => ({
      from: [`cell/${k}`],
      to: [`cell/${k}`],
      relation: 'implements',
    })),
  }),
});

test('eachPart: one step, the product relation, the conjunction of evidence, the union of correspondences', () => {
  const prefix = step(add, { params: 0 });
  const r = runSync(seq(prefix, eachPart(byCell, seq(step(add, { params: 2 }), widen))), input);
  assert.equal(r.status, 'accepted');
  assert.deepEqual(r.result.artifact.value.cells, { a: 50, b: 60, c: 70 });
  assert.equal(r.result.artifact.kind, 'c9.wide');
  const c = r.certificate;
  assert.deepEqual(
    c.steps.map(s => `${s.id}:${s.status}`),
    ['c9.add:accepted', 'c9.by-cell:accepted'],
  );
  // exact (the prefix) then the parts' product, each within (add 2) then exact (widen)
  assert.deepEqual(c.relation, within('c9.obs', 'add-bound'));
  const partStep = c.steps[1];
  assert.deepEqual(
    partStep.parts.map(p => [p.name, p.certificate.relation.kind, p.certificate.steps.length]),
    [
      ['a', 'within', 2],
      ['b', 'within', 2],
      ['c', 'within', 2],
    ],
  );
  assert.equal(partStep.evidence.method, 'by-part');
  assert.deepEqual(partStep.evidence.counts, { unit: 'part', holds: 3, fails: 0, unknown: 0 });
  assert.deepEqual(
    partStep.evidence.parts.map(p => p.claim),
    ['a', 'b', 'c'],
  );
  assert.ok(partStep.evidence.premises.some(p => p.startsWith('c9.by-cell@1:')));
  assert.deepEqual(
    c.evidence.parts.map(p => p.claim),
    ['c9.add', 'c9.by-cell'],
  );
  // each part ran against the origin's part of the same name
  for (const p of partStep.parts) assert.deepEqual(p.certificate.origin.artifact, `m/${p.name}`);
  // the composed correspondence maps every cell of the input to the assembled whole
  const entries = c.correspondence.entries;
  for (const k of ['a', 'b', 'c'])
    assert.ok(
      entries.some(e => e.from.includes(`cell/${k}`) && e.to.includes(`cell/${k}`)),
      k,
    );
  assert.equal(c.correspondence.to.revision, r.result.artifact.revision);
  // the same under the asynchronous driver
  return run(seq(prefix, eachPart(byCell, seq(step(add, { params: 2 }), widen))), input).then(a => {
    assert.equal(a.result.artifact.revision, r.result.artifact.revision);
    assert.deepEqual(a.certificate.relation, c.relation);
  });
});

test('eachPart: choices are labelled by part; a refused part refuses; unchanged parts; restrictions', () => {
  const cost = exactCost('c9.sum', '1', 'n', ({ value }) =>
    Object.values(value.cells).reduce((s, n) => s + n, 0),
  );
  const pick = choose(
    'c9.pick',
    [
      { name: 'three', term: step(add, { params: 2 }) },
      { name: 'one', term: step(add, { params: 0 }) },
    ],
    cost,
  );
  const r = runSync(eachPart(byCell, pick), input);
  assert.deepEqual(
    r.certificate.choices.map(c => [c.id, c.part, c.chosen]),
    [
      ['c9.pick', 'a', 'one'],
      ['c9.pick', 'b', 'one'],
      ['c9.pick', 'c', 'one'],
    ],
  );
  assert.deepEqual(r.certificate.relation, exact('c9.obs', 'origin'));
  // nested parts join their names
  const nested = runSync(eachPart(byCell, eachPart(byCell, pick)), input);
  assert.deepEqual(
    nested.certificate.choices.map(c => c.part),
    ['a/a', 'b/b', 'c/c'],
  );

  // a part the term refuses refuses the whole, with the parts' evidence so far
  const withX = cells('m', { a: 1, x: 2, c: 3 });
  const refused = runSync(eachPart(byCell, widen), withX);
  assert.equal(refused.status, 'ineligible');
  // (an artifact's value is canonical: the parts are a, c, x, and x, refused, is the last one run)
  assert.deepEqual(refused.certificate.steps[0].evidence.counts, {
    unit: 'part',
    holds: 2,
    fails: 0,
    unknown: 1,
  });
  assert.equal(refused.certificate.result, undefined);

  // unchanged parts correspond to themselves; nothing changed at all is unchanged
  const onlyX = transformation({
    ...addSpec,
    id: 'c9.only-x',
    claims: undefined,
    eligible: ({ before }) => ({ ok: 'x' in before.value.cells, reason: 'not x' }),
  });
  const some = runSync(eachPart(byCell, attemptStep(step(onlyX, { params: 1 }))), withX);
  assert.equal(some.status, 'accepted');
  assert.deepEqual(some.result.artifact.value.cells, { a: 1, x: 4, c: 3 });
  assert.deepEqual(some.certificate.correspondence.sourceEntities, ['cell/a', 'cell/c', 'cell/x']);
  assert.deepEqual(
    some.certificate.relation,
    within('c9.obs', 'add-bound'),
    'only the changed part has a relation',
  );
  const none = runSync(eachPart(byCell, attemptStep(step(onlyX, { params: 1 }))), input);
  assert.equal(none.status, 'unchanged');
  assert.equal(none.result.artifact, input);

  assert.throws(() => runSync(eachPart(byCell, pick), input, { mode: 'fused' }), /runs stepwise only/);
  assert.throws(
    () => runSync(eachPart(byCell, pick), input, { store: new IRStore() }),
    /publishes nothing to a store/,
  );
  const twins = { ...byCell, split: a => [...byCell.split(a), ...byCell.split(a)] };
  assert.throws(() => runSync(eachPart(twins, pick), input), /distinct, nonempty names/);
});
