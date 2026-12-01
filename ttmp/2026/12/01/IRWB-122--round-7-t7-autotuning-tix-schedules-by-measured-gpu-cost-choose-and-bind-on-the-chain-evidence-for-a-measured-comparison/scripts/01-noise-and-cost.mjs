// IRWB-122 probe 01: the run-to-run spread of one kernel's GPU time, and what one measurement costs.
//
// For each program (default: matmul 512^3, a tiled contraction; softmax 4096 x 1024, a fused rows kernel):
//   1. lower it (today's fused schedule), and time the meaning check once (checkCudaLowering: tensor.cuda-meaning on
//      the GPU) — the price of admitting a candidate;
//   2. compile cost: the same source with a unique trailing comment, so the remote build cache misses once;
//   3. between processes: `calls` benchmark calls of one case each (runCudaBatch, benchmark: true), the programs
//      interleaved (A B A B ...). Each call is one ssh round trip and one process; its gpuMs is the median of three
//      timed launches after one warm-up (cuda-source.ts `time_kernels`);
//   4. within one process: one benchmark call whose batch holds `calls` copies of the same case.
// Prints one JSON line per program with every sample and the wall-clock time of every call.
//
//   node 01-noise-and-cost.mjs [--calls 20] [names...]
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { seededRandom } from '../../../../../../dist/framework/index.js';
import { compileTix, lowerTixCuda } from '../../../../../../dist/tensor/index.js';
import { checkCudaLowering } from '../../../../../../dist/tensor/cuda-contract.js';
import { runCudaBatch } from '../../../../../../dist/tensor/cuda-runtime.js';

const root = new URL('../../../../../../', import.meta.url);
const corpus = name => readFileSync(new URL(`corpus/tensor/${name}/main.tix`, root), 'utf8');
const programs = {
  matmul: [corpus('matmul'), { a: [512, 512], b: [512, 512] }],
  softmax: [corpus('softmax'), { x: [4096, 1024] }],
  'matmul-2048': [corpus('matmul'), { a: [2048, 2048], b: [2048, 2048] }],
};
const args = process.argv.slice(2);
const calls = args.includes('--calls') ? +args[args.indexOf('--calls') + 1] : 20;
const names = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--calls');
const chosen = names.length ? names : ['matmul', 'softmax'];

function inputsOf(fn, shapes) {
  const random = seededRandom(20);
  return Object.fromEntries(
    fn.params.map(p => {
      const shape = shapes[p.name];
      const n = shape.reduce((a, b) => a * b, 1);
      return [p.name, { shape, data: Float32Array.from({ length: n }, () => 0.2 * random() - 0.1) }];
    }),
  );
}
const timed = async f => {
  const t0 = performance.now();
  const value = await f();
  return [value, +(performance.now() - t0).toFixed(1)];
};

const subjects = {};
for (const name of chosen) {
  const [text, shapes] = programs[name];
  const program = compileTix(text);
  const fn = program.current.value.functions[0];
  const unit = lowerTixCuda(program, fn.name).artifact.value;
  const inputs = inputsOf(fn, shapes);
  const [verdict, checkMs] = await timed(() => checkCudaLowering(program.current, fn.name, undefined));
  const [, compileMs] = await timed(() =>
    runCudaBatch(unit.source + `\n// probe 01 ${randomUUID()}\n`, fn, [inputs], { kernels: unit.kernels }),
  );
  subjects[name] = {
    fn,
    unit,
    inputs,
    out: {
      name,
      shapes,
      kernels: unit.kernels.map(k => `${k.name}:${k.mapping}${k.variants ? '/' + k.variants : ''}${k.gated ? '/gated' : ''}`),
      check: verdict.accepted ? 'exact' : `${verdict.status}: ${verdict.reason}`,
      checkMs,
      uncachedCallMs: compileMs,
      between: { gpuMs: [], wallMs: [] },
    },
  };
}
for (let c = 0; c < calls; c++)
  for (const name of chosen) {
    const s = subjects[name];
    const [[r], wall] = await timed(() =>
      runCudaBatch(s.unit.source, s.fn, [s.inputs], { benchmark: true, kernels: s.unit.kernels }),
    );
    s.out.between.gpuMs.push(+r.gpuMs.toFixed(5));
    s.out.between.wallMs.push(wall);
  }
for (const name of chosen) {
  const s = subjects[name];
  const [results, wall] = await timed(() =>
    runCudaBatch(s.unit.source, s.fn, Array.from({ length: calls }, () => s.inputs), {
      benchmark: true,
      kernels: s.unit.kernels,
    }),
  );
  s.out.within = { gpuMs: results.map(r => +r.gpuMs.toFixed(5)), wallMs: wall };
  console.log(JSON.stringify(s.out));
}
