// Run after npm run build. One memo hit, one delegated case, two consumers of its promise.
import assert from 'node:assert/strict';
import { differential, differentialCheck, Integer } from '../../../../../../dist/framework/contracts/index.js';

const batches = [];
let rejectBatch;
let offline = false;
const invariant = differential({
  id: 'shared-batch', version: '1', description: 'Shared executor availability',
  inputs: { a: Integer, b: Integer }, baseline: 'a', subject: 'b', count: 2,
  cases: () => [0, 1], baselineKey: () => 'a',
  subjectKey: (b, n) => n === 0 ? 'constant' : String(b),
  run: () => 1, compare: (a, b) => a === b,
  decide(_, cases, todo) {
    batches.push([...todo]);
    if (offline) return new Promise((_, reject) => { rejectBatch = reject; });
    return Promise.resolve(todo.map(() => ({ v: 'agree' })));
  },
});
const check = differentialCheck(invariant, app => app.params);
await check.run({ params: { a: 1, b: 1 } });
const ports = { a: 1, b: 2 };
offline = true;
const pending = check.run({ params: ports });
const legacy = invariant.check({}, ports);
rejectBatch(Error('transport unavailable'));
const [evidence] = await Promise.all([pending, assert.rejects(legacy, /transport unavailable/)]);
assert.deepEqual(evidence.counts, { unit: 'case', holds: 1, fails: 0, unknown: 1 });
assert.equal(evidence.verdict, 'unknown');
assert.equal(evidence.reason, 'transport unavailable');
offline = false;
assert.equal((await check.run({ params: ports })).verdict, 'holds');
assert.deepEqual(batches, [[0, 1], [1], [1]]);
console.log({ verdict: evidence.verdict, counts: evidence.counts, batches });
