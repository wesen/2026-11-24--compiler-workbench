// IRWB-087-B probe 03 (decision 4C-3): the end-to-end cost of the binding on the path it actually runs, the Tix
// evaluator's tracked walk. Times `evaluateBounded` over the tensor corpus, repeated, and prints the total and the
// per-program times. Run it twice: once on the build of this lane (`src/tensor/error-bound.ts` as the binding), once
// on the build of a8209da (the body in place). The two runs of the same script interleave, so machine load affects
// them alike.
//
// Usage: node ttmp/.../scripts/03-bounded-eval-cost.mjs [repeats]
import fs from 'node:fs';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { evaluateBounded } from '../../../../../../dist/tensor/evaluate.js';

const repeats = Number(process.argv[2] ?? 5);
const PROGRAMS = ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax'];
const cases = [];
for (const name of PROGRAMS) {
  const p = compileTix(fs.readFileSync(`corpus/tensor/${name}/main.tix`, 'utf8'));
  const fn = p.origin.value.functions[0];
  const inputs = {};
  for (const param of fn.params) inputs[param.name] = { shape: param.shape.map(() => 8), data: new Float32Array(8 ** param.shape.length).fill(0.5) };
  cases.push([name, fn, inputs]);
}
// warm up, then time every program `repeats` times
for (const [, fn, inputs] of cases) evaluateBounded(fn, inputs);
const per = [];
const cpu0 = process.cpuUsage();
const t0 = process.hrtime.bigint();
for (let r = 0; r < repeats; r++)
  for (const [name, fn, inputs] of cases) {
    const t = process.hrtime.bigint();
    const out = evaluateBounded(fn, inputs);
    per.push([name, Number(process.hrtime.bigint() - t) / 1e6, out.bound.length]);
  }
const total = Number(process.hrtime.bigint() - t0) / 1e6;
const cpu = process.cpuUsage(cpu0);
const cpuMs = (cpu.user + cpu.system) / 1000;
const byName = new Map();
for (const [name, ms] of per) byName.set(name, [...(byName.get(name) ?? []), ms]);
for (const [name, times] of byName)
  console.log(`${name}: ${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(2)} ms/eval`);
console.log(`total over ${per.length} evaluations: ${total.toFixed(1)} ms wall, ${cpuMs.toFixed(1)} ms CPU`);
