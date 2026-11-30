// IRWB-112-A probe 01: the wall time of the path that builds the deleted definitions, before and after the lane.
// One round = Program.fromProject(chess-search).pipeline('O2') (which builds typed.optimization per changed pass)
// + lowerToImage (imageLowering) + lowerImageChecked (imageLowering + loweringContract + imageAgrees).
//   node 01-pipeline-time.mjs [rounds]     (default 5; run after npm run build)
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';

await installVendor();
const rounds = +(process.argv[2] ?? 5);
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { IRStore } = await import('../../../../../../dist/framework/ir/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const B = await import('../../../../../../dist/typed/backend/index.js');

const source = projectSource('chess-search', projectFiles('chess-search'));
const times = [];
for (let i = 0; i < rounds; i++) {
  const manager = new AnalysisManager(),
    store = new IRStore();
  const p = Program.fromProject(source, { inputs: source.meta.inputs });
  const t0 = performance.now();
  await p.pipeline('O2', { manager, inputs: source.meta.inputs });
  const pipe = performance.now();
  B.lowerToImage(p.artifact());
  const toImage = performance.now();
  await B.lowerImageChecked(p.artifact(), {}, { manager, store, check: { inputs: source.meta.inputs } });
  const checked = performance.now();
  times.push({ pipe: pipe - t0, toImage: toImage - pipe, checked: checked - toImage });
}
const med = k => {
  const v = times.map(t => t[k]).sort((a, b) => a - b);
  return (v[(v.length >> 1) - 1] + v[v.length >> 1]) / 2;
};
console.log(JSON.stringify({ rounds, pipelineMs: +med('pipe').toFixed(1), lowerToImageMs: +med('toImage').toFixed(1), lowerImageCheckedMs: +med('checked').toFixed(1) }));
