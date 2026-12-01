// IRWB-119 probe 01: does `run` (the chain's entry for one application) cost more memory than `applyOutcome` in
// tools/audit-preservation.mjs? The tool applies every pass with preservation claims to every revision of every
// corpus pipeline with `auditPreservation: true`; on this machine it ran out of heap after ~435 s and ~3.8 GB. This
// probe runs the same loop over the first `N` projects (default 3) under both drivers, in separate child processes,
// and prints the heap after each project so the two growths can be compared.
//
// Run from the repository root after `npm run build`:
//   node <ticket>/scripts/01-audit-memory.mjs            (both drivers, 3 projects each)
//   node <ticket>/scripts/01-audit-memory.mjs run 5      (one driver, 5 projects)
const root = new URL('../../../../../../', import.meta.url);
const imp = p => import(new URL(p, root).href);
const [driver = 'both', count = '3'] = process.argv.slice(2);

async function audit(name) {
  const { installVendor } = await imp('tools/node-vendor.mjs');
  await installVendor();
  const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
  const { projectSource, ingestProject, runPipeline } = await imp('dist/typed/project.js');
  const { PASSES } = await imp('dist/typed/passes.js');
  const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
  const { applyOutcome } = await imp('dist/framework/passes/index.js');
  const { run } = await imp('dist/framework/strategy/index.js');
  const apply = name === 'applyOutcome' ? applyOutcome : run;
  const rows = [];
  let applications = 0;
  for (const id of projectIds().slice(0, Number(count))) {
    const p = projectSource(id, projectFiles(id)),
      r0 = ingestProject(p),
      manager = new AnalysisManager();
    const pipeline = await runPipeline(r0, p.meta.pipeline === 'broken' ? 'O2' : p.meta.pipeline, {
      manager,
      inputs: p.meta.inputs,
    });
    const revisions = [r0, ...pipeline.steps.filter(s => s.changed).map(s => s.result.artifact)];
    let rejected = 0;
    for (const rev of revisions)
      for (const pass of Object.values(PASSES)) {
        if (!pass.obligations.preserves.length) continue;
        applications++;
        const o = await apply(pass, rev, { manager, auditPreservation: true });
        if (o.status === 'rejected') rejected++;
      }
    // measured after a collection when the child was started with --expose-gc: retained heap, not garbage
    global.gc?.();
    global.gc?.();
    rows.push({
      project: id,
      revisions: revisions.length,
      applications,
      rejected,
      heapMB: +(process.memoryUsage().heapUsed / 2 ** 20).toFixed(1),
    });
  }
  console.log(JSON.stringify({ driver: name, rows }, null, 1));
}

if (driver === 'both') {
  const { spawnSync } = await import('node:child_process');
  for (const name of ['applyOutcome', 'run'])
    console.log(
      spawnSync(process.execPath, ['--expose-gc', new URL(import.meta.url).pathname, name, count], {
        encoding: 'utf8',
      }).stdout,
    );
} else await audit(driver);
