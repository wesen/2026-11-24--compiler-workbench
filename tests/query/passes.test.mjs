// IRWB-132 (Q1 lane Q-D): the four rewrite passes on the corpus and on hand-built plans. Every corpus query through
// each pass is accepted or unchanged under the relation exact('query.result', 'origin'); every query whose rewrite
// fired only R1, R2, R3 or R8 is decided holds/proved by the normal form, and every normal-form decision is also run
// through the differential here, which must agree; R4, R5, R6 and R9 (which the corpus does not exercise) are
// accepted on hand-built plans by the differential; the chain's certificate and correspondence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createIRArtifact, runSync, seq, step } from '../../dist/framework/index.js';
import { bindQuery } from '../../dist/query/bind.js';
import { resultAgreesByQuery } from '../../dist/query/contract.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { parseQuery } from '../../dist/query/parser.js';
import {
  normalizePass,
  pruneColumnsPass,
  pushSelectionsPass,
  removeDistinctPass,
  REWRITE_PASSES,
} from '../../dist/query/passes.js';

const SCHEMAS = ['shop', 'uni', 'graph', 'star'];
const origin = schema =>
  createIRArtifact(
    logicalAdapter,
    schema,
    bindQuery(parseQuery(readFileSync(`corpus/query/${schema}/main.sql`, 'utf8'))),
  );
const RELATION = { kind: 'exact', observe: 'query.result', anchor: 'origin' };
/** The rules the guide says the normal form proves (R1, R2, R3, R8). */
const NORMAL_FORM_RULES =
  /^(split-conjunction|push-selection-join-(left|right)|selection-into-join|prune-columns)@/;

/** Each pass in turn from the origin, anchored at it: the applications, with the rules fired per query. */
function applications(r0) {
  const out = [];
  let before = r0;
  for (const pass of REWRITE_PASSES) {
    const r = runSync(step(pass), before, { origin: r0 });
    assert.ok(
      ['accepted', 'unchanged'].includes(r.status),
      `${r0.id} ${pass.id}: ${r.status} ${r.evidence?.reason}`,
    );
    const fired = new Map();
    for (const s of r.result.derivation?.steps ?? []) {
      const q = s.consumes[0].split('/')[0];
      fired.set(q, [...(fired.get(q) ?? []), s.by.rule]);
    }
    out.push({ pass, outcome: r, before, candidate: r.result.artifact, fired });
    before = r.result.artifact;
  }
  return out;
}
const RUNS = new Map(SCHEMAS.map(s => [s, applications(origin(s))]));

test('every corpus query through each pass: accepted or unchanged, relation exact on query.result at the origin', () => {
  const seen = { accepted: 0, unchanged: 0 };
  for (const [schema, runs] of RUNS)
    for (const { pass, outcome } of runs) {
      seen[outcome.status]++;
      if (outcome.status === 'unchanged') continue; // the identity: no kept step, no relation to compose
      assert.deepEqual(outcome.certificate.relation, RELATION, `${schema} ${pass.id}`);
      assert.equal(outcome.evidence.verdict, 'holds', `${schema} ${pass.id}`);
    }
  // normalize, push-selections and prune change every schema (four since IRWB-138 added star); nothing in the corpus
  // is a DISTINCT over a grouping
  assert.deepEqual(seen, { accepted: 12, unchanged: 4 });
  for (const runs of RUNS.values()) assert.equal(runs[3].outcome.status, 'unchanged');
});

test('R1, R2, R3 and R8 applications are proved by the normal form, and the differential agrees on every one', () => {
  let proved = 0,
    checked = 0;
  for (const [schema, runs] of RUNS)
    for (const { pass, outcome, before, candidate, fired } of runs) {
      if (outcome.status !== 'accepted') continue;
      const perQuery = new Map(
        outcome.result.evidence.parts[0].parts.map(e => [e.claim.slice('query.result/'.length), e]),
      );
      // the differential on the same application, every query, in the test
      const differential = resultAgreesByQuery.run({
        before,
        candidate,
        origin: RUNS.get(schema)[0].before,
        relation: RELATION,
      });
      const agrees = new Map(differential.parts.map(e => [e.claim.slice('query.result/'.length), e]));
      for (const [q, e] of perQuery) {
        const rules = fired.get(q) ?? [];
        if (rules.length && rules.every(r => NORMAL_FORM_RULES.test(r))) {
          assert.deepEqual(
            [e.verdict, e.strength, e.method],
            ['holds', 'proved', 'normal-form'],
            `${schema} ${pass.id} ${q} ${rules}`,
          );
          proved++;
        }
        if (e.method === 'normal-form') {
          const d = agrees.get(q);
          assert.deepEqual(
            [d.verdict, d.strength],
            ['holds', 'sampled'],
            `${schema} ${pass.id} ${q}: the differential disagrees`,
          );
          assert.deepEqual(d.counts, { unit: 'case', holds: 100, fails: 0, unknown: 0 });
          checked++;
        }
      }
    }
  assert.equal(proved, 63, 'query applications rewritten by R1, R2, R3 or R8 only'); // 40 before star (IRWB-138)
  assert.equal(
    checked,
    119, // 89 before star (IRWB-138)
    'every normal-form decision of the corpus ran through the differential',
  );
});

test('R7 on the corpus (threshold: grade = NULL folds to NULL) is decided by the differential, not the normal form', () => {
  const { outcome, fired } = RUNS.get('uni')[0];
  assert.deepEqual(fired.get('threshold'), ['fold-predicates@1', 'split-conjunction@1']);
  const e = outcome.result.evidence.parts[0].parts.find(p => p.claim === 'query.result/threshold');
  assert.deepEqual([e.verdict, e.strength, e.method], ['holds', 'sampled', 'sampled']);
  assert.deepEqual(
    e.parts.map(p => [p.method, p.verdict]),
    [
      ['normal-form', 'unknown'],
      ['sampled', 'holds'],
    ],
  );
});

test('the chain of the four passes: certificate exact on query.result, correspondence n4 to n4 and its split n4.1', () => {
  const r0 = origin('shop');
  const chain = runSync(seq(...REWRITE_PASSES.map(p => step(p))), r0, { origin: r0 });
  assert.equal(chain.status, 'accepted');
  const c = chain.certificate;
  assert.deepEqual(c.relation, RELATION);
  assert.equal(c.evidence.verdict, 'holds');
  assert.equal(c.evidence.strength, 'proved');
  const to = id =>
    c.correspondence.entries
      .filter(e => e.from.includes(id))
      .flatMap(e => e.to)
      .sort();
  assert.deepEqual(to('revenue/n4'), ['revenue/n4', 'revenue/n4.1']);
  assert.deepEqual(to('revenue/n3'), ['revenue/n3']);
  const result = chain.result.artifact.value.queries.find(q => q.name === 'revenue');
  // guide 2.3: each conjunct on its scan, the scans pruned
  assert.deepEqual(result.nodes['n4.1'], {
    op: 'select',
    input: 'n1',
    pred: {
      kind: 'cmp',
      op: '<>',
      args: [
        { kind: 'col', id: 'c.city' },
        { kind: 'lit', value: 'Oslo' },
      ],
    },
  });
  assert.equal(result.nodes.n4.input, 'n2');
  assert.deepEqual(result.nodes.n3, { ...result.nodes.n3, left: 'n4.1', right: 'n4' });
  assert.deepEqual(result.nodes.n1.columns, ['id', 'city']);
  assert.deepEqual(result.nodes.n2.columns, ['customer', 'amount', 'day']);
});

test("the binder's sort keys name every output column of every ordered corpus query (the normal form's condition)", () => {
  let ordered = 0;
  for (const schema of SCHEMAS)
    for (const q of origin(schema).value.queries.filter(q => q.ordered)) {
      const sort = Object.values(q.nodes).find(n => n.op === 'sort');
      for (const c of q.output)
        assert.ok(
          sort.keys.some(k => k.expr.kind === 'col' && k.expr.id === c.id),
          `${q.name}: ${c.id} not a sort key`,
        );
      ordered++;
    }
  assert.equal(ordered, 28); // 18 before star (IRWB-138)
});

// ---------- R4, R5, R6, R9 on hand-built plans (the binder never puts a selection above them) ----------
const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const catalog = {
  tables: {
    t: {
      name: 't',
      columns: [
        { name: 'a', type: 'int', nullable: true },
        { name: 'b', type: 'int', nullable: true },
      ],
      stats,
    },
  },
};
const col = id => ({ kind: 'col', id }),
  gt0 = id => ({ kind: 'cmp', op: '>', args: [col(id), { kind: 'lit', value: 0 }] });
const out = (...ids) => ids.map(id => ({ name: id, id, type: 'int', nullable: true }));
const scanT = { op: 'scan', table: 't', alias: 't', columns: ['a', 'b'] };
const plans = {
  having: {
    name: 'having',
    root: 's',
    ordered: false,
    output: out('t.a', 'g.n'),
    nodes: {
      s: { op: 'select', input: 'g', pred: gt0('t.a') },
      g: { op: 'aggregate', input: 't', group: ['t.a'], aggs: [{ id: 'g.n', fn: 'count*' }] },
      t: scanT,
    },
  },
  project: {
    name: 'project',
    root: 's',
    ordered: false,
    output: out('x.y'),
    nodes: {
      s: { op: 'select', input: 'x', pred: gt0('x.y') },
      x: { op: 'project', input: 't', exprs: [{ id: 'x.y', expr: col('t.b') }] },
      t: scanT,
    },
  },
  sorted: {
    name: 'sorted',
    root: 's',
    ordered: true,
    output: out('t.a', 't.b'),
    nodes: {
      s: { op: 'select', input: 'o', pred: gt0('t.b') },
      o: { op: 'sort', input: 't', keys: [{ expr: col('t.a'), desc: true }] },
      t: scanT,
    },
  },
  grouped: {
    name: 'grouped',
    root: 'd',
    ordered: false,
    output: out('t.a', 'g.n'),
    nodes: {
      d: { op: 'distinct', input: 'x' },
      x: {
        op: 'project',
        input: 'g',
        exprs: [
          { id: 't.a', expr: col('t.a') },
          { id: 'g.n', expr: col('g.n') },
        ],
      },
      g: { op: 'aggregate', input: 't', group: ['t.a'], aggs: [{ id: 'g.n', fn: 'count*' }] },
      t: scanT,
    },
  },
};

test('R4, R5 and R6 push a selection below an aggregate, a projection and a sort: accepted by the differential', () => {
  const r0 = createIRArtifact(logicalAdapter, 'hand', {
    catalog,
    queries: [plans.having, plans.project, plans.sorted],
  });
  const r = runSync(step(pushSelectionsPass), r0, { origin: r0 });
  assert.equal(r.status, 'accepted');
  assert.deepEqual(
    r.result.derivation.steps.map(s => [s.by.rule, s.consumes, s.relation]),
    [
      ['push-selection-aggregate@1', ['having/s', 'having/g'], 'modified'],
      ['push-selection-project@1', ['project/s', 'project/x'], 'modified'],
      ['push-selection-sort@1', ['sorted/s', 'sorted/o'], 'modified'],
    ],
  );
  const [having, project, sorted] = r.result.artifact.value.queries;
  assert.equal(having.root, 'g');
  assert.deepEqual(project.nodes.s.pred, gt0('t.b'), 'p[X]: x.y replaced by t.b');
  assert.equal(sorted.nodes.o.input, 's');
  for (const e of r.result.evidence.parts[0].parts) {
    assert.deepEqual([e.verdict, e.strength], ['holds', 'sampled'], e.claim);
    assert.deepEqual(
      e.parts.map(p => p.method),
      ['normal-form', 'sampled'],
    );
  }
});

test('R9 removes a DISTINCT over a projection that keeps every grouping column, and not one that drops it', () => {
  const dropped = {
    ...plans.grouped,
    name: 'dropped',
    output: out('g.n'),
    nodes: {
      ...plans.grouped.nodes,
      x: { op: 'project', input: 'g', exprs: [{ id: 'g.n', expr: col('g.n') }] },
    },
  };
  const r0 = createIRArtifact(logicalAdapter, 'hand', { catalog, queries: [plans.grouped, dropped] });
  const r = runSync(step(removeDistinctPass), r0, { origin: r0 });
  assert.equal(r.status, 'accepted');
  assert.deepEqual(
    r.result.derivation.steps.map(s => [s.by.rule, s.consumes, s.produces, s.relation]),
    [
      [
        'remove-distinct-project@1',
        ['grouped/d', 'grouped/x', 'grouped/g'],
        ['grouped/x', 'grouped/g'],
        'removed',
      ],
    ],
  );
  const [grouped, kept] = r.result.artifact.value.queries;
  assert.equal(grouped.root, 'x');
  assert.equal(kept.root, 'd');
  assert.equal(r.evidence.verdict, 'holds');
});

test('a selection with arithmetic stays where it is (strict errors), and a pass that fires nothing is unchanged', () => {
  const arith = {
    kind: 'cmp',
    op: '>',
    args: [
      { kind: 'arith', op: '*', args: [col('t.a'), col('t.b')] },
      { kind: 'lit', value: 0 },
    ],
  };
  const q = {
    ...plans.sorted,
    name: 'arith',
    nodes: { ...plans.sorted.nodes, s: { op: 'select', input: 'o', pred: arith } },
  };
  const r0 = createIRArtifact(logicalAdapter, 'hand', { catalog, queries: [q] });
  for (const pass of [normalizePass, pushSelectionsPass, pruneColumnsPass, removeDistinctPass])
    assert.equal(runSync(step(pass), r0, { origin: r0 }).status, 'unchanged', pass.id);
});
