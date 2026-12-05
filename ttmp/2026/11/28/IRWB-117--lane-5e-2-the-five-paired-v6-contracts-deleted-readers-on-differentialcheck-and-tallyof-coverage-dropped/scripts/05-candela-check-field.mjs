// IRWB-117 (finding 20): the `check` field tools/candela-o2.mjs reports per step, computed by its new expression on
// runPipeline's steps of a small corpus project (candela itself takes minutes): `agree` for a changed step whose
// meaning check held, absent for an unchanged one. Also prints what the old expression (`result.contract`) gave.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const root = new URL('../../../../../../', import.meta.url);
const { AnalysisManager } = await import(new URL('dist/framework/contracts/index.js', root));
const { projectSource, ingestProject, runPipeline } = await import(new URL('dist/typed/project.js', root));
const p = projectSource('blend', projectFiles('blend')), r0 = ingestProject(p);
const run = await runPipeline(r0, 'O2', { manager: new AnalysisManager(), inputs: p.meta.inputs });
const meaningCheck = result => result?.evidence?.parts?.find(e => e.claim === 'typed.optimization')?.verdict;
for (const s of run.steps)
  console.log(s.pass.padEnd(10), s.changed ? 'changed  ' : 'unchanged', 'new:', meaningCheck(s.result) === 'holds' ? 'agree' : undefined,
    ' old:', s.result?.contract ? 'agree' : undefined);
