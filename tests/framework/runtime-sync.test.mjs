// IRWB-069: the runtime's synchronous path (runSync, requireSync, requireNow), written once with the asynchronous
// one over core/steps.ts, and the bounds a long-lived owner sets (maxRuns), with the cache's order and index.
import test from 'node:test';
import assert from 'node:assert/strict';
import { QueryRuntime } from '../../dist/framework/core/runtime.js';
import { task } from '../../dist/framework/core/types.js';

function compiler(options = {}) {
  const c = new QueryRuntime(options);
  c.registerKind({ id: 'number', version: '1', description: 'Finite scalar', validate(v) { assert.equal(typeof v, 'number'); } });
  return c;
}
const calls = {};
function sums(c) {
  for (const k of Object.keys(calls)) delete calls[k];
  const count = id => (calls[id] = (calls[id] ?? 0) + 1);
  c.register({ id: 'read', version: '1', kind: 'number', description: 'an input, halved and rounded down', run(ctx, p) { count(`read ${p.key}`); return Math.floor(ctx.read(p.key) / 2); } });
  c.register({ id: 'sum', version: '1', kind: 'number', description: 'the sum of its tasks', run(ctx, p) { count('sum'); return p.of.reduce((n, t) => n + ctx.requireNow(t).value, 0); } });
  const a = task('a', 'read', { key: 'a' }), b = task('b', 'read', { key: 'b' });
  return { a, b, total: task('total', 'sum', { of: [a, b] }) };
}

test('runSync answers without waiting, with the dependency records and reuse of the asynchronous path', async () => {
  const c = compiler(); c.setInputs({ a: 4, b: 10 });
  const { total } = sums(c);
  const cold = c.runSync('cold', run => run.requireSync(total));
  assert.equal(cold.value.value, 7);
  assert.equal(cold.run.record.status, 'succeeded');
  assert.deepEqual(cold.run.invocation('total').dependencies.map(d => [d.type, d.task.id]), [['task', 'a'], ['task', 'b']]);
  assert.deepEqual(cold.run.invocation('total').requests, ['a', 'b']);
  const warm = c.runSync('warm', run => run.requireSync(total));
  assert.equal(warm.value.revision, cold.value.revision);
  assert.equal(warm.run.invocation('total').status, 'cached');
  assert.deepEqual(calls, { 'read a': 1, 'read b': 1, sum: 1 });
  // the same cache serves the asynchronous driver
  const later = await c.run('async', run => run.require(total));
  assert.equal(later.run.invocation('total').status, 'cached');
});

test('early cutoff on the synchronous path: a recomputed task with an equal value leaves its dependents cached', () => {
  const c = compiler(); c.setInputs({ a: 4, b: 10 });
  const { total } = sums(c);
  c.runSync('cold', run => run.requireSync(total));
  c.setInput('a', 5); // floor(5 / 2) is still 2
  const cut = c.runSync('same value', run => run.requireSync(total));
  assert.deepEqual(calls, { 'read a': 2, 'read b': 1, sum: 1 });
  assert.equal(cut.run.invocation('a').status, 'executed');
  assert.equal(cut.run.invocation('a').cache.changes[0].reason, 'Read input changed');
  assert.equal(cut.run.invocation('total').status, 'cached');
  c.setInput('a', 6);
  const changed = c.runSync('new value', run => run.requireSync(total));
  assert.equal(changed.value.value, 8);
  assert.equal(changed.run.invocation('total').cache.changes[0].reason, 'Required artifact revision changed');
  assert.deepEqual(calls, { 'read a': 3, 'read b': 1, sum: 2 });
});

test('the synchronous path refuses what answers asynchronously, and a cycle, and records the run as failed', () => {
  const c = compiler();
  c.register({ id: 'later', version: '1', kind: 'number', description: 'asynchronous', async run() { return 1; } });
  c.register({ id: 'loop', version: '1', kind: 'number', description: 'requires its peer', run(ctx, p) { return ctx.requireNow(task(p.other, 'loop', { other: p.self, self: p.other })).value; } });
  assert.throws(() => c.runSync('async task', run => run.requireSync(task('later', 'later', {}))), /answered asynchronously/);
  assert.equal(c.snapshot().runs[0].status, 'failed');
  assert.throws(() => c.runSync('cycle', run => run.requireSync(task('a', 'loop', { self: 'a', other: 'b' }))), /Dependency cycle/);
  // the registry is released: both runs finished
  assert.doesNotThrow(() => c.register({ id: 'after', version: '1', kind: 'number', description: 'after', run: () => 0 }));
  assert.equal(c.runSync('ok', run => run.requireSync(task('after', 'after', {}))).value.value, 0);
});

test('setInputs: an input set to the value it has is no change, and runs share the snapshot', () => {
  const c = compiler(); c.setInputs({ a: 1, b: { x: 1 } });
  const first = c.beginRun('one'); first.finish();
  c.setInputs({ a: 1 }); c.setInput('a', 1);
  const second = c.beginRun('two'); second.finish();
  assert.equal(second.record.inputs, first.record.inputs);
  c.setInputs({ a: 2 });
  const third = c.beginRun('three'); third.finish();
  assert.notEqual(third.record.inputs, first.record.inputs);
  assert.deepEqual(third.record.inputs, { a: 2, b: { x: 1 } });
  assert.deepEqual(first.record.inputs, { a: 1, b: { x: 1 } });
  assert.throws(() => c.setInputs({ '': 1 }), /nonempty/);
});

test('maxRuns keeps the newest runs and their records; the cache still answers', () => {
  const c = compiler({ maxRuns: 2 }); c.setInputs({ a: 4, b: 10 });
  const { total } = sums(c);
  for (let i = 0; i < 9; i++) { c.setInput('a', 4 + 2 * i); c.runSync(`run ${i}`, run => run.requireSync(total)); }
  const db = c.snapshot();
  assert.ok(db.runs.length <= 3, 'trimmed to the bound at twice the bound');
  assert.equal(db.runs.at(-1).id, 'run-9');
  assert.ok(db.invocations.every(i => db.runs.some(r => r.id === i.runId)));
  // artifacts: those the kept invocations produced, and those the cache holds
  assert.ok(db.invocations.every(i => db.artifacts.some(a => a.id === i.output.artifact && a.revision === i.output.revision)));
  c.setInput('a', 4);
  const back = c.runSync('the first inputs again', run => run.requireSync(total));
  assert.equal(back.value.value, 7);
  assert.equal(back.run.invocation('total').status, 'cached', 'a forgotten run\'s cache entry is still used');
  assert.throws(() => new QueryRuntime({ maxRuns: 0 }), /at least one run/);
});

test('the cache evicts the least recently used entry, per task or not, as before the index', () => {
  const c = compiler({ maxCacheEntries: 2 }); c.setInputs({ a: 2, b: 4 });
  const { a, b } = sums(c);
  const get = t => c.runSync(t.id, run => run.requireSync(t)).run.invocation(t.id);
  get(a); get(b);
  assert.equal(get(a).status, 'cached'); // a is now the most recent
  c.setInput('b', 8);
  assert.equal(get(b).status, 'executed'); // a second variant of b: evicts the older b, not a
  assert.equal(get(a).status, 'cached');
  c.setInput('b', 4);
  const again = get(b);
  assert.equal(again.status, 'executed');
  assert.match(again.cache.reason, /Read input changed|LRU/);
});
