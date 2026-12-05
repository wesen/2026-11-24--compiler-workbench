// IRWB-079 probe 02: what do the records of a Tix chain say about the end-to-end claim?
// origin --split-sum (tolerance, against the origin)--> split program --lower-cuda (exact, against the split
// program)--> CUDA unit. Prints each step's declared relation, the reference its check names, the assurance its
// evidence supports, and every field of the final result that mentions the origin or a composed relation.
// No GPU: the lowering is the pending application (lowerTixCuda).
import { readFileSync } from 'node:fs';
const root = new URL('../../../../../../', import.meta.url).pathname;
const { compileTix, optimizeTix, lowerTixCuda, tixAlgorithm } = await import(root + 'dist/tensor/index.js');
const { splitPass } = await import(root + 'dist/tensor/passes.js');
const { applyTransformationSync } = await import(root + 'dist/framework/passes/index.js');
const { assuranceOf } = await import(root + 'dist/framework/contracts/index.js');
const { composeCorrespondence } = await import(root + 'dist/framework/ir/index.js');

const name = process.argv[2] ?? 'mlp';
const source = readFileSync(root + `corpus/tensor/${name}/main.tix`, 'utf8');
// inline first, so that the split's input is not the origin and the two revisions can be told apart
const program = optimizeTix(compileTix(source), ['inline']).program;
console.log('origin', program.origin.revision.slice(0, 8), 'current (after inline)', program.current.revision.slice(0, 8));

// step 1, through the public entry point
const optimized = optimizeTix(program, ['split-sum']);
console.log('optimizeTix steps:', JSON.stringify(optimized.steps));
console.log('optimizeTix result keys:', Object.keys(optimized), '| program keys:', Object.keys(optimized.program));

// step 1 again, through the runner, to see the whole result record
const r1 = applyTransformationSync(splitPass, program.current, { inputs: { origin: program.origin } });
const ev1 = r1.obligations.find(o => o.phase === 'ensures')?.evidence;
console.log('\nsplit-sum result keys:', Object.keys(r1));
console.log('split-sum relation:', r1.relation, '| obligations:', r1.obligations.map(o => `${o.phase}:${o.id}`));
console.log('split-sum evidence:', JSON.stringify({ method: ev1?.method, invariant: ev1?.invariant, total: ev1?.total, agree: ev1?.agree, inconclusive: ev1?.inconclusive }));
console.log('split-sum assuranceOf(evidence):', assuranceOf(ev1));

// step 2: the lowering of the split program (pending: the GPU check is owed)
const r2 = lowerTixCuda(optimized.program, name);
console.log('\nlower-cuda result keys:', Object.keys(r2));
console.log('lower-cuda relation:', r2.relation, '| pending:', r2.pending);
console.log('lower-cuda obligations:', JSON.stringify(r2.obligations));

// what composes today: the correspondences
let composed;
try {
  composed = composeCorrespondence(r1.correspondence, r2.correspondence);
  console.log('\ncomposeCorrespondence(split, lower): ok,', composed.entries.length, 'entries,', composed.from.revision.slice(0, 8), '->', composed.to.revision.slice(0, 8));
} catch (e) {
  console.log('\ncomposeCorrespondence(split, lower) threw:', e.message);
}
// what does not: is there any field on either result, or any export, that states "within tolerance of the
// origin, then exact"?
const mentionsOrigin = o => JSON.stringify(o, (k, v) => (ArrayBuffer.isView(v) ? undefined : v))?.includes(program.origin.revision);
console.log('split result mentions the origin revision outside `before`:', mentionsOrigin({ ...r1, before: undefined, artifact: undefined, correspondence: undefined }));
console.log('lowering result mentions the origin revision:', mentionsOrigin({ ...r2, before: undefined, artifact: undefined }));
const fw = await import(root + 'dist/framework/passes/index.js');
console.log('framework/passes exports with "compose" or "chain" in the name:', Object.keys(fw).filter(k => /compose|chain/i.test(k)));
