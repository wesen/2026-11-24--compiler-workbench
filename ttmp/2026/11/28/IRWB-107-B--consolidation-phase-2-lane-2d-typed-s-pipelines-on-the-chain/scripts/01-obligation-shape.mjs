// 01: what does a Typed pass application's Outcome.obligations look like through the chain vs the runner?
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { Program } = await import('../../../../../../dist/typed/program.js');
const { projectSource, pipelineTerm } = await import('../../../../../../dist/typed/project.js');
const { PASSES } = await import('../../../../../../dist/typed/passes.js');
const { optimizationContract } = await import('../../../../../../dist/typed/passes.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { run } = await import('../../../../../../dist/framework/strategy/chain.js');

const src = projectSource('first-steps', projectFiles('first-steps'));
const p = Program.fromProject(src);
const contract = optimizationContract({ inputs: p.inputs, count: 40 });

// the runner's own obligations for one application
const { applyOutcome } = await import('../../../../../../dist/framework/passes/index.js');
const o = await applyOutcome(PASSES.fold, p.head, {
  manager: p.manager,
  ensures: [contract],
  inputs: { origin: p.origin },
});
console.log('runner obligations:');
for (const c of o.obligations)
  console.log(' ', c.phase, c.id, 'check:', JSON.stringify(c.check).slice(0, 300));
if ('result' in o) {
  console.log('result.contract?.execution?.checks[0]:', JSON.stringify(o.result.contract?.execution?.checks?.[0])?.slice(0, 300));
}

// through the chain
let first = true;
const out = await run(pipelineTerm(['fold'], { contract, resolve: n => PASSES[n] }), p.head, {
  manager: new AnalysisManager(),
  origin: p.origin,
  onStep: report => {
    console.log('chain step report outcome obligations:');
    for (const c of report.outcome.obligations)
      console.log(' ', c.phase, c.id, 'check:', JSON.stringify(c.check).slice(0, 300));
  },
});
console.log('chain status', out.status);
