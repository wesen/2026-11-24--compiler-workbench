// IRWB-078-A script 03: GPU time with and without contraction, by T6's protocol (IRWB-033-D scripts/03-bench.mjs):
// per case, first one checked run per side (runTixCuda: tensor.lower-cuda checks the unit against its program on
// the GPU before it runs, so each side is exact against its own program), then `calls` alternating
// `benchmark: true` calls per side (each holds the GPU lock: tools/cuda-remote.mjs --timed), median of them.
// Each side's outputs must be identical across calls.
//   node scripts/03-bench.mjs [--calls 5] case ...      (cases: scripts/00-lib.mjs benchCases; `all` = every case)
import { createHash } from 'node:crypto';
import { runTixCuda } from '../../../../../../dist/tensor/index.js';
import { benchCases, flops, inputsFor, programs } from './00-lib.mjs';

const args = process.argv.slice(2);
const calls = args.includes('--calls') ? +args[args.indexOf('--calls') + 1] : 5;
let names = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--calls');
if (names.includes('all')) names = Object.keys(benchCases);
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const digest = r => createHash('sha256').update(new Uint8Array(r.data.buffer)).digest('hex').slice(0, 16);
for (const name of names) {
  const [text, shapes] = benchCases[name];
  const sides = programs(text);
  const fn = sides.exact.current.value.functions[0];
  const inputs = inputsFor(fn, shapes);
  const out = { name, shapes };
  const digests = {};
  for (const [side, program] of Object.entries(sides)) {
    const checked = await runTixCuda(program, fn.name, inputs);
    out[side] = { lowering: checked.lowering.status, times: [] };
    digests[side] = new Set([digest(checked)]);
  }
  for (let c = 0; c < calls; c++)
    for (const [side, program] of Object.entries(sides)) {
      const r = await runTixCuda(program, fn.name, inputs, {
        benchmark: true,
        pending: { reason: 'timing run; the unit was checked on this input set just before' },
      });
      out[side].times.push(+r.gpuMs.toFixed(4));
      digests[side].add(digest(r));
    }
  const work = flops(name, shapes);
  for (const side of Object.keys(sides)) {
    out[side].median = median(out[side].times);
    out[side].stable = digests[side].size === 1;
    if (work) out[side].tflops = +(work / (out[side].median * 1e-3) / 1e12).toFixed(2);
  }
  out.speedup = +(out.exact.median / out.contracted.median).toFixed(3);
  out.sameOutput = [...digests.exact][0] === [...digests.contracted][0];
  console.log(JSON.stringify(out));
}
