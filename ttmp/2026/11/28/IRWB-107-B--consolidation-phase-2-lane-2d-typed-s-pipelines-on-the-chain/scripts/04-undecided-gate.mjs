// 04: does a meaning check with zero cases refuse as `undecided`, and do the loops record it as a gate
// rejection (today's behaviour) through the chain?
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource, ingestProject, runPipeline } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');

const src = projectSource('first-steps', projectFiles('first-steps'));
const r0 = ingestProject(src);
const run = await runPipeline(r0, ['fold'], { manager: new AnalysisManager(), inputs: src.meta.inputs, count: 0 });
console.log('runPipeline count=0:', JSON.stringify(run.steps.map(s => ({ pass: s.pass, changed: s.changed, rejected: s.rejected?.slice(0, 80) }))));
console.log('artifact rev:', run.artifact.revision, 'origin rev:', r0.revision);

const p = Program.fromProject(src);
const res = await p.pipeline(['fold', 'cfg'], { count: 0 });
console.log('Program.pipeline count=0:', JSON.stringify(res.steps.map(s => ({ pass: s.pass, changed: s.changed, rejected: s.rejected?.slice(0, 80), skipped: s.skipped }))));
console.log('p.rev:', p.rev);
