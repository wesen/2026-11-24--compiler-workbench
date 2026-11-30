// IRWB-112-B probe 05: the second side effect the guide names — a WeakMap keyed by a definition object (guide 7.3).
//    node 05-weakmap-by-definition.mjs       (run after npm run build)
// `differential()` sets `SPECS` (differential.ts:145) for the invariant object it returns, and `differentialSpec`
// reads it. Every caller in `src/` reads it with the object it holds or has just built (the worker builds
// `meaningKept(job.params)` per job, `meaningSteps`/`machAgrees` take `selectionContract(check).ensures[0]`), so a
// fresh object per call loses nothing. And the result cache the spec enables (`REUSE`) is keyed by content, not by
// the object: two definitions with equal parameters share their cases, baseline outcomes and verdicts.
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const C = await imp('dist/framework/contracts/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const E = await imp('dist/typed/evaluate.js');
const S = await imp('dist/typed/backend/steps.js');

const program = Program.fromProject(projectSource('blend', projectFiles('blend')));
const ports = { origin: program.origin, candidate: program.origin };
const inputs = program.inputs;

const a = E.meaningKept({ inputs }),
  b = E.meaningKept({ inputs });
console.log(`two calls: a === b? ${a === b}; versions ${a.version} / ${b.version}`);

const sa = C.differentialSpec(a),
  sb = C.differentialSpec(b);
console.log(`differentialSpec of each: ok, spec objects distinct? ${sa !== sb}`);
console.log(`  same id/version/count/seed: ${[sa.id === sb.id, sa.version === sb.version, sa.count === sb.count, sa.seed === sb.seed].join(', ')}`);
console.log(`  same baselineKey: ${sa.baselineKey(ports) === sb.baselineKey(ports)}`);
try {
  C.differentialSpec({ id: 'x', version: '1' });
} catch (e) {
  console.log(`  a non-differential object: ${e.message}`);
}
// a selection contract's invariant, the other in-src caller
const inv = S.selectionContract({ count: 4 }).ensures[0].invariant;
console.log(`  selectionContract(check).ensures[0].invariant: ${C.differentialSpec(inv).id}`);

// the result cache is keyed by content: the second definition replays the first one's verdicts
C.setDifferentialReuse(true);
C.differentialStats(true);
const one = C.runDifferential(sa, ports);
const first = C.differentialStats(true);
const two = C.runDifferential(sb, ports);
const second = C.differentialStats(true);
console.log(
  `through definition a: ${first.subjectRuns} subject runs, ${first.replayed} replayed; ` +
    `through definition b: ${second.subjectRuns} subject runs, ${second.replayed} replayed`,
);
console.log(`verdicts agree: ${one.status === two.status && one.agree === two.agree && one.total === two.total}`);
