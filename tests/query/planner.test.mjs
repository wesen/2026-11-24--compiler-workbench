// IRWB-135 (Q1 lane Q-E2): the cost model and the planners. DPccp's enumeration emits every csg-cmp pair once; on
// generated blocks of two to five tables the dynamic program's tree costs the minimum over every join tree of its
// search space, each tree rebuilt by the join-order decision, lowered by the cost planner and costed by planCost;
// no cross product on a connected block; the greedy fallback is valid and never beats the dynamic program; the cost
// table with every node's true row count equals the executor's counted work; the estimator on the guide's example;
// the cardinality analysis cached by revision.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AnalysisManager,
  canonical,
  createIRArtifact,
  runSync,
  seededRandom,
  step,
} from '../../dist/framework/index.js';
import { bindQuery } from '../../dist/query/bind.js';
import { cardinality, estimateModule, planCost, selectivity } from '../../dist/query/cost.js';
import { QueryError } from '../../dist/query/evaluate.js';
import { execute } from '../../dist/query/execute.js';
import { databases } from '../../dist/query/generate.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { materialize, planners } from '../../dist/query/lower.js';
import { parseQuery } from '../../dist/query/parser.js';
import { REWRITE_PASSES } from '../../dist/query/passes.js';
import {
  csgCmpPairs,
  MARGIN,
  physicalChoice,
  planBlock,
  planBlocks,
  planJoins,
} from '../../dist/query/planner.js';
import { blocksOf, joinStep, rebuild, treeLeaves } from '../../dist/query/reorder.js';

const SCHEMAS = ['shop', 'uni', 'graph', 'star'];
const artifact = (id, m) => createIRArtifact(logicalAdapter, id, m);
/** The module after Q-D's four rewrite passes, and its origin. */
function rewritten(id, sql) {
  const r0 = artifact(id, bindQuery(parseQuery(sql)));
  let a = r0;
  for (const pass of REWRITE_PASSES) a = runSync(step(pass), a, { origin: r0 }).result.artifact;
  return { r0, a };
}
const corpus = schema => rewritten(schema, readFileSync(`corpus/query/${schema}/main.sql`, 'utf8'));
const physical = m => materialize(m, physicalChoice(m), 'cost', 'p').output;
/** The estimated cost of every query of `m` with `trees` as its join orders, lowered by the cost planner. */
const costWith = (m, plan) => {
  const p = physical(rebuild(m, plan).module);
  return Object.fromEntries(p.queries.map(q => [q.name, planCost(q, p.catalog).total]));
};
const close = (a, b) => Math.abs(a - b) <= MARGIN * Math.max(Math.abs(a), Math.abs(b));

// ---------- DPccp's enumeration ----------

const bit = i => 1 << i;
const graphs = {
  chain: n => Array.from({ length: n }, (_, i) => (i > 0 ? bit(i - 1) : 0) | (i < n - 1 ? bit(i + 1) : 0)),
  star: n => Array.from({ length: n }, (_, i) => (i === 0 ? ((1 << n) - 1) & ~1 : 1)),
  clique: n => Array.from({ length: n }, (_, i) => ((1 << n) - 1) & ~bit(i)),
  cycle: n =>
    Array.from({ length: n }, (_, i) => bit((i + 1) % n) | bit((i + n - 1) % n)).map((m, i) => m & ~bit(i)),
};
/** The closed formulas of Moerkotte and Neumann (VLDB 2006) for the number of csg-cmp pairs. */
const formula = {
  chain: n => (n ** 3 - n) / 6,
  star: n => (n - 1) * 2 ** (n - 2),
  clique: n => (3 ** n - 2 ** (n + 1) + 1) / 2,
};
function connected(adj, set) {
  if (!set) return false;
  let seen = set & -set;
  for (;;) {
    let next = seen;
    for (let v = 0; v < adj.length; v++) if (seen & bit(v)) next |= adj[v] & set;
    if (next === seen) return seen === set;
    seen = next;
  }
}
/** Brute force: unordered pairs of disjoint, connected, adjacent vertex sets. */
function bruteCcp(adj) {
  const n = adj.length,
    pairs = new Set();
  for (let a = 1; a < 1 << n; a++)
    for (let b = a + 1; b < 1 << n; b++) {
      if (a & b || !connected(adj, a) || !connected(adj, b)) continue;
      let touch = false;
      for (let v = 0; v < n; v++) if (a & bit(v) && adj[v] & b) touch = true;
      if (touch) pairs.add(`${a},${b}`);
    }
  return pairs;
}

test("DPccp's enumeration emits every csg-cmp pair exactly once (chain, star, clique, cycle; 2 to 8 vertices)", () => {
  for (const [name, make] of Object.entries(graphs))
    for (let n = 2; n <= 8; n++) {
      const adj = make(n);
      const emitted = csgCmpPairs(adj).map(([a, b]) => (a < b ? `${a},${b}` : `${b},${a}`));
      const expected = bruteCcp(adj);
      assert.equal(new Set(emitted).size, emitted.length, `${name} ${n}: a pair emitted twice`);
      assert.deepEqual(new Set(emitted), expected, `${name} ${n}`);
      if (formula[name]) assert.equal(emitted.length, formula[name](n), `${name} ${n}: the closed formula`);
    }
});

// ---------- generated blocks ----------

/**
 * A block of `k` tables `t0..t{k-1}` (aliases x0..), random statistics, and conjuncts: a random spanning tree of
 * equality edges when `connected` (else the edges of two or three components), extra equality and non-equality edges,
 * one-table selections, and sometimes a conjunct reading three tables (applied where it is covered).
 */
function generatedBlock(random, k, connectedGraph) {
  const pick = n => Math.floor(random() * n);
  const tables = Array.from({ length: k }, (_, i) => {
    const rows = 1 + pick(5000);
    return {
      ddl: `CREATE TABLE t${i} (a INT NOT NULL, b INT NOT NULL, c INT);`,
      stats: `STATS t${i} ROWS ${rows} NDV (a ${1 + pick(rows)}, b ${1 + pick(rows)}, c ${1 + pick(50)}) NULLS (c 0.${pick(4)}) RANGE (c 0 100);`,
    };
  });
  const conj = [];
  const components = connectedGraph ? 1 : Math.min(k, 2 + pick(2));
  const component = i => (connectedGraph ? 0 : i % components);
  for (let i = 1; i < k; i++) {
    const peers = Array.from({ length: i }, (_, j) => j).filter(j => component(j) === component(i));
    if (peers.length) conj.push(`x${peers[pick(peers.length)]}.a = x${i}.b`);
  }
  for (let e = pick(k); e > 0; e--) {
    const i = pick(k),
      j = pick(k);
    if (i !== j && component(i) === component(j))
      conj.push(random() < 0.5 ? `x${i}.b = x${j}.a` : `x${i}.c < x${j}.c`);
  }
  for (let i = 0; i < k; i++) if (random() < 0.5) conj.push(`x${i}.c < ${pick(100)}`);
  if (k >= 3 && connectedGraph && random() < 0.3) conj.push(`(x0.a = x1.b OR x2.c = 1)`);
  const from = Array.from({ length: k }, (_, i) => `t${i} x${i}`).join(', ');
  const where = conj.length ? ` WHERE ${conj.join(' AND ')}` : '';
  return `${tables.map(t => t.ddl).join('\n')}\n${tables.map(t => t.stats).join('\n')}\nQUERY q AS SELECT x0.a FROM ${from}${where};`;
}

/** Every unordered binary tree over the leaves. */
function* allTrees(leaves) {
  if (leaves.length === 1) {
    yield { leaf: leaves[0] };
    return;
  }
  const [first, ...rest] = leaves;
  for (let m = 0; m < 1 << rest.length; m++) {
    if (m === (1 << rest.length) - 1) continue;
    const a = [first, ...rest.filter((_, i) => m & bit(i))],
      b = rest.filter((_, i) => !(m & bit(i)));
    for (const ta of allTrees(a)) for (const tb of allTrees(b)) yield { join: [ta, tb] };
  }
}
/**
 * The search space, stated independently of the planner: a join is allowed when a conjunct reading exactly two
 * tables crosses it, or when its sides hold tables of different components of the graph of those conjuncts.
 */
function inSpace(block, tree) {
  const idx = l => block.leaves.indexOf(l);
  const edges = block.conjuncts.filter(c => treeBits(c.reads) === 2).map(c => c.reads);
  const comp = block.leaves.map((_, i) => {
    let seen = bit(i);
    for (let grown = true; grown; ) {
      grown = false;
      for (const e of edges)
        if (e & seen && (e & seen) !== e) {
          seen |= e;
          grown = true;
        }
    }
    return seen;
  });
  let ok = true;
  (function walk(t) {
    if ('leaf' in t) return bit(idx(t.leaf));
    const a = walk(t.join[0]),
      b = walk(t.join[1]);
    const crossed = edges.some(e => e & a && e & b);
    const across = block.leaves.some((_, i) => a & bit(i) && (b & ~comp[i]) !== 0);
    if (!crossed && !across) ok = false;
    return a | b;
  })(tree);
  return ok;
}
function treeBits(m) {
  let k = 0;
  for (; m; m &= m - 1) k++;
  return k;
}

const BLOCKS = (() => {
  const random = seededRandom(135);
  const out = [];
  for (let k = 2; k <= 5; k++)
    for (const connectedGraph of [true, false])
      for (let i = 0; i < (k === 2 && !connectedGraph ? 2 : 6); i++) {
        const { a } = rewritten(`b${k}${connectedGraph}${i}`, generatedBlock(random, k, connectedGraph));
        const q = a.value.queries[0];
        const [block] = blocksOf(q, a.value.catalog);
        out.push({ k, connectedGraph, m: a.value, q, block });
      }
  return out;
})();

test('on generated blocks of 2 to 5 tables the dynamic program costs the minimum over every join tree (brute force)', () => {
  let trees = 0;
  for (const { k, m, q, block } of BLOCKS) {
    assert.equal(block.leaves.length, k);
    const est = estimateModule(m)[q.name];
    const dp = planBlock(q, block, est);
    assert.ok(inSpace(block, dp.tree), `${q.name}: the planner's tree is outside its search space`);
    const dpCost = costWith(m, { q: { [block.root]: dp.tree } }).q;
    let min = Infinity;
    for (const t of allTrees(block.leaves)) {
      if (!inSpace(block, t)) continue;
      trees++;
      min = Math.min(min, costWith(m, { q: { [block.root]: t } }).q);
    }
    assert.ok(close(dpCost, min), `k=${k}: dynamic program ${dpCost} against brute force ${min}`);
    // the planner's own figure is the lowered plan's cost of the block's nodes (its joins, selections and scans)
    const rebuilt = rebuild(m, { q: { [block.root]: dp.tree } }).module;
    const [after] = blocksOf(rebuilt.queries[0], m.catalog);
    const nodes = planCost(physical(rebuilt).queries[0], m.catalog).nodes;
    const own = [...after.interior, ...after.leaves].reduce((s, id) => s + nodes[id].cost, 0);
    assert.ok(close(dp.cost, own), `k=${k}: the planner's ${dp.cost} against the plan's ${own}`);
  }
  // 885 trees with seed 135: a lower bound, so that a generator that degenerates is noticed
  assert.ok(trees >= 800, `${trees} trees enumerated`);
});

test('no cross product in a connected block: every join of the planned block applies a conjunct', () => {
  let joins = 0;
  for (const { m, q, block, connectedGraph } of BLOCKS) {
    if (!connectedGraph) continue;
    const tree = planBlock(q, block, estimateModule(m)[q.name]).tree;
    const out = rebuild(m, { q: { [block.root]: tree } }).module.queries[0];
    const [after] = blocksOf(out, m.catalog);
    for (const id of after.interior) {
      const n = out.nodes[id];
      if (n.op !== 'join') continue;
      joins++;
      assert.ok(!(n.cond.kind === 'lit' && n.cond.value === true), `${q.name}/${id}: a cross product`);
    }
  }
  // the corpus's blocks, as planned
  for (const schema of SCHEMAS) {
    const { a } = corpus(schema);
    const plan = planJoins(a.value);
    const out = rebuild(a.value, plan).module;
    for (const q of out.queries)
      for (const b of blocksOf(q, out.catalog))
        for (const id of b.interior)
          if (q.nodes[id].op === 'join') {
            joins++;
            assert.ok(
              !(q.nodes[id].cond.kind === 'lit' && q.nodes[id].cond.value === true),
              `${q.name}/${id}`,
            );
          }
  }
  assert.ok(joins >= 80, `${joins} joins`); // 85 with seed 135
});

test('the greedy fallback: valid on blocks above the limit, never cheaper than the dynamic program below it', () => {
  // below the limit: forced greedy is a tree of the same space, so never cheaper
  for (const { m, q, block } of BLOCKS) {
    const est = estimateModule(m)[q.name];
    const dp = planBlock(q, block, est),
      greedy = planBlock(q, block, est, { dpLimit: 0 });
    assert.ok(inSpace(block, greedy.tree));
    assert.ok(greedy.cost >= dp.cost * (1 - MARGIN), `${q.name}: greedy ${greedy.cost} < dp ${dp.cost}`);
  }
  // 10 tables: the dynamic program; 11 and 14: greedy, in a scrambled FROM order whose left-deep tree has cross
  // products, so the binder's tree is not kept; the step is accepted and proved by the normal form
  const random = seededRandom(7);
  for (const k of [10, 11, 14]) {
    const order = Array.from({ length: k }, (_, i) => i);
    for (let i = k - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const ddl = Array.from(
      { length: k },
      (_, i) =>
        `CREATE TABLE t${i} (a INT NOT NULL, b INT NOT NULL);\nSTATS t${i} ROWS ${10 + Math.floor(random() * 1000)} NDV (a ${1 + Math.floor(random() * 10)});`,
    ).join('\n');
    const chain = Array.from({ length: k - 1 }, (_, i) => `x${i}.b = x${i + 1}.a`).join(' AND ');
    const from = order.map(i => `t${i} x${i}`).join(', ');
    const { r0, a } = rewritten(`g${k}`, `${ddl}\nQUERY q AS SELECT x0.a FROM ${from} WHERE ${chain};`);
    const [p] = planBlocks(a.value);
    assert.equal(p.leaves, k);
    assert.equal(p.method, k <= 10 ? 'dpccp' : 'greedy', `${k} tables`);
    const r = runSync(joinStep(), a, { origin: r0, manager: new AnalysisManager() });
    assert.equal(r.status, 'accepted', `${k}: ${r.evidence.reason}`);
    assert.deepEqual([r.evidence.verdict, r.evidence.strength], ['holds', 'proved']);
    const [after] = blocksOf(r.result.artifact.value.queries[0], a.value.catalog);
    assert.deepEqual(treeLeaves(after.tree).sort(), [...after.leaves].sort());
    for (const id of after.interior) {
      const n = r.result.artifact.value.queries[0].nodes[id];
      if (n.op === 'join') assert.ok(!(n.cond.kind === 'lit' && n.cond.value === true), `${k}: ${id}`);
    }
  }
});

test('the cost table with every node’s true row count equals the executor’s counted work (corpus, four planners)', () => {
  const merge = m => {
    const c = planners.rule(m);
    return Object.fromEntries(
      Object.entries(c).map(([q, nodes]) => [
        q,
        Object.fromEntries(
          Object.entries(nodes).map(([id, x]) => [
            id,
            x.op === 'hashjoin' ? { op: 'mergejoin' } : x.op === 'hashagg' ? { op: 'sortagg' } : x,
          ]),
        ),
      ]),
    );
  };
  let compared = 0;
  for (const schema of SCHEMAS) {
    const { r0, a } = corpus(schema);
    const ordered = runSync(joinStep(), a, { origin: r0, manager: new AnalysisManager() });
    const m = (ordered.result?.artifact ?? a).value;
    const dbs = databases(m, seededRandom(3), 25);
    for (const [name, choice] of [
      ['naive', planners.naive(m)],
      ['rule', planners.rule(m)],
      ['cost', planners.cost(m)],
      ['merge', merge(m)],
    ]) {
      const p = materialize(m, choice, name, 'p').output;
      for (const q of p.queries)
        for (const db of dbs) {
          let work;
          try {
            work = execute(q, p.catalog, db).work;
          } catch (e) {
            if (e instanceof QueryError) continue;
            throw e;
          }
          const rows = new Map();
          const rowsOf = id => {
            if (!rows.has(id)) rows.set(id, execute({ ...q, root: id }, p.catalog, db).rows.length);
            return rows.get(id);
          };
          assert.equal(planCost(q, p.catalog, rowsOf).total, work, `${schema} ${name} ${q.name}`);
          compared++;
        }
    }
  }
  assert.ok(compared > 2500, `${compared} executions compared`);
});

test("the estimator on the guide's worked example (2.3): 2.67 customers kept, 6 orders kept", () => {
  const sql = `CREATE TABLE customers (id INT NOT NULL, name STRING NOT NULL, city STRING, PRIMARY KEY (id));
CREATE TABLE orders (id INT NOT NULL, customer INT NOT NULL, amount INT NOT NULL, day INT NOT NULL, PRIMARY KEY (id));
STATS customers ROWS 5 NDV (city 3) NULLS (city 0.2);
STATS orders ROWS 8 NDV (day 5) RANGE (day 2 6);
QUERY revenue AS SELECT c.city, COUNT(*) AS n, SUM(o.amount) AS revenue
FROM customers c JOIN orders o ON o.customer = c.id WHERE o.day >= 3 AND c.city <> 'Oslo'
GROUP BY c.city ORDER BY revenue DESC;`;
  const { a } = rewritten('shop', sql);
  const q = a.value.queries[0];
  const est = estimateModule(a.value).revenue;
  const sel = id =>
    Object.entries(q.nodes).find(([, n]) => n.op === 'select' && JSON.stringify(n.pred).includes(id))[0];
  assert.ok(Math.abs(est[sel('c.city')].rows - 0.8 * (2 / 3) * 5) < 1e-12, `${est[sel('c.city')].rows}`);
  assert.equal(est[sel('o.day')].rows, 6);
  // the table's rows: TRUE, NULL comparisons, IS NULL, OR, NOT, and the 1/3 of anything else
  const cols = { 'c.city': { ndv: 3, nulls: 0.2 }, 'o.day': { ndv: 5, nulls: 0, range: [2, 6] } };
  const col = id => ({ kind: 'col', id });
  const lit = value => ({ kind: 'lit', value });
  const cmp = (op, x, y) => ({ kind: 'cmp', op, args: [x, y] });
  assert.equal(selectivity(lit(true), cols), 1);
  assert.equal(selectivity(cmp('=', col('c.city'), lit(null)), cols), 0);
  assert.equal(selectivity({ kind: 'isnull', arg: col('c.city'), negated: false }, cols), 0.2);
  assert.equal(selectivity(cmp('<=', lit(4), col('o.day')), cols), 0.5); // mirrored to o.day >= 4
  assert.ok(Math.abs(selectivity({ kind: 'or', args: [lit(true), lit(false)] }, cols) - 1) < 1e-15);
  assert.equal(selectivity(cmp('<', col('c.city'), col('o.day')), cols), 1 / 3);
});

test('the cardinality analysis is cached by revision; joinStep reads it through the run’s manager (needs)', () => {
  const { r0, a } = corpus('uni');
  const manager = new AnalysisManager();
  const first = manager.analyseSync(cardinality, a);
  const again = manager.analyseSync(cardinality, a);
  assert.equal(again.key, first.key);
  assert.equal(again.generation, first.generation);
  assert.equal(canonical(first.value), canonical(estimateModule(a.value)));
  assert.notEqual(manager.analyseSync(cardinality, r0).key, first.key);
  // IRWB-140 (census F1, D3): the planner declares `cardinality` as a need, and the chain computes it through the
  // run's manager, which already holds it for `a`: the run reads the cached record, and decides the same plan as the
  // estimates computed directly
  const viaManager = runSync(joinStep(), a, { origin: r0, manager });
  assert.equal(manager.analyseSync(cardinality, a).generation, first.generation, 'not recomputed');
  assert.deepEqual(
    viaManager.certificate.steps[0].decided.value,
    planJoins(a.value, estimateModule(a.value)),
  );
  const fresh = new AnalysisManager();
  const direct = runSync(joinStep(), a, { origin: r0, manager: fresh });
  assert.ok(fresh.hasAnalysis(cardinality, a), 'the run computed the need through its manager');
  assert.deepEqual(viaManager.certificate.steps[0].decided, direct.certificate.steps[0].decided);
  // a decider with needs and no manager is an error, as a transformation with needs is
  assert.throws(
    () => runSync(joinStep(), a, { origin: r0 }),
    /Decider query\.join-order\.dpccp needs an analysis manager/,
  );
});
