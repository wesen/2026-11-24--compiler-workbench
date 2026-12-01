// IRWB-137 probe 01 (CPU): does a framework `choose` run complete Tix pipelines (split-k, then the lowering with a
// SchedulePlan) when the lowering's GPU check is fed by the reference interpreter, and what does the record hold?
//   node 01-choose-cpu-probe.mjs   (from the worktree root, after npm run build)
import { readFileSync } from 'node:fs';
import { AnalysisManager, run, seq, step } from '../../../../../../dist/framework/index.js';
import { choose } from '../../../../../../dist/framework/strategy/chain.js';
import { sampledCost } from '../../../../../../dist/framework/measure/index.js';
import { compileTix, cudaSource } from '../../../../../../dist/tensor/index.js';
import { createCudaLowering } from '../../../../../../dist/tensor/cuda-contract.js';
import { evaluate } from '../../../../../../dist/tensor/evaluate.js';
import { splitKPass } from '../../../../../../dist/tensor/split-k.js';
import { tixStep, TIX_OBSERVATION } from '../../../../../../dist/tensor/passes.js';

const root = new URL('../../../../../../', import.meta.url);
const program = compileTix(readFileSync(new URL('corpus/tensor/softmax/main.tix', root), 'utf8'));
const engine = async (_source, f, cases) => cases.map(inputs => ({ ...evaluate(f, inputs, 'f32'), gpuMs: 0 }));
const lowering = createCudaLowering('probe-01', engine).lowering;
const lower = schedule =>
  step(lowering, { observe: TIX_OBSERVATION, external: 'gpu', params: { fn: 'softmax', fuse: true, schedule } });
let observed = [];
const cost = sampledCost({
  id: 'probe.time', version: '1', unit: 'ms', device: 'cpu', workload: 'w', protocol: 'p',
  key: a => a.contentHash,
  *sample(cands) {
    observed.push(cands.map(c => c.value.kernels.map(k => k.name + ':' + k.mapping).join(' ')));
    // the split unit (block mode, not today's source) is scripted 2x faster
    const today = cudaSource(program, 'softmax');
    return cands.map(c => (c.value.kernels.length === 1 && c.value.source !== today ? [1, 1, 1, 1, 1] : [2, 2, 2, 2, 2]));
  },
});
const t0 = performance.now();
const o = await run(
  choose('probe', [
    { name: 'default', term: lower(undefined) },
    { name: 'unfused+tiled', term: lower({ fusion: 'unfused', loops: 'rule' }) },
    { name: 's=32', term: seq(tixStep(splitKPass, 'running', { width: 32, statements: ['s'] }), lower({ fusion: 'rule', loops: 'rule', warps: 'rule', split: true })) },
  ], cost, { margin: 0.02, looks: [5, 10, 15], alpha: 0.05 }),
  program.current,
  { origin: program.origin, inputs: { toleranceRule: 'running' }, manager: new AnalysisManager() },
);
console.log('ms', (performance.now() - t0).toFixed(0), 'status', o.status, 'relation', JSON.stringify(o.certificate.relation));
console.log('result IR', o.result?.artifact.id, 'steps', o.certificate.steps.map(s => `${s.id}:${s.status}`));
const [rec] = o.certificate.choices;
console.log(JSON.stringify({ chosen: rec.chosen, reason: rec.reason, looks: rec.looks, options: rec.options,
  alternatives: rec.alternatives.map(a => ({ name: a.name, status: a.status, relation: a.relation, n: a.observation?.values.length })),
  comparisons: rec.comparisons.map(c => ({ claim: c.claim, verdict: c.verdict, strength: c.strength, detail: c.detail })) }, null, 1));
console.log('observed rounds', observed);
console.log('winner steps', o.certificate.steps.map(s => [s.id, s.outcome.result?.artifact.id, s.outcome.result?.artifact.revision?.slice?.(0, 8)]));
