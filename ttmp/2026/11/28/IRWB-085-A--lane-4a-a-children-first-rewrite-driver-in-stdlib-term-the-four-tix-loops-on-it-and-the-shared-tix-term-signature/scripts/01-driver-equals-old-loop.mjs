// IRWB-085-A probe 01: the ported driver (`rewriteBottomUp`) reproduces the historical Tix loop —
// `mapExpr(expr, e => firstMatch(...) ? rhs(...) : e)` — on every expression of every Tix corpus
// program, before and after `optimizeTix(['inline', 'split-sum'])`, for three rule tables that
// exercise the three right-hand-side/guard combinations the four ports used (a function rhs with a
// guard, a template rhs through a build, and a `same` repeat). The baselines cover the default
// pipelines' outputs; this probe checks the strategy equivalence itself, term by term.
import fs from 'node:fs';
import { rewriteBottomUp } from '../../../../../../dist/stdlib/term/rewrite.js';
import { firstMatch, indexRules, instantiate } from '../../../../../../dist/stdlib/term/terms.js';
import { compileTix, optimizeTix } from '../../../../../../dist/tensor/index.js';
import { exprRebuild, exprSig } from '../../../../../../dist/tensor/passes.js';
import { mapExpr, visit } from '../../../../../../dist/tensor/model.js';

const corpusNames = ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax'];
const exprsOf = m => {
  const out = [];
  for (const fn of m.functions) for (const s of fn.statements) visit(s.expr, e => out.push(e));
  return out;
};
// the historical loop, verbatim in shape (passes.ts before the port, split-k.ts before the port)
const oldLoop = (index, expr, holds, build, count) =>
  mapExpr(expr, e => {
    const m = firstMatch(index, exprSig, e, holds);
    if (!m) return e;
    count.n++;
    const { rhs } = m.rule;
    return typeof rhs === 'function' ? rhs(m.bindings, e) : instantiate(rhs, m.bindings, build);
  });
const build = {
  ref: e => e,
  value: () => {
    throw Error('no constants in these templates');
  },
  constant: () => {
    throw Error('no constants in these templates');
  },
  make: (op, args) => ({ kind: 'op', op, args: [...args] }),
};
const dimOneAxis = (_g, _b, t) =>
  t.kind === 'reduce' && t.axes.length === 1 && t.axes[0].extent.kind === 'dim';
const tables = [
  [
    'split-like: guard + function rhs',
    [
      {
        name: 'wrap',
        version: '1',
        lhs: { op: 'reduce:sum', args: [{ var: 'body' }] },
        where: [{ oneDim: true }],
        rhs: b => ({ kind: 'op', op: '+', args: [b.get('body'), { kind: 'literal', text: '0' }] }),
      },
    ],
    dimOneAxis,
    undefined,
  ],
  [
    'contract-like: template rhs',
    [
      {
        name: 'fma',
        version: '1',
        lhs: { op: '+', args: [{ op: '*', args: [{ var: 'x' }, { var: 'y' }] }, { var: 'z' }] },
        rhs: { op: 'fma', args: [{ var: 'x' }, { var: 'y' }, { var: 'z' }] },
      },
    ],
    () => true,
    build,
  ],
  [
    'repeat-like: same + template rhs',
    [
      {
        name: 'sq',
        version: '1',
        lhs: { op: '*', args: [{ var: 'x' }, { same: 'x' }] },
        rhs: { op: 'max', args: [{ var: 'x' }] },
      },
    ],
    () => true,
    build,
  ],
];

let terms = 0,
  rewrites = 0,
  differences = 0;
for (const name of corpusNames) {
  const text = fs.readFileSync(new URL(`../../../../../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8');
  for (const module of [compileTix(text).current.value, optimizeTix(compileTix(text), ['inline', 'split-sum']).program.current.value]) {
    for (const expr of exprsOf(module))
      for (const [label, rules, holds, tabBuild] of tables) {
        const index = indexRules(rules);
        const oldCount = { n: 0 },
          newCount = { n: 0 };
        const oldOut = oldLoop(index, expr, holds, tabBuild, oldCount);
        const newOut = rewriteBottomUp(exprSig, exprRebuild, index, expr, {
          holds,
          ...(tabBuild ? { build: tabBuild } : {}),
          onRewrite: () => newCount.n++,
        });
        terms++;
        rewrites += oldCount.n;
        if (JSON.stringify(oldOut) !== JSON.stringify(newOut) || oldCount.n !== newCount.n) {
          differences++;
          console.log(`DIFF ${name} ${label}: old=${JSON.stringify(oldOut)} new=${JSON.stringify(newOut)} counts ${oldCount.n}/${newCount.n}`);
        }
      }
  }
}
console.log(
  `${terms} term/table pairs, ${rewrites} rewrites by the historical loop, ${differences} differences (outputs or site counts)`,
);
