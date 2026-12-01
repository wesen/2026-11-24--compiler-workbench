// IRWB-130 (Q1 lane Q-B): generated databases: reproducible by seed, every value of its column's type, NULL only in
// nullable columns, declared keys unique and not null; pools shared by compared columns and holding the constants;
// exhaustive small databases counted and complete.
import test from 'node:test';
import assert from 'node:assert/strict';
import { seededRandom } from '../../dist/framework/index.js';
import { databases, exhaustiveDatabases, pools } from '../../dist/query/generate.js';

const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const column = (name, type = 'int', nullable = false) => ({ name, type, nullable });
const catalog = {
  tables: {
    customers: { name: 'customers', columns: [column('id'), column('name', 'string'), column('city', 'string', true)], key: ['id'], stats },
    orders: { name: 'orders', columns: [column('id'), column('customer'), column('amount', 'float', true), column('day')], key: ['id'], stats },
    pairs: { name: 'pairs', columns: [column('x'), column('y'), column('ok', 'bool', true)], key: ['x', 'y'], stats },
  },
};
const col = id => ({ kind: 'col', id }),
  lit = value => ({ kind: 'lit', value }),
  cmp = (op, a, b) => ({ kind: 'cmp', op, args: [a, b] });
const module = {
  catalog,
  queries: [
    {
      name: 'q',
      root: 's',
      ordered: false,
      output: [{ name: 'n', id: 'c.name', type: 'string', nullable: false }],
      nodes: {
        c: { op: 'scan', table: 'customers', alias: 'c', columns: ['id', 'name', 'city'] },
        o: { op: 'scan', table: 'orders', alias: 'o', columns: ['id', 'customer', 'amount', 'day'] },
        j: { op: 'join', left: 'c', right: 'o', cond: cmp('=', col('o.customer'), col('c.id')) },
        s: { op: 'select', input: 'j', pred: { kind: 'and', args: [cmp('>=', col('o.day'), lit(30)), cmp('<>', col('c.city'), lit('Oslo'))] } },
      },
    },
  ],
};
const fits = (type, v) =>
  type === 'int' ? Number.isSafeInteger(v) : type === 'float' ? Number.isFinite(v) : typeof v === (type === 'string' ? 'string' : 'boolean');

test('databases are reproducible by seed and differ across seeds', () => {
  const a = databases(module, seededRandom(7), 50),
    b = databases(module, seededRandom(7), 50),
    c = databases(module, seededRandom(8), 50);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(a.length, 50);
});

test('every value fits its column; NULL only where nullable; keys unique and not null; sizes 0, 1, then up to 6', () => {
  const dbs = databases(module, seededRandom(1), 300);
  assert.ok(Object.values(dbs[0]).every(rows => rows.length === 0), 'case 0: every table empty');
  assert.ok(Object.values(dbs[1]).every(rows => rows.length === 1), 'case 1: one row per table');
  let nulls = 0,
    rows = 0;
  for (const db of dbs)
    for (const t of Object.values(catalog.tables)) {
      const keys = new Set();
      assert.ok(db[t.name].length <= 6);
      for (const row of db[t.name]) {
        rows++;
        t.columns.forEach((c, i) => {
          if (row[i] === null) {
            nulls++;
            assert.ok(c.nullable && !t.key.includes(c.name), `${t.name}.${c.name} is NULL`);
          } else assert.ok(fits(c.type, row[i]), `${t.name}.${c.name} = ${row[i]}`);
        });
        const key = JSON.stringify(t.key.map(k => row[t.columns.findIndex(c => c.name === k)]));
        assert.ok(!keys.has(key), `duplicate key ${key} in ${t.name}`);
        keys.add(key);
      }
    }
  assert.ok(nulls > 0 && rows > 1000, `${nulls} NULLs in ${rows} rows`);
  // the size spread: the drawn sizes reach both 0 and the bound
  const sizes = new Set(dbs.slice(2).map(db => db.customers.length));
  assert.ok(sizes.has(0) && sizes.has(6), [...sizes].join());
});

test('pools: compared columns share one pool; constants with ±1; FLOAT values whose sum depends on order, and -0', () => {
  const p = pools(module);
  assert.deepEqual(p.get('orders.customer'), p.get('customers.id'), 'a join condition shares the pool');
  for (const v of [29, 30, 31]) assert.ok(p.get('orders.day').includes(v), `day pool has ${v}`);
  assert.ok(!p.get('orders.id').includes(30), 'a constant goes to the column it is compared with');
  assert.ok(p.get('customers.city').includes('Oslo'));
  const f = p.get('orders.amount');
  assert.ok(f.includes(1e16) && f.includes(-1e16) && f.includes(0.1) && f.some(v => Object.is(v, -0)));
  assert.deepEqual(p.get('pairs.ok'), [false, true]);
  // joined orders draw customers that exist: in 300 cases, many orders match a customer
  const dbs = databases(module, seededRandom(3), 300);
  const matches = dbs.reduce((n, db) => n + db.orders.filter(o => db.customers.some(c => c[0] === o[1])).length, 0);
  assert.ok(matches > 100, `${matches} matching orders`);
});

test('exhaustive: every database of at most one row per table, NULL included, refused above the limit', () => {
  const small = {
    catalog: {
      tables: {
        r: { name: 'r', columns: [column('a'), column('b', 'int', true)], stats },
        s: { name: 's', columns: [column('c', 'string', true)], key: ['c'], stats },
      },
    },
    queries: [],
  };
  // pools: r.a {0, 1}; r.b {0, 1, NULL}; s.c {'a'} (a key: no NULL); so (1 + 2*3) * (1 + 1) = 14 databases
  const all = exhaustiveDatabases(small);
  assert.equal(all.length, 14);
  assert.equal(new Set(all.map(db => JSON.stringify(db))).size, 14, 'all distinct');
  assert.ok(all.every(db => db.r.length <= 1 && db.s.length <= 1));
  assert.ok(all.some(db => db.r.length === 1 && db.r[0][1] === null));
  assert.ok(!all.some(db => db.s.length === 1 && db.s[0][0] === null));
  assert.throws(() => exhaustiveDatabases(small, 10), /14 exceed the limit 10/);
  // the shop module: constants enlarge the pools, and the count is the product over the tables
  assert.throws(() => exhaustiveDatabases(module, 1000), /exceed/);
});
