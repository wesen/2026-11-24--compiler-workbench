// IRWB-071-B probe 9: the equation validator alone against the step it checks (allocate and finish), repeated,
// for profiling (`node --cpu-prof --cpu-prof-dir=DIR <this>`) and for a per-function ratio.
//   node <ticket>/scripts/09-equations-bench.mjs [--reps N] [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const ri = argv.indexOf('--reps');
const reps = ri >= 0 ? +argv.splice(ri, 2)[1] : 20;
const ids = argv.length ? argv : projectIds();
const sels = [];
for (const id of ids) {
  const blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  try { sels.push(B.selectMach(blocks, {}, facts).output); } catch {}
}
const phys = sels.map(s => B.allocateMach(s).output);
let alloc = [], check = [], fns = 0, items = 0, visits = 0, largest = 0;
for (let r = -2; r < reps; r++) {
  let t0 = performance.now();
  for (const s of sels) B.allocateMach(s);
  const a = performance.now() - t0;
  t0 = performance.now();
  for (const [i, s] of sels.entries()) {
    const v = B.checkEquations(s, phys[i]);
    if (!v.ok) throw new Error(v.reason);
    if (r === 0) { visits += v.evidence.visits; largest = Math.max(largest, v.evidence.equations); fns += s.fns.length; items += phys[i].fns.reduce((n, f) => n + f.code.length, 0); }
  }
  const c = performance.now() - t0;
  if (r >= 0) { alloc.push(a); check.push(c); }
}
const med = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
console.log(`${sels.length} projects, ${fns} functions, ${items} physical items, ${visits} block visits, largest equation set ${largest}`);
console.log(`allocate+finish ${med(alloc).toFixed(1)} ms (min ${Math.min(...alloc).toFixed(1)})   equations ${med(check).toFixed(1)} ms (min ${Math.min(...check).toFixed(1)})   ratio ${(med(check) / med(alloc)).toFixed(2)}`);
