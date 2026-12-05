import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { W } from './helpers.mjs';
const { createWb, kindOf, planData, planHistory } = W;
import { compileQuery, optimizeQuery } from '../../dist/query/index.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { physicalAdapter } from '../../dist/query/physical.js';
import { compileTix } from '../../dist/tensor/index.js';
import { scheduleAdapter } from '../../dist/tensor/schedule.js';
import { lowerSchedule } from '../../dist/tensor/strategy.js';

const source = readFileSync('corpus/query/star/main.sql', 'utf8');
const { origin, physical, certificate } = optimizeQuery(compileQuery(source));
const history = planHistory(origin, certificate);

function checkForest(artifact, adapter) {
  const rows = planData(artifact, adapter);
  const entities = [...adapter.entities(artifact.value)];
  assert.deepEqual(
    rows
      .filter(r => !r.reference)
      .map(r => r.id)
      .sort(),
    entities.map(e => e.id).sort(),
  );
  const roots = new Set(entities.map(e => e.id));
  const edges = [...adapter.relations(artifact.value)].filter(e => e.category === 'dependency');
  for (const edge of edges) roots.delete(edge.to);
  assert.deepEqual(new Set(rows.filter(r => r.depth === 0).map(r => r.id)), roots);

  const ancestors = [],
    children = new Map(),
    seen = new Set();
  for (const row of rows) {
    assert.equal(row.label, adapter.describe(artifact.value, row.id).label);
    assert.equal(row.reference, seen.has(row.id));
    assert.deepEqual(row.attributes, entities.find(e => e.id === row.id).attributes);
    if (row.depth) children.get(ancestors[row.depth - 1]).push(row.id);
    ancestors[row.depth] = row.id;
    if (!row.reference) children.set(row.id, []);
    seen.add(row.id);
  }
  for (const [id, actual] of children) {
    const ordered = edges.filter(e => e.from === id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    assert.deepEqual(
      actual,
      ordered.map(e => e.to),
    );
  }
  return rows;
}

test('each published query revision renders a dependency forest including shared references', () => {
  assert.deepEqual(
    history.revisions.map(r => r.artifact),
    [
      origin,
      ...certificate.steps
        .filter(s => s.status === 'accepted' && s.outcome.result.changed)
        .map(s => s.outcome.result.artifact),
    ],
  );
  for (const { artifact } of history.revisions) {
    const rows = checkForest(artifact, artifact.kind === physical.kind ? physicalAdapter : logicalAdapter);
    assert.ok(rows.some(r => r.reference));
  }
});

test('certificate data preserves step evidence, composed relation and all strategy choices', () => {
  assert.deepEqual(
    history.panel.steps,
    certificate.steps.map(({ id, status, evidence }) => ({ id, status, evidence })),
  );
  assert.deepEqual(history.panel.relation, certificate.relation);
  assert.deepEqual(history.panel.choices, certificate.choices);
  const strategy = history.panel.choices.find(c => c.id === 'query.strategy');
  assert.ok(strategy.comparisons.length && strategy.alternatives.every(a => a.observation.values.length));
});

test('selecting an origin join or its physical implementation traces across revisions', () => {
  const last = history.revisions.length - 1;
  const join = [...logicalAdapter.entities(origin.value)].find(
    e => e.kind === 'join' && e.id.startsWith('coast_formats/'),
  ).id;
  const implementing = history.related(last, join, false);
  assert.deepEqual(
    new Set(implementing),
    new Set(certificate.correspondence.entries.filter(e => e.from.includes(join)).flatMap(e => e.to)),
  );
  const target = implementing.find(id => physicalAdapter.resolve(physical.value, id).kind.endsWith('join'));
  assert.ok(target, join);
  assert.ok(history.related(last, target, true).includes(join));
  assert.deepEqual(history.related(0, join, false), [join]);
});

test('a Tix matmul schedule renders through the same adapter projection', () => {
  const fn = compileTix(readFileSync('corpus/tensor/matmul/main.tix', 'utf8')).current.value.functions[0];
  const artifact = lowerSchedule(fn, true);
  assert.ok(checkForest(artifact, scheduleAdapter).length > 0);
});

test('SQL projects expose revisions and a sample and emit the Typed open and edit events', () => {
  function exercise(files, path) {
    const wb = createWb({ projects: [{ id: 'demo', files }] });
    const events = [];
    wb.on('*', (event, payload) => events.push({ event, ...payload }));
    const p = wb.projects.open('demo');
    const first = p.program;
    p.files.write(path, files[path] + '\n');
    assert.notEqual(p.program, first);
    assert.equal(p.program.status, 'ok');
    return { p, events };
  }
  const sql = exercise({ 'main.sql': source }, 'main.sql');
  const typed = exercise({ 'main.typed': 'function f(x: i32): i32 { return x; }' }, 'main.typed');
  assert.deepEqual(
    sql.events,
    typed.events.map(e => (e.event === 'files' ? { ...e, path: 'main.sql', kind: 'query' } : e)),
  );
  assert.deepEqual(
    sql.events.map(e => e.event),
    ['program', 'files', 'program'],
  );
  assert.equal(kindOf('main.sql'), 'query');
  assert.deepEqual(sql.p.sources(), ['main.sql']);
  assert.deepEqual(sql.p.program.origin, origin);
  assert.deepEqual(sql.p.plan.revisions.at(-1).artifact, physical);
  assert.deepEqual(sql.p.plan.panel, history.panel);
  assert.deepEqual(sql.p.plan.samples.find(s => s.name === 'coast_formats').rows, [['a', 3]]);
  assert.ok(sql.p.plan.rows(0, 'coast_formats').some(r => r.attributes.estimate > 0));
});

test('SQL files follow manifest order and recover from a failed source edit', () => {
  const files = {
    'a.sql': 'QUERY ids AS SELECT id FROM t;',
    'z.sql': 'CREATE TABLE t (id INT);',
    'project.json': JSON.stringify({ sources: ['z.sql'] }),
  };
  const wb = createWb({ projects: [{ id: 'split', files }] });
  const p = wb.projects.open('split');
  assert.deepEqual(p.sources(), ['z.sql', 'a.sql']);
  assert.equal(p.program.status, 'ok');
  p.files.write('a.sql', 'QUERY');
  assert.ok(p.planError);
  assert.equal(p.plan, undefined);
  p.files.write('a.sql', files['a.sql']);
  assert.equal(p.program.status, 'ok');
});

test('plan estimates display three significant digits and retain their numeric values', () => {
  const entity = [...logicalAdapter.entities(origin.value)][0].id;
  for (const [estimate, expected] of [
    [1041.6666666666665, '1.04e+3'],
    [0.00123456, '0.00123'],
    [9.996, '10.0'],
    [0, '0.00'],
  ]) {
    const [row] = planData(origin, logicalAdapter, {
      roots: [entity],
      estimates: new Map([[entity, estimate]]),
    });
    assert.equal(row.estimateText, expected);
    assert.equal(row.attributes.estimate, estimate);
  }
});

test('the certificate names the alternatives in each comparison claim', () => {
  const index = history.panel.choices.findIndex(choice => choice.id === 'query.strategy');
  assert.deepEqual(history.panel.comparisonClaims[index], [
    'syntactic faster than optimizer',
    'naive faster than optimizer',
  ]);

  const choice = history.panel.choices[index];
  const [incumbent, challenger] = choice.alternatives;
  const { key } = incumbent.observation;
  const tied = W.certificateData({
    ...certificate,
    choices: [
      {
        ...choice,
        alternatives: [incumbent, { ...challenger, observation: incumbent.observation }],
        comparisons: [
          { ...choice.comparisons[0], claim: `faster:${key}:${key}`, detail: { keys: [key, key] } },
        ],
      },
    ],
  });
  assert.deepEqual(tied.comparisonClaims, [['syntactic faster than optimizer']]);
});

// IRWB-142: one strategy choice per query; the panel lists each query's relation, evidence and choice.
test('the certificate panel shows each query’s strategy, relation and evidence', () => {
  const queries = origin.value.queries.map(q => q.name);
  const step = certificate.steps.find(s => s.parts);
  assert.equal(step.id, 'query.per-query');
  assert.deepEqual(
    history.panel.parts.map(p => p.name),
    queries,
  );
  for (const [i, part] of history.panel.parts.entries()) {
    const { certificate: c } = step.parts[i];
    assert.deepEqual(part.relation, c.relation);
    assert.deepEqual([part.verdict, part.strength], [c.evidence.verdict, c.evidence.strength]);
    assert.deepEqual(part.choices, [
      { id: 'query.strategy', chosen: c.choices[0].chosen, reason: c.choices[0].reason },
    ]);
  }
  assert.deepEqual(
    history.panel.choices.map(c => c.part),
    queries,
  );
  assert.deepEqual(W.certificateData({ ...certificate, steps: [] }).parts, []);
});
