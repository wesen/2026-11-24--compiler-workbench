import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createIRArtifact, runSync, seededRandom, step } from '../../dist/framework/index.js';
import { bindQuery } from '../../dist/query/bind.js';
import { parseQuery } from '../../dist/query/parser.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { fixedPlanners, lower } from '../../dist/query/lower.js';
import { execute } from '../../dist/query/execute.js';
import { evaluateBounded, QueryError } from '../../dist/query/evaluate.js';
import { databases } from '../../dist/query/generate.js';
import { observe, sameOutcomes } from '../../dist/query/observe.js';

const bind = text => bindQuery(parseQuery(text));
function physical(m, name, planners = fixedPlanners) {
  const origin = createIRArtifact(logicalAdapter, 'test', m);
  // IRWB-142: the lowering's parameter is the physical choice itself
  const r = runSync(step(lower, { params: planners[name](m) }), origin, { origin });
  assert.equal(r.status, 'accepted', JSON.stringify(r.evidence));
  return r.result.artifact.value;
}
const corpus = new URL('../../corpus/query/', import.meta.url);
for (const dir of readdirSync(corpus, { withFileTypes: true }).filter(d => d.isDirectory())) {
  for (const name of ['naive', 'rule'])
    test(`${dir.name} / ${name}: every query on 100 generated databases`, () => {
      const m = bind(readFileSync(new URL(dir.name + '/main.sql', corpus), 'utf8'));
      const p = physical(m, name);
      // A different seed from the lowering obligation exercises new databases.
      const cases = databases(m, seededRandom(2), 100);
      for (const [i, q] of m.queries.entries()) {
        const plan = p.queries[i];
        for (const [j, db] of cases.entries()) {
          const ref = evaluateBounded(q, m.catalog, db);
          const { rows, work } = execute(plan, m.catalog, db);
          assert.ok(Number.isSafeInteger(work) && work >= 0);
          const bounded = Object.values(plan.nodes).some(n => n.op === 'hashagg') && ref.bounded.size > 0;
          const expected = observe(
            q,
            ref.rows,
            bounded ? { columns: ref.bounded, reference: ref } : undefined,
          );
          const actual = observe(plan, rows, bounded ? { columns: ref.bounded } : undefined);
          // Even in an ambiguous ordering, exactly equal results establish agreement for this case.
          if (expected.floats && !expected.floats.pairable)
            assert.deepEqual(observe(plan, rows), observe(q, ref.rows));
          else assert.equal(sameOutcomes([expected], [actual]), true, `${q.name}, database ${j}`);
        }
      }
    });
}

test('strict arithmetic residual on nonmatching keys and computed keys against an empty input', () => {
  const m = bind(
    'CREATE TABLE t (k INT, x INT); CREATE TABLE u (k INT); QUERY q AS SELECT t.x FROM t JOIN u ON t.k=u.k AND t.x*t.x>0; QUERY p AS SELECT t.x FROM t JOIN u ON t.x*t.x=u.k;',
  );
  const p = physical(m, 'rule');
  for (const q of p.queries) assert.ok(Object.values(q.nodes).some(n => n.op === 'hashjoin'));
  const db = { t: [[0, 2 ** 30]], u: [[1]] };
  for (const [i, q] of p.queries.entries()) {
    assert.throws(
      () => execute(q, p.catalog, db),
      e => e instanceof QueryError && e.code === 'overflow',
    );
    assert.throws(
      () => evaluateBounded(m.queries[i], m.catalog, db),
      e => e.code === 'overflow',
    );
    assert.deepEqual(execute(q, p.catalog, { ...db, u: [] }).rows, []);
  }
});

test('exact integer totals and FLOAT cancellation distinguish sorted and arrival-order SUM and AVG', () => {
  const m = bind(
    'CREATE TABLE t (i INT, f FLOAT); QUERY q AS SELECT SUM(i) AS i, SUM(f) AS f, AVG(f) AS a FROM t;',
  );
  const M = Number.MAX_SAFE_INTEGER;
  for (const name of ['naive', 'rule']) {
    const q = physical(m, name).queries[0];
    const result = execute(q, m.catalog, {
      t: [
        [M, 1e16],
        [2, 1],
        [-2, -1e16],
        [null, null],
      ],
    }).rows[0];
    assert.deepEqual(
      q.output.map(c => result[c.id]),
      [M, name === 'rule' ? 0 : 1, name === 'rule' ? 0 : 1 / 3],
    );
    assert.throws(
      () =>
        execute(q, m.catalog, {
          t: [
            [M, 0],
            [1, 0],
          ],
        }),
      e => e.code === 'overflow',
    );
    assert.throws(
      () =>
        execute(q, m.catalog, {
          t: [
            [0, Number.MAX_VALUE],
            [0, -Number.MAX_VALUE],
          ],
        }),
      e => e.code === 'overflow',
    );
  }
});

test('both hash build sides and merge preserve duplicate runs, composite keys, NULL and residuals', () => {
  const m = bind(
    'CREATE TABLE t (k INT, x INT, v INT); QUERY q AS SELECT a.v AS a, b.v AS b FROM t a JOIN t b ON b.k=a.k AND a.x=b.x AND a.v<>b.v;',
  );
  const db = {
    t: [
      [1, 1, 2],
      [1, 1, 3],
      [1, 1, 3],
      [1, null, 0],
      [1, null, 1],
      [2, 1, 0],
    ],
  };
  const ref = m.queries[0],
    expected = observe(ref, evaluateBounded(ref, m.catalog, db).rows);
  assert.equal(expected.rows.length, 4);
  for (const choice of [
    { op: 'hashjoin', build: 'left' },
    { op: 'hashjoin', build: 'right' },
    { op: 'mergejoin' },
  ]) {
    const plan = physical(m, 'test', { test: () => ({ q: { n3: choice } }) }).queries[0];
    assert.equal(plan.nodes.n3.keys.length, 2);
    const r = execute(plan, m.catalog, db);
    assert.deepEqual(observe(plan, r.rows), expected);
    assert.deepEqual(execute(plan, m.catalog, db), r);
  }
});

test('merge enforcers defer computed equality keys on empty pairs but explicit child sorts stay strict', () => {
  const m = bind(
    'CREATE TABLE t (k INT); CREATE TABLE u (k INT); QUERY q AS SELECT t.k FROM t JOIN u ON t.k*t.k=u.k;',
  );
  const plan = physical(m, 'merge', { merge: () => ({ q: { n3: { op: 'mergejoin' } } }) }).queries[0];
  const db = { t: [[2 ** 30]], u: [] };
  assert.deepEqual(execute(plan, m.catalog, db).rows, []);
  assert.throws(
    () => execute(plan, m.catalog, { ...db, u: [[1]] }),
    e => e.code === 'overflow',
  );
  const explicit = structuredClone(plan);
  delete explicit.nodes[explicit.nodes.n3.left].enforcer;
  assert.throws(
    () => execute(explicit, m.catalog, db),
    e => e.code === 'overflow',
  );
});
