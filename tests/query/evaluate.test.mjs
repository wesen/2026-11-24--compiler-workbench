// IRWB-130 (Q1 lane Q-B): the definitional interpreter on hand-built plans and hand-computed results, the guide's
// worked example (IRWB-123 section 2.3) among them; NULL in predicates, grouping and DISTINCT; aggregates over empty
// input; ORDER BY with NULLs; overflow as an outcome; exact float sums with their bounds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createIRArtifact } from '../../dist/framework/index.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { boundedColumns, evaluate, evaluateBounded, QueryError } from '../../dist/query/evaluate.js';

const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const column = (name, type = 'int', nullable = false) => ({ name, type, nullable });
const shop = {
  tables: {
    customers: { name: 'customers', columns: [column('id'), column('name', 'string'), column('city', 'string', true)], key: ['id'], stats },
    orders: { name: 'orders', columns: ['id', 'customer', 'amount', 'day'].map(n => column(n)), key: ['id'], stats },
  },
};
const col = id => ({ kind: 'col', id }),
  lit = value => ({ kind: 'lit', value }),
  cmp = (op, a, b) => ({ kind: 'cmp', op, args: [a, b] }),
  arith = (op, a, b) => ({ kind: 'arith', op, args: [a, b] });
const out = (id, type = 'int', nullable = false, name = id) => ({ name, id, type, nullable });
const query = (root, nodes, output, ordered = false) => ({ name: 'q', root, nodes, output, ordered });
/** The plan is valid (Q0's validator), and its result as arrays of output values. */
function rows(q, catalog, db) {
  createIRArtifact(logicalAdapter, 'test', { catalog, queries: [q] });
  return evaluate(q, catalog, db).map(r => q.output.map(c => r[c.id]));
}
const bag = xs => [...xs].map(r => JSON.stringify(r)).sort();

// the guide's section 2.3: database, and the bound plan r0
const shopDb = {
  customers: [[1, 'Ana', 'Bergen'], [2, 'Bo', 'Oslo'], [3, 'Cy', 'Bergen'], [4, 'Di', null], [5, 'Eve', 'Tromsø']],
  orders: [[10, 1, 5, 2], [11, 1, 7, 4], [12, 2, 3, 5], [13, 3, 4, 3], [14, 3, 6, 6], [15, 4, 9, 5], [16, 9, 2, 4], [17, 5, 8, 3]],
};
const scanC = { op: 'scan', table: 'customers', alias: 'c', columns: ['id', 'name', 'city'] };
const scanO = { op: 'scan', table: 'orders', alias: 'o', columns: ['id', 'customer', 'amount', 'day'] };
const revenue = query(
  'n6',
  {
    n1: scanC,
    n2: scanO,
    n3: { op: 'join', left: 'n1', right: 'n2', cond: cmp('=', col('o.customer'), col('c.id')) },
    n4: { op: 'select', input: 'n3', pred: { kind: 'and', args: [cmp('>=', col('o.day'), lit(3)), cmp('<>', col('c.city'), lit('Oslo'))] } },
    n5: { op: 'aggregate', input: 'n4', group: ['c.city'], aggs: [{ id: 'n5.n', fn: 'count*' }, { id: 'n5.revenue', fn: 'sum', arg: col('o.amount') }] },
    n6: { op: 'sort', input: 'n5', keys: [{ expr: col('n5.revenue'), desc: true }, { expr: col('c.city'), desc: false }, { expr: col('n5.n'), desc: false }] },
  },
  [out('c.city', 'string', true, 'city'), out('n5.n', 'int', false, 'n'), out('n5.revenue', 'int', true, 'revenue')],
  true,
);

test("the guide's worked example: [(Bergen, 3, 17), (Tromsø, 1, 8)]", () => {
  assert.deepEqual(rows(revenue, shop, shopDb), [['Bergen', 3, 17], ['Tromsø', 1, 8]]);
});

test('join, then selection: an order without a customer disappears; NULL <> Oslo is unknown and drops the row', () => {
  const q = query(
    's',
    { n1: scanC, n2: scanO, j: { op: 'join', left: 'n1', right: 'n2', cond: cmp('=', col('o.customer'), col('c.id')) }, s: { op: 'select', input: 'j', pred: cmp('<>', col('c.city'), lit('Oslo')) } },
    [out('o.id')],
  );
  assert.deepEqual(rows(q, shop, shopDb).flat().sort(), [10, 11, 13, 14, 17]);
  // the product (join on TRUE) has |c| * |o| rows
  const p = query('j', { n1: scanC, n2: scanO, j: { op: 'join', left: 'n1', right: 'n2', cond: lit(true) } }, [out('c.id'), out('o.id')]);
  assert.equal(rows(p, shop, shopDb).length, 40);
});

const t1 = { tables: { t: { name: 't', columns: [column('a', 'int', true), column('b', 'int', true), column('f', 'float', true), column('s', 'string', true)], stats } } };
const scanT = { op: 'scan', table: 't', alias: 't', columns: ['a', 'b', 'f', 's'] };
const tDb = { t: [[1, 10, 0.5, 'x'], [null, 20, null, 'y'], [1, null, 1.5, null], [2, 30, -0, 'x'], [null, 40, 2, null]] };

test('GROUP BY treats NULLs as one group; COUNT(*), COUNT, SUM, MIN, MAX, AVG skip NULL inputs', () => {
  const q = query(
    'g',
    {
      t: scanT,
      g: {
        op: 'aggregate',
        input: 't',
        group: ['t.a'],
        aggs: [
          { id: 'g.n', fn: 'count*' },
          { id: 'g.c', fn: 'count', arg: col('t.b') },
          { id: 'g.sum', fn: 'sum', arg: col('t.b') },
          { id: 'g.min', fn: 'min', arg: col('t.s') },
          { id: 'g.max', fn: 'max', arg: col('t.b') },
          { id: 'g.avg', fn: 'avg', arg: col('t.b') },
        ],
      },
    },
    [out('t.a', 'int', true), out('g.n'), out('g.c'), out('g.sum', 'int', true), out('g.min', 'string', true), out('g.max', 'int', true), out('g.avg', 'float', true)],
  );
  assert.deepEqual(bag(rows(q, t1, tDb)), bag([[1, 2, 1, 10, 'x', 10, 10], [null, 2, 2, 60, 'y', 40, 30], [2, 1, 1, 30, 'x', 30, 30]]));
});

test('aggregates over an empty input: no grouping gives one row (COUNT 0, SUM NULL); grouping gives none', () => {
  const aggs = [{ id: 'g.n', fn: 'count*' }, { id: 'g.sum', fn: 'sum', arg: col('t.b') }, { id: 'g.avg', fn: 'avg', arg: col('t.b') }];
  const output = [out('g.n'), out('g.sum', 'int', true), out('g.avg', 'float', true)];
  const whole = query('g', { t: scanT, g: { op: 'aggregate', input: 't', group: [], aggs } }, output);
  assert.deepEqual(rows(whole, t1, { t: [] }), [[0, null, null]]);
  const grouped = query('g', { t: scanT, g: { op: 'aggregate', input: 't', group: ['t.a'], aggs } }, output);
  assert.deepEqual(rows(grouped, t1, { t: [] }), []);
  // all-NULL input: SUM is NULL, COUNT(e) is 0
  const counted = query('g', { t: scanT, g: { op: 'aggregate', input: 't', group: [], aggs: [...aggs, { id: 'g.c', fn: 'count', arg: col('t.b') }] } }, [...output, out('g.c')]);
  assert.deepEqual(rows(counted, t1, { t: [[1, null, null, null]] }), [[1, null, null, 0]]);
});

test('DISTINCT: one copy of each row, NULL equal to NULL, -0 equal to 0; COUNT(DISTINCT e)', () => {
  const p = { op: 'project', input: 't', exprs: [{ id: 'p.a', expr: col('t.a') }, { id: 'p.s', expr: col('t.s') }] };
  const q = query('d', { t: scanT, p, d: { op: 'distinct', input: 'p' } }, [out('p.a', 'int', true), out('p.s', 'string', true)]);
  const db = { t: [[1, 0, 0, 'x'], [1, 1, 0, 'x'], [null, 0, 0, null], [null, 1, 0, null], [2, 0, 0, null]] };
  assert.deepEqual(bag(rows(q, t1, db)), bag([[1, 'x'], [null, null], [2, null]]));
  const pf = { op: 'project', input: 't', exprs: [{ id: 'p.f', expr: col('t.f') }] };
  const zeros = query('d', { t: scanT, p: pf, d: { op: 'distinct', input: 'p' } }, [out('p.f', 'float', true)]);
  assert.equal(rows(zeros, t1, { t: [[0, 0, 0, 'x'], [0, 0, -0, 'x']] }).length, 1);
  const cd = query('g', { t: scanT, g: { op: 'aggregate', input: 't', group: [], aggs: [{ id: 'g.c', fn: 'count', arg: col('t.s'), distinct: true }] } }, [out('g.c')]);
  assert.deepEqual(rows(cd, t1, tDb), [[2]]);
});

test('ORDER BY: NULL first ascending, last descending, later keys break ties; LIMIT takes the first rows', () => {
  const sort = (desc, input = 't') => ({ op: 'sort', input, keys: [{ expr: col('t.a'), desc }, { expr: col('t.b'), desc: false }] });
  const output = [out('t.a', 'int', true), out('t.b', 'int', true)];
  assert.deepEqual(rows(query('o', { t: scanT, o: sort(false) }, output, true), t1, tDb), [[null, 20], [null, 40], [1, null], [1, 10], [2, 30]]);
  assert.deepEqual(rows(query('o', { t: scanT, o: sort(true) }, output, true), t1, tDb), [[2, 30], [1, null], [1, 10], [null, 20], [null, 40]]);
  assert.deepEqual(rows(query('l', { t: scanT, o: sort(true), l: { op: 'limit', input: 'o', count: 2 } }, output, true), t1, tDb), [[2, 30], [1, null]]);
});

test('σ_p(E) ⊎ σ_{NOT p}(E) loses the rows where p is unknown (probe 04)', () => {
  const p = cmp('=', col('t.a'), lit(1));
  const part = pred => rows(query('s', { t: scanT, s: { op: 'select', input: 't', pred } }, [out('t.a', 'int', true)]), t1, tDb).length;
  assert.equal(part(p) + part({ kind: 'not', arg: p }), 3);
  assert.equal(tDb.t.length, 5);
  // IS NULL is never unknown
  assert.equal(part({ kind: 'isnull', arg: col('t.a'), negated: false }) + part({ kind: 'isnull', arg: col('t.a'), negated: true }), 5);
});

test('overflow is a QueryError: INT arithmetic and SUM outside the safe integers; FLOAT only outside the finite range', () => {
  const big = { t: [[2 ** 52, 4, 2 ** 52, 'x']] };
  const project = (expr, type) => query('p', { t: scanT, p: { op: 'project', input: 't', exprs: [{ id: 'p.x', expr }] } }, [out('p.x', type, true)]);
  assert.throws(() => rows(project(arith('*', col('t.a'), col('t.b')), 'int'), t1, big), e => e instanceof QueryError && e.code === 'overflow');
  // the same values in a FLOAT column: 2^54 is a float
  assert.deepEqual(rows(project(arith('*', col('t.f'), lit(4)), 'float'), t1, big), [[2 ** 54]]);
  assert.throws(() => rows(project(arith('*', col('t.f'), lit(1e300)), 'float'), t1, { t: [[0, 0, 1e300, 'x']] }), e => e.code === 'overflow');
  const sum = query('g', { t: scanT, g: { op: 'aggregate', input: 't', group: [], aggs: [{ id: 'g.s', fn: 'sum', arg: col('t.a') }] } }, [out('g.s', 'int', true)]);
  assert.throws(() => rows(sum, t1, { t: [[2 ** 52, 0, 0, 'x'], [2 ** 52, 0, 0, 'x']] }), e => e.code === 'overflow');
  // the INT sum is exact, so the order of rows does not decide overflow: 2^53 - 1 + 1 - 1 is safe
  assert.deepEqual(rows(sum, t1, { t: [[2 ** 53 - 1, 0, 0, 'x'], [1, 0, 0, 'x'], [-1, 0, 0, 'x']] }), [[2 ** 53 - 1]]);
});

test('errors are strict: FALSE AND an overflowing comparison still raises; NULL arithmetic is NULL', () => {
  const pred = { kind: 'and', args: [lit(false), cmp('>', arith('*', col('t.a'), col('t.b')), lit(0))] };
  const q = query('s', { t: scanT, s: { op: 'select', input: 't', pred } }, [out('t.a', 'int', true)]);
  assert.throws(() => rows(q, t1, { t: [[2 ** 52, 4, 0, 'x']] }), e => e.code === 'overflow');
  assert.deepEqual(rows(q, t1, { t: [[null, 4, 0, 'x']] }), []);
});

test('a FLOAT SUM is exact whatever the row order, and carries a bound every summation order satisfies', () => {
  const sum = query('g', { t: scanT, g: { op: 'aggregate', input: 't', group: [], aggs: [{ id: 'g.s', fn: 'sum', arg: col('t.f') }, { id: 'g.m', fn: 'avg', arg: col('t.f') }] } }, [out('g.s', 'float', true), out('g.m', 'float', true)]);
  const values = [1e16, 1, -1e16, 0.1, 0.1, 0.1];
  const db = xs => ({ t: xs.map(f => [0, 0, f, 'x']) });
  const ev = evaluateBounded(sum, t1, db(values));
  assert.deepEqual([...boundedColumns(sum, t1)].sort(), ['g.m', 'g.s']);
  assert.deepEqual([...ev.bounded].sort(), ['g.m', 'g.s']);
  assert.equal(ev.claim, true);
  const [row] = ev.rows;
  assert.equal(row['g.s'], 1.3);
  assert.deepEqual(rows(sum, t1, db([...values].reverse())), [[1.3, 1.3 / 6]]);
  // every running sum in some order lies within the bound (a few orders; the bound holds for all of them)
  const { 'g.s': es, 'g.m': em } = ev.bound(row);
  for (const order of [values, [...values].reverse(), [1, 1e16, 0.1, -1e16, 0.1, 0.1]]) {
    const s = order.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(s - row['g.s']) <= es, `${s} within ${es} of ${row['g.s']}`);
    assert.ok(Math.abs(s / 6 - row['g.m']) <= em);
  }
  // an INT SUM carries no bound
  const isum = query('g', { t: scanT, g: { op: 'aggregate', input: 't', group: [], aggs: [{ id: 'g.s', fn: 'sum', arg: col('t.a') }] } }, [out('g.s', 'int', true)]);
  assert.equal(boundedColumns(isum, t1).size, 0);
});

test('a bounded column read by HAVING or an undecided sort makes the bounds no claim; a decided sort keeps it', () => {
  const agg = { op: 'aggregate', input: 't', group: ['t.s'], aggs: [{ id: 'g.s', fn: 'sum', arg: col('t.f') }] };
  const output = [out('t.s', 'string', true), out('g.s', 'float', true)];
  const having = query('h', { t: scanT, g: agg, h: { op: 'select', input: 'g', pred: cmp('>', col('g.s'), lit(1)) } }, output);
  assert.equal(evaluateBounded(having, t1, tDb).claim, false);
  const sorted = query('o', { t: scanT, g: agg, o: { op: 'sort', input: 'g', keys: [{ expr: col('g.s'), desc: false }, { expr: col('t.s'), desc: false }] } }, output, true);
  // sums 0.5 + -0 (x), NULL (y), 1.5 + 2 (NULL): far apart, so the order is decided
  assert.equal(evaluateBounded(sorted, t1, tDb).claim, true);
  // two sums equal: their order rests on the bounded column
  assert.equal(evaluateBounded(sorted, t1, { t: [[0, 0, 0.1, 'x'], [0, 0, 0.1, 'y']] }).claim, false);
});
