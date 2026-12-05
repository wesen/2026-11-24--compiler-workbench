import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { seededRandom } from '../../dist/framework/index.js';
import { estimateQuery, planCost } from '../../dist/query/cost.js';
import { boundedColumns } from '../../dist/query/evaluate.js';
import { databases, exhaustiveDatabases, sampleDatabase } from '../../dist/query/generate.js';
import { compileQuery, explain, optimizeQuery, runQuery } from '../../dist/query/index.js';
import { fixedPlanners, floatSum, materialize, planners } from '../../dist/query/lower.js';
import { observeQuery, sameOutcomes } from '../../dist/query/observe.js';
import { columnTypes } from '../../dist/query/physical.js';

const corpus = new URL('../../corpus/query/', import.meta.url);
const schemas = readdirSync(corpus, { withFileTypes: true }).filter(entry => entry.isDirectory());

function strategy(certificate) {
  return certificate.choices.find(choice => choice.id === 'query.strategy');
}
// IRWB-142: one `query.strategy` choice per query (`eachPart`), each labelled with its query.
function strategies(certificate, queries) {
  const choices = certificate.choices.filter(choice => choice.id === 'query.strategy');
  assert.deepEqual(
    choices.map(choice => choice.part),
    queries.map(query => query.name),
  );
  return choices;
}
const partsOf = certificate => certificate.steps.find(step => step.parts).parts;

function joinShape(query, id = query.root) {
  const node = query.nodes[id];
  if ('alias' in node) return node.alias;
  if ('left' in node) return [joinShape(query, node.left), joinShape(query, node.right)];
  return joinShape(query, node.input);
}

function agreeOnCases({ origin, physical, certificate }, query, plan, cases) {
  const types = columnTypes(plan, physical.value.catalog);
  const running =
    certificate.relation.kind === 'within' &&
    Object.values(plan.nodes).some(node => node.op === 'hashagg' && floatSum(node, types));
  const bounded = running && boundedColumns(query, origin.value.catalog);
  const columns = () => bounded;
  for (const [i, db] of cases.entries()) {
    const expected = observeQuery(origin, query.name, db, running ? { columns, reference: true } : undefined);
    const actual = observeQuery(
      physical,
      query.name,
      db,
      running ? { columns, reference: false } : undefined,
    );
    assert.deepEqual(sameOutcomes([expected], [actual]), true, `${query.name}, database ${i}`);
  }
}

const inputs = schemas.map(({ name }) => ({
  name,
  source: readFileSync(new URL(name + '/main.sql', corpus), 'utf8'),
}));
const estimates = new Map();
function estimateFor(name, source) {
  if (!estimates.has(name)) estimates.set(name, optimizeQuery(compileQuery(source)));
  return estimates.get(name);
}

for (const { name, source } of inputs) {
  test(`${name}: end-to-end certificate, cost, correspondence and reference agreement`, () => {
    const result = estimateFor(name, source);
    const { origin, certificate, physical } = result;
    const { catalog, queries } = origin.value;
    assert.equal(origin.kind, 'query.logical');
    assert.equal(physical.kind, 'query.physical');
    assert.deepEqual(certificate.origin, { artifact: origin.id, revision: origin.revision });
    assert.deepEqual(certificate.result, { artifact: physical.id, revision: physical.revision });
    assert.equal(certificate.evidence.verdict, 'holds');
    assert.equal(certificate.evidence.strength, 'sampled');
    const { kind } = certificate.relation;
    assert.deepEqual(certificate.relation, {
      kind,
      observe: 'query.result',
      anchor: 'origin',
      ...(kind === 'within' && { bound: 'query.sum-running/binary64' }),
    });
    assert.ok(kind === 'exact' || kind === 'within');

    const choices = strategies(certificate, queries);
    assert.deepEqual(certificate.choices, optimizeQuery(origin).certificate.choices);
    let minima = 0;
    for (const [i, choice] of choices.entries()) {
      assert.deepEqual(
        choice.alternatives.map(alt => alt.name),
        ['optimizer', 'syntactic', 'naive'],
      );
      const totals = choice.alternatives.map(alt => {
        assert.equal(alt.status, 'accepted');
        return alt.observation.values[0];
      });
      const chosen = planCost(physical.value.queries[i], catalog).total;
      assert.equal(chosen, Math.min(...totals), choice.part);
      assert.equal(choice.chosen, choice.alternatives[totals.indexOf(chosen)].name);
      assert.ok(choice.comparisons.length > 0);
      assert.ok(choice.comparisons.every(evidence => evidence.strength === 'proved'));
      minima += chosen;
    }
    const estimated = physical.value.queries.reduce((sum, plan) => sum + planCost(plan, catalog).total, 0);
    assert.equal(estimated, minima);

    const binder = materialize(origin.value, fixedPlanners.naive(origin.value), 'binder').output;
    const perQuery = certificate.steps.at(-1);
    assert.equal(perQuery.id, 'query.per-query');
    const rewritten = perQuery.outcome.result.before.value;
    const syntactic = materialize(rewritten, planners.cost(rewritten), 'syntactic').output;
    const unrewrittenTotal = binder.queries.reduce((sum, query) => sum + planCost(query, catalog).total, 0);
    assert.ok(estimated <= unrewrittenTotal, `${name}: unrewritten binder module cost`);
    for (const { name: part, certificate: c } of partsOf(certificate)) {
      const lowering = c.steps.find(step => step.id === 'query.lower');
      const ordering = c.steps.find(step => step.id === 'query.join-order');
      assert.equal(lowering.status, 'accepted', part);
      assert.equal(lowering.evidence.strength, 'sampled');
      assert.ok(lowering.outcome.result.report.choice);
      if (ordering) {
        assert.ok(ordering.decided.value);
        if (ordering.status === 'accepted') assert.equal(ordering.evidence.strength, 'proved');
      }
    }
    const origins = new Set(certificate.correspondence.entries.flatMap(entry => entry.from));
    const destinations = new Set(certificate.correspondence.entries.flatMap(entry => entry.to));
    const generated = databases(origin.value, seededRandom(138), 100);
    for (const [i, query] of queries.entries()) {
      const plan = physical.value.queries[i];
      assert.equal(plan.name, query.name);
      for (const id of Object.keys(query.nodes)) assert.ok(origins.has(`${query.name}/${id}`));
      for (const id of Object.keys(plan.nodes)) assert.ok(destinations.has(`${query.name}/${id}`));
      const estimated = planCost(plan, catalog).total;
      assert.ok(estimated <= planCost(syntactic.queries[i], catalog).total, `${query.name}: syntactic order`);
      assert.ok(estimated <= planCost(binder.queries[i], catalog).total, `${query.name}: unrewritten binder`);
      agreeOnCases(result, query, plan, generated);

      const tables = [
        ...new Set(
          Object.values(query.nodes)
            .filter(node => node.op === 'scan')
            .map(node => node.table),
        ),
      ];
      if (tables.length <= 2) {
        const module = {
          catalog: { tables: Object.fromEntries(tables.map(table => [table, catalog.tables[table]])) },
          queries: [query],
        };
        agreeOnCases(result, query, plan, exhaustiveDatabases(module));
      }
    }
  });

  test(`${name}: counted work is deterministic and leaves meaning evidence separate`, () => {
    // Nested loops compare O(L × R) pairs. Scaling rows to 0.5% bounds the largest
    // original pair product (200,000 × 190,000) to 950,000 pairs.
    const scaled = source.replace(/\bROWS (\d+)/g, (_, rows) => `ROWS ${Math.ceil(Number(rows) / 200)}`);
    const origin = compileQuery(scaled);
    const result = optimizeQuery(origin, { cost: 'work' });
    const { certificate, physical } = result;
    const choices = strategies(certificate, origin.value.queries);
    assert.deepEqual(certificate.choices, optimizeQuery(origin, { cost: 'work' }).certificate.choices);
    const db = sampleDatabase(origin.value, seededRandom(1));
    // IRWB-142 (item 3): the record says what the work was counted on
    const rows = Object.entries(db)
      .map(([table, rows]) => `${table}=${rows.length}`)
      .join(', ');
    for (const [i, choice] of choices.entries()) {
      assert.equal(choice.cost.id, 'query.work');
      assert.deepEqual(choice.provenance, {
        generator: 'query.sample@1 (sampleDatabase)',
        seed: '1',
        rows,
        scale: 'catalog STATS rows',
      });
      assert.deepEqual(
        choice.alternatives.map(alt => alt.name),
        ['optimizer', 'syntactic', 'naive'],
      );
      const totals = choice.alternatives.map(alt => alt.observation.values[0]);
      const plan = physical.value.queries[i];
      const work = runQuery(physical, plan.name, db).work;
      assert.equal(work, Math.min(...totals), plan.name);
      assert.equal(choice.chosen, choice.alternatives[totals.indexOf(work)].name);
      assert.ok(choice.comparisons.every(evidence => evidence.strength === 'proved'));
    }
    assert.equal(certificate.evidence.verdict, 'holds');
    assert.equal(certificate.evidence.strength, 'sampled');
  });
}

test('at least five selected plans change the binder’s join tree', () => {
  let reordered = 0;
  for (const { name, source } of inputs) {
    const { origin, physical } = estimateFor(name, source);
    for (const [i, query] of origin.value.queries.entries())
      if (JSON.stringify(joinShape(query)) !== JSON.stringify(joinShape(physical.value.queries[i])))
        reordered++;
  }
  assert.ok(reordered >= 5, `${reordered} changed join trees`);
});

test('arrival-order float SUM keeps the origin bound and explain reports each revision and choice', () => {
  const origin = compileQuery(
    'CREATE TABLE t (x FLOAT); STATS t ROWS 3; QUERY q AS SELECT SUM(x) AS total FROM t;',
  );
  const result = optimizeQuery(origin);
  const { physical, certificate } = result;
  assert.deepEqual(certificate.relation, {
    kind: 'within',
    observe: 'query.result',
    anchor: 'origin',
    bound: 'query.sum-running/binary64',
  });
  const db = { t: [[1e16], [1], [-1e16]] };
  const [plan] = physical.value.queries;
  assert.equal(runQuery(physical, 'q', db).rows[0][plan.output[0].id], 0);
  agreeOnCases(result, origin.value.queries[0], plan, [db]);
  const printed = explain(result);
  assert.ok(printed.includes(origin.revision) && printed.includes(physical.revision));
  assert.match(printed, /hashagg.*sum\(t\.x\)/);
  assert.match(printed, /estimated work/);
  assert.match(printed, /Certificate\n.*"relation"/s);
  assert.match(printed, /Choices\n.*"query.strategy".*"observation"/s);
});

test('the work sample honors table sizes, NULL fractions and composite keys', () => {
  const origin = compileQuery(`
    CREATE TABLE t (k INT, j BOOL, label STRING, PRIMARY KEY (k, j));
    STATS t ROWS 4 NDV (k 2, j 2) NULLS (label 1) RANGE (k 1 2);
    QUERY q AS SELECT * FROM t;`);
  const db = sampleDatabase(origin.value, seededRandom(1));
  assert.equal(db.t.length, 4);
  assert.deepEqual(
    new Set(db.t.map(row => JSON.stringify(row))),
    new Set(['[1,true,null]', '[1,false,null]', '[2,true,null]', '[2,false,null]']),
  );
});

test('counted work ranks plans whose execution yields a checked SQL error', () => {
  const origin = compileQuery('CREATE TABLE t (x INT); QUERY q AS SELECT x + (9007199254740991 + 1) FROM t;');
  const result = optimizeQuery(origin, { cost: 'work' });
  assert.equal(result.certificate.evidence.verdict, 'holds');
  assert.deepEqual(
    strategy(result.certificate).alternatives.map(alt => alt.observation.values[0]),
    [2, 2, 2],
  );
  const db = sampleDatabase(origin.value, seededRandom(1));
  assert.deepEqual(observeQuery(result.physical, 'q', db), { kind: 'error', query: 'q', code: 'overflow' });
});

test('a NOT over a disjunction with UNKNOWN cannot pass rows', () => {
  const origin = compileQuery(`
    CREATE TABLE t (x INT);
    STATS t ROWS 8 NULLS (x 0.5) RANGE (x 1 4);
    QUERY q AS SELECT x FROM t WHERE NOT (x > 4 OR x = NULL);
  `);
  const [query] = origin.value.queries;
  const filter = Object.keys(query.nodes).find(id => query.nodes[id].op === 'select');
  assert.equal(estimateQuery(query, origin.value.catalog)[filter].rows, 0);
});

// IRWB-140 (census W3): the lowering of the reordered module is a decided step (the cost planner, reading the
// cardinality analysis through the run's manager, decides the physical operators and so the relation), not a choice
// of one alternative. The certificates keep the relation and the evidence strengths they had with the singleton
// proposer (recorded at r7w5-base by IRWB-140's probe 01).
const W3_RECORDED = {
  graph: [
    'exact',
    [
      'query.normalize:proved',
      'query.push-selections:proved',
      'query.prune-columns:proved',
      'query.lower:sampled',
    ],
  ],
  shop: [
    'within',
    [
      'query.normalize:proved',
      'query.push-selections:proved',
      'query.prune-columns:proved',
      'query.lower:sampled',
    ],
  ],
  star: [
    'exact',
    [
      'query.normalize:proved',
      'query.push-selections:proved',
      'query.prune-columns:proved',
      'query.join-order:proved',
      'query.lower:sampled',
    ],
  ],
  uni: [
    'exact',
    [
      'query.normalize:sampled',
      'query.push-selections:proved',
      'query.prune-columns:proved',
      'query.join-order:proved',
      'query.lower:sampled',
    ],
  ],
};
// IRWB-142 (item 1): the lowering is a plain `bind(planner, lower)` whose relation `query.lower` claims from the
// decided choice. Under the module-level choice the certificates keep exactly the relation and the evidence
// strengths recorded at the base; per query, the module's relation is the product of the queries' and its evidence
// is the rewrites' then one `query.per-query` part.
for (const { name, source } of inputs) {
  test(`${name}: the lowering is a plain bind, and the certificate keeps its relation and strengths`, () => {
    const origin = compileQuery(source);
    const { certificate } = optimizeQuery(origin, { choice: 'module' });
    assert.deepEqual(
      certificate.choices.map(choice => [choice.id, choice.alternatives.length]),
      [['query.strategy', 3]],
    );
    const [relation, parts] = W3_RECORDED[name];
    assert.equal(certificate.relation.kind, relation);
    assert.deepEqual([certificate.evidence.verdict, certificate.evidence.strength], ['holds', 'sampled']);
    assert.deepEqual(
      certificate.evidence.parts.map(part => `${part.claim}:${part.strength}`),
      parts,
    );
    const plain = value => JSON.parse(JSON.stringify(value));
    const lowering = certificate.steps.at(-1);
    assert.equal(lowering.id, 'query.lower');
    assert.equal(lowering.decided.by, 'query.physical.cost@1');
    assert.deepEqual(
      plain(lowering.decided.value),
      plain(planners.cost(lowering.outcome.result.before.value)),
    );

    const perQuery = estimateFor(name, source).certificate;
    assert.equal(perQuery.relation.kind, relation);
    assert.deepEqual(
      perQuery.evidence.parts.map(part => `${part.claim}:${part.strength}`),
      [...parts.filter(part => !/^query\.(join-order|lower):/.test(part)), 'query.per-query:sampled'],
    );
    let runningQueries = 0;
    for (const { name: query, certificate: c } of partsOf(perQuery)) {
      const step = c.steps.at(-1);
      assert.equal(step.id, 'query.lower', query);
      assert.equal(step.decided.by, `query.physical.${c.choices[0].chosen === 'naive' ? 'naive' : 'cost'}@1`);
      // the query's relation is the one its decided choice requires: within when a FLOAT sum is a hash aggregate
      const [q] = step.outcome.result.before.value.queries;
      const types = columnTypes(q, step.outcome.result.before.value.catalog);
      const running = Object.entries(q.nodes).some(
        ([id, node]) => step.decided.value[query][id]?.op === 'hashagg' && floatSum(node, types),
      );
      assert.equal(c.relation.kind, running ? 'within' : 'exact', query);
      assert.equal(step.outcome.result.relation, running ? 'tolerance' : 'exact');
      runningQueries += running;
    }
    assert.equal(runningQueries > 0, relation === 'within');
  });
}
