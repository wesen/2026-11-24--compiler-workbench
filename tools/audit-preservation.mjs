// Audit every pass's preservation claims over the corpus: each pass is applied to every revision of each
// project's pipeline with auditPreservation, so a false claim is refused even when nothing had cached the fact.
import { installVendor } from './node-vendor.mjs';
import { projectIds, projectFiles } from './corpus.mjs';
await installVendor();
const { projectSource, ingestProject, runPipeline } = await import('../dist/typed/project.js');
const { PASSES } = await import('../dist/typed/passes.js');
const { AnalysisManager } = await import('../dist/framework/contracts/index.js');
// IRWB-119 (5B-3): the chain's `run` is the one entry for one application; its outcome is `applyOutcome`'s plus
// a certificate. `applyOutcome*` remain only for the workbench until 5D and for their test files until wave 4.
// (`run` locally names the pipeline's result below, so the driver is bound as `apply`.)
const { run: apply } = await import('../dist/framework/strategy/index.js');
const violations = new Map(); let applications = 0;
for (const id of projectIds()) {
  const p = projectSource(id, projectFiles(id)), r0 = ingestProject(p), manager = new AnalysisManager();
  const run = await runPipeline(r0, p.meta.pipeline === 'broken' ? 'O2' : p.meta.pipeline, { manager, inputs: p.meta.inputs });
  const revisions = [r0, ...run.steps.filter(s => s.changed).map(s => s.result.artifact)];
  for (const rev of revisions)
    for (const [name, pass] of Object.entries(PASSES)) {
      if (!pass.obligations.preserves.length) continue;
      applications++;
      // IRWB-092-B (1D): the audited application read as an Outcome. A false preservation claim is a refused
      // outcome whose failing evidence part claims `preserves:<analysis>`; the analysis id is read from the claim
      // (today it was read from the error's evidence). Typed passes declare no `ensures`, so nothing else refuses.
      const o = await apply(pass, rev, { manager, auditPreservation: true });
      if (o.status !== 'rejected') continue;
      const failing = (o.evidence.parts ?? []).find(x => x.verdict === 'fails' && x.claim.startsWith('preserves:'));
      if (!failing) continue;
      const key = `${name} -> ${failing.claim.slice('preserves:'.length)}`;
      if (!violations.has(key)) violations.set(key, []);
      violations.get(key).push(`${id}@r${rev.value.rev}`);
    }
}
console.log('applications', applications);
for (const [k, where] of violations) console.log(k.padEnd(36), where.length, 'e.g.', where.slice(0, 3).join(' '));
if (!violations.size) console.log('no false preservation claims');
