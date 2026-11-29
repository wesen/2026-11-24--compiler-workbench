// Probe the deterministic gate used by the concurrent-request tests on the installed Node.
import assert from 'node:assert/strict';
import { QueryRuntime } from '../../../../../../dist/framework/core/runtime.js';
import { task } from '../../../../../../dist/framework/core/types.js';
import { wait } from '../../../../../../dist/framework/core/steps.js';
const { promise, resolve } = Promise.withResolvers();
resolve(17);
assert.equal(await promise, 17);
console.log('Promise.withResolvers gate resumed with 17');

// Same key, but two runs. Measure the scope that 3B must account for.
const runtime = new QueryRuntime();
runtime.registerKind({ id: 'number', version: '1', description: 'Number', validate: v => assert.ok(Number.isFinite(v)) });
const entered = Promise.withResolvers(), release = Promise.withResolvers();
let evaluations = 0;
runtime.register({
  id: 'probe', version: '1', kind: 'number', description: 'Held query',
  *steps() {
    evaluations++;
    entered.resolve();
    return yield* wait(release.promise);
  },
});
const root = task('probe', 'probe', {});
const request = label => runtime.run(label, run => run.require(root), { cache: false });
const first = request('first');
await entered.promise;
const second = request('second');
release.resolve(17);
const results = await Promise.all([first, second]);
assert.ok(results.every(r => r.value.value === 17));
console.log('Concurrent requests in separate runs:', evaluations, 'evaluations');
