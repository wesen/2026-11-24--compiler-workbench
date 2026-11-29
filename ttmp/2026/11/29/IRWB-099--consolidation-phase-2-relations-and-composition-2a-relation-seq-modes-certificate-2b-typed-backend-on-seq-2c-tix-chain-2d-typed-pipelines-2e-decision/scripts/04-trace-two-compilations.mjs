#!/usr/bin/env node
// IRWB-099 probe 04: two compilations traced at p2-base, for the guide's section 2.
//   node 04-trace-two-compilations.mjs [typed-project=first-steps] [tix-program=mlp]
// Typed: Program.pipeline('O2') (the revisions it records), then the backend: lowerToImage (the default, pending
//   typed.lower-rv32), lowerImageStepped (four steps, their obligations' evidence), lowerImageValidated, and the
//   spike's term in both modes (certificate).
// Tix: optimizeTix(['inline', 'split-sum']) (steps and evidence), the schedule plan's records for one function,
//   lowerTixCuda (pending tensor.lower-cuda), and the spike's chain with the lowering owed (certificate).
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { run, runSync, seq, attemptStep } = await imp('dist/framework/strategy/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const B = await imp('dist/typed/backend/index.js');
const T = await imp('dist/tensor/index.js');
const TC = await imp('dist/tensor/chain.js');
const S = await imp('dist/tensor/strategy.js');
const { selectFunction } = await imp('dist/tensor/model.js');

const [typedId = 'first-steps', tixName = 'mlp'] = process.argv.slice(2);
const core = e => `${e.verdict}/${e.strength}`;
const short = r => r.slice(0, 8);
const ev = e => `${e.claim} ${core(e)} method=${e.method} premises=${e.premises.length}${e.counts ? ` counts=${JSON.stringify(e.counts)}` : ''}${e.reason ? ` reason=${JSON.stringify(e.reason).slice(0, 80)}` : ''}`;

console.log(`=== Typed: ${typedId}`);
const p = Program.fromProject(projectSource(typedId, projectFiles(typedId)));
const r0 = p.artifact();
console.log(`r0 ${r0.id} ${short(r0.revision)} functions=${r0.value.fns?.length ?? '?'}`);
const piped = await p.pipeline('O2');
for (const s of piped.steps) console.log(`  O2 step ${String(s.pass).padEnd(9)} ${s.rev} edits=${s.edits} changed=${s.changed}${s.check ? ` check=${s.check}` : ''}${s.rejected ? ` rejected` : ''}`);
console.log(`  revisions recorded: ${p.revisions.length - 1} (census: ${p.revisions.slice(1).map(r => `${r.pass}:${r.edits.length}`).join(' ')})`);
const blocks = r0; // the backend traces at r0, as the law tests and probes do
const def = B.lowerToImage(blocks);
console.log(`lowerToImage: ${def.image.id} ${short(def.image.revision)} insns=${def.image.value.insns.length} bytes=${def.image.value.bytes} pairs=${B.correspondencePairs(def.correspondence).size}`);
const stepped = await B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager() });
for (const s of stepped.steps) {
  const r = s.result;
  console.log(`  stepped ${s.id.padEnd(14)} -> ${r.artifact.id} ${short(r.artifact.revision)} edits=${r.edits}`);
  for (const o of r.obligations) console.log(`      ${o.phase} ${o.id}: ${ev(o.check)}`);
  console.log(`      result.evidence: ${core(r.evidence)}`);
}
console.log(`  stepped image ${short(stepped.image.revision)} same as lowerToImage: ${stepped.image.revision === def.image.revision}; chain of ${stepped.chain.length} correspondences, composed pairs=${B.correspondencePairs(stepped.correspondence).size}`);
const validated = await B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager() });
console.log(`  validated ${validated.result.pass.id} image same: ${validated.image.revision === def.image.revision}`);
for (const o of validated.result.obligations) console.log(`      ${o.phase} ${o.id}: ${ev(o.check)}`);
for (const mode of ['stepwise', 'fused']) {
  const o = await run(B.backendChain({}), blocks, { manager: new AnalysisManager(), mode });
  const c = o.certificate;
  console.log(`  chain ${mode}: ${o.status} image same: ${o.artifact.revision === def.image.revision}`);
  console.log(`      certificate origin=${short(c.origin.revision)} result=${c.result.artifact}@${short(c.result.revision)} relation=${JSON.stringify(c.relation)}`);
  console.log(`      evidence ${core(c.evidence)} parts=[${c.evidence.parts.map(e => e.claim + ':' + core(e)).join(', ')}]`);
  console.log(`      steps ${c.steps.map(s => `${s.id}:${s.status}`).join(' ')}; pairs=${B.correspondencePairs(c.correspondence).size}`);
}

console.log(`\n=== Tix: ${tixName}`);
const tp = T.compileTix(readFileSync(resolve(root, 'corpus/tensor', tixName, 'main.tix'), 'utf8'));
console.log(`origin ${tp.origin.id} ${short(tp.origin.revision)} functions=${tp.origin.value.functions.map(f => f.name).join(',')}`);
const opt = T.optimizeTix(tp, ['inline', 'split-sum']);
for (const s of opt.steps) console.log(`  optimizeTix ${s.pass.padEnd(9)} accepted=${s.accepted} changed=${s.changed} evidence=${s.evidence ? ev(s.evidence) : '-'}`);
console.log(`  current ${short(opt.program.current.revision)}`);
for (const f of opt.program.current.value.functions) {
  const sch = S.scheduleFunction(selectFunction(opt.program.current.value, f.name), true);
  console.log(`  schedule ${f.name}: initial kernels=${sch.initial.value.kernels.length} -> ${sch.schedule.value.kernels.map(k => `${k.name}:${k.kind}`).join(' ')}`);
  for (const r of sch.execution?.records ?? []) console.log(`      plan node ${r.nodeId} ${r.status}`);
  const low = T.lowerTixCuda(opt.program, f.name);
  console.log(`  lowerTixCuda ${f.name}: ${low.artifact.id} ${short(low.artifact.revision)} kernels=${low.artifact.value.kernels.map(k => k.name).join(',')} pending=${JSON.stringify(low.pending)} relation=${low.relation}`);
}
const fn = tp.origin.value.functions[0].name;
const chain = seq(attemptStep(TC.inlineStep), attemptStep(TC.splitStep), TC.lowerStep);
const o = await run(chain, tp.origin, { origin: tp.origin, params: { fn, fuse: true }, owed: 'no GPU in this probe' });
const c = o.certificate;
console.log(`  chain (lowering owed): ${o.status}; origin=${short(c.origin.revision)} result=${c.result?.artifact} relation=${JSON.stringify(c.relation)}`);
console.log(`      evidence ${core(c.evidence)} reason=${c.evidence.reason}; steps ${c.steps.map(s => `${s.id}:${s.status}`).join(' ')}`);
const syncO = runSync(seq(attemptStep(TC.inlineStep), attemptStep(TC.splitStep)), tp.origin, { origin: tp.origin });
console.log(`  runSync(inline ; split-sum) = optimizeTix: ${syncO.artifact.revision === opt.program.current.revision}`);
