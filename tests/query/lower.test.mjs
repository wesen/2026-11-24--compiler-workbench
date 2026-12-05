import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { once } from 'node:events';
import { createIRArtifact, exact, runSync, step } from '../../dist/framework/index.js';
import { bindQuery } from '../../dist/query/bind.js';
import { parseQuery } from '../../dist/query/parser.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { validatePhysical } from '../../dist/query/physical.js';

const bind = sql => bindQuery(parseQuery(sql));
const schema = 'CREATE TABLE t (k INT, v INT, x FLOAT); ';
const originOf = m => createIRArtifact(logicalAdapter, 'q', m);
const run = (term, m) => {
  const origin = originOf(m);
  return runSync(term, origin, { origin });
};

const mutants = [
  {
    name: 'hash probes with build key',
    query: 'SELECT a.v FROM t a JOIN t b ON a.k=b.k',
    from: 'key(row, buildLeft ? 1 : 0)',
    to: 'key(row, buildLeft ? 0 : 1)',
  },
  {
    name: 'hash groups each NULL separately',
    query: 'SELECT k, COUNT(*) AS n FROM t GROUP BY k',
    from: 'valuesKey(n.group.map(g => r[g]))',
    to: '(n.group.some(g => r[g] === null) ? Symbol() : valuesKey(n.group.map(g => r[g])))',
  },
  { name: 'sort ignores DESC', query: 'SELECT v FROM t ORDER BY v DESC', from: 'k.desc ? -c : c', to: 'c' },
  {
    name: 'sort drops visible tie breakers',
    query: 'SELECT k, v FROM t ORDER BY k',
    from: 'of n.keys.entries()',
    to: 'of n.keys.slice(0,1).entries()',
  },
  {
    name: 'limit consumes the unsorted prefix',
    query: 'SELECT v FROM t ORDER BY v LIMIT 1',
    from: 'rows.slice(0, n.count)',
    to: 'sorted(run(q.nodes[n.input].input).slice(0,n.count), q.nodes[n.input])',
  },
  {
    name: 'arrival-order FLOAT sum claims exact',
    query: 'SELECT SUM(x) AS s FROM t',
    planner: 'naive',
    from: 'floating && running ?',
    to: 'floating ?',
  },
];

if (!isMainThread && workerData?.mutant) {
  // Isolate the faulty executor and all module caches. The candidate stays a valid physical IR,
  // so it is the production meaning obligation, not a malformed-IR diagnostic, that refuses it.
  const mutant = workerData.mutant;
  const target = new URL('../../dist/query/execute.js', import.meta.url).href;
  const hook = registerHooks({
    load(url, ctx, next) {
      const result = next(url, ctx);
      if (url !== target) return result;
      const source = Buffer.from(result.source).toString();
      assert.equal(source.split(mutant.from).length, 2, 'one mutation site for ' + mutant.name);
      return { ...result, source: source.replace(mutant.from, mutant.to) };
    },
  });
  try {
    const { lowerStep, physicalPlanners } = await import('../../dist/query/lower.js');
    const m = bind(schema + 'QUERY q AS ' + mutant.query + ';');
    const result = run(lowerStep(physicalPlanners[mutant.planner ?? 'rule']), m);
    parentPort.postMessage({ status: result.status, evidence: result.evidence });
  } finally {
    hook.deregister();
  }
} else {
  const { lower, lowerStep, fixedPlanners, physicalPlanners } = await import('../../dist/query/lower.js');
  test('the actual aggregate and argument type determine the certified relation and sampled evidence', () => {
    for (const [expr, planner, kind] of [
      ['SUM(x)', 'naive', 'exact'],
      ['SUM(x)', 'rule', 'within'],
      ['AVG(x)', 'rule', 'within'],
      ['SUM(k)', 'rule', 'exact'],
      ['AVG(k)', 'rule', 'exact'],
      ['MIN(x)', 'rule', 'exact'],
      ['SUM(3.0)', 'rule', 'within'],
    ]) {
      const m = bind(schema + `QUERY q AS SELECT ${expr} AS a FROM t;`);
      const result = run(lowerStep(physicalPlanners[planner]), m);
      assert.equal(result.status, 'accepted');
      assert.deepEqual(
        result.certificate.relation,
        kind === 'within'
          ? { kind, observe: 'query.result', bound: 'query.sum-running/binary64', anchor: 'origin' }
          : { kind, observe: 'query.result', anchor: 'origin' },
      );
      assert.equal(result.certificate.evidence.strength, 'sampled');
      // IRWB-142: the planner decides the lowering's parameter (was: report.decision 'query.lower.<planner>')
      assert.equal(result.certificate.steps[0].decided.by, `query.physical.${planner}@1`);
      const plain = value => JSON.parse(JSON.stringify(value));
      assert.deepEqual(plain(result.certificate.steps[0].outcome.result.report), {
        choice: plain(fixedPlanners[planner](m)),
      });
    }
  });

  test('eligible rejects missing or illegal choices, absent equality and a stale claimed relation', () => {
    const m = bind(schema + 'QUERY q AS SELECT a.k FROM t a JOIN t b ON a.k>b.k;');
    for (const choice of [
      null,
      {},
      { q: {} },
      { q: { n3: { op: 'sortagg' } } },
      { q: { n3: { op: 'hashjoin', build: 'right' } } },
      { q: { n3: { op: 'mergejoin' } } },
      { q: { n3: { op: 'nljoin', build: 'left' } } },
      { q: { n3: { op: 'nljoin' }, n1: { op: 'hashagg' } } },
    ]) {
      const r = run(step(lower, { params: choice }), m);
      assert.equal(r.status, 'ineligible', JSON.stringify(choice));
    }
    const eq = bind(schema + 'QUERY q AS SELECT a.k FROM t a JOIN t b ON a.k=b.k;');
    assert.equal(
      run(step(lower, { params: { q: { n3: { op: 'hashjoin', build: 'other' } } } }), eq).status,
      'ineligible',
    );
    const floats = bind(schema + 'QUERY q AS SELECT SUM(x) AS s FROM t;');
    // IRWB-142: the claim follows the choice, so no choice is refused for its relation (was: lower('exact') with
    // the rule planner on a FLOAT sum ineligible); an explicit exact relation over-claims and the obligation refuses it
    assert.equal(
      run(step(lower, { params: fixedPlanners.rule(floats) }), floats).certificate.relation.kind,
      'within',
    );
    assert.equal(
      run(
        step(lower, { params: fixedPlanners.rule(floats), relation: exact('query.result', 'origin') }),
        floats,
      ).status,
      'rejected',
    );
    assert.equal(run(step(lower), m).status, 'ineligible');
    assert.equal(fixedPlanners.rule(m).q.n3.op, 'nljoin');
    assert.deepEqual(fixedPlanners.rule(eq).q.n3, { op: 'hashjoin', build: 'right' });
    assert.deepEqual(fixedPlanners.naive(eq).q.n3, { op: 'nljoin' });
  });

  test('merge and group enforcers retain node identities and reuse a provided ordering prefix', () => {
    const m = bind(
      schema + 'QUERY q AS SELECT a.k, COUNT(*) AS n FROM t a JOIN t b ON b.k=a.k GROUP BY a.k;',
    );
    const q = m.queries[0],
      agg = Object.keys(q.nodes).find(id => q.nodes[id].op === 'aggregate');
    // An existing longer sort supplies the left key, and the merge supplies the aggregate order.
    const col = id => ({ kind: 'col', id });
    const keys = ['a.k', 'a.v'].map(id => ({ expr: col(id), desc: false }));
    q.nodes.sorted = { op: 'sort', input: 'n1', keys };
    q.nodes.n3 = { ...q.nodes.n3, left: 'sorted' };
    const result = run(
      step(lower, { params: { q: { n3: { op: 'mergejoin' }, [agg]: { op: 'sortagg' } } } }),
      m,
    );
    assert.equal(result.status, 'accepted');
    const physical = result.result.artifact.value,
      pq = physical.queries[0];
    assert.equal(pq.nodes.n3.left, 'sorted');
    assert.equal(pq.nodes[agg].input, 'n3');
    const entries = result.certificate.correspondence.entries;
    for (const id of Object.keys(q.nodes))
      assert.ok(
        entries.some(e => e.relation === 'implements' && e.from[0] === 'q/' + id && e.to[0] === 'q/' + id),
        id,
      );
    assert.deepEqual(
      entries.filter(e => e.relation === 'enforces').map(e => [e.from, e.to]),
      [[[], ['q/' + pq.nodes.n3.right]]],
    );
    const broken = structuredClone(physical);
    broken.queries[0].nodes.sorted.keys[0].desc = true;
    assert.throws(() => validatePhysical(broken), /mergejoin needs sorted left input/);
    const swapped = structuredClone(physical);
    swapped.queries[0].nodes.n3.keys[0].reverse();
    assert.throws(() => validatePhysical(swapped), /join key outside left input/);
  });

  for (const mutant of mutants)
    test('differential refuses mutant: ' + mutant.name, async () => {
      const worker = new Worker(new URL(import.meta.url), { workerData: { mutant } });
      const exited = once(worker, 'exit');
      const [result] = await once(worker, 'message');
      assert.deepEqual(await exited, [0]);
      assert.equal(result.status, 'rejected', JSON.stringify(result));
      const witness = e => e.witness ?? e.parts?.map(witness).find(Boolean);
      const w = witness(result.evidence);
      assert.ok(w?.case?.t?.length, JSON.stringify(result.evidence));
      assert.match(w.reason, /query q:/);
    });
}
