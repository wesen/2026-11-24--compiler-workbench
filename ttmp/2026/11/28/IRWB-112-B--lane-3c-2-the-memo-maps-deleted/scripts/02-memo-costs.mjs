// IRWB-112-B probe 02: what a memo hit and a memo miss cost each of the eight definition factories, before and after
// the memo maps were deleted.
//    node 02-memo-costs.mjs [typed-project]        (default: chess-search; run after npm run build)
// A "miss" uses a fresh seed (a parameter set the map has never seen); a "hit" repeats it. While the map exists the
// two columns differ; after the deletion both are the cost of a construction, which is what a call now always pays.
// Medians of 50 calls after a warm-up call each.
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const [typedId = 'chess-search'] = process.argv.slice(2);
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const P = await imp('dist/typed/passes.js');
const E = await imp('dist/typed/evaluate.js');
const CS = await imp('dist/typed/cases-strong.js');
const R = await imp('dist/typed/backend/run.js');
const S = await imp('dist/typed/backend/steps.js');
const K = await imp('dist/typed/backend/compile.js');

const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const inputs = Program.fromProject(projectSource(typedId, projectFiles(typedId))).inputs;
const factories = {
  meaningKept: seed => E.meaningKept({ inputs, seed }),
  optimizationContract: seed => P.optimizationContract({ inputs, seed }),
  meaningKeptStrong: seed => CS.meaningKeptStrong({ inputs, seed }),
  strongOptimizationContract: seed => CS.strongOptimizationContract({ inputs, seed }),
  imageAgrees: seed => R.imageAgrees({ inputs, seed }),
  loweringContract: seed => R.loweringContract({ inputs, seed }),
  selectionContract: seed => S.selectionContract({ inputs, seed }),
  imageLowering: seed => K.imageLowering({ inputs, seed }),
};
console.log(`${typedId}; ms per call, median of 50 after a warm-up call`);
console.log('factory'.padEnd(28), 'miss'.padStart(8), 'hit'.padStart(8), 'hit/miss'.padStart(9));
for (const [name, make] of Object.entries(factories)) {
  make(0);
  const miss = [], hit = [];
  for (let i = 0; i < 50; i++) {
    let t = performance.now();
    make(10_000 + i);
    miss.push(performance.now() - t);
    t = performance.now();
    make(10_000 + i);
    hit.push(performance.now() - t);
  }
  const m = median(miss), h = median(hit);
  console.log(name.padEnd(28), m.toFixed(4).padStart(8), h.toFixed(4).padStart(8), (h / m).toFixed(2).padStart(9));
}
