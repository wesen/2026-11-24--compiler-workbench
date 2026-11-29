// 02: the exact shape today's '40/40' dig reads, and where the same numbers live on the outcome's obligations.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { Program } = await import('../../../../../../dist/typed/program.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { PASSES, optimizationContract } = await import('../../../../../../dist/typed/passes.js');
const { applyOutcome } = await import('../../../../../../dist/framework/passes/index.js');

for (const id of ['first-steps', 'blend']) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  const contract = optimizationContract({ inputs: p.inputs, count: 40 });
  const o = await applyOutcome(PASSES.fold, p.head, {
    manager: p.manager,
    ensures: [contract],
    inputs: { origin: p.origin },
  });
  const r = o.result;
  const checks = r.contract?.execution?.checks ?? [];
  console.log(`--- ${id}: ${checks.length} execution checks`);
  for (const c of checks) console.log('  exec', c.phase, JSON.stringify(c.evidence).slice(0, 200));
  const today = checks.find(c => c.phase === 'ensures' && c.evidence?.method === 'sampled')?.evidence;
  console.log('  today dig:', today && `${today.counts.holds}/${today.counts.holds + today.counts.fails}`);
  const ob = o.obligations.find(c => c.phase === 'ensures');
  console.log('  obligation check method:', ob.check.method, 'parts:', ob.check.parts?.length);
  for (const part of ob.check.parts ?? [])
    console.log('    part', part.claim, part.method, JSON.stringify(part.counts));
}
