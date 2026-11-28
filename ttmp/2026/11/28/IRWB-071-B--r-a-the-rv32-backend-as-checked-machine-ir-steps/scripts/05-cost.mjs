// IRWB-071-B probe 5: what the validators cost against the steps they check and against today's compile.
// Per corpus project (r0, or after O2 with --O2), ROUNDS rounds; in each round every arm runs once, in a fixed
// interleaved order, so machine load falls on all arms alike. Reported: the median over rounds (and min-max).
//   arms, direct calls (no runner, no artifacts):
//     facts       liveness and ranges of the revision (compile, select and pending are given them; checked and
//                 the stepped arms compute them through a fresh analysis manager, so they include this)
//     compile     compileImage with facts given                                   today's compile
//     select / allocate / encode     the step functions (selectMach, allocateMach, encodeMach)
//     v.select    rv32.mach-agrees by hand: evaluator and machine interpreter on 40 cases per function, compared
//       (eval / interp: its two halves)
//     v.equations checkEquations(selected, physical)        v.decode  checkEncoding(physical, image)
//   arms through the framework runner (artifacts, entity lists, correspondences, contract records):
//     pending     lowerToImage                                today's unchecked lowering
//     checked     lowerImageChecked (rv32.image-agrees)       today's checked lowering
//     stepped-    lowerImageStepped, validate: false          the four steps, nothing checked
//     stepped     lowerImageStepped                           the four steps, every check
//     validated   lowerImageValidated                         one transformation: the step functions, the equation
//                 and decode validators in memory, then rv32.image-agrees
//     validated-  lowerImageValidated, endToEnd: false        the same without rv32.image-agrees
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
const flag = (name, takes) => { const i = argv.indexOf(name); if (i < 0) return undefined; return takes ? argv.splice(i, 2)[1] : (argv.splice(i, 1), true); };
const O2 = flag('--O2'), rounds = +(flag('--rounds', true) ?? 5), out = flag('--out', true);
const ids = argv.length ? argv : projectIds();
const median = xs => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const ARMS = ['facts', 'compile', 'select', 'allocate', 'encode', 'v.select', 'eval', 'interp', 'v.equations', 'v.decode', 'pending', 'checked', 'stepped-', 'stepped', 'validated-', 'validated'];
const rows = [];
for (const id of ids) {
  const src = projectSource(id, projectFiles(id));
  const p = Program.fromProject(src);
  try { if (O2) await p.pipeline('O2'); } catch { continue; }
  const blocks = p.artifact(), st = storeOf(blocks.value), inputs = src.meta?.inputs;
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  try { B.compileImage(blocks, {}, facts); } catch { continue; }
  const cases = [...st.fns.keys()].flatMap(fn => E.casesFrom(st, fn, { count: 40, seed: 7, inputs: inputs?.[fn] ?? {} }));
  const sigs = new Map([...st.fns.values()].map(f => [f.name, { params: f.params, result: f.result, ...(f.results ? { results: f.results } : {}) }]));
  const t = Object.fromEntries(ARMS.map(a => [a, []]));
  const time = (arm, f) => { const t0 = performance.now(); const r = f(); t[arm].push(performance.now() - t0); return r; };
  const timeAsync = async (arm, f) => { const t0 = performance.now(); const r = await f(); t[arm].push(performance.now() - t0); return r; };
  let insns = 0, disagreements = 0;
  for (let round = -1; round < rounds; round++) {
    if (round === 0) for (const a of ARMS) t[a].length = 0; // round -1 warms the JIT
    time('facts', () => ({ liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) }));
    time('compile', () => B.compileImage(blocks, {}, facts));
    const sel = time('select', () => B.selectMach(blocks, {}, facts).output);
    const phy = time('allocate', () => B.allocateMach(sel).output);
    const img = time('encode', () => B.encodeMach(phy).output);
    insns = img.insns.length;
    const expected = time('eval', () => cases.map(c => E.evaluate(st, c.fn, c.args, c.memory, { limit: 2e4 })));
    const got = time('interp', () => cases.map(c => B.runMach(sel, c.fn, c.args, c.memory, sigs.get(c.fn))));
    const t0 = performance.now();
    disagreements = cases.filter((c, i) => !expected[i].limit && !got[i].limit && !E.agrees(expected[i], { ...got[i], counts: null })).length;
    t['v.select'].push(t.eval.at(-1) + t.interp.at(-1) + performance.now() - t0);
    const eq = time('v.equations', () => B.checkEquations(sel, phy));
    const dec = time('v.decode', () => B.checkEncoding(phy, img));
    if (!eq.ok || !dec.ok || disagreements) console.log(`${id}: a validator rejects (${eq.reason ?? ''} ${dec.reason ?? ''} ${disagreements})`);
    // the runner arms get a fresh analysis manager each, so none reuses another's facts or records
    time('pending', () => B.lowerToImage(blocks, {}, facts));
    await timeAsync('checked', () => B.lowerImageChecked(blocks, {}, { manager: new AnalysisManager(), check: { inputs } }));
    await timeAsync('stepped-', () => B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager(), validate: false }));
    await timeAsync('stepped', () => B.lowerImageStepped(blocks, {}, { manager: new AnalysisManager(), check: { inputs } }));
    await timeAsync('validated-', () => B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager(), endToEnd: false }));
    await timeAsync('validated', () => B.lowerImageValidated(blocks, {}, { manager: new AnalysisManager(), check: { inputs } }));
  }
  const row = { id, fns: st.fns.size, insns, cases: cases.length };
  for (const a of ARMS) row[a] = { median: median(t[a]), min: Math.min(...t[a]), max: Math.max(...t[a]) };
  rows.push(row);
  console.log(`${id.padEnd(22)} fns ${String(row.fns).padStart(3)} insns ${String(insns).padStart(5)} | ` + ARMS.map(a => `${a} ${row[a].median.toFixed(1)}`).join('  '));
}
const total = a => rows.reduce((n, r) => n + r[a].median, 0);
const lo = a => rows.reduce((n, r) => n + r[a].min, 0), hi = a => rows.reduce((n, r) => n + r[a].max, 0);
console.log(`\n${rows.length} projects, ${rows.reduce((n, r) => n + r.fns, 0)} functions, ${rows.reduce((n, r) => n + r.insns, 0)} instructions, ${rounds} rounds; sums of per-project medians in ms (sum of minima - sum of maxima)`);
for (const a of ARMS) console.log(`  ${a.padEnd(12)} ${total(a).toFixed(1).padStart(9)}  (${lo(a).toFixed(1)} - ${hi(a).toFixed(1)})  ${(total(a) / total('compile')).toFixed(2)}x compile`);
if (out) writeFileSync(out, JSON.stringify({ O2: !!O2, rounds, rows }, null, 1));
