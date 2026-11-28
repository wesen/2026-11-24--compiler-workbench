// IRWB-069 (F44): separable analyses are answered through the core runtime's queries, one per part, keyed by the
// part's fingerprint; the combined result is cut off early when no part's result changed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AnalysisManager,
  createArtifact,
  defineAnalysis,
  defineEffect,
  defineIR,
  defineType,
  separable,
} from '../../dist/framework/contracts/index.js';
import { fingerprint } from '../../dist/framework/core/data.js';

// a toy program: functions with a body of numbers and the functions they call
const Toy = defineIR({
  id: 'toy.program',
  version: '1',
  description: 'functions: a list of numbers and a list of callees',
  validate(v) {
    assert.ok(v && typeof v === 'object' && v.fns && typeof v.fns === 'object');
  },
});
const Sums = defineType({ id: 'toy.sums', version: '1', description: 'a number per function', validate() {} });
const program = fns => createArtifact(Toy, 'toy', { fns });
const sum = xs => xs.reduce((a, b) => a + b, 0);

// each function alone: the part's content is the function record
const functions = {
  id: 'toy.functions',
  version: '1',
  parts: a =>
    Object.entries(a.value.fns).map(([name, f]) => ({ name, fingerprint: fingerprint(f), content: f })),
};
// each function with everything it can reach by calls: the content is the closure, in a fixed order
const closure = (fns, name, seen = new Set()) => {
  if (!seen.has(name)) {
    seen.add(name);
    for (const c of fns[name].calls) closure(fns, c, seen);
  }
  return [...seen].sort().map(n => [n, fns[n]]);
};
const closures = {
  id: 'toy.closures',
  version: '1',
  parts: a =>
    Object.keys(a.value.fns).map(name => {
      const content = { root: name, fns: Object.fromEntries(closure(a.value.fns, name)) };
      return { name, fingerprint: fingerprint(content), content };
    }),
};

function fixture() {
  const calls = { local: [], total: [], whole: 0 };
  const local = separable(
    defineAnalysis({
      id: 'toy.local-sum',
      version: '1',
      description: 'the sum of each function body',
      input: Toy,
      output: Sums,
      run: (_ctx, a) => {
        calls.whole++;
        return Object.fromEntries(Object.entries(a.value.fns).map(([n, f]) => [n, sum(f.body)]));
      },
    }),
    {
      partition: functions,
      part: (f, params) => {
        calls.local.push(f.tag);
        return sum(f.body) * (params?.scale ?? 1);
      },
      combine: results => Object.fromEntries(results),
    },
  );
  const total = separable(
    defineAnalysis({
      id: 'toy.total-sum',
      version: '1',
      description: 'the sum of each function body and of everything it calls',
      input: Toy,
      output: Sums,
      run: (_ctx, a) =>
        Object.fromEntries(
          Object.keys(a.value.fns).map(n => [n, sum(closure(a.value.fns, n).map(([, f]) => sum(f.body)))]),
        ),
    }),
    {
      partition: closures,
      part: c => {
        calls.total.push(c.root);
        return sum(Object.values(c.fns).map(f => sum(f.body)));
      },
      combine: results => Object.fromEntries(results),
    },
  );
  return { calls, local, total, manager: new AnalysisManager() };
}
const base = () => ({
  f: { tag: 'f', body: [1, 2], calls: ['g'] },
  g: { tag: 'g', body: [3], calls: [] },
  h: { tag: 'h', body: [10], calls: [] },
});
const lastParts = manager =>
  manager
    .snapshot()
    .events.filter(e => e.type === 'analysis.computed')
    .at(-1).data.parts;

test('an edit to one part recomputes that part alone; the whole-subject run is not used', () => {
  const { calls, local, manager } = fixture();
  const r1 = manager.analyseSync(local, program(base()));
  assert.deepEqual(r1.value, { f: 3, g: 3, h: 10 });
  assert.deepEqual(calls.local, ['f', 'g', 'h']);
  assert.deepEqual(lastParts(manager), {
    partition: { id: 'toy.functions', version: '1' },
    run: 'run-1',
    total: 3,
    computed: ['f', 'g', 'h'],
    combined: true,
  });
  calls.local.length = 0;
  const r2 = manager.analyseSync(local, program({ ...base(), g: { tag: 'g', body: [4], calls: [] } }));
  assert.deepEqual(r2.value, { f: 3, g: 4, h: 10 });
  assert.deepEqual(calls.local, ['g']);
  assert.deepEqual(lastParts(manager).computed, ['g']);
  assert.equal(calls.whole, 0);
  assert.notEqual(r2.id, r1.id);
});

test('early cutoff: a part that changed and gives the result it gave before leaves the combined result as it was', () => {
  const { calls, local, manager } = fixture();
  const r1 = manager.analyseSync(local, program(base()));
  calls.local.length = 0;
  const r2 = manager.analyseSync(local, program({ ...base(), f: { tag: 'f', body: [2, 1], calls: ['g'] } }));
  assert.deepEqual(calls.local, ['f']);
  const parts = lastParts(manager);
  assert.deepEqual([parts.computed, parts.combined], [['f'], false]);
  assert.equal(r2.value, r1.value, 'the combined value is the object of the earlier request');
  // the runtime's own record says why: the part query missed on its input, the combining query hit
  const q = manager.queries.query;
  const partQuery = q.invocations().findLast(i => i.taskId.endsWith('/toy/f'));
  assert.equal(partQuery.status, 'executed');
  assert.equal(partQuery.cache.changes[0].reason, 'Read input changed');
  assert.equal(q.invocations().findLast(i => i.taskId.endsWith('/toy')).status, 'cached');
});

test('an earlier revision asked again reuses every part (the queries keep variants by fingerprint)', () => {
  const { calls, local, manager } = fixture();
  const a = program(base()),
    b = program({ ...base(), h: { tag: 'h', body: [11], calls: [] } });
  manager.analyseSync(local, a);
  manager.analyseSync(local, b);
  calls.local.length = 0;
  // a second manager-level record is needed for the same revision only after an invalidation
  manager.invalidate(local, a);
  const again = manager.analyseSync(local, a);
  assert.deepEqual(again.value, { f: 3, g: 3, h: 10 });
  assert.deepEqual(calls.local, []);
  assert.deepEqual(lastParts(manager).computed, []);
});

test('a part is what its analysis reads: over call closures, an edit to a callee recomputes its callers too', () => {
  const { calls, total, manager } = fixture();
  assert.deepEqual(manager.analyseSync(total, program(base())).value, { f: 6, g: 3, h: 10 });
  calls.total.length = 0;
  // g changes: g and its caller f are recomputed, h is not
  const r2 = manager.analyseSync(total, program({ ...base(), g: { tag: 'g', body: [5], calls: [] } }));
  assert.deepEqual(r2.value, { f: 8, g: 5, h: 10 });
  assert.deepEqual(calls.total, ['f', 'g']);
  calls.total.length = 0;
  // h changes: nothing calls it, so it alone is recomputed
  manager.analyseSync(
    total,
    program({ ...base(), g: { tag: 'g', body: [5], calls: [] }, h: { tag: 'h', body: [1], calls: [] } }),
  );
  assert.deepEqual(calls.total, ['h']);
});

test('parameters, added and removed parts, and the asynchronous entry point', async () => {
  const { calls, local, manager } = fixture();
  const a = program(base());
  assert.deepEqual((await manager.analyse(local, a, { scale: 2 })).value, { f: 6, g: 6, h: 20 });
  assert.deepEqual(manager.analyseSync(local, a).value, { f: 3, g: 3, h: 10 });
  calls.local.length = 0;
  const { h: _h, ...fewer } = base();
  const b = program({ ...fewer, k: { tag: 'k', body: [7], calls: [] } });
  assert.deepEqual(manager.analyseSync(local, b).value, { f: 3, g: 3, k: 7 });
  assert.deepEqual(calls.local, ['k']);
  assert.deepEqual(manager.analyseSync(local, program({})).value, {});
});

test('what is not supported is refused: declared effects, an asynchronous part, a part named twice; errors', () => {
  const { manager } = fixture();
  const reads = defineEffect({ id: 'toy.read', version: '1', description: 'r', resource: 'toy', access: 'read', type: Sums });
  const plain = (id, effects = []) =>
    defineAnalysis({ id, version: '1', description: id, input: Toy, output: Sums, effects, run: () => ({}) });
  const sep = { partition: functions, part: () => 0, combine: Object.fromEntries };
  assert.throws(() => separable(plain('toy.effects', [reads]), sep), /declares effects/);
  const asyncPart = separable(plain('toy.async'), { ...sep, part: async () => 0 });
  assert.throws(() => manager.analyseSync(asyncPart, program(base())), /must answer synchronously/);
  const twice = separable(plain('toy.twice'), {
    ...sep,
    partition: { id: 'toy.twice', version: '1', parts: () => [1, 2].map(() => ({ name: 'x', fingerprint: 'a', content: 0 })) },
  });
  assert.throws(() => manager.analyseSync(twice, program(base())), /names part x twice/);
  // an error of the part analysis reaches the caller as itself, not wrapped by the runtime
  const failing = separable(plain('toy.failing'), { ...sep, part: f => { if (f.tag === 'g') throw new RangeError('g is out of range'); return 0; } });
  assert.throws(() => manager.analyseSync(failing, program(base())), e => e instanceof RangeError && e.message === 'g is out of range');
  // a failed request leaves the manager usable
  const { local } = fixture();
  assert.deepEqual(manager.analyseSync(local, program(base())).value, { f: 3, g: 3, h: 10 });
});
