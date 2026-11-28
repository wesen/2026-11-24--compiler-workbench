// The mutant measurement (design note §5, §6), for one corpus program: every mutant of
// tests/tensor/mutants.mjs, judged by the tolerance gate's own case generation (`gateCases`) and comparison
// (`judge`) under the four rules, on today's case set and on the large one. It writes, per mutant and rule and
// case set, the margin of every decided case (a rule scaled by s accepts the mutant iff every margin ≤ s), and
// whether the mutant is equivalent in real arithmetic (its f64 result within 2⁻⁴⁰(1 + |r|) of the origin's on
// every large-set case). It cross-checks its scale-1 verdict against `meaningGate` itself on today's set.
//
//   node <ticket>/scripts/03-mutant-margins.mjs <program> [<draws of the large set>] [<shard i/n>]
// from the worktree root after `npm run build`; writes <ticket>/various/03-mutants/<program>.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = process.cwd();
const here = dirname(fileURLToPath(import.meta.url));
const T = await import(resolve(root, 'dist/tensor/index.js'));
const C = await import(resolve(root, 'dist/tensor/contract.js'));
const { TixIR } = await import(resolve(root, 'dist/tensor/ir.js'));
const { evaluate } = await import(resolve(root, 'dist/tensor/evaluate.js'));
const { inlinePass, splitPass } = await import(resolve(root, 'dist/tensor/passes.js'));
const { createIRArtifact } = await import(resolve(root, 'dist/framework/ir/index.js'));
const { adapter } = await import(resolve(root, 'dist/tensor/ir.js'));
const M = await import(resolve(root, 'tests/tensor/mutants.mjs'));

const [name, drawsArg, shardArg] = process.argv.slice(2);
// optional shard `i/n`: only the mutants whose index is i mod n (conv2d runs in shards: about 30 s per mutant)
const [shard, shards] = (shardArg ?? '0/1').split('/').map(Number);
const largeDraws = Number(drawsArg ?? 16);
export const RULES = {
  fixed: {},
  'fixed+origin': { originCheck: true },
  running: { rule: 'running' },
  'running+origin': { rule: 'running', originCheck: true },
};
const SETS = { today: {}, large: { draws: largeDraws, tiny: true } };

const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor', name, 'main.tix'), 'utf8'));
const origin = p.origin.value;
const inl = inlinePass.prepare({ before: p.origin }).native;
const split = m => splitPass.prepare({ before: { value: m } }).native;
const splitInl = split(inl);
const mutants = [
  { cls: 'legal-split', site: 'inline + split-sum', module: splitInl, pre: inl },
  ...[...M.legalMutants(inl)].map(m => ({ ...m, module: split(m.module), pre: m.module })),
  ...[...M.programMutants(inl)].map(m => ({ ...m, module: split(m.module), pre: m.module })),
  ...[...M.passMutants(splitInl)].map(m => ({ ...m, pre: m.module })),
].filter((m, i) => {
  if (i % shards !== shard) return false;
  try {
    TixIR.validate(m.module);
    return true;
  } catch {
    console.error('invalid mutant', m.cls, m.site);
    return false;
  }
});

const key = (fn, s) => `${fn}|${s.shapeValues}|${s.stream}`;
// the cases of every rule and set; inputs depend only on the set (the rules draw the same random stream)
const cases = {};
for (const [set, so] of Object.entries(SETS))
  for (const [rule, ro] of Object.entries(RULES)) {
    const groups = C.gateCases(origin, origin, 'tolerance', { ...ro, ...so });
    for (const [i, g] of groups.entries())
      if (!g.some(c => c.shapeValues.every(v => v > 0) && !c.reference.inconclusive))
        throw Error(`${name} ${rule} ${set}: no comparable case for ${origin.functions[i].name}`);
    cases[set + '/' + rule] = groups;
  }
const enc = m => (m === Infinity ? 'inf' : +m.toPrecision(4));
const out = [];
const originF64 = new Map();
const t0 = performance.now();
for (const m of mutants) {
  const fns = m.module.functions;
  const row = { cls: m.cls, site: m.site, rules: {} };
  for (const set of Object.keys(SETS)) {
    const memo = new Map();
    const run = (i, s) => {
      const k = key(i, s);
      if (!memo.has(k)) memo.set(k, evaluate(fns[i], s.inputs, 'f32'));
      return memo.get(k);
    };
    for (const rule of Object.keys(RULES)) {
      const margins = [];
      let inconclusive = 0;
      for (const [i, g] of cases[set + '/' + rule].entries())
        for (const s of g) {
          if (s.reference.inconclusive) {
            inconclusive++;
            continue;
          }
          margins.push(enc(C.judge(s.reference, run(i, s), 'tolerance', RULES[rule]).margin));
        }
      (row.rules[rule] ??= {})[set] = { margins, inconclusive };
    }
    // equivalence in real arithmetic: the mutant before split-sum, in f64, against the origin's f64
    if (set === 'large') {
      let equivalent = true;
      for (const [i, g] of cases['large/fixed+origin'].entries())
        for (const s of g) {
          const k = key(i, s);
          if (!originF64.has(k)) originF64.set(k, evaluate(origin.functions[i], s.inputs, 'f64').data);
          const a = originF64.get(k);
          const b = evaluate(m.pre.functions[i], s.inputs, 'f64').data;
          for (let j = 0; j < a.length && equivalent; j++)
            if (!(Object.is(a[j], b[j]) || (a[j] !== a[j] && b[j] !== b[j])))
              equivalent = Math.abs(a[j] - b[j]) <= 2 ** -40 * (1 + Math.abs(a[j]));
        }
      row.equivalent = equivalent;
    }
  }
  // the cross-check: the gate itself, today's set, at scale 1
  const candidate = createIRArtifact(adapter, 'mutant', m.module);
  for (const rule of ['fixed', 'running']) {
    const gate = C.meaningGate(p.origin, 'tolerance', RULES[rule])(p.origin, candidate).ok;
    const ours = row.rules[rule].today.margins.every(x => x !== 'inf' && x <= 1);
    if (gate !== ours) {
      // a margin rounded to 4 digits may sit on 1; only a real disagreement is an error
      const near = row.rules[rule].today.margins.some(x => x !== 'inf' && Math.abs(x - 1) < 1e-3);
      if (!near) throw Error(`cross-check: ${name} ${m.cls} ${m.site} ${rule}: gate ${gate}, margins ${ours}`);
    }
    row.rules[rule].gate = gate;
  }
  out.push(row);
}
const dir = resolve(here, '../various/03-mutants');
mkdirSync(dir, { recursive: true });
writeFileSync(
  resolve(dir, name + (shards > 1 ? `.shard-${shard}-of-${shards}` : '') + '.json'),
  JSON.stringify({ program: name, largeDraws, ms: Math.round(performance.now() - t0), mutants: out }),
);
console.log(`${name}: ${out.length} mutants, ${Math.round(performance.now() - t0)} ms`);
