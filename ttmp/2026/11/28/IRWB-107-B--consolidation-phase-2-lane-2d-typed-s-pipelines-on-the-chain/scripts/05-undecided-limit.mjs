// 05: an undecided meaning gate (every case inconclusive at a tiny step limit), recorded and skipped as today.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource, ingestProject, runPipeline } = await import('../../../../../../dist/typed/project.js');
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');

const src = projectSource('first-steps', projectFiles('first-steps'));
const r0 = ingestProject(src);
const run = await runPipeline(r0, ['fold', 'cfg'], { manager: new AnalysisManager(), inputs: src.meta.inputs, limit: 1 });
console.log('runPipeline limit=1:', JSON.stringify(run.steps.map(s => ({ pass: s.pass, changed: s.changed, rejected: s.rejected?.slice(0, 100) }))));
console.log('artifact rev:', run.artifact.revision, 'r0 rev:', r0.revision);
