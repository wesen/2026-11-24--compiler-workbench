// IRWB-070 step: the cost of runTixCuda's check. For each corpus/tensor program (its function of the same name),
// one input (the check's own case generator, cudaCases, the case with the most input elements), then REPS
// interleaved pairs: runTixCuda with the check left pending by name, and runTixCuda checked (the default). Wall
// milliseconds per run, median and range; both go to the remote GPU (tools/cuda-remote.mjs), one job at a time.
// Run from the repository root after `npm run build`: node <ticket>/scripts/03-tix-run-cost.mjs [--reps N] [names...]
import { readFileSync } from 'node:fs';
const R = '../../../../../../';
const T = await import(R + 'dist/tensor/index.js');
const { cudaCases } = await import(R + 'dist/tensor/contract.js');
const { selectFunction } = await import(R + 'dist/tensor/model.js');

const args = process.argv.slice(2);
const reps = args.includes('--reps') ? +args.splice(args.indexOf('--reps'), 2)[1] : 3;
const names = args.length ? args : ['matmul', 'softmax', 'layernorm', 'attention', 'mlp', 'conv2d'];
const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
let s = 1;
const rng = () => ((s = (s * 1103515245 + 12345) >>> 0), s / 2 ** 32);
for (const name of names) {
  const program = T.compileTix(readFileSync(new URL(`${R}corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8'));
  const size = c => Object.values(c.inputs).reduce((n, b) => n + b.data.length, 0);
  const inputs = cudaCases(selectFunction(program.current.value, name), rng).sort((a, b) => size(b) - size(a))[0]
    .inputs;
  const pending = [],
    checked = [];
  for (let i = 0; i < reps; i++) {
    let t = performance.now();
    await T.runTixCuda(program, name, inputs, { pending: { reason: 'cost probe' } });
    pending.push(performance.now() - t);
    t = performance.now();
    const r = await T.runTixCuda(program, name, inputs);
    checked.push(performance.now() - t);
    if (r.lowering.status !== 'accepted') throw Error(`${name}: ${JSON.stringify(r.lowering)}`);
  }
  const f = xs => `${median(xs).toFixed(0)} [${Math.min(...xs).toFixed(0)}, ${Math.max(...xs).toFixed(0)}]`;
  console.log(JSON.stringify({ name, elements: size({ inputs }), pendingMs: f(pending), checkedMs: f(checked) }));
}
