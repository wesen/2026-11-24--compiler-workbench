// IRWB-130 (Q1 lane Q-B): the observation query.result: canonical row texts, a bag sorted and a list in order, errors
// as outcomes, sameOutcomes query by query, and the within pairing of float aggregates (guide 3.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createIRArtifact } from '../../dist/framework/index.js';
import { logicalAdapter } from '../../dist/query/ir.js';
import { observe, observeAll, observeQuery, sameOutcomes } from '../../dist/query/observe.js';
import { boundedColumns } from '../../dist/query/evaluate.js';

const out = (id, type = 'int', nullable = true) => ({ name: id, id, type, nullable });
const q = (output, ordered = false) => ({ name: 'q', root: 'r', nodes: {}, output, ordered });
const ab = [out('a'), out('b', 'string')];

test('a row is the JSON of its output values in output order; a bag is sorted, a list kept in order', () => {
  const rows = [{ a: 2, b: 'x', extra: 9 }, { a: 1, b: null }, { a: -0, b: 'NULL' }];
  const bag = observe(q(ab), rows);
  assert.deepEqual(bag, { kind: 'rows', query: 'q', ordered: false, rows: ['[0,"NULL"]', '[1,null]', '[2,"x"]'] });
  assert.deepEqual(observe(q(ab), [...rows].reverse()), bag, 'a bag ignores order');
  const list = observe(q(ab, true), rows);
  assert.deepEqual(list.rows, ['[2,"x"]', '[1,null]', '[0,"NULL"]']);
  assert.notDeepEqual(observe(q(ab, true), [...rows].reverse()).rows, list.rows, 'a list does not');
  // NULL and the string "NULL" differ; -0 and 0 do not; duplicates count
  assert.notEqual(observe(q(ab), [{ a: 1, b: null }]).rows[0], observe(q(ab), [{ a: 1, b: 'NULL' }]).rows[0]);
  assert.deepEqual(observe(q(ab), [{ a: -0, b: 'x' }]).rows, observe(q(ab), [{ a: 0, b: 'x' }]).rows);
  assert.equal(observe(q(ab), [rows[0], rows[0]]).rows.length, 2);
  // a non-finite number (an executor's bug) is not confused with NULL
  assert.notEqual(observe(q(ab), [{ a: Infinity, b: 'x' }]).rows[0], observe(q(ab), [{ a: null, b: 'x' }]).rows[0]);
});

test('sameOutcomes compares query by query: kinds, error codes, row counts and texts', () => {
  const rows = (texts, query = 'q', ordered = false) => ({ kind: 'rows', query, ordered, rows: texts });
  const err = (code, query = 'q') => ({ kind: 'error', query, code });
  assert.equal(sameOutcomes([rows(['[1]']), err('overflow', 'p')], [rows(['[1]']), err('overflow', 'p')]), true);
  const differ = (a, b, pattern) => {
    const r = sameOutcomes(a, b);
    assert.equal(r.ok, false);
    assert.match(r.reason, pattern);
  };
  differ([rows(['[1]', '[1]'])], [rows(['[1]'])], /query q: 2 rows against 1 rows/);
  differ([rows(['[1]', '[2]'])], [rows(['[1]', '[3]'])], /row 1: \[2\] against \[3\]/);
  differ([err('overflow')], [rows([])], /error overflow against 0 rows/);
  differ([rows([])], [err('overflow')], /0 rows against error overflow/);
  differ([err('overflow')], [err('type')], /error overflow against error type/);
});

test('within: bounded columns leave the text, pair by the exact columns, and compare within the reference bound', () => {
  const output = [out('k', 'string'), out('s', 'float')];
  const rowsA = [{ k: 'b', s: 1.3 }, { k: 'a', s: 2 }, { k: 'c', s: null }];
  const bounds = new Map([[rowsA[0], { s: 1e-15 }], [rowsA[1], { s: 0 }]]);
  const reference = observe(q(output), rowsA, { columns: new Set(['s']), reference: { bound: r => bounds.get(r), claim: true } });
  assert.deepEqual(reference.rows, ['["a"]', '["b"]', '["c"]']);
  assert.deepEqual(reference.floats, { values: [[2], [1.3], [null]], bounds: [[0], [1e-15], [0]], pairable: true });
  const candidate = s => observe(q(output), [{ k: 'c', s: null }, { k: 'b', s }, { k: 'a', s: 2 }], { columns: new Set(['s']) });
  assert.equal(candidate(1.3).floats.bounds, undefined, 'only the reference has bounds');
  assert.equal(candidate(1.3).floats.pairable, true, 'a candidate never makes its case inconclusive');
  assert.equal(sameOutcomes([reference], [candidate(1.3 + 4e-16)]), true);
  assert.match(sameOutcomes([reference], [candidate(1.3 + 4e-15)]).reason, /row 1 .* is not within 1e-15 of 1.3/);
  // NULL against a number is a difference, whatever the bound
  const nullB = observe(q(output), [{ k: 'c', s: 0 }, { k: 'b', s: 1.3 }, { k: 'a', s: 2 }], { columns: new Set(['s']) });
  assert.equal(sameOutcomes([reference], [nullB]).ok, false);
  // a candidate that repeats a row is refuted on the exact texts, before any bound is read
  const repeated = observe(q(output), [{ k: 'a', s: 2 }, ...rowsA], { columns: new Set(['s']) });
  assert.match(sameOutcomes([reference], [repeated]).reason, /3 rows against 4 rows/);
});

test('within: the reference is not pairable when exact texts repeat, a bound is infinite, or the claim was lost', () => {
  const output = [out('k', 'string'), out('s', 'float')];
  const pairable = (rows, bound, claim = true, ordered = false) =>
    observe(q(output, ordered), rows, { columns: new Set(['s']), reference: { bound, claim } }).floats.pairable;
  const two = [{ k: 'a', s: 1 }, { k: 'a', s: 2 }];
  assert.equal(pairable(two, () => ({ s: 0 })), false, 'repeated key in a bag');
  assert.equal(pairable(two, () => ({ s: 0 }), true, true), true, 'a list pairs by position');
  assert.equal(pairable([{ k: 'a', s: 1 }], () => ({ s: Infinity })), false, 'no claim (possible overflow)');
  assert.equal(pairable([{ k: 'a', s: 1 }], () => undefined), false, 'a value without a bound');
  assert.equal(pairable([{ k: 'a', s: 1 }], () => ({ s: 0 }), false), false, 'claim lost in the plan');
});

const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const catalog = { tables: { t: { name: 't', columns: [{ name: 'g', type: 'int', nullable: true }, { name: 'f', type: 'float', nullable: true }], stats } } };
const col = id => ({ kind: 'col', id });
const module = {
  catalog,
  queries: [
    {
      name: 'sums',
      root: 'a',
      ordered: false,
      nodes: { t: { op: 'scan', table: 't', alias: 't', columns: ['g', 'f'] }, a: { op: 'aggregate', input: 't', group: ['t.g'], aggs: [{ id: 'a.s', fn: 'sum', arg: col('t.f') }] } },
      output: [out('t.g'), out('a.s', 'float')],
    },
    {
      name: 'boom',
      root: 'p',
      ordered: false,
      nodes: { t: { op: 'scan', table: 't', alias: 't', columns: ['g', 'f'] }, p: { op: 'project', input: 't', exprs: [{ id: 'p.x', expr: { kind: 'arith', op: '*', args: [col('t.g'), col('t.g')] } }] } },
      output: [out('p.x')],
    },
  ],
};
const artifact = createIRArtifact(logicalAdapter, 'm', module);

test('observeAll evaluates every query of a logical artifact; a QueryError is the outcome error', () => {
  const db = { t: [[2 ** 30, 0.1], [2 ** 30, 0.2], [null, 1e16]] };
  const [sums, boom] = observeAll(artifact, db);
  assert.deepEqual(sums.rows, ['[1073741824,0.30000000000000004]', '[null,10000000000000000]']);
  assert.deepEqual(boom, { kind: 'error', query: 'boom', code: 'overflow' });
  assert.deepEqual(observeQuery(artifact, 'boom', { t: [[3, 0]] }).rows, ['[9]']);
  assert.throws(() => observeQuery({ ...artifact, kind: 'query.physical' }, 'sums', db), /no interpreter for IR query.physical/);
  // under within, the reference carries the evaluator's bounds and the candidate only its values
  const columns = name => boundedColumns(module.queries.find(x => x.name === name), catalog);
  const [ref] = observeAll(artifact, db, { columns, reference: true }, ['sums']);
  const [cand] = observeAll(artifact, db, { columns, reference: false }, ['sums']);
  assert.deepEqual(ref.rows, ['[1073741824]', '[null]']);
  assert.equal(ref.floats.pairable, true);
  assert.ok(ref.floats.bounds[0][0] > 0 && ref.floats.bounds[0][0] < 1e-15);
  assert.equal(cand.floats.bounds, undefined);
  assert.equal(sameOutcomes([ref], [cand]), true);
});
