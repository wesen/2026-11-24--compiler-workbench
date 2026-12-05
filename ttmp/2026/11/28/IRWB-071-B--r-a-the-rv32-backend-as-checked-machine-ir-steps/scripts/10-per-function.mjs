// IRWB-071-B probe 10: per function, the equation validator against the step it checks, and the decode validator
// against encoding. Each function is taken alone (a one-function machine value); the time is the minimum of REPS
// runs, which under a loaded machine is the best estimate of the work itself.
//   node <ticket>/scripts/10-per-function.mjs [--reps N] [--O2] [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const ri = argv.indexOf('--reps');
const reps = ri >= 0 ? +argv.splice(ri, 2)[1] : 7;
const oi = argv.indexOf('--O2');
const O2 = oi >= 0 ? (argv.splice(oi, 1), true) : false;
const ids = argv.length ? argv : projectIds();
const best = f => { let m = Infinity; for (let i = 0; i < reps; i++) { const t0 = performance.now(); f(); m = Math.min(m, performance.now() - t0); } return m; };
const rows = [];
for (const id of ids) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  try { if (O2) await p.pipeline('O2'); } catch { continue; }
  const blocks = p.artifact();
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  let sel;
  try { sel = B.selectMach(blocks, {}, facts).output; } catch { continue; }
  for (const f of sel.fns) {
    const one = { ...sel, fns: [f] };
    const phy = B.allocateMach(one).output;
    // the bare step: linear scan and the physical code, without the step wrapper's copying for JSON
    const code = f.code, hints = new Map(f.hints), fregs = new Set(f.fregs), leaf = !code.some(m => m.op === 'call');
    const step = best(() => B.finish(f, code, B.allocate(code, hints, sel.options, leaf, fregs), leaf, { fregs, outgoing: f.outgoing, arrays: f.arrays }));
    const check = best(() => B.checkEquations(one, phy));
    rows.push({ fn: `${id}/${f.name}`, items: phy.fns[0].code.length, step, check });
  }
}
rows.sort((a, b) => a.items - b.items);
const sum = k => rows.reduce((n, r) => n + r[k], 0);
const ratios = rows.map(r => r.check / r.step).sort((a, b) => a - b);
const q = p => ratios[Math.min(ratios.length - 1, Math.floor(p * ratios.length))];
console.log(`${rows.length} functions${O2 ? ' after O2' : ' at r0'}, ${sum('items')} physical items; minimum of ${reps} runs each`);
console.log(`allocate+finish ${sum('step').toFixed(1)} ms   equations ${sum('check').toFixed(1)} ms   ratio of sums ${(sum('check') / sum('step')).toFixed(2)}`);
console.log(`per-function ratio equations / step: 10% ${q(0.1).toFixed(2)}  median ${q(0.5).toFixed(2)}  90% ${q(0.9).toFixed(2)}  max ${ratios.at(-1).toFixed(2)}`);
const buckets = [[0, 50], [50, 200], [200, 1000], [1000, Infinity]];
for (const [lo, hi] of buckets) {
  const rs = rows.filter(r => r.items >= lo && r.items < hi);
  if (!rs.length) continue;
  const s = rs.reduce((n, r) => n + r.step, 0), c = rs.reduce((n, r) => n + r.check, 0), it = rs.reduce((n, r) => n + r.items, 0);
  console.log(`  ${String(lo).padStart(4)}-${String(hi).padEnd(8)} items: ${String(rs.length).padStart(3)} functions  step ${(1000 * s / it).toFixed(1)} µs/item  equations ${(1000 * c / it).toFixed(1)} µs/item  ratio ${(c / s).toFixed(2)}`);
}
console.log('largest: ' + rows.slice(-5).map(r => `${r.fn} ${r.items} items step ${r.step.toFixed(2)} equations ${r.check.toFixed(2)}`).join('; '));
