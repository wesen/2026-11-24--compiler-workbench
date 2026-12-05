// IRWB-130 (Q1 lane Q-B): the SPJ normal form (guide 3.5). Equal skeletons for splits, pushdowns, selections into joins,
// pruning, commutation and association; unequal ones for changed predicates and rewrites outside SPJ blocks; never
// `fails`; and the two soundness conditions (arithmetic in a block, a distinct over pruned columns) and the third
// (order-sensitive blocks), each with the database on which ignoring it would prove a plan that observes differently.
// Every pair the normal form proves is also run through the differential, which must agree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createIRArtifact } from '../../dist/framework/index.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { skeleton, spjNormalForm, spjNormalFormOf } from '../../dist/query/normal-form.js';
import { resultAgrees } from '../../dist/query/contract.js';
import { observeQuery } from '../../dist/query/observe.js';

const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const column = (name, type = 'int', nullable = false) => ({ name, type, nullable });
const catalog = {
  tables: {
    customers: { name: 'customers', columns: [column('id'), column('name', 'string'), column('city', 'string', true)], key: ['id'], stats },
    orders: { name: 'orders', columns: ['id', 'customer', 'amount', 'day'].map(n => column(n)), key: ['id'], stats },
    items: { name: 'items', columns: [column('order'), column('qty', 'int', true)], stats },
    t: { name: 't', columns: [column('a'), column('b'), column('c')], stats },
  },
};
const col = id => ({ kind: 'col', id }),
  lit = value => ({ kind: 'lit', value }),
  cmp = (op, a, b) => ({ kind: 'cmp', op, args: [a, b] }),
  and = (...args) => ({ kind: 'and', args });
const out = (id, type = 'int', nullable = false, name = id) => ({ name, id, type, nullable });
const scanC = (columns = ['id', 'name', 'city']) => ({ op: 'scan', table: 'customers', alias: 'c', columns });
const scanO = (columns = ['id', 'customer', 'amount', 'day']) => ({ op: 'scan', table: 'orders', alias: 'o', columns });
const joinCO = cmp('=', col('o.customer'), col('c.id'));
const day = cmp('>=', col('o.day'), lit(3)),
  city = cmp('<>', col('c.city'), lit('Oslo'));
const top = {
  n5: { op: 'aggregate', input: 'n4', group: ['c.city'], aggs: [{ id: 'n5.n', fn: 'count*' }, { id: 'n5.revenue', fn: 'sum', arg: col('o.amount') }] },
  n6: { op: 'sort', input: 'n5', keys: [{ expr: col('n5.revenue'), desc: true }, { expr: col('c.city'), desc: false }, { expr: col('n5.n'), desc: false }] },
};
const revenueOutput = [out('c.city', 'string', true, 'city'), out('n5.n', 'int', false, 'n'), out('n5.revenue', 'int', true, 'revenue')];
const revenue = (nodes, below = 'n4') => ({
  name: 'revenue',
  root: 'n6',
  ordered: true,
  output: revenueOutput,
  nodes: { ...nodes, ...top, n5: { ...top.n5, input: below } },
});
const artifact = (...queries) => createIRArtifact(logicalAdapter, 'm', { catalog, queries });
const app = (before, candidate) => ({ before, candidate, origin: before, relation: { kind: 'exact', observe: 'query.result', anchor: 'origin' } });

const r0 = revenue({ n1: scanC(), n2: scanO(), n3: { op: 'join', left: 'n1', right: 'n2', cond: joinCO }, n4: { op: 'select', input: 'n3', pred: and(day, city) } });
const variants = {
  'R1 split': revenue({ n1: scanC(), n2: scanO(), n3: { op: 'join', left: 'n1', right: 'n2', cond: joinCO }, 'n4.1': { op: 'select', input: 'n3', pred: city }, n4: { op: 'select', input: 'n4.1', pred: day } }),
  'R2 pushdown': revenue({ n1: scanC(), n2: scanO(), 'n4.1': { op: 'select', input: 'n1', pred: city }, n4: { op: 'select', input: 'n2', pred: day }, n3: { op: 'join', left: 'n4.1', right: 'n4', cond: joinCO } }, 'n3'),
  'R3 into the join': revenue({ n1: scanC(), n2: scanO(), n4: { op: 'join', left: 'n1', right: 'n2', cond: and(joinCO, day, city) } }),
  'R8 pruning': revenue({ n1: scanC(['id', 'city']), n2: scanO(['customer', 'amount', 'day']), n3: { op: 'join', left: 'n1', right: 'n2', cond: joinCO }, n4: { op: 'select', input: 'n3', pred: and(day, city) } }),
  'R10 commute, operands mirrored': revenue({ n1: scanC(), n2: scanO(), n3: { op: 'join', left: 'n2', right: 'n1', cond: cmp('=', col('c.id'), col('o.customer')) }, n4: { op: 'select', input: 'n3', pred: and(cmp('<=', lit(3), col('o.day')), and(city, lit(true))) } }),
};

test('rewrites inside SPJ blocks keep the skeleton: holds/proved with the premise, and the differential agrees', () => {
  const before = artifact(r0);
  for (const [name, q] of Object.entries(variants)) {
    assert.equal(skeleton(q), skeleton(r0), name);
    const a = app(before, artifact(q));
    const e = spjNormalForm.run(a);
    assert.deepEqual([e.verdict, e.strength], ['holds', 'proved'], name);
    assert.deepEqual(e.premises, ['SPJ normal form under bag semantics']);
    assert.equal(resultAgrees.run(a).verdict, 'holds', `${name}: the differential agrees`);
  }
});

test('join association over three tables keeps the skeleton', () => {
  const i = { op: 'scan', table: 'items', alias: 'i', columns: ['order', 'qty'] };
  const io = cmp('=', col('i.order'), col('o.id'));
  const output = [out('c.name', 'string'), out('i.qty', 'int', true)];
  const left = { name: 'q', root: 'j2', ordered: false, output, nodes: { c: scanC(), o: scanO(), i, j1: { op: 'join', left: 'c', right: 'o', cond: joinCO }, j2: { op: 'join', left: 'j1', right: 'i', cond: io } } };
  const right = { ...left, nodes: { c: scanC(), o: scanO(), i, j1: { op: 'join', left: 'o', right: 'i', cond: io }, j2: { op: 'join', left: 'c', right: 'j1', cond: joinCO } } };
  assert.equal(skeleton(left), skeleton(right));
  const a = app(artifact(left), artifact(right));
  assert.equal(spjNormalForm.run(a).verdict, 'holds');
  assert.equal(resultAgrees.run(a).verdict, 'holds');
});

test('a changed predicate or a rewrite outside an SPJ block is unknown, never fails; the differential decides', () => {
  const before = artifact(r0);
  const wrong = revenue({ n1: scanC(), n2: scanO(), n3: { op: 'join', left: 'n1', right: 'n2', cond: joinCO }, n4: { op: 'select', input: 'n3', pred: and(cmp('>=', col('o.day'), lit(4)), city) } });
  // R4: the selection on the grouping column moved below the aggregate (correct, but not an SPJ identity)
  const below = revenue({ n1: scanC(), n2: scanO(), n3: { op: 'join', left: 'n1', right: 'n2', cond: joinCO }, n4: { op: 'select', input: 'n3', pred: day } });
  below.nodes.h = { op: 'select', input: 'n5', pred: city };
  below.nodes.n6 = { ...below.nodes.n6, input: 'h' };
  const byWrong = app(before, artifact(wrong));
  const nf = spjNormalForm.run(byWrong);
  assert.deepEqual([nf.verdict, nf.reason], ['unknown', 'skeletons differ']);
  assert.deepEqual(nf.counts, { unit: 'query', holds: 0, fails: 0, unknown: 1 });
  assert.equal(resultAgrees.run(byWrong).verdict, 'fails');
  const byBelow = app(before, artifact(below));
  assert.equal(spjNormalForm.run(byBelow).verdict, 'unknown');
  assert.equal(resultAgrees.run(byBelow).verdict, 'holds');
  // across IRs, or with changed tables, there is nothing to compare
  const physical = { ...artifact(r0), kind: 'query.physical' };
  assert.match(spjNormalFormOf('revenue').run(app(before, physical)).reason, /not two logical plans/);
  const keyless = createIRArtifact(logicalAdapter, 'm', { catalog: { tables: { ...catalog.tables, orders: { ...catalog.tables.orders, key: [] } } }, queries: [r0] });
  assert.match(spjNormalFormOf('revenue').run(app(before, keyless)).reason, /the tables differ/);
  // over every pair of the plans in this file, the verdict is holds or unknown
  const plans = [r0, wrong, below, ...Object.values(variants)].map(q => artifact(q));
  for (const a of plans) for (const b of plans) assert.notEqual(spjNormalForm.run(app(a, b)).verdict, 'fails');
});

const scanT = { op: 'scan', table: 't', alias: 't', columns: ['a', 'b', 'c'] };
const single = (nodes, root, output, ordered = false) => ({ name: 'q', root, ordered, output, nodes });

test('soundness: a block with arithmetic is not normalized, since a split changes which rows can overflow', () => {
  const product = cmp('>', { kind: 'arith', op: '*', args: [col('t.a'), col('t.b')] }, lit(0));
  const c1 = cmp('=', col('t.c'), lit(1));
  const whole = single({ t: scanT, s: { op: 'select', input: 't', pred: and(product, c1) } }, 's', [out('t.a')]);
  const split = single({ t: scanT, s1: { op: 'select', input: 't', pred: c1 }, s: { op: 'select', input: 's1', pred: product } }, 's', [out('t.a')]);
  const [a, b] = [artifact(whole), artifact(split)];
  assert.equal(spjNormalForm.run(app(a, b)).verdict, 'unknown');
  // the database on which they observe differently: a*b overflows on a row the split filters out first
  const db = { customers: [], orders: [], items: [], t: [[2 ** 52, 4, 0]] };
  assert.deepEqual([observeQuery(a, 'q', db).kind, observeQuery(b, 'q', db).kind], ['error', 'rows']);
  // the same split without arithmetic is proved
  const plain = cmp('>', col('t.a'), lit(0));
  const w2 = single({ t: scanT, s: { op: 'select', input: 't', pred: and(plain, c1) } }, 's', [out('t.a')]);
  const s2 = single({ t: scanT, s1: { op: 'select', input: 't', pred: c1 }, s: { op: 'select', input: 's1', pred: plain } }, 's', [out('t.a')]);
  assert.equal(spjNormalForm.run(app(artifact(w2), artifact(s2))).verdict, 'holds');
});

test('soundness: a distinct renders its input columns, so pruning beneath it is not proved', () => {
  const output = [out('c.city', 'string', true)];
  const wide = single({ c: scanC(['id', 'city']), d: { op: 'distinct', input: 'c' } }, 'd', output);
  const narrow = single({ c: scanC(['city']), d: { op: 'distinct', input: 'c' } }, 'd', output);
  const [a, b] = [artifact(wide), artifact(narrow)];
  assert.equal(spjNormalForm.run(app(a, b)).verdict, 'unknown');
  const db = { customers: [[1, 'Ana', 'Bergen'], [3, 'Cy', 'Bergen']], orders: [], items: [], t: [] };
  assert.deepEqual([observeQuery(a, 'q', db).rows.length, observeQuery(b, 'q', db).rows.length], [2, 1]);
});

test('soundness: under an ordered query a sort that does not name every output column keeps its block as a tree', () => {
  const output = [out('c.name', 'string'), out('o.day')];
  const sorted = (left, right, keys) =>
    single({ c: scanC(), o: scanO(), j: { op: 'join', left, right, cond: joinCO }, s: { op: 'sort', input: 'j', keys } }, 's', output, true);
  const partial = [{ expr: col('o.day'), desc: false }];
  const total = [...partial, { expr: col('c.name'), desc: false }];
  const [a, b] = [artifact(sorted('c', 'o', partial)), artifact(sorted('o', 'c', partial))];
  assert.equal(spjNormalForm.run(app(a, b)).verdict, 'unknown');
  // ties on o.day keep the join's order, which commuting the join changes
  const db = { customers: [[1, 'Ana', 'B'], [2, 'Bo', 'B']], orders: [[10, 2, 1, 5], [11, 1, 1, 5]], items: [], t: [] };
  assert.notDeepEqual(observeQuery(a, 'q', db).rows, observeQuery(b, 'q', db).rows);
  // with every output column among the keys, tied rows are indistinguishable and the commutation is proved
  assert.equal(spjNormalForm.run(app(artifact(sorted('c', 'o', total)), artifact(sorted('o', 'c', total)))).verdict, 'holds');
  // the same commutation in an unordered query is proved too
  const bag = (left, right) => single({ c: scanC(), o: scanO(), j: { op: 'join', left, right, cond: joinCO } }, 'j', output);
  assert.equal(spjNormalForm.run(app(artifact(bag('c', 'o')), artifact(bag('o', 'c')))).verdict, 'holds');
});
