// Soundness and tightness of the running bound (design note §4) on the corpus and the tensor tests' programs:
// for each program, the origin's own f32 result and the inline+split-sum candidate's, judged under every rule on
// the gate's cases (today's set, draws = 1) and on the large set (draws = 16, plus the tiny stream; draws = 4 for
// conv2d, whose cases are near the evaluator's work limit: about 0.1 s per evaluation).
// Reports per program and rule: verdict of the gate, cases decided / inconclusive, the largest margin of the
// origin and of the candidate (≤ 1 means accepted; for `running`, how much of the bound the error used), and the
// gate's time. Run from the worktree root after `npm run build`:
//   node <ticket>/scripts/02-bound-soundness.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
const root = process.cwd();
const T = await import(resolve(root, 'dist/tensor/index.js'));
const C = await import(resolve(root, 'dist/tensor/contract.js'));
const { evaluate } = await import(resolve(root, 'dist/tensor/evaluate.js'));
const { inlinePass, splitPass } = await import(resolve(root, 'dist/tensor/passes.js'));
const { applyNativePassSync } = await import(resolve(root, 'dist/framework/passes/index.js'));

const programs = Object.fromEntries(
  readdirSync(resolve(root, 'corpus/tensor'))
    .sort()
    .map(n => [n, readFileSync(resolve(root, 'corpus/tensor', n, 'main.tix'), 'utf8')]),
);
// the tensor tests' programs that run split-sum under the tolerance gate (tests/tensor/passes.test.mjs)
Object.assign(programs, {
  'test:sum': 'fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)x[i,k];return y;}',
  'test:sum-of-copy': 'fn f(x:f32[1,K]):f32[1]{a[i,k]=x[i,k]*1;y[i]=sum(k)a[i,k];return y;}',
  'test:ill-conditioned': 'fn f(x:f32[1,K]):f32[1]{y[i]=sum(k)((16777216+x[i,k])-16777216);return y;}',
  'test:nan': 'fn f(x:f32[1,K]):f32[1]{y[i]=sum(k) sqrt(-1)*x[i,k];return y;}',
});
export const RULES = {
  fixed: {},
  'fixed+origin': { originCheck: true },
  running: { rule: 'running' },
  'running+origin': { rule: 'running', originCheck: true },
};
const rows = [];
for (const [name, source] of Object.entries(programs)) {
  const p = T.compileTix(source);
  console.error('program', name);
  const inl = applyNativePassSync(inlinePass, p.current, C.meaningGate(p.origin, 'exact')).artifact;
  const cand = applyNativePassSync(splitPass, inl, () => ({ ok: true })).artifact;
  for (const [rule, base] of Object.entries(RULES))
    for (const large of [false, true]) {
      const options = large ? { ...base, draws: name === 'conv2d' ? 4 : 16, tiny: true } : base;
      const t0 = performance.now();
      const verdict = C.meaningGate(p.origin, 'tolerance', options)(inl, cand);
      const ms = performance.now() - t0;
      const groups = C.gateCases(p.origin.value, p.origin.value, 'tolerance', options);
      let decided = 0,
        inconclusive = 0,
        origin = 0,
        candidate = 0;
      for (const [i, group] of groups.entries())
        for (const s of group) {
          if (s.reference.inconclusive) {
            inconclusive++;
            continue;
          }
          decided++;
          const o = C.judge(s.reference, evaluate(p.origin.value.functions[i], s.inputs, 'f32'), 'tolerance', options);
          const c = C.judge(s.reference, evaluate(cand.value.functions[i], s.inputs, 'f32'), 'tolerance', options);
          origin = Math.max(origin, o.margin);
          candidate = Math.max(candidate, c.margin);
        }
      console.error(name, rule, large, (performance.now() - t0).toFixed(0));
      rows.push({
        program: name,
        rule,
        cases: large ? 'large' : 'today',
        accepted: verdict.ok,
        decided,
        inconclusive,
        originMargin: +origin.toPrecision(3),
        candidateMargin: +candidate.toPrecision(3),
        ms: +ms.toFixed(1),
        ...(verdict.ok ? {} : { reason: verdict.reason }),
      });
    }
}
console.table(rows);
const unsound = rows.filter(r => r.rule.startsWith('running') && (r.originMargin > 1 || r.candidateMargin > 1));
console.log(unsound.length ? 'UNSOUND: ' + JSON.stringify(unsound) : 'running bound: origin and candidate within E everywhere');
