// Probe the deterministic gate used by the concurrent-request tests on the installed Node.
import assert from 'node:assert/strict';
const { promise, resolve } = Promise.withResolvers();
resolve(17);
assert.equal(await promise, 17);
console.log('Promise.withResolvers gate resumed with 17');
