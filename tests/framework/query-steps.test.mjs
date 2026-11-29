import test from 'node:test';
import assert from 'node:assert/strict';
import { CompilationRun, QueryRuntime } from '../../dist/framework/core/runtime.js';
import { driveAsync, wait } from '../../dist/framework/core/steps.js';
import { task } from '../../dist/framework/core/types.js';
import {
  AnalysisManager,
  createArtifact,
  defineAnalysis,
  defineIR,
  defineType,
  separable,
} from '../../dist/framework/contracts/index.js';

function numbers() {
  const runtime = new QueryRuntime();
  runtime.registerKind({
    id: 'number',
    version: '1',
    description: 'Number',
    validate: v => assert.ok(Number.isFinite(v)),
  });
  return runtime;
}
const query = { version: '1', kind: 'number', description: 'Number query' };

test('the same steps body runs cold under both drivers and replays the same tracked dependencies', async () => {
  const runtime = numbers();
  let calls = 0;
  runtime.setInput('n', 4);
  const leaf = task('leaf', 'read', null);
  const root = task('root', 'sum', null);
  runtime.register({ ...query, id: 'read', run: ctx => ctx.read('n') });
  runtime.register({
    ...query,
    id: 'sum',
    *steps(ctx) {
      calls++;
      const artifact = yield* ctx.requireSteps(leaf);
      const addend = yield* wait(ctx.read('n'));
      ctx.derive(artifact);
      return artifact.value + addend;
    },
  });
  const sync = runtime.runSync('sync', run => run.requireSync(root));
  const async = await runtime.run('async', run => run.require(root), { cache: false });
  assert.equal(calls, 2);
  assert.equal(sync.value.value, 8);
  assert.deepEqual(sync.value, async.value);
  assert.deepEqual(sync.run.invocation('root').dependencies, async.run.invocation('root').dependencies);
  const warm = await runtime.run('replay', run => run.require(root));
  assert.equal(warm.run.invocation('root').status, 'cached');
  assert.equal(calls, 2);
});

test('two requests for an in-flight task share one evaluation and one artifact', async () => {
  const runtime = numbers();
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const root = task('answer', 'answer', null);
  let calls = 0;
  runtime.register({
    ...query,
    id: 'answer',
    *steps(ctx) {
      calls++;
      entered.resolve();
      const value = yield* wait(release.promise);
      ctx.metric('resumed', value);
      return value;
    },
  });
  const {
    run,
    value: [first, second],
  } = await runtime.run('overlap', async run => {
    const a = run.require(root);
    await entered.promise;
    const b = run.require({ ...root });
    release.resolve(17);
    return Promise.all([a, b]);
  });
  assert.equal(calls, 1);
  assert.strictEqual(first, second);
  assert.equal(first.value, 17);
  assert.deepEqual(run.invocation(root.id).metrics, [{ name: 'resumed', value: 17 }]);
  assert.equal(run.query.invocations(root.id).length, 1);
});

test('sync refusal closes the steps body and its retained context', () => {
  const runtime = numbers();
  const root = task('later', 'later', null);
  let context,
    closed = false;
  runtime.register({
    ...query,
    id: 'later',
    *steps(ctx) {
      context = ctx;
      try {
        return yield* wait(Promise.resolve(7));
      } finally {
        closed = true;
      }
    },
  });
  assert.throws(() => runtime.runSync('refusal', run => run.requireSync(root)), /answered asynchronously/);
  assert.equal(closed, true);
  assert.throws(() => context.metric('late', 1), /context cannot be used/);
  assert.equal(runtime.snapshot().artifacts.length, 0);
});

test('overlapping revisions keep asynchronous parts and their replay reports with the owning run', async () => {
  const manager = new AnalysisManager();
  const input = defineIR({ id: 'parts.input', version: '1', description: 'Two numbers', validate() {} });
  const output = defineType({ id: 'parts.output', version: '1', description: 'Sum', validate() {} });
  const subject = values => createArtifact(input, 'subject', values);
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const def = separable(
    defineAnalysis({
      id: 'parts.sum',
      version: '1',
      description: 'Sum',
      input,
      output,
      run: () => assert.fail('whole-subject fallback'),
    }),
    {
      partition: {
        id: 'parts.numbers',
        version: '1',
        parts: a => a.value.map((n, i) => ({ name: String(i), fingerprint: String(n), content: n })),
      },
      async part(n) {
        if (n === 1) {
          entered.resolve();
          await release.promise;
        }
        return Math.abs(n);
      },
      combine: pairs => pairs.reduce((sum, [, n]) => sum + n, 0),
    },
  );
  const first = manager.analyse(def, subject([1, 2]));
  await entered.promise;
  try {
    assert.equal((await manager.analyse(def, subject([3, 4]))).value, 7);
  } finally {
    release.resolve();
  }
  assert.equal((await first).value, 3);
  const cutoff = await manager.analyse(def, subject([-1, 2]));
  assert.equal(cutoff.value, 3);
  const reports = manager
    .snapshot()
    .events.filter(e => e.type === 'analysis.computed')
    .map(e => e.data.parts);
  assert.deepEqual(
    reports.map(p => [p.run, p.computed, p.combined]),
    [
      ['run-2', ['0', '1'], true],
      ['run-1', ['0', '1'], true],
      ['run-3', ['0'], false],
    ],
  );
});

test('synchronous replay can fall back after a child starts answering asynchronously', () => {
  const runtime = numbers();
  const leaf = task('leaf', 'leaf', null);
  const root = task('fallback', 'fallback', null);
  let calls = 0;
  runtime.register({
    ...query,
    id: 'leaf',
    run(ctx) {
      calls++;
      return ctx.read('later') ? Promise.resolve(9) : 5;
    },
  });
  runtime.register({
    ...query,
    id: 'fallback',
    run(ctx) {
      try {
        return ctx.requireNow(leaf).value;
      } catch {
        return 0;
      }
    },
  });
  runtime.setInput('later', false);
  assert.equal(runtime.runSync('first', run => run.requireSync(root)).value.value, 5);
  runtime.setInput('later', true);
  const { value, run } = runtime.runSync('second', run => run.requireSync(root));
  assert.equal(value.value, 0);
  assert.equal(run.invocation(root.id).cache.status, 'disabled');
  assert.equal(calls, 2, 'the second run reuses the failure discovered during replay');
});

test('a refused or rejected part leaves failure evidence and the next request can retry', async () => {
  const manager = new AnalysisManager();
  const type = defineIR({ id: 'refusal.scalar', version: '1', description: 'Scalar', validate() {} });
  const failure = new RangeError('negative part');
  let attempt = 0;
  const analysis = separable(
    defineAnalysis({
      id: 'refusal.part',
      version: '1',
      description: 'Async part',
      input: type,
      output: defineType({ id: 'refusal.value', version: '1', description: 'Number', validate() {} }),
      run: () => assert.fail(),
    }),
    {
      partition: {
        id: 'scalar',
        version: '1',
        parts: a => [{ name: 'x', fingerprint: String(a.value), content: a.value }],
      },
      async part(value) {
        if (++attempt === 2) throw failure;
        return value;
      },
      combine: ([[, value]]) => value,
    },
  );
  const subject = createArtifact(type, 'sample', 17);
  assert.throws(
    () => manager.analyseSync(analysis, subject),
    e => e.code === 'separable-async',
  );
  const db = manager.queries.snapshot();
  assert.match(db.runs[0].error, /must answer synchronously/);
  assert.ok(
    db.invocations.every(i => i.status === 'failed' && i.diagnostics.some(d => d.code === 'PASS_FAILED')),
  );
  await assert.rejects(manager.analyse(analysis, subject), e => e === failure);
  assert.equal(manager.queries.snapshot().artifacts.length, 0);
  assert.equal((await manager.analyse(analysis, subject)).value, 17);
  assert.equal(attempt, 3);
});

test('an enclosing steps traversal shares a dependency with a concurrent sibling', async () => {
  const runtime = numbers();
  let evaluations = 0;
  const leaf = task('leaf', 'leaf', null),
    root = task('root', 'root', null);
  runtime.register({
    ...query,
    id: 'leaf',
    async run() {
      evaluations++;
      return 2;
    },
  });
  const peer = task('peer', 'peer', null);
  runtime.register({
    ...query,
    id: 'peer',
    async run(ctx) {
      return (await ctx.require(leaf)).value;
    },
  });
  runtime.register({
    ...query,
    id: 'root',
    *steps(ctx) {
      const first = ctx.require(peer);
      const second = yield* ctx.requireSteps(leaf);
      assert.equal(second.value, (yield* wait(first)).value);
      return second.value;
    },
  });
  const { value, run } = await driveAsync(CompilationRun.querySteps(runtime, 'join', () => root));
  assert.equal(value, 2);
  assert.equal(evaluations, 1);
  assert.equal(run.invocation('root').dependencies.length, 2);
});
