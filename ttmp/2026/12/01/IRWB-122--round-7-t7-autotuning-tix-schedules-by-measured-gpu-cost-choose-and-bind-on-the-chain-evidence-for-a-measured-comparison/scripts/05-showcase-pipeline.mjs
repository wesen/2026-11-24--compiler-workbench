// IRWB-122: the pipeline the autotuner benchmarks, written directly against the public API (a showcase).
//
// Two complete compilations of layernorm compete under measured GB10 time:
//   default  = lower the program as written (the default greedy fusion)
//   mean=8   = split the `mean` reduction into blocks of 8, then lower
// Each alternative is a chain term; `choose` checks both (tensor.cuda-meaning, on the GPU) before timing either,
// and picks the faster only on a `holds` comparison (2 % margin, alpha 0.05, looks after 5, 10, 15 samples).
//
//   node 05-showcase-pipeline.mjs [--reduced]     (repository root, after npm run build; uses the GPU via ssh)
import { readFileSync } from 'node:fs';
import { AnalysisManager, choose, run, seq, step } from '../../../../../../dist/framework/index.js';
import { compileTix, describeDevice, gpuTime } from '../../../../../../dist/tensor/index.js';
import { cudaLowering } from '../../../../../../dist/tensor/cuda-contract.js';
import { tixStep, TIX_OBSERVATION } from '../../../../../../dist/tensor/passes.js';
import { splitKPass } from '../../../../../../dist/tensor/split-k.js';

const root = new URL('../../../../../../', import.meta.url);
const source = readFileSync(new URL('corpus/tensor/layernorm/main.tix', root), 'utf8');
const program = compileTix(source);
const N = process.argv.includes('--reduced') ? 1024 : 4096, D = process.argv.includes('--reduced') ? 256 : 1024;
const shapes = { x: [N, D], gamma: [D], beta: [D], eps: [1] };

// ---- the pipeline -------------------------------------------------------------------------------------------
const lower = schedule =>
  step(cudaLowering, {
    observe: TIX_OBSERVATION, // the relation: equal f32 words, within the running-sum error bound
    external: 'gpu', // its check runs the unit on the GPU against the reference interpreter
    params: { fn: 'layernorm', fuse: true, ...(schedule && { schedule }) },
  });
const split = (statement, width) => tixStep(splitKPass, 'running', { width, statements: [statement] });
const splitSchedule = { fusion: 'rule', loops: 'rule', warps: 'rule', split: true };

const pipeline = choose(
  'showcase.layernorm',
  [
    { name: 'default', term: lower() },
    { name: 'mean=8', term: seq(split('mean', 8), lower(splitSchedule)) },
  ],
  gpuTime(program, 'layernorm', { shapes, device: await describeDevice() }),
  { margin: 0.02, alpha: 0.05, looks: [5, 10, 15] },
);

const t0 = performance.now();
const outcome = await run(pipeline, program.current, {
  origin: program.origin,
  inputs: { toleranceRule: 'running' },
  manager: new AnalysisManager(),
});
const seconds = ((performance.now() - t0) / 1000).toFixed(1);

// ---- what came out --------------------------------------------------------------------------------------------
const aff = a =>
  [...a.terms.map(([v, c]) => (c === 1 ? v : `${c}*${v}`)), ...(a.constant || !a.terms.length ? [a.constant] : [])].join(
    ' + ',
  );
const ext = x => (x.kind === 'dim' ? aff(x.dim) : x.kind === 'blocks' ? `${aff(x.dim)}/${x.width}` : `${x.width}`);
const expr = e =>
  e.kind === 'literal' ? e.text
  : e.kind === 'shape' ? e.name
  : e.kind === 'load' ? `${e.name}[${e.indices.map(aff).join(',')}]`
  : e.kind === 'reduce' ? `(${e.op}(${e.axes.map(a => `${a.id}<${ext(a.extent)}`).join(', ')}) ${expr(e.body)})`
  : ['+', '-', '*', '/'].includes(e.op) ? `(${expr(e.args[0])} ${e.op} ${expr(e.args[1])})`
  : `${e.op}(${e.args.map(expr).join(', ')})`;
const tix = fn => fn.statements.map(s => `  ${s.name}[${s.axes.map(a => `${a.id}<${ext(a.extent)}`).join(',')}] = ${expr(s.expr)};`).join('\n');

const record = outcome.certificate.choices.at(-1);
const name = key => record.alternatives.find(a => a.observation?.key === key)?.name ?? key.slice(0, 8);
const median = v => [...v].sort((a, b) => a - b)[v.length >> 1];
console.log(`layernorm x [${N},${D}] on ${record.provenance?.device ?? '?'}: ${seconds} s\n`);
console.log(`choose ${record.id}: chosen ${record.chosen} (${record.reason}, ${record.looks} looks)`);
for (const a of record.alternatives)
  console.log(
    `  ${a.name.padEnd(8)} ${a.status.padEnd(9)} ${a.evidence?.verdict ?? ''}/${a.evidence?.strength ?? ''}` +
      (a.observation ? `  median ${median(a.observation.values).toFixed(4)} ms of ${a.observation.values.length}` : ''),
  );
for (const c of record.comparisons) {
  const [x, y] = c.detail.keys.map(name), { lower, upper } = c.detail.speedup;
  console.log(`  "${x} faster than ${y} by ${c.detail.margin * 100}%": ${c.verdict}/${c.strength}, speedup in [${lower.toFixed(3)}, ${upper.toFixed(3)}]`);
}

console.log(`\ncertificate: ${outcome.status}, ${outcome.evidence.verdict}/${outcome.evidence.strength}`);
for (const s of outcome.certificate.steps)
  console.log(`  ${s.id.padEnd(22)} ${s.outcome.status.padEnd(9)} ${s.outcome.evidence.verdict}/${s.outcome.evidence.strength}`);
console.log(`  relation: ${JSON.stringify(outcome.certificate.relation)}`);

const steps = outcome.certificate.steps;
const lowered = steps.at(-1).outcome.result.artifact.value;
const tixIn = steps.length > 1 ? steps.at(-2).outcome.result.artifact.value : program.current.value;
console.log(`\nTix as compiled (after the chosen pipeline's passes):\n${tix(tixIn.functions[0])}`);
console.log(`\nkernels: ${lowered.kernels.map(k => `${k.name}[${k.statements.join(',')}]`).join('  ')}`);
console.log(`\nCUDA (${lowered.source.split('\n').length} lines):\n${lowered.source}`);
