// IRWB-140 probe 02 (census F6): run autotuneTix twice on the same observation store, on the CPU (the reference
// interpreter as the GPU engine, a scripted sampled cost), and count the engine calls (GPU checks) of each run and
// the differential's verdict reuse entries in force. Usage: node 02-rerun-checks.mjs [softmax|attention]
import { readFileSync } from 'node:fs';
import { reserveDifferentialReuse, sampledCost } from '../../../../../../dist/framework/index.js';
import { memoryStore } from '../../../../../../dist/framework/measure/index.js';
import { autotuneTix, compileTix } from '../../../../../../dist/tensor/index.js';
import { createCudaLowering } from '../../../../../../dist/tensor/cuda-contract.js';
import { evaluate } from '../../../../../../dist/tensor/evaluate.js';
import { differentialStats } from '../../../../../../dist/framework/contracts/differential.js';

const fn = process.argv[2] ?? 'attention';
const shapes = { softmax: { x: [1024, 256] }, attention: { q: [256, 64], k: [256, 64], v: [256, 64] } }[fn];
const program = compileTix(
  readFileSync(new URL(`../../../../../../corpus/tensor/${fn}/main.tix`, import.meta.url), 'utf8'),
);
let calls = 0;
const lowering = createCudaLowering('irwb-140-probe-02', async (_s, f, cases) => {
  calls++;
  return cases.map(inputs => ({ ...evaluate(f, inputs, 'f32'), gpuMs: 0 }));
}).lowering;
const store = memoryStore();
let samples = 0;
const cost = sampledCost({
  id: 'probe.time',
  version: '1',
  unit: 'ms',
  device: 'cpu',
  workload: fn,
  protocol: 'equal samples',
  store,
  key: unit => unit.contentHash,
  *sample(units) {
    samples += units.length;
    return units.map(() => Array(5).fill(1));
  },
});
for (const run of [1, 2]) {
  calls = 0;
  samples = 0;
  differentialStats(true);
  const t0 = performance.now();
  const r = await autotuneTix(program, fn, { shapes, cost, lowering });
  const stats = differentialStats(true);
  console.log(
    JSON.stringify({
      run,
      alternatives: r.choices.reduce((n, c) => n + c.alternatives.length, 0),
      engineCalls: calls,
      sampleCalls: samples,
      replayed: stats.replayed,
      delegated: stats.delegated,
      reuseBound: reserveDifferentialReuse(0),
      ms: Math.round(performance.now() - t0),
    }),
  );
}
