// IRWB-131-A probe 01: what lane 7B relies on from 7A and 7M, run before any code depends on it.
//   1. exactCost.observe under driveSync answers without a promise when `value` is synchronous;
//   2. sampledCost dedups identical keys, and a second observe with the same store takes no sample;
//   3. compareSampled on scripted samples: a 1 % shift (margin 2 %) fails at the first look, a 20 % shift holds,
//      at the per-look confidence 1 - 0.05/3; and the same key gives fails.
// Run from the worktree root after `npm run build`.
import { driveSync } from '../../../../../../dist/framework/core/steps.js';
import { exactCost, sampledCost, memoryStore } from '../../../../../../dist/framework/measure/index.js';
import { compareSampled } from '../../../../../../dist/framework/check/compare.js';

const art = (h) => ({ id: 'x', revision: h, contentHash: h, kind: 'k', schemaVersion: '1', value: null });

const exact = exactCost('probe.size', '1', 'nodes', a => a.contentHash.length);
console.log('1. exact under driveSync:', JSON.stringify(driveSync(exact.observe([art('aa'), art('b')], 1), 'probe')));

// a deterministic jitter pattern (relative), the same for every key
const jitter = [0, 0.004, -0.003, 0.006, -0.002, 0.001, -0.005, 0.003, 0.002, -0.001, 0.005, -0.004, 0.0, 0.002, -0.002];
const base = { a: 1.0, b: 0.99, c: 0.8 };
let calls = 0;
const counts = {};
const store = memoryStore();
const sampled = sampledCost({
  id: 'probe.time', version: '1', unit: 'ms', device: 'cpu', workload: 'w', protocol: 'p', store,
  key: a => a.contentHash,
  *sample(cands, rounds) {
    calls++;
    return cands.map(c => {
      const k = c.contentHash;
      const out = [];
      for (let r = 0; r < rounds; r++) {
        const i = counts[k] = (counts[k] ?? 0) + 1;
        out.push(base[k] * (1 + jitter[(i - 1) % jitter.length]));
      }
      return out;
    });
  },
});
const o1 = driveSync(sampled.observe([art('a'), art('a'), art('c')], 5), 'probe');
console.log('2. dedup: observations', o1.map(o => `${o.key}:${o.values.length}`).join(' '), 'sample calls', calls);
const before = calls;
driveSync(sampled.observe([art('a'), art('a'), art('c')], 5), 'probe');
console.log('   same store, same n: new sample calls', calls - before);
const conf = 1 - 0.05 / 3;
const first = (o, n) => ({ key: o.key, values: o.values.slice(0, n) });
const o2 = driveSync(sampled.observe([art('a'), art('b')], 5), 'probe');
const e1 = compareSampled(first(o2[1], 5), first(o2[0], 5), { margin: 0.02, confidence: conf });
console.log('3. 1 % faster, margin 2 %:', e1.verdict, JSON.stringify(e1.detail.speedup));
const e20 = compareSampled(first(o1[2], 5), first(o1[0], 5), { margin: 0.02, confidence: conf });
console.log('   20 % faster:', e20.verdict, JSON.stringify(e20.detail.speedup));
const same = compareSampled(first(o1[0], 5), first(o1[1], 5), { margin: 0.02, confidence: conf });
console.log('   same key:', same.verdict, JSON.stringify(same.detail.speedup));
