// IRWB-071-B probe 11: the allocation validator against random mutants of allocations. Per function of the corpus
// (r0), PER mutants of each kind, from a seeded generator:
//   reassign   one virtual register is given another register of its class (then finished as usual)
//   drop-glue  one spill reload, spill store, register save or restore is removed from the finished code
//   operand    one operand of one finished instruction is replaced by another register of its class
// Each mutant is judged twice: by the equation validator (checkEquations), and by runs: the mutated physical code
// is encoded and run by the vendored emulator (the target's semantics, with its calling-convention checks) against
// the evaluator on the function's CASES cases (default 40, as rv32.image-agrees). With --strict the machine
// interpreter judges instead; it faults on any read of an undefined register, also a read whose result is never
// used, which on the target is harmless, so it refutes mutants that compute the same thing.
//   both-reject   a bug, seen by both          validator-only  rejected, 40 runs agree (a missed bug, or incompleteness)
//   both-accept   an equivalent mutant (for `reassign`: another valid allocation)
//   runs-only     accepted by the validator and refuted by a run: UNSOUND, listed
//   node <ticket>/scripts/11-allocation-mutants.mjs [--per N] [--seed S] [--cases N] [--strict] [ids...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectIds, projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const { projectSource } = await import('../../../../../../dist/typed/project.js');
const { Program } = await import('../../../../../../dist/typed/program.js');
const { storeOf } = await import('../../../../../../dist/typed/ir.js');
const { livenessAnalysis, rangesAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const E = await import('../../../../../../dist/typed/evaluate.js');
const B = await import('../../../../../../dist/typed/backend/index.js');
const argv = process.argv.slice(2);
const opt = (name, d) => { const i = argv.indexOf(name); return i >= 0 ? +argv.splice(i, 2)[1] : d; };
const per = opt('--per', 3), seed = opt('--seed', 11), count = opt('--cases', 40);
const si = argv.indexOf('--strict');
const strict = si >= 0 ? (argv.splice(si, 1), true) : false;
const ids = argv.length ? argv : projectIds();
const rnd = E.rng(seed);
const pick = xs => xs[Math.floor(rnd() * xs.length)];
const X_POOL = [5, 6, 7, 28, 29, 9, 18, 19, 10, 11, 12, 13], F_POOL = [32, 33, 34, 40, 41, 42, 43, 44];
const plain = m => JSON.parse(JSON.stringify(m));
const KINDS = ['reassign', 'drop-glue', 'operand'];
const tally = Object.fromEntries(KINDS.map(k => [k, { mutants: 0, 'both-reject': 0, 'validator-only': 0, 'both-accept': 0, 'runs-only': 0 }]));
const unsound = [], examples = [];
for (const id of ids) {
  const src = projectSource(id, projectFiles(id));
  const blocks = Program.fromProject(src).artifact(), st = storeOf(blocks.value);
  const facts = { liveness: livenessAnalysis.solveArtifact(blocks), ranges: rangesAnalysis.solveArtifact(blocks) };
  let sel;
  try { sel = B.selectMach(blocks, {}, facts).output; } catch { continue; }
  const phyAll = B.allocateMach(sel).output;
  for (const [fi, f] of sel.fns.entries()) {
    const code = f.code, hints = new Map(f.hints), fregs = new Set(f.fregs), leaf = !code.some(m => m.op === 'call');
    const layout = { fregs, outgoing: f.outgoing, arrays: f.arrays };
    const alloc = B.allocate(code, hints, sel.options, leaf, fregs);
    const real = B.stepFunctions.finishAllocated(f, code, alloc, leaf, layout);
    const fr = st.fn(f.name), sig = { params: fr.params, result: fr.result, ...(fr.results ? { results: fr.results } : {}) };
    const cases = E.casesFrom(st, f.name, { count, seed: 7, inputs: src.meta?.inputs?.[f.name] ?? {} });
    const expected = cases.map(c => E.evaluate(st, c.fn, c.args, c.memory, { limit: 2e4 }));
    const mutant = kind => {
      if (kind === 'reassign') {
        const vs = [...alloc.assign.keys()];
        if (!vs.length) return null;
        const v = pick(vs), cur = alloc.assign.get(v);
        const r = pick((fregs.has(v) ? F_POOL : X_POOL).filter(x => x !== cur));
        const assign = new Map(alloc.assign);
        assign.set(v, r);
        return { fin: B.stepFunctions.finishAllocated(f, code, { ...alloc, assign }, leaf, layout), what: `v${v - 64}: ${B.REGS[cur]} -> ${B.REGS[r]}` };
      }
      if (kind === 'drop-glue') {
        const ks = real.code.flatMap((m, k) => (m.spill || /^(save|restore) /.test(m.note ?? '') ? [k] : []));
        if (!ks.length) return null;
        const k = pick(ks);
        return { fin: { ...real, code: real.code.filter((_, i) => i !== k), origin: real.origin.filter((_, i) => i !== k) }, what: `item ${k} (${real.code[k].spill ?? real.code[k].note}) dropped` };
      }
      const ks = real.code.flatMap((m, k) => (m.op !== 'label' && real.origin[k] >= 0 && !m.spill && !m.note && m.rs1 !== undefined && m.rs1 > 4 ? [k] : []));
      if (!ks.length) return null;
      const k = pick(ks), m = real.code[k];
      const r = pick((m.rs1 >= 32 ? F_POOL : X_POOL).filter(x => x !== m.rs1));
      return { fin: { ...real, code: real.code.map((x, i) => (i === k ? { ...x, rs1: r } : x)) }, what: `item ${k} ${m.op}: rs1 ${B.REGS[m.rs1]} -> ${B.REGS[r]}` };
    };
    for (const kind of KINDS)
      for (let n = 0; n < per; n++) {
        let mu;
        try { mu = mutant(kind); } catch { continue; } // a frame that no longer fits, a class the encoder refuses
        if (!mu) continue;
        const { origin: _o, coalesce: _c, ...rest } = f;
        const g = { ...rest, code: mu.fin.code.map(plain), leaf, frame: mu.fin.frame, saved: [...mu.fin.saved], spills: mu.fin.spills, regs: [...mu.fin.regs], origin: mu.fin.origin };
        const v = B.checkEquations({ ...sel, fns: [f] }, { ...phyAll, fns: [g] });
        const mutated = { ...phyAll, fns: phyAll.fns.map((x, i) => (i === fi ? g : x)) };
        let image;
        try { image = strict ? null : B.encodeMach(mutated).output; } catch { continue; } // the encoder refuses it
        let refuted = false, decided = 0;
        for (const [i, c] of cases.entries()) {
          const got = strict ? B.runMach(mutated, c.fn, c.args, c.memory, sig) : B.runImage(image, c.fn, c.args, c.memory, { counts: false, sig });
          if (expected[i].limit || got.limit) continue;
          decided++;
          if (!E.agrees(expected[i], { ...got, counts: null })) { refuted = true; break; }
        }
        if (!decided && !refuted) continue; // no case decides anything about this function
        const outcome = v.ok ? (refuted ? 'runs-only' : 'both-accept') : refuted ? 'both-reject' : 'validator-only';
        tally[kind].mutants++;
        tally[kind][outcome]++;
        const line = `${id}/${f.name} ${kind} ${mu.what}: ${outcome}${v.ok ? '' : ' :: ' + String(v.reason).slice(0, 160)}`;
        if (outcome === 'runs-only') unsound.push(line);
        else if (examples.filter(e => e.includes(` ${kind} `) && e.includes(outcome)).length < 2) examples.push(line);
      }
  }
}
console.log(`seed ${seed}, ${per} mutants per kind and function, ${count} cases, judged by ${strict ? 'the machine interpreter (strict)' : 'the emulator'}`);
console.log('| kind | mutants | both reject | validator only | both accept | runs only (unsound) |\n|---|---|---|---|---|---|');
for (const k of KINDS) console.log(`| ${k} | ${tally[k].mutants} | ${tally[k]['both-reject']} | ${tally[k]['validator-only']} | ${tally[k]['both-accept']} | ${tally[k]['runs-only']} |`);
for (const u of unsound) console.log('UNSOUND ' + u);
for (const e of examples) console.log('  ' + e);
