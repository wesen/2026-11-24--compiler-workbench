// IRWB-075-A probe 5: what the symbolic selection check costs, against selection, against compileImage and against
// the sampled check, in the arrangement of IRWB-071-B's probe 5 (interleaved arms, a warm-up round, the median over
// rounds per project, summed over the corpus).
//   facts      liveness and ranges              compile   compileImage with facts given
//   select     selectMach                       sampled   rv32.mach-agrees by hand: evaluator and machine interpreter
//                                                         on 40 cases per function (seed 7), compared with agrees
//   symbolic   validateSelection                checked   checkSelectionSymbolic: validateSelection, then the sampled
//                                                         comparison for the functions with an inconclusive block
//   stepped / stepped-symbolic   lowerImageStepped with the default and with selection: 'symbolic' (the runner)
//   node <ticket>/scripts/05-cost.mjs [--O2] [--rounds N] [--out file.json] [ids...]
import { writeFileSync } from 'node:fs';
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const E = await import('../../../../../../dist/typed/evaluate.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const flag = (n, takes) => { const i = argv.indexOf(n); if (i < 0) return undefined; return takes ? argv.splice(i, 2)[1] : (argv.splice(i, 1), true); };
const O2 = flag('--O2'), rounds = +(flag('--rounds', true) ?? 5), out = flag('--out', true);
const ids = argv.length ? argv : projectIds();
const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const ARMS = ['facts', 'compile', 'select', 'sampled', 'symbolic', 'checked', 'stepped', 'stepped-symbolic'];
const rows = [];
for (const id of ids) {
  const src = projectSource(id, projectFiles(id));
  const p = Program.fromProject(src);
  try { if (O2) await p.pipeline('O2'); } catch { continue; }
  const blocks = p.artifact(), st = storeOf(blocks.value), inputs = src.meta?.inputs;
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  try { B.compileImage(blocks, {}, facts); } catch { continue; }
  const sigs = new Map([...st.fns.values()].map(f => [f.name, { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) }]));
  const t = Object.fromEntries(ARMS.map(a => [a, []]));
  const time = (arm, f) => { const t0 = performance.now(); const r = f(); t[arm].push(performance.now() - t0); return r; };
  const timeAsync = async (arm, f) => { const t0 = performance.now(); const r = await f(); t[arm].push(performance.now() - t0); return r; };
  let exact = true;
  for (let round = -1; round < rounds; round++) {
    if (round === 0) for (const a of ARMS) t[a].length = 0;
    time('facts', () => ({ liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) }));
    time('compile', () => B.compileImage(blocks, {}, facts));
    const sel = time('select', () => B.selectMach(blocks, {}, facts).output);
    time('sampled', () => {
      for (const fn of st.fns.keys())
        for (const c of E.casesFrom(st, fn, { count: 40, seed: 7, inputs: inputs?.[fn] ?? {} })) {
          const a = E.evaluate(st, c.fn, c.args, c.memory, { limit: 2e4 });
          const b = B.runMach(sel, c.fn, c.args, c.memory, sigs.get(c.fn), { limit: 2e5 });
          E.agrees(a, { ...b, counts: null });
        }
    });
    time('symbolic', () => B.validateSelection(blocks, sel, facts));
    const r = time('checked', () => B.checkSelectionSymbolic(blocks, sel, facts, { inputs }));
    exact = r.ok && r.evidence.method === 'exact';
    await timeAsync('stepped', () => B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager(), check: { inputs } }));
    await timeAsync('stepped-symbolic', () => B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager(), check: { inputs }, selection: 'symbolic' }));
  }
  const row = { id, exact, ...Object.fromEntries(ARMS.map(a => [a, +median(t[a]).toFixed(3)])) };
  rows.push(row);
  console.error(`${id.padEnd(16)} ${ARMS.map(a => `${a} ${row[a].toFixed(1)}`).join('  ')}${exact ? '' : '  (fallback)'}`);
}
const sum = Object.fromEntries(ARMS.map(a => [a, rows.reduce((s, r) => s + r[a], 0)]));
console.log(`${O2 ? 'O2' : 'r0'}, ${rows.length} projects, ${rounds} rounds, medians summed (ms):`);
for (const a of ARMS) console.log(`  ${a.padEnd(17)} ${sum[a].toFixed(1).padStart(9)}   ${(sum[a] / sum.compile).toFixed(2).padStart(6)}× compile   ${(sum[a] / sum.select).toFixed(2).padStart(6)}× select`);
console.log(`  symbolic / sampled: ${(sum.symbolic / sum.sampled).toFixed(3)}; checked / sampled: ${(sum.checked / sum.sampled).toFixed(3)}; projects exact: ${rows.filter(r => r.exact).length}`);
if (out) writeFileSync(out, JSON.stringify({ rows, sum }, null, 1));
