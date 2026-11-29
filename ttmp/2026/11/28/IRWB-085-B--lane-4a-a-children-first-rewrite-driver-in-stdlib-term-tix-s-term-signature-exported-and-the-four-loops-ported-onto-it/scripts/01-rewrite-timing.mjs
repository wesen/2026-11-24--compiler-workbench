// IRWB-085-B probe 01: the rewrite driver's cost against the loop it replaces. The baselines check reported
// "timing: inline on attention 0.562 -> 1.278 ms" before this lane and 3.049 ms after, on a machine other agents
// share; this probe measures the two implementations back to back in one process, which machine load cannot
// skew against one of them. The old loop is reproduced here (mapExpr + firstMatch, as passes.ts had it at
// 8bf72fc), the new one is dist/stdlib/term/rewrite.js, both over Tix's `exprSig` and split-sum's rule.
// Reads dist/ only. Run from the repository root after `npm run build`.
import { readFileSync } from 'node:fs';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { mapExpr } from '../../../../../../dist/tensor/model.js';
import { firstMatch, indexRules } from '../../../../../../dist/stdlib/term/terms.js';
import { rewriteBottomUp } from '../../../../../../dist/stdlib/term/rewrite.js';
import { exprRebuild, exprSig } from '../../../../../../dist/tensor/passes.js';

const programs = ['attention', 'mlp', 'softmax', 'matmul'];
const exprs = name =>
  compileTix(readFileSync(new URL(`../../../../../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8'))
    .current.value.functions.flatMap(fn => fn.statements.map(s => s.expr));

// split-sum's rule shape (the guard refuses nothing here, so both loops run the same number of matches)
const guard = () => true;
const rule = {
  name: 'count-sum',
  version: '1',
  lhs: { op: 'reduce:sum', args: [{ var: 'body' }] },
  rhs: (b, matched) => ({ ...matched, body: b.get('body') }),
};
const index = indexRules([rule]);
const loop = expr => {
  const build = rule.rhs;
  return mapExpr(expr, e => {
    const m = firstMatch(index, exprSig, e, guard);
    return m ? build(m.bindings, e) : e;
  });
};
const driver = expr => rewriteBottomUp(exprSig, exprRebuild, index, expr, { holds: guard });

const time = (f, inputs, rounds) => {
  const start = process.hrtime.bigint();
  for (let r = 0; r < rounds; r++) for (const e of inputs) f(e);
  return Number(process.hrtime.bigint() - start) / 1e6 / rounds;
};

for (const name of programs) {
  const inputs = exprs(name);
  const rounds = 2000;
  time(loop, inputs, 200); // warm both paths
  time(driver, inputs, 200);
  const a = time(loop, inputs, rounds);
  const b = time(driver, inputs, rounds);
  const c = time(loop, inputs, rounds);
  const d = time(driver, inputs, rounds);
  console.log(
    JSON.stringify({
      program: name,
      statements: inputs.length,
      loopMs: +((a + c) / 2).toFixed(4),
      driverMs: +((b + d) / 2).toFixed(4),
      ratio: +(((b + d) / (a + c)) || 0).toFixed(3),
    }),
  );
}

// The number the baselines check prints: a whole `inline` application on attention, the pass whose substitution
// loop this lane replaced. It includes the meaning gate, which dominates; the point is the spread across runs.
const { applyTransformationSync } = await import('../../../../../../dist/framework/passes/index.js');
const { inlinePass } = await import('../../../../../../dist/tensor/passes.js');
const p = compileTix(readFileSync(new URL('../../../../../../corpus/tensor/attention/main.tix', import.meta.url), 'utf8'));
const inputs = { origin: p.origin };
for (let i = 0; i < 20; i++) applyTransformationSync(inlinePass, p.current, { inputs });
const runs = [];
for (let r = 0; r < 5; r++) {
  const start = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) applyTransformationSync(inlinePass, p.current, { inputs });
  runs.push(+(Number(process.hrtime.bigint() - start) / 1e6 / 20).toFixed(3));
}
console.log(JSON.stringify({ inlineOnAttentionMsPerApplication: runs }));
