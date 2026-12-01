// IRWB-135 (Q1 lane Q-E2): join ordering as a framework decision. Every corpus schema, from the binder's plan and
// after Q-D's rewrites, through joinStep (bind + decision): accepted or unchanged, every query proved by the normal
// form and confirmed by the differential, the plan recorded as the step's decided value, the correspondence from
// the derivation; then the cost lowering. Ineligible plans are refused, and conforms refuses a candidate of another
// shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AnalysisManager, createIRArtifact, exact, runSync, step } from '../../dist/framework/index.js';
import { bindQuery } from '../../dist/query/bind.js';
import { resultAgreesByQuery, resultKept } from '../../dist/query/contract.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { lowerStep, physicalPlanners } from '../../dist/query/lower.js';
import { parseQuery } from '../../dist/query/parser.js';
import { REWRITE_PASSES } from '../../dist/query/passes.js';
import { planBlocks, planJoins } from '../../dist/query/planner.js';
import { blocksOf, joinOrder, joinStep, realizes } from '../../dist/query/reorder.js';

const SCHEMAS = ['shop', 'uni', 'graph', 'star'];
const RELATION = { kind: 'exact', observe: 'query.result', anchor: 'origin' };
const bound = (id, sql) => createIRArtifact(logicalAdapter, id, bindQuery(parseQuery(sql)));
const source = schema => readFileSync(`corpus/query/${schema}/main.sql`, 'utf8');
function rewritten(r0) {
  let a = r0;
  for (const pass of REWRITE_PASSES) a = runSync(step(pass), a, { origin: r0 }).result.artifact;
  return a;
}
/** The join-order step with a fixed proposal (no planner): how an ineligible plan reaches the decision. */
const fixedStep = plan =>
  step(joinOrder, { relation: exact('query.result', 'origin'), also: [resultKept], params: plan });

test('every corpus query, bound or rewritten, through joinStep: proved by the normal form, confirmed by the differential', () => {
  let accepted = 0,
    proved = 0,
    reordered = 0;
  for (const schema of SCHEMAS) {
    const r0 = bound(schema, source(schema));
    for (const [stage, input] of [
      ['bound', r0],
      ['rewritten', rewritten(r0)],
    ]) {
      const r = runSync(joinStep(), input, { origin: r0, manager: new AnalysisManager() });
      const site = `${schema} (${stage})`;
      assert.ok(['accepted', 'unchanged'].includes(r.status), `${site}: ${r.status} ${r.evidence.reason}`);
      const [report] = r.certificate.steps;
      assert.equal(report.decided.by, 'query.join-order.dpccp@1');
      assert.deepEqual(report.decided.value, planJoins(input.value), `${site}: the decided plan`);
      if (r.status === 'unchanged') continue;
      accepted++;
      assert.deepEqual(r.certificate.relation, RELATION);
      assert.deepEqual([r.evidence.verdict, r.evidence.strength], ['holds', 'proved'], site);
      const [conforms, result] = r.result.evidence.parts;
      assert.deepEqual([conforms.claim, conforms.strength], ['query.join-order.conforms', 'proved']);
      const candidate = r.result.artifact;
      const differential = resultAgreesByQuery.run({
        before: input,
        candidate,
        origin: r0,
        relation: RELATION,
      });
      const agrees = new Map(differential.parts.map(d => [d.claim, d]));
      for (const e of result.parts) {
        assert.deepEqual(
          [e.verdict, e.strength, e.method],
          ['holds', 'proved', 'normal-form'],
          `${site} ${e.claim}`,
        );
        proved++;
        const d = agrees.get(e.claim);
        assert.deepEqual(
          [d.verdict, d.counts],
          ['holds', { unit: 'case', holds: 100, fails: 0, unknown: 0 }],
        );
      }
      // one derivation step per changed block; the correspondence maps the block's root to the new block
      for (const s of r.result.derivation.steps) {
        reordered++;
        assert.deepEqual(s.by, { decision: 'query.join-order' });
        assert.equal(s.consumes[0], s.produces[0], 'the block root keeps its id');
        const pairs = r.certificate.correspondence.entries.filter(e => e.from.includes(s.consumes[0]));
        assert.ok(pairs.length, `${site}: ${s.consumes[0]} has no correspondence`);
      }
      // the lowering with the cost planner, after the reordering
      const l = runSync(lowerStep(physicalPlanners.cost), candidate, {
        origin: r0,
        manager: new AnalysisManager(),
      });
      assert.equal(l.status, 'accepted', `${site}: lower ${l.evidence.reason}`);
      // IRWB-142: the planner is the lowering's decider (was: report.decision 'query.lower.cost')
      assert.equal(l.certificate.steps[0].decided.by, 'query.physical.cost@1');
      assert.equal(l.evidence.verdict, 'holds');
    }
  }
  // the binder's comma joins of every schema are reordered (conjuncts at the lowest covering join); after the
  // rewrites uni's department_load and every star query are (shop and graph keep their trees under their statistics)
  assert.deepEqual({ accepted, proved }, { accepted: 6, proved: 60 });
  assert.ok(reordered >= 10, `${reordered} blocks reordered`);
});

test('the planner leaves out the blocks it may not reorder, and the decision refuses them', () => {
  const schema = 'CREATE TABLE t (k INT NOT NULL, v INT); ';
  // arithmetic in a join condition: errors are strict, so a reordering may not move it onto other pairs
  const arith = bound(
    'a',
    `${schema} QUERY q AS SELECT a.k FROM t a JOIN t b ON a.k + 1 = b.k JOIN t c ON b.v = c.v;`,
  );
  const [block] = blocksOf(arith.value.queries[0], arith.value.catalog);
  assert.match(block.refusal, /can raise/);
  assert.deepEqual(planBlocks(arith.value), []);
  const r = runSync(fixedStep({ q: { [block.root]: block.tree } }), arith, { origin: arith });
  assert.equal(r.status, 'ineligible');
  assert.match(r.evidence.reason, /can raise/);

  // a block whose row order reaches the observation: the sort's keys no longer name every output column
  const sorted = bound(
    's',
    `${schema} QUERY q AS SELECT a.k, b.v FROM t a JOIN t b ON a.k = b.k ORDER BY a.k;`,
  );
  const q = sorted.value.queries[0];
  const sortId = Object.keys(q.nodes).find(id => q.nodes[id].op === 'sort');
  const partial = {
    ...sorted.value,
    queries: [
      {
        ...q,
        nodes: { ...q.nodes, [sortId]: { ...q.nodes[sortId], keys: q.nodes[sortId].keys.slice(0, 1) } },
      },
    ],
  };
  const ordered = createIRArtifact(logicalAdapter, 's', partial);
  const [b2] = blocksOf(partial.queries[0], partial.catalog);
  assert.match(b2.refusal, /order of its rows/);
  assert.deepEqual(planBlocks(partial), []);
  const flipped = { join: [...b2.tree.join].reverse() };
  const r2 = runSync(fixedStep({ q: { [b2.root]: flipped } }), ordered, { origin: ordered });
  assert.equal(r2.status, 'ineligible');
  // the same block under the binder's total sort is reorderable
  assert.equal(blocksOf(q, sorted.value.catalog)[0].refusal, undefined);
});

test('ineligible plans are refused: unknown query or block, malformed tree, a missing or repeated leaf', () => {
  const r0 = bound('uni', source('uni'));
  const a = rewritten(r0);
  const q = a.value.queries.find(q => q.name === 'department_load');
  const [block] = blocksOf(q, a.value.catalog);
  const leaves = block.leaves.map(leaf => ({ leaf }));
  const chain = ts => ts.reduce((t, x) => ({ join: [t, x] }));
  const cases = [
    [{ nobody: {} }, /unknown query nobody/],
    [{ department_load: { n1: { leaf: 'n1' } } }, /not the root of a block/],
    [{ department_load: { [block.root]: { join: [leaves[0]] } } }, /not a join tree/],
    [{ department_load: { [block.root]: { leaf: 'n1', join: [] } } }, /not a join tree/],
    [{ department_load: { [block.root]: chain(leaves.slice(1)) } }, /each of the block's 5 leaves once/],
    [
      { department_load: { [block.root]: chain([...leaves.slice(1), leaves[1]]) } },
      /each of the block's 5 leaves once/,
    ],
    [
      { department_load: { [block.root]: chain([...leaves.slice(1), { leaf: 'n12' }]) } },
      /a leaf of no block/,
    ],
  ];
  for (const [plan, reason] of cases) {
    const r = runSync(fixedStep(plan), a, { origin: r0 });
    assert.equal(r.status, 'ineligible', JSON.stringify(plan));
    assert.match(r.evidence.reason, reason);
  }
  // the planner's own plan for the same block is eligible and accepted
  const ok = runSync(fixedStep({ department_load: { [block.root]: chain(leaves) } }), a, { origin: r0 });
  assert.ok(['accepted', 'unchanged'].includes(ok.status), ok.evidence.reason);
});

test('conforms refuses a candidate whose block does not have the planned tree', () => {
  const r0 = bound('graph', source('graph'));
  const a = rewritten(r0);
  const q = a.value.queries.find(q => q.name === 'path3');
  const [block] = blocksOf(q, a.value.catalog);
  const [l, r] = block.tree.join;
  const swapped = { path3: { [block.root]: { join: [r, l] } } };
  const verdict = realizes(a.value, swapped);
  assert.deepEqual([verdict.verdict, verdict.strength], ['fails', 'proved']);
  assert.match(verdict.reason, /does not have the planned join tree/);
  assert.equal(realizes(a.value, { path3: { [block.root]: block.tree } }).verdict, 'holds');
  // and the decision applies the swapped tree: accepted, proved by the normal form
  const applied = runSync(fixedStep(swapped), a, { origin: r0 });
  assert.equal(applied.status, 'accepted');
  assert.deepEqual([applied.evidence.verdict, applied.evidence.strength], ['holds', 'proved']);
});
