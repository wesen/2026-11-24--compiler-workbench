// IRWB-130 (Q1 lane Q-B): the obligations of Q1 steps through the framework's runner and chain. A correct pushdown is
// accepted and proved by the normal form; a wrong one (a selection pushed below a LIMIT, probe 03's refusal in Q0's IR)
// is refused by the differential with a witness; per query, an unchanged query is proved and a changed one sampled;
// the R7 mutant on a nullable column is refused; `within` pairs float sums and is inconclusive where bounds cannot
// decide.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createIRArtifact, exact, runSync, step, transformation } from '../../dist/framework/index.js';
import { LogicalIR, logicalAdapter } from '../../dist/query/ir.js';
import { resultAgrees, resultAgreesByQuery, resultInvariant, resultKept } from '../../dist/query/contract.js';

const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const column = (name, type = 'int', nullable = false) => ({ name, type, nullable });
const catalog = {
  tables: {
    customers: { name: 'customers', columns: [column('id'), column('name', 'string'), column('city', 'string', true)], key: ['id'], stats },
    orders: { name: 'orders', columns: ['id', 'customer', 'amount', 'day'].map(n => column(n)), key: ['id'], stats },
  },
};
const col = id => ({ kind: 'col', id }),
  lit = value => ({ kind: 'lit', value }),
  cmp = (op, a, b) => ({ kind: 'cmp', op, args: [a, b] }),
  and = (...args) => ({ kind: 'and', args });
const out = (id, type = 'int', nullable = false, name = id) => ({ name, id, type, nullable });
const scanC = { op: 'scan', table: 'customers', alias: 'c', columns: ['id', 'name', 'city'] };
const scanO = { op: 'scan', table: 'orders', alias: 'o', columns: ['id', 'customer', 'amount', 'day'] };
const joinCO = cmp('=', col('o.customer'), col('c.id'));
const day = cmp('>=', col('o.day'), lit(3)),
  city = cmp('<>', col('c.city'), lit('Oslo'));
const revenue = {
  name: 'revenue',
  root: 'n6',
  ordered: true,
  output: [out('c.city', 'string', true, 'city'), out('n5.n', 'int', false, 'n'), out('n5.revenue', 'int', true, 'revenue')],
  nodes: {
    n1: scanC,
    n2: scanO,
    n3: { op: 'join', left: 'n1', right: 'n2', cond: joinCO },
    n4: { op: 'select', input: 'n3', pred: and(day, city) },
    n5: { op: 'aggregate', input: 'n4', group: ['c.city'], aggs: [{ id: 'n5.n', fn: 'count*' }, { id: 'n5.revenue', fn: 'sum', arg: col('o.amount') }] },
    n6: { op: 'sort', input: 'n5', keys: [{ expr: col('n5.revenue'), desc: true }, { expr: col('c.city'), desc: false }, { expr: col('n5.n'), desc: false }] },
  },
};
// the two largest orders, then those from day 3 on: the selection is above the LIMIT
const topn = {
  name: 'topn',
  root: 's',
  ordered: true,
  output: [out('o.id'), out('o.amount')],
  nodes: {
    o: scanO,
    t: { op: 'sort', input: 'o', keys: [{ expr: col('o.amount'), desc: true }, { expr: col('o.id'), desc: false }] },
    l: { op: 'limit', input: 't', count: 2 },
    s: { op: 'select', input: 'l', pred: day },
  },
};
// customers per city outside Oslo: the HAVING on the grouping column sits above the aggregate
const bycity = {
  name: 'bycity',
  root: 'h',
  ordered: false,
  output: [out('c.city', 'string', true), out('g.n')],
  nodes: { c: scanC, g: { op: 'aggregate', input: 'c', group: ['c.city'], aggs: [{ id: 'g.n', fn: 'count*' }] }, h: { op: 'select', input: 'g', pred: city } },
};

/** A same-IR step that replaces queries by name, with the obligation `ensures`; new nodes correspond to `minted`'s. */
function rewrite(id, replace, ensures, minted = {}) {
  return transformation({
    id,
    version: '1',
    description: id,
    ir: LogicalIR,
    adapter: logicalAdapter,
    writes: { entities: ['scan', 'select', 'project', 'join', 'aggregate', 'distinct', 'sort', 'limit'], relations: ['contains', 'root', 'input', 'reads'] },
    relation: exact('query.result', 'origin'),
    prepare: ({ before }) => {
      const queries = before.value.queries.map(q => replace[q.name] ?? q);
      const correspondence = queries.flatMap(q =>
        Object.keys(q.nodes).map(n => ({ from: [`${q.name}/${minted[n] ?? n}`], to: [`${q.name}/${n}`], relation: minted[n] ? 'split' : 'same' })),
      );
      return { native: { ...before.value, queries }, correspondence };
    },
    obligations: { ensures: [ensures] },
  });
}
const origin = (...queries) => createIRArtifact(logicalAdapter, 'shop', { catalog, queries });
const apply = (t, from) => runSync(step(t), from, { origin: from });

// R2 applied to the worked example (guide 2.3): each conjunct pushed onto its scan
const pushed = {
  ...revenue,
  nodes: {
    ...revenue.nodes,
    'n4.1': { op: 'select', input: 'n1', pred: city },
    n4: { op: 'select', input: 'n2', pred: day },
    n3: { op: 'join', left: 'n4.1', right: 'n4', cond: joinCO },
    n5: { ...revenue.nodes.n5, input: 'n3' },
  },
};

test('a correct pushdown is accepted: resultKept proves it by the normal form, resultAgrees samples 100/100', () => {
  const r0 = origin(revenue);
  const kept = apply(rewrite('query.push-selections', { revenue: pushed }, resultKept, { 'n4.1': 'n4' }), r0);
  assert.equal(kept.status, 'accepted');
  assert.deepEqual(kept.certificate.relation, { kind: 'exact', observe: 'query.result', anchor: 'origin' });
  const e = kept.certificate.evidence;
  assert.deepEqual([e.verdict, e.strength], ['holds', 'proved']);
  const part = e.parts[0].parts[0];
  assert.deepEqual([part.claim, part.method, part.counts], ['query.result', 'by-query', { unit: 'query', holds: 1, fails: 0, unknown: 0 }]);
  assert.equal(part.parts[0].method, 'normal-form');
  const sampled = apply(rewrite('query.push-selections', { revenue: pushed }, resultAgrees, { 'n4.1': 'n4' }), r0);
  assert.equal(sampled.status, 'accepted');
  const s = sampled.certificate.evidence;
  assert.deepEqual([s.verdict, s.strength], ['holds', 'sampled']);
  assert.deepEqual(s.parts[0].parts[0].counts, { unit: 'case', holds: 100, fails: 0, unknown: 0 });
});

test('a wrong pushdown (the selection moved below the LIMIT) is refused with a witness database', () => {
  const wrong = {
    ...topn,
    root: 'l',
    nodes: { o: scanO, s: { op: 'select', input: 'o', pred: day }, t: { ...topn.nodes.t, input: 's' }, l: topn.nodes.l },
  };
  const r = apply(rewrite('query.push-below-limit', { topn: wrong }, resultKept), origin(topn));
  assert.equal(r.status, 'rejected');
  const e = r.evidence;
  assert.equal(e.verdict, 'fails');
  // the normal form did not decide (the blocks differ); the differential refuted it
  const perQuery = e.parts[0].parts[0];
  assert.deepEqual(perQuery.parts.map(p => [p.method, p.verdict]), [['normal-form', 'unknown'], ['sampled', 'fails']]);
  const witness = perQuery.parts[1].witness;
  assert.ok(witness.case.orders.length >= 2, JSON.stringify(witness));
  assert.match(witness.reason, /^query topn: /);
});

test('per query: an unchanged query is proved by the normal form, a changed one sampled; counts in unit query', () => {
  const r0 = origin(revenue, bycity);
  // R4: the HAVING on the grouping column becomes a WHERE below the aggregate
  const below = { ...bycity, root: 'g', nodes: { c: scanC, h: { op: 'select', input: 'c', pred: city }, g: { ...bycity.nodes.g, input: 'h' } } };
  const r = apply(rewrite('query.push-having', { bycity: below }, resultKept), r0);
  assert.equal(r.status, 'accepted');
  const e = r.evidence.parts[0];
  assert.deepEqual([e.verdict, e.strength, e.counts], ['holds', 'sampled', { unit: 'query', holds: 2, fails: 0, unknown: 0 }]);
  const byClaim = Object.fromEntries(e.parts.map(p => [p.claim, `${p.verdict}/${p.strength}/${p.method}`]));
  assert.deepEqual(byClaim, { 'query.result/bycity': 'holds/sampled/sampled', 'query.result/revenue': 'holds/proved/normal-form' });
  const all = apply(rewrite('query.push-having', { bycity: below }, resultAgreesByQuery), r0).evidence.parts[0];
  assert.deepEqual(all.counts, { unit: 'query', holds: 2, fails: 0, unknown: 0 });
});

test('the R7 mutant: x = x folded to TRUE on a nullable column is refused (a NULL city)', () => {
  const same = { name: 'cities', root: 's', ordered: false, output: [out('c.id')], nodes: { c: scanC, s: { op: 'select', input: 'c', pred: cmp('=', col('c.city'), col('c.city')) } } };
  const folded = { ...same, nodes: { c: scanC, s: { op: 'select', input: 'c', pred: lit(true) } } };
  const r = apply(rewrite('query.fold', { cities: folded }, resultKept), origin(same));
  assert.equal(r.status, 'rejected');
  const witness = r.evidence.parts[0].parts[0].parts[1].witness;
  assert.ok(witness.case.customers.some(row => row[2] === null), JSON.stringify(witness.case));
});

// ---- within (decision D3), on an application built by hand: the relation names the mode ----
const fcatalog = { tables: { sales: { name: 'sales', columns: [column('shop', 'string'), column('amount', 'float', true)], stats } } };
const scanS = { op: 'scan', table: 'sales', alias: 's', columns: ['shop', 'amount'] };
const sums = (arg, having) => ({
  name: 'sums',
  root: having ? 'h' : 'g',
  ordered: false,
  output: [out('s.shop', 'string'), out('g.total', 'float', true)],
  nodes: {
    s: scanS,
    g: { op: 'aggregate', input: 's', group: ['s.shop'], aggs: [{ id: 'g.total', fn: 'sum', arg }] },
    ...(having ? { h: { op: 'select', input: 'g', pred: cmp('>', col('g.total'), lit(1)) } } : {}),
  },
});
const fmodule = q => createIRArtifact(logicalAdapter, 'sales', { catalog: fcatalog, queries: [q] });
const within = { kind: 'within', observe: 'query.result', anchor: 'origin', bound: 'query.sum-running/binary64' };
const happ = (o, candidate, relation = within) => ({ before: o, candidate, origin: o, relation });

test('within: the same plan holds; a plan off by more than the bound fails; a HAVING on the float sum is unknown', () => {
  const o = fmodule(sums(col('s.amount')));
  const same = resultAgrees.run(happ(o, o));
  assert.equal(same.verdict, 'holds');
  assert.ok(same.counts.holds > 50, JSON.stringify(same.counts));
  const doubled = fmodule(sums({ kind: 'arith', op: '+', args: [col('s.amount'), col('s.amount')] }));
  assert.equal(resultAgrees.run(happ(o, doubled)).verdict, 'fails');
  const having = fmodule(sums(col('s.amount'), true));
  const e = resultAgrees.run(happ(having, having));
  assert.equal(e.verdict, 'unknown');
  assert.equal(e.counts.holds, 0);
  // the exact relation on the same pair compares every column exactly and holds
  assert.equal(resultAgrees.run(happ(having, having, exact('query.result', 'origin'))).verdict, 'holds');
});

test('resultInvariant is memoized by its options', () => {
  assert.equal(resultInvariant(), resultInvariant({ mode: 'exact' }));
  assert.notEqual(resultInvariant({ query: 'revenue' }), resultInvariant());
  assert.equal(resultInvariant().id, 'query.result');
});
