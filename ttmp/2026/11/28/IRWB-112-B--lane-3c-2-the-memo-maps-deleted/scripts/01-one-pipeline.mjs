// IRWB-112-B probe 01: what one pipeline run costs, before and after the definition memo maps were deleted.
//    node 01-one-pipeline.mjs [typed-project] [runs]      (defaults: chess-search, 3; run after npm run build)
// Reports, per run and as a median: `Program.pipeline('O2')` (with the meaning check), `lowerToImage`, and
// `lowerImageChecked` with equal parameters, all on one `Program`. The point of the measure is that a factory now
// builds its definition on every call (guide 7.3's first side effect), so the delta belongs inside the noise of a
// six-second run; the medians make that visible. No map is patched here: nothing is counted, only timed.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const [typedId = 'chess-search', runs = '3'] = process.argv.slice(2);
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const B = await imp('dist/typed/backend/index.js');

const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const ms = t0 => performance.now() - t0;
const fmt = xs => `${median(xs).toFixed(1)} ms (n=${xs.length}, min ${Math.min(...xs).toFixed(1)})`;
const src = projectSource(typedId, projectFiles(typedId));

const pipeline = [], toImage = [], checked = [], insns = [];
for (let i = 0; i < +runs; i++) {
  const program = Program.fromProject(src);
  let t = performance.now();
  const run = await program.pipeline('O2');
  pipeline.push(ms(t));
  console.log(
    `run ${i + 1}: O2 ${run.steps.length} steps, ${run.steps.filter(s => s.changed).length} changed, ` +
      `${pipeline.at(-1).toFixed(1)} ms`,
  );
  t = performance.now();
  const image = B.lowerToImage(program.artifact());
  toImage.push(ms(t));
  insns.push(image.image.value.insns.length);
  t = performance.now();
  const a = await B.lowerImageChecked(program.artifact(), {}, { manager: program.manager, check: {} });
  const b = await B.lowerImageChecked(program.artifact(), {}, { manager: program.manager, check: {} });
  checked.push(ms(t) / 2);
  if (a.image.revision !== b.image.revision)
    console.log('  !! two lowerImageChecked calls of equal parameters gave different images');
}

console.log(`\n${typedId}, ${runs} runs of one Program each:`);
console.log(`  pipeline('O2') with the meaning check   ${fmt(pipeline)}`);
console.log(`  lowerToImage (pending, no check)       ${fmt(toImage)}`);
console.log(`  lowerImageChecked (mean of a pair)     ${fmt(checked)}`);
console.log(`  RV32 instructions                      ${insns.join(', ')}`);

// The construction itself, against the registry's comparison of a repeat registration: the two costs that a memo hit
// used to avoid. Medians of 200 calls; the definition objects are the factories' own.
const C = await imp('dist/framework/contracts/index.js');
const { canonical } = await imp('dist/framework/core/data.js');
const P = await imp('dist/typed/passes.js');
const E = await imp('dist/typed/evaluate.js');
const R = await imp('dist/typed/backend/run.js');
const S = await imp('dist/typed/backend/steps.js');
const K = await imp('dist/typed/backend/compile.js');
const inputs = Program.fromProject(src).inputs;
const cost = (label, make) => {
  const xs = [];
  for (let i = 0; i < 200; i++) {
    const t = performance.now();
    make();
    xs.push(performance.now() - t);
  }
  console.log(`  ${label.padEnd(30)} ${median(xs).toFixed(4)} ms`);
};
console.log(`\n  one construction (median of 200):`);
cost('meaningKept', () => E.meaningKept({ inputs }));
cost('optimizationContract', () => P.optimizationContract({ inputs }));
cost('imageAgrees', () => R.imageAgrees({ inputs }));
cost('loweringContract', () => R.loweringContract({ inputs }));
cost('selectionContract', () => S.selectionContract({ inputs }));
cost('imageLowering', () => K.imageLowering({ inputs }));
const one = E.meaningKept({ inputs });
const cost2 = [];
for (let i = 0; i < 200; i++) {
  const t = performance.now();
  canonical(C.describeDefinition(one));
  cost2.push(performance.now() - t);
}
console.log(`  ${'registry: canonical(descriptor)'.padEnd(30)} ${median(cost2).toFixed(4)} ms`);
