#!/usr/bin/env node
// IRWB-100-A probe 04: where the fused chain's extra cost is, per stage, on one project (p2-base code).
//   node --expose-gc 04-stage-costs.mjs [project=chess-search] [rounds=5]
// For the three intermediate/final stages (selected, physical, image) it times, median of `rounds`:
//   raw:   the step function on plain values (what lowerImageValidated's prepare does)
//   art:   createIRArtifact of the stage (immutable copy, validate, fingerprint, revision, projection)
//   view:  openIR + graph().entities of the stage (what the next step's prepareCross reads)
//   corr:  makeCorrespondence of the step's entries over both entity lists (prepareCross's completion)
//   cover: the end-to-end correspondence (coverEntries, then makeCorrespondence), which both sides pay once
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { createIRArtifact, openIR, makeCorrespondence } = await imp('dist/framework/ir/index.js');
const { livenessAnalysis, rangesAnalysis } = await imp('dist/typed/analyses.js');
const S = await imp('dist/typed/backend/steps.js');
const { machAdapter } = await imp('dist/typed/backend/mach.js');
const { imageAdapter, coverEntries } = await imp('dist/typed/backend/image.js');
const { blocksAdapter } = await imp('dist/typed/ir.js');
const [id = 'chess-search', roundsArg = '5'] = process.argv.slice(2);
const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
const time = f => {
  global.gc?.();
  const t0 = process.cpuUsage();
  const v = f();
  const t = process.cpuUsage(t0);
  return [(t.user + t.system) / 1000, v];
};
const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const rows = {};
const add = (k, ms) => (rows[k] ??= []).push(ms);
for (let r = 0; r < Number(roundsArg); r++) {
  const [t1, sel] = time(() => S.selectMach(blocks, {}, facts));
  add('select raw', t1);
  const [t2, phys] = time(() => S.allocateMach(sel.output));
  add('allocate raw', t2);
  const [t3, img] = time(() => S.encodeMach(phys.output));
  add('encode raw', t3);
  const stages = [
    ['selected', machAdapter, sel, blocks, blocksAdapter],
    ['physical', machAdapter, phys, null, machAdapter],
    ['image', imageAdapter, img, null, machAdapter],
  ];
  let prev = blocks;
  for (const [name, adapter, out, , prevAdapter] of stages) {
    const [ta, art] = time(() => createIRArtifact(adapter, `${name}:${id}`, out.output));
    add(`${name} art`, ta);
    const [tv, ents] = time(() => openIR(art, adapter).graph().entities.map(e => e.id));
    add(`${name} view`, tv);
    const src = openIR(prev, prevAdapter).graph().entities.map(e => e.id);
    const [tc] = time(() =>
      makeCorrespondence({ artifact: prev.id, revision: prev.revision }, { artifact: art.id, revision: art.revision }, src, ents, out.correspondence ?? []),
    );
    add(`${name} corr`, tc);
    prev = art;
  }
  const [tcov] = time(() => {
    const src = openIR(blocks, blocksAdapter).graph().entities.map(e => e.id);
    const tgt = openIR(prev, imageAdapter).graph().entities.map(e => e.id);
    return makeCorrespondence({ artifact: blocks.id, revision: blocks.revision }, { artifact: prev.id, revision: prev.revision }, src, tgt, coverEntries(blocks, prev.value, prev.id));
  });
  add('cover corr', tcov);
}
for (const [k, v] of Object.entries(rows)) console.log(`${k.padEnd(16)} ${median(v).toFixed(0).padStart(6)} ms`);
