// Report 20's own probe: probes 02 and 05 of IRWB-099 inverted, against the built p2-done tree. Read-only.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = process.argv[2];
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { plants } = await imp('tests/typed/backend-steps-plants.mjs');
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { run, runSync, step } = await imp('dist/framework/strategy/index.js');
const { projectSource, ingestProject } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { PASSES, optimizationContract } = await imp('dist/typed/passes.js');
const B = await imp('dist/typed/backend/index.js');
const claims = e => (e.parts ?? [e]).map(x => `${x.claim}:${x.verdict}/${x.strength}`);

// (1) probe 02 inverted: fold on start-here, on the chain with the meaning contract as `also`
{
  const p = projectSource('start-here', projectFiles('start-here'));
  const r0 = ingestProject(p);
  const contract = optimizationContract({ inputs: p.meta.inputs ?? {}, count: 40, seed: 7 });
  const pass = PASSES.fold;
  for (const mode of ['stepwise', 'fused']) {
    const m = new AnalysisManager();
    for (const def of pass.obligations.preserves) await m.analyse(def, r0);
    const o = await run(step(pass, { also: [contract] }), r0, { manager: m, origin: r0, mode });
    console.log(`(1) fold ${mode} ${o.status} ${claims(o.certificate.steps[0].evidence).join('  ')}`);
  }
}
// (2) probe 05 inverted: the planted coalescing bug under backendTerm and both lowerings
{
  const plant = plants(B).find(p => p.step === 'rv32.coalesce');
  for (const id of ['bytecode-vm', 'sha-chacha', 'lz-roundtrip']) {
    const src = projectSource(id, projectFiles(id));
    const blocks = Program.fromProject(src).artifact();
    const check = { inputs: src.meta?.inputs };
    const line = [id];
    for (const mode of ['stepwise', 'fused']) {
      const { fns } = plant.fns();
      const o = await run(B.backendTerm({ options: plant.options, fns, check }), blocks, { manager: new AnalysisManager(), mode });
      line.push(`${mode} ${o.status} refused=${JSON.stringify(o.refused)} [${o.certificate.steps.map(s => `${s.id.slice(5)}:${s.status}`).join(' ')}]`);
    }
    for (const [name, f] of [['lowerImageStepped', B.lowerImageStepped], ['lowerImageValidated', B.lowerImageValidated]]) {
      const { fns } = plant.fns();
      const r = await f(blocks, plant.options, { manager: new AnalysisManager(), check, fns }).then(() => 'accepted', e => `${e.name} step=${e.step} check=${e.check} statements=${JSON.stringify(e.traces?.[0]?.statements ?? [])}`);
      line.push(`${name}: ${r}`);
    }
    console.log('(2) ' + line.join('\n    '));
  }
}
// (3) the elimination gap: lowerImageValidated's certificate on first-steps, elimination and symbolic
{
  const src = projectSource('first-steps', projectFiles('first-steps'));
  const blocks = Program.fromProject(src).artifact();
  for (const selection of [undefined, 'symbolic']) {
    const r = await B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager(), check: { inputs: src.meta?.inputs }, selection });
    const e = r.certificate.evidence;
    console.log(`(3) validated selection=${selection ?? 'elimination'}: ${e.verdict}/${e.strength} parts=[${claims(e).join(', ')}] relation=${JSON.stringify(r.certificate.relation)}`);
  }
}
