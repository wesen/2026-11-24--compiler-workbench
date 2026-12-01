import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createIRArtifact } from '../../dist/framework/index.js';
import { bindQuery } from '../../dist/query/bind.js';
import { evaluate } from '../../dist/query/evaluate.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { parseQuery } from '../../dist/query/parser.js';
import { printLogicalQuery } from '../../dist/query/print.js';

function bind(source) {
  const module = bindQuery(parseQuery(source));
  createIRArtifact(logicalAdapter, 'binder-test', module);
  return module;
}

const schema = 'CREATE TABLE t (a INT NOT NULL, b FLOAT, c BOOL, d STRING);';

test('binds a catalog with primary keys, explicit statistics and defaults', () => {
  const {
    catalog: { tables },
  } = bind(`
    STATS t ROWS 12 RANGE (b -2.5 6) NDV (a 3) NULLS (b .25);
    CREATE TABLE t (a INT, b FLOAT NULL, PRIMARY KEY (a));
    CREATE TABLE u (a INT NOT NULL, b FLOAT, c BOOL, d STRING);
    QUERY q AS SELECT * FROM t AS alias;
  `);
  assert.deepEqual(tables.t, {
    name: 't',
    columns: [
      { name: 'a', type: 'int', nullable: false },
      { name: 'b', type: 'float', nullable: true },
    ],
    key: ['a'],
    stats: { rows: 12, ndv: { a: 3, b: 12 }, nulls: { a: 0, b: 0.25 }, range: { b: [-2.5, 6] } },
  });
  assert.deepEqual(tables.u.stats, {
    rows: 1,
    ndv: { a: 1, b: 1, c: 1, d: 1 },
    nulls: { a: 0, b: 0, c: 0, d: 0 },
    range: {},
  });
});

test('types three-valued expressions and integral FLOAT spellings', () => {
  const {
    queries: [q],
  } = bind(`${schema}
    QUERY q AS SELECT 3.0 AS three, a + 3e0 AS plus, a + NULL AS nullable_int, b > 0 AS maybe,
      FALSE AND c AS no, TRUE OR NULL AS yes, NOT c AS neg, d IS NOT NULL AS has_text, NULL AS bare
    FROM t WHERE NULL;
  `);
  assert.deepEqual(
    q.output.map(({ name, type, nullable }) => [name, type, nullable]),
    [
      ['three', 'float', false],
      ['plus', 'float', false],
      ['nullable_int', 'int', true],
      ['maybe', 'bool', true],
      ['no', 'bool', false],
      ['yes', 'bool', false],
      ['neg', 'bool', true],
      ['has_text', 'bool', false],
      ['bare', 'string', true],
    ],
  );
  // the IR carries an integral FLOAT literal's type (coordinator, after IRWB-129's report)
  assert.deepEqual(q.nodes.n3.exprs[0].expr, { kind: 'lit', value: 3, type: 'float' });
});

test('types aggregates for global and nonempty groups and places HAVING above aggregation', () => {
  const {
    queries: [global, grouped],
  } = bind(`${schema}
    QUERY g AS SELECT COUNT(NULL) AS z, SUM(a) AS s, SUM(NULL) + 1 AS n, AVG(a) AS mean,
      MAX(NULL) AS m FROM t HAVING COUNT(*) > 0;
    QUERY h AS SELECT a, SUM(a) AS s, SUM(b) AS f, MIN(a) AS least, MAX(d) AS longest
      FROM t GROUP BY a HAVING SUM(a) > 0 ORDER BY COUNT(*) DESC;
  `);
  const types = q => q.output.map(({ type, nullable }) => [type, nullable]);
  assert.deepEqual(types(global), [
    ['int', false],
    ['int', true],
    ['int', true],
    ['float', true],
    ['string', true],
  ]);
  assert.deepEqual(types(grouped), [
    ['int', false],
    ['int', false],
    ['float', true],
    ['int', false],
    ['string', true],
  ]);
  assert.equal(global.nodes.n3.op, 'select');
  assert.equal(global.nodes[global.nodes.n3.input].op, 'aggregate');
  assert.deepEqual(
    grouped.nodes.n2.aggs.map(agg => agg.fn),
    ['sum', 'sum', 'min', 'max', 'count*'],
  );
  assert.equal(grouped.nodes.n4.keys[0].expr.id, 'n2.count');
});

test('isolates DISTINCT output values and keeps ordinary ORDER BY input columns in scope', () => {
  const {
    queries: [plain, distinct],
  } = bind(`${schema}
    QUERY a AS SELECT a + 1 AS x FROM t ORDER BY x, b DESC, x + b LIMIT 3;
    QUERY b AS SELECT DISTINCT a + 1 AS x FROM t ORDER BY (t.a + 1) * 2 DESC;
  `);
  assert.deepEqual(
    plain.nodes.n2.exprs.map(e => e.id),
    ['n2.x', 't.b'],
  );
  assert.deepEqual(
    plain.nodes.n3.keys.map(k => [k.expr.id, k.desc]),
    [
      ['n2.x', false],
      ['t.b', true],
      [undefined, false],
      ['n2.x', false],
    ],
  );
  assert.deepEqual(plain.nodes.n4, { op: 'limit', input: 'n3', count: 3 });
  assert.deepEqual(
    distinct.nodes.n2.exprs.map(e => e.id),
    ['n2.x'],
  );
  assert.deepEqual(distinct.nodes.n3, { op: 'distinct', input: 'n2' });
  assert.deepEqual(distinct.nodes.n4.keys[0].expr.args[0], { kind: 'col', id: 'n2.x' });
});

test('keeps computed ids separate from scan columns and accepts record-like names', () => {
  const {
    queries: [q],
  } = bind(`
    CREATE TABLE __proto__ (__proto__ INT, a INT);
    QUERY constructor AS SELECT n2.a, n2.a + 1 AS a, n2.__proto__ FROM __proto__ n2 ORDER BY n2.a;
  `);
  assert.deepEqual(
    q.output.map(col => col.id),
    ['n2.a', 'n2.a_2', 'n2.__proto__'],
  );
  assert.deepEqual(
    q.nodes.n3.keys.map(key => key.expr.id),
    ['n2.a', 'n2.a', 'n2.a_2', 'n2.__proto__'],
  );
});

test('positions the requested table, column, grouping, aggregate and LIMIT diagnostics', () => {
  const cases = [
    ['SELECT a FROM missing', '26: unknown table missing'],
    ['SELECT z FROM t', '19: unknown column z'],
    ['SELECT a FROM t x, t y', '19: ambiguous column a'],
    ['SELECT a, COUNT(*) FROM t', '19: ungrouped column t.a'],
    ['SELECT a FROM t WHERE COUNT(*) > 0', '34: aggregate in WHERE'],
    ['SELECT a FROM t LIMIT 1', '28: LIMIT requires ORDER BY'],
  ];
  for (const [select, diagnostic] of cases) {
    assert.throws(() => bind(`${schema}\nQUERY q AS ${select};`), { message: `2:${diagnostic}` });
  }
});

test('rejects invalid scopes, types and DISTINCT keys with positioned messages', () => {
  const cases = [
    ['SELECT t.a FROM t AS x', /2:\d+: unknown column t\.a/],
    ['SELECT x.a FROM t x, t x', /2:\d+: duplicate table alias x/],
    ['SELECT x.a FROM t x, t y JOIN t z ON x.a = z.a', /2:\d+: unknown column x\.a/],
    ['SELECT SUM(COUNT(*)) FROM t', /2:\d+: nested aggregate/],
    ['SELECT SUM(d) FROM t', /2:\d+: SUM requires a numeric argument/],
    ['SELECT a FROM t WHERE b', /2:\d+: expected a boolean expression/],
    ['SELECT a FROM t WHERE a = d', /2:\d+: incompatible comparison types/],
    ['SELECT a + d FROM t', /2:\d+: expected numeric operands/],
    ['SELECT DISTINCT a FROM t ORDER BY b', /2:\d+: ORDER BY with DISTINCT must be determined/],
    ['SELECT DISTINCT 3.0 AS x FROM t ORDER BY 3 + 1', null],
  ];
  for (const [select, error] of cases) {
    const compile = () => bind(`${schema}\nQUERY q AS ${select};`);
    if (error) assert.throws(compile, error, select);
    else assert.deepEqual(compile().queries[0].nodes.n4.keys[0].expr.args[0], { kind: 'lit', value: 3 });
  }
});

const expected = {
  shop: `query revenue (ordered)  output: city ← c.city, n ← n5.n, revenue ← n5.revenue
n6   τ revenue DESC, city ASC, n ASC, revenue ASC
n5   └ γ group c.city; n = count(*), revenue = sum(o.amount)
n4     └ σ o.day >= 3 AND c.city <> 'Oslo'
n3       └ ⋈ o.customer = c.id
n1         ├ scan customers AS c (id, name, city)
n2         └ scan orders AS o (id, customer, amount, day)

query all_customers (bag)  output: id ← customers.id, name ← customers.name, city ← customers.city
n1   scan customers AS customers (id, name, city)

query cities (ordered)  output: city ← customers.city
n4   τ city ASC, city ASC
n3   └ δ
n2     └ π customers.city ← customers.city
n1       └ scan customers AS customers (id, name, city)

query top_orders (ordered)  output: id ← orders.id, amount ← orders.amount
n3   λ 3
n2   └ τ amount DESC, id ASC, amount ASC
n1     └ scan orders AS orders (id, customer, amount, day)

query priced (ordered)  output: id ← orders.id, price ← n2.price
n3   τ price - orders.day DESC, id ASC, id ASC, price ASC
n2   └ π orders.id ← orders.id, n2.price ← orders.amount * 2 + 3, orders.day ← orders.day
n1     └ scan orders AS orders (id, customer, amount, day)

query local_orders (bag)  output: name ← c.name, amount ← o.amount
n4   σ c.id = o.customer AND (c.city = 'Bergen' OR c.city IS NULL)
n3   └ ×
n1     ├ scan customers AS c (id, name, city)
n2     └ scan orders AS o (id, customer, amount, day)

query paid_summary (ordered)  output: customer ← o.customer, fees ← n5.fees, total ← n5.total, average ← n5.average
n7   τ total DESC, customer ASC, customer ASC, fees ASC, total ASC, average ASC
n6   └ σ n5.fees > 1
n5     └ γ group o.customer; fees = count(p.fee), total = sum(p.fee), average = avg(p.fee)
n4       └ σ p.settled
n3         └ ⋈ o.id = p.order_id
n1           ├ scan orders AS o (id, customer, amount, day)
n2           └ scan payments AS p (id, order_id, fee, settled)

query fee_extremes (bag)  output: lowest ← n2.lowest, highest ← n2.highest
n2   γ global; lowest = min(payments.fee), highest = max(payments.fee)
n1   └ scan payments AS payments (id, order_id, fee, settled)

query named_customers (bag)  output: name ← customers.name, has_city ← n3.has_city
n3   π customers.name ← customers.name, n3.has_city ← customers.city IS NOT NULL
n2   └ σ NOT customers.name = 'D''Arcy'
n1     └ scan customers AS customers (id, name, city)

query range_orders (ordered)  output: id ← orders.id, refund ← n3.refund
n4   τ orders.day ASC, orders.amount ASC, id ASC, refund ASC
n3   └ π orders.id ← orders.id, n3.refund ← 0 - orders.amount, orders.day ← orders.day, orders.amount ← orders.amount
n2     └ σ orders.amount < 10 OR orders.day <= 0
n1       └ scan orders AS orders (id, customer, amount, day)`,
  uni: `query active_students (bag)  output: id ← students.id, name ← students.name
n2   σ students.active = TRUE
n1   └ scan students AS students (id, name, active)

query unknown_status (bag)  output: id ← students.id, inactive ← n3.inactive
n3   π students.id ← students.id, n3.inactive ← NOT students.active
n2   └ σ students.active IS NULL
n1     └ scan students AS students (id, name, active)

query graded (bag)  output: student ← enrollment.student, course ← enrollment.course, grade ← enrollment.grade
n2   σ enrollment.grade IS NOT NULL
n1   └ scan enrollment AS enrollment (student, course, grade)

query names_by_course (ordered)  output: name ← s.name, title ← c.title
n6   τ title ASC, name DESC, name ASC, title ASC
n5   └ ⋈ e.course = c.id
n3     ├ ⋈ s.id = e.student
n1     │ ├ scan students AS s (id, name, active)
n2     │ └ scan enrollment AS e (student, course, grade)
n4     └ scan courses AS c (id, title, credits)

query course_stats (ordered)  output: course ← enrollment.course, enrolled ← n2.enrolled, graded ← n2.graded, score ← n2.score, low ← n2.low, high ← n2.high
n5   λ 5
n4   └ τ score DESC, course ASC, enrolled ASC, graded ASC, score ASC, low ASC, high ASC
n3     └ σ n2.score >= 3
n2       └ γ group enrollment.course; enrolled = count(*), graded = count(enrollment.grade), score = avg(enrollment.grade), low = min(enrollment.grade), high = max(enrollment.grade)
n1         └ scan enrollment AS enrollment (student, course, grade)

query distinct_credits (ordered)  output: doubled ← n2.doubled
n4   τ doubled + 1 ASC, doubled ASC
n3   └ δ
n2     └ π n2.doubled ← courses.credits * 2
n1       └ scan courses AS courses (id, title, credits)

query credits_by_student (ordered)  output: student ← e.student, credits ← n4.credits
n6   τ credits DESC, student ASC, credits ASC
n5   └ σ n4.credits >= 9
n4     └ γ group e.student; credits = sum(c.credits)
n3       └ ⋈ e.course = c.id
n1         ├ scan enrollment AS e (student, course, grade)
n2         └ scan courses AS c (id, title, credits)

query grade_report (ordered)  output: student ← e.student, grade ← e.grade, masked ← n2.masked, note ← n2.note
n3   τ grade DESC, student ASC, student ASC, grade ASC, masked ASC, note ASC
n2   └ π e.student ← e.student, e.grade ← e.grade, n2.masked ← FALSE AND e.grade > 3, n2.note ← NULL
n1     └ scan enrollment AS e (student, course, grade)

query department_load (ordered)  output: label ← d.label, n ← n11.n
n12  τ n DESC, label ASC, n ASC
n11  └ γ group d.label; n = count(*)
n10    └ σ o.year >= 2025 AND s.active
n9       └ ⋈ s.id = e.student
n7         ├ ⋈ e.course = c.id
n5         │ ├ ⋈ c.id = o.course
n3         │ │ ├ ⋈ o.department = d.id
n1         │ │ │ ├ scan departments AS d (id, label)
n2         │ │ │ └ scan offerings AS o (course, department, year)
n4         │ │ └ scan courses AS c (id, title, credits)
n6         │ └ scan enrollment AS e (student, course, grade)
n8         └ scan students AS s (id, name, active)

query threshold (ordered)  output: course ← enrollment.course, adjusted ← n3.adjusted
n5   λ 0
n4   └ τ adjusted ASC, enrollment.student ASC, course ASC, adjusted ASC
n3     └ π enrollment.course ← enrollment.course, n3.adjusted ← enrollment.grade + 0.25, enrollment.student ← enrollment.student
n2       └ σ enrollment.grade >= 2 AND NOT (enrollment.grade > 4 OR enrollment.grade = NULL)
n1         └ scan enrollment AS enrollment (student, course, grade)`,
  graph: `query outgoing (ordered)  output: src ← edges.src, degree ← n2.degree
n3   τ degree DESC, src ASC, degree ASC
n2   └ γ group edges.src; degree = count(*)
n1     └ scan edges AS edges (src, dst, weight)

query path2 (bag)  output: src ← a.src, dst ← b.dst
n4   σ a.src <> b.dst
n3   └ ⋈ a.dst = b.src
n1     ├ scan edges AS a (src, dst, weight)
n2     └ scan edges AS b (src, dst, weight)

query path3 (ordered)  output: src ← a.src, dst ← c.dst, weight ← n6.weight
n8   λ 8
n7   └ τ weight ASC, src ASC, dst ASC, weight ASC
n6     └ π a.src ← a.src, c.dst ← c.dst, n6.weight ← a.weight + b.weight + c.weight
n5       └ ⋈ b.dst = c.src
n3         ├ ⋈ a.dst = b.src
n1         │ ├ scan edges AS a (src, dst, weight)
n2         │ └ scan edges AS b (src, dst, weight)
n4         └ scan edges AS c (src, dst, weight)

query triangle (bag)  output: src ← a.src, dst ← a.dst, third ← b.dst
n6   σ a.src < a.dst AND a.dst < b.dst
n5   └ ⋈ b.dst = c.src AND c.dst = a.src
n3     ├ ⋈ a.dst = b.src
n1     │ ├ scan edges AS a (src, dst, weight)
n2     │ └ scan edges AS b (src, dst, weight)
n4     └ scan edges AS c (src, dst, weight)

query common_neighbors (ordered)  output: src ← a.src, other ← b.src, shared ← n5.shared
n7   τ shared DESC, src ASC, other ASC, shared ASC
n6   └ σ n5.shared >= 2
n5     └ γ group a.src, b.src; shared = count(*)
n4       └ σ a.src < b.src
n3         └ ⋈ a.dst = b.dst
n1           ├ scan edges AS a (src, dst, weight)
n2           └ scan edges AS b (src, dst, weight)

query two_hops_labeled (ordered)  output: start_label ← s.label, end_label ← t.label
n9   τ start_label ASC, end_label ASC, start_label ASC, end_label ASC
n8   └ σ s.visible AND t.visible
n7     └ ⋈ b.dst = t.id
n5       ├ ⋈ a.dst = b.src
n3       │ ├ ⋈ s.id = a.src
n1       │ │ ├ scan vertices AS s (id, label, visible)
n2       │ │ └ scan edges AS a (src, dst, weight)
n4       │ └ scan edges AS b (src, dst, weight)
n6       └ scan vertices AS t (id, label, visible)

query path6 (bag)  output: src ← a.src, dst ← f.dst
n11  ⋈ e.dst = f.src
n9   ├ ⋈ d.dst = e.src
n7   │ ├ ⋈ c.dst = d.src
n5   │ │ ├ ⋈ b.dst = c.src
n3   │ │ │ ├ ⋈ a.dst = b.src
n1   │ │ │ │ ├ scan edges AS a (src, dst, weight)
n2   │ │ │ │ └ scan edges AS b (src, dst, weight)
n4   │ │ │ └ scan edges AS c (src, dst, weight)
n6   │ │ └ scan edges AS d (src, dst, weight)
n8   │ └ scan edges AS e (src, dst, weight)
n10  └ scan edges AS f (src, dst, weight)

query visible_pairs (bag)  output: start_id ← a.id, end_id ← b.id
n4   σ (a.visible OR b.visible) AND a.id < b.id AND a.label IS NOT NULL
n3   └ ×
n1     ├ scan vertices AS a (id, label, visible)
n2     └ scan vertices AS b (id, label, visible)

query endpoint_weights (ordered)  output: src ← edges.src, heaviest ← n3.heaviest, total ← n3.total
n5   τ heaviest DESC, src ASC, src ASC, heaviest ASC, total ASC
n4   └ σ n3.total > -1.25
n3     └ γ group edges.src; heaviest = max(edges.weight), total = sum(edges.weight)
n2       └ σ edges.weight IS NOT NULL
n1         └ scan edges AS edges (src, dst, weight)

query labels (bag)  output: label ← vertices.label
n4   δ
n3   └ π vertices.label ← vertices.label
n2     └ σ NOT vertices.visible OR vertices.label IS NULL
n1       └ scan vertices AS vertices (id, label, visible)`,
};

for (const [project, trees] of Object.entries(expected)) {
  test(`validates and prints all ${project} plans in post-order`, () => {
    const file = new URL(`../../corpus/query/${project}/main.sql`, import.meta.url);
    const { queries } = bind(readFileSync(file, 'utf8'));
    assert.equal(queries.map(printLogicalQuery).join('\n\n'), trees);
    for (const query of queries) {
      const postorder = [];
      function visit(id) {
        const node = query.nodes[id];
        if ('left' in node) {
          visit(node.left);
          visit(node.right);
        }
        if ('input' in node) visit(node.input);
        postorder.push(id);
      }
      visit(query.root);
      assert.deepEqual(
        postorder,
        postorder.map((_, i) => `n${i + 1}`),
        query.name,
      );
    }
  });
}

test('an integral FLOAT literal keeps its type through the IR: 3.0 * a is FLOAT arithmetic (coordinator, after IRWB-129)', () => {
  const module = bind(`${schema} QUERY q AS SELECT 3.0 * a AS x FROM t;`);
  const [q] = module.queries;
  assert.deepEqual(
    q.output.map(c => [c.name, c.type]),
    [['x', 'float']],
  );
  const lits = Object.values(q.nodes).flatMap(n =>
    n.op === 'project' ? n.exprs.map(e => e.expr.args?.[0]) : [],
  );
  assert.deepEqual(lits, [{ kind: 'lit', value: 3, type: 'float' }]);
  // as INT arithmetic, 3 * 2^52 leaves the safe integers and the evaluator reports overflow; as FLOAT it is exact
  const rows = evaluate(q, module.catalog, { t: [[2 ** 52, null, null, null]] });
  assert.deepEqual(
    rows.map(r => r[q.output[0].id]),
    [3 * 2 ** 52],
  );
});
