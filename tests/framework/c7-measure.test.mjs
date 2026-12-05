import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { driveSync } from '../../dist/framework/core/steps.js';
import { exactCost, sampledCost, memoryStore, sessionKey } from '../../dist/framework/measure/index.js';
import { fileStore } from '../../dist/framework/node.js';

const artifact = key => ({ contentHash: key, value: key });
function fixture(options = {}) {
  const calls = [];
  const store = memoryStore();
  const cost = sampledCost({ id: 'test', version: '1', unit: 'ms', workload: 'w', device: 'd', protocol: 'p',
    key: a => a.value, store, seed: 7, ...options,
    *sample(candidates, rounds) {
      calls.push(candidates.map(a => a.value));
      assert.equal(rounds, 1);
      return candidates.map(a => [a.value.charCodeAt(0) + calls.length]);
    },
  });
  return { cost, calls, store };
}
const observe = (cost, keys, n) => driveSync(cost.observe(keys.map(artifact), n), 'observe');

test('deduplicates keys, reuses samples, appends rounds and separates key sets', () => {
  const { cost, calls, store } = fixture();
  const first = observe(cost, ['a', 'b', 'a'], 2);
  assert.deepEqual(first[0], first[2]);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(round => round.length === 2));
  assert.deepEqual(observe(cost, ['b', 'a'], 2), [first[1], first[0]]);
  assert.equal(calls.length, 2);
  const larger = observe(cost, ['a', 'b'], 3);
  assert.deepEqual(larger[0].values.slice(0, 2), first[0].values);
  assert.equal(calls.length, 3);
  const session = store.session(sessionKey(['b', 'a'], { workload: 'w', device: 'd', protocol: 'p' }));
  assert.deepEqual(session.rounds, calls);
  observe(cost, ['a'], 2);
  assert.equal(calls.length, 5);
});

test('fresh ignores stored sessions on every call', () => {
  const { cost, calls, store } = fixture({ fresh: true });
  observe(cost, ['a'], 1); observe(cost, ['a'], 1);
  assert.equal(calls.length, 2);
  assert.equal(store.session(sessionKey(['a'], { workload: 'w', device: 'd', protocol: 'p' })), undefined);
});

test('exact cost works synchronously and preserves candidate order', () => {
  const cost = exactCost('x', '1', 'ops', a => a.value.length);
  assert.deepEqual(observe(cost, ['a', 'abc'], 1).map(o => o.values), [[1], [3]]);
});

test('file store round trips and concurrent writers leave one whole session', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'irwb-measure-test-'));
  try {
    const store = fileStore(dir);
    const session = { key: 'shared', started: 'now', observations: {}, rounds: [] };
    store.save(session);
    assert.deepEqual(store.session('shared'), session);
    const script = `import { fileStore } from './dist/framework/node.js';\nfileStore(process.argv[1]).save(JSON.parse(process.argv[2]));`;
    const sessions = [1, 2].map(i => ({ ...session, started: String(i), observations: { x: { key: 'x', kind: 'sampled', unit: 'ms', values: Array(10000).fill(i) } } }));
    await Promise.all(sessions.map(value => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--input-type=module', '-e', script, dir, JSON.stringify(value)]);
      child.on('error', reject); child.on('exit', code => code === 0 ? resolve() : reject(new Error(`child exited ${code}`)));
    })));
    assert.ok(sessions.some(value => JSON.stringify(value) === JSON.stringify(store.session('shared'))));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
