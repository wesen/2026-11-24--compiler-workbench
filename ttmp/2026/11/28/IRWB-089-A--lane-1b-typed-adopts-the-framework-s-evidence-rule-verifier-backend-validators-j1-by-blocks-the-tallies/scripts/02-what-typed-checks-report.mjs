#!/usr/bin/env node
// IRWB-089-A probe 02: what each Typed check reports through the framework's runner, as evidence (claim, verdict,
// strength, method, premises, counts). Run before and after the lane, from the repository root after `npm run build`:
//   node <ticket>/scripts/02-what-typed-checks-report.mjs
// Covers: the four backend steps (sampled and symbolic selection), a planted selection bug, Program.apply's gate,
// Program.check, compareOn, and the rule verifier on four rules (a proof, a reduced-width rule, a by-construction
// fold, an unsound rule).
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';

await installVendor();
const root = new URL('../../../../../../', import.meta.url);
const imp = p => import(new URL(p, root).href);
const { AnalysisManager } = await imp('dist/framework/contracts/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { storeOf } = await imp('dist/typed/ir.js');
const { casesFrom } = await imp('dist/typed/evaluate.js');
const B = await imp('dist/typed/backend/index.js');
const Mu = await imp('dist/typed/mutate.js');
const { SIMPLIFY_RULES } = await imp('dist/typed/rules/simplify.js');
const { FOLD_RULES } = await imp('dist/typed/rules/fold.js');
const { ALGEBRA_RULES } = await imp('dist/typed/rules/algebra.js');
const { verifyRule } = await imp('dist/typed/rules/verify.js');
const { verifyAlgebraRule } = await imp('dist/typed/rules/decide.js');

const brief = e =>
  e && {
    claim: e.claim,
    verdict: e.verdict,
    strength: e.strength,
    method: e.method,
    premises: e.premises?.length ?? 0,
    ...(e.counts ? { counts: `${e.counts.holds}/${e.counts.fails}/${e.counts.unknown} ${e.counts.unit}` } : {}),
  };
const show = (label, x) => console.log(`${label}: ${JSON.stringify(x)}`);
const blocksOf = id => Program.fromProject(projectSource(id, projectFiles(id))).artifact();

for (const [id, selection] of [
  ['first-steps', 'sampled'],
  ['regalloc-lab', 'symbolic'],
  ['sha-chacha', 'symbolic'],
]) {
  const low = await B.lowerImageStepped(blocksOf(id), {}, { manager: new AnalysisManager(), selection });
  for (const s of low.steps)
    for (const o of s.result.obligations) show(`${id} ${selection} ${s.id} ${o.id}`, brief(o.check));
  show(`${id} ${selection} result.evidence of rv32.select`, brief(low.steps[0].result.evidence));
}

// a planted selection bug, rejected by the symbolic check
{
  const { symbolicPlants } = await import(new URL('tests/typed/select-symbolic-plants.mjs', root).href);
  const plant = symbolicPlants(B)[0];
  const { fns } = plant.fns();
  const e = await B.lowerImageStepped(
    blocksOf('regalloc-lab'),
    {},
    { manager: new AnalysisManager(), selection: 'symbolic', fns },
  ).then(
    () => null,
    x => x,
  );
  show(`plant ${plant.id}`, e && { name: e.name, step: e.step, check: e.check, problems: e.traces?.length });
}

// Program.apply's gate, Program.check, compareOn
{
  const p = Program.fromProject(projectSource('blend', projectFiles('blend')));
  const r = await p.apply('fold');
  show('Program.apply fold check', r.check);
  const c = p.check({ count: 20 });
  show('Program.check', { status: c.status, fns: c.fns.map(f => [f.fn, f.agree, f.total, f.inconclusive, f.status]), evidence: brief(c.evidence) });
  const st = storeOf(p.origin.value);
  const cmp = Mu.compareOn(st, storeOf(p.head.value), casesFrom(st, 'blend', { count: 20, seed: 7, inputs: p.inputs.blend }));
  show('compareOn', { total: cmp.total, agree: cmp.agree, disagree: cmp.disagree, inconclusive: cmp.inconclusive, diverge: cmp.diverge, evidence: brief(cmp.verdict ? cmp : undefined) });
}

// the rule verifier
const rule = (set, n) => set.rules.find(r => r.name === n);
for (const [label, e] of [
  ['add-zero', verifyRule(rule(SIMPLIFY_RULES, 'add-zero'), { random: 2000 })],
  ['not-lt', verifyRule(rule(SIMPLIFY_RULES, 'not-lt'), { random: 2000 })],
  [FOLD_RULES.rules[0].name, verifyRule(FOLD_RULES.rules[0], { random: 2000 })],
  ['shl-amount-32 (algebra)', verifyAlgebraRule(rule(ALGEBRA_RULES, 'shl-amount-32'), { random: 2000 })],
])
  show(`rule ${label}`, {
    verdict: e.verdict,
    strength: e.strength,
    method: e.method,
    premises: e.premises?.length,
    methods: e.methods.map(m => `${m.method}:${m.verdict}`).join(' '),
  });
