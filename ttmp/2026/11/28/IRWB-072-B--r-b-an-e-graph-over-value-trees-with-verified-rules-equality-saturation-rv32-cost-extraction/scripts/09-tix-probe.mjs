#!/usr/bin/env node
// IRWB-072-B: is the e-graph domain-independent in fact? A probe with Tix expressions as terms: the signature is
// a copy of `exprSig` in src/tensor/passes.ts (it is not exported, and the lane may not change src/tensor/), the
// two rules are written here (Tix has no template rules: `inline` and `split-sum` build their right-hand sides
// with functions, because they substitute binders). It factors `h*h*h*c + h` style products in the mlp program's
// `g` and reports what it finds. Nothing here is a Tix pass.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const T = await imp('dist/tensor/index.js');
const { EGraph } = await imp('dist/typed/egraph.js');
const exprSig = {
  op: e => (e.kind === 'load' ? `load:${e.name}` : e.kind === 'reduce' ? `reduce:${e.op}` : e.kind === 'op' ? e.op : e.kind),
  args: e => (e.kind === 'op' ? e.args : e.kind === 'reduce' ? [e.body] : []),
  constant: e => (e.kind === 'literal' ? Number(e.text) : undefined),
  attr: e => (e.kind === 'load' ? JSON.stringify(e.indices) : e.kind === 'reduce' ? JSON.stringify(e.axes) : e.kind === 'shape' ? e.name : e.kind === 'literal' ? e.text : ''),
};
const v = name => ({ var: name });
const mulOp = '*', addOp = '+';
// exact over the reals; over f32 they change rounding, so in Tix they would be tolerance-relation rules
const rules = [
  { name: 'mul-comm', lhs: { op: mulOp, args: [v('x'), v('y')] }, rhs: { op: mulOp, args: [v('y'), v('x')] } },
  { name: 'mul-assoc', lhs: { op: mulOp, args: [{ op: mulOp, args: [v('x'), v('y')] }, v('z')] }, rhs: { op: mulOp, args: [v('x'), { op: mulOp, args: [v('y'), v('z')] }] } },
  { name: 'factor', lhs: { op: addOp, args: [v('x'), { op: mulOp, args: [v('y'), { same: 'x' }] }] }, rhs: { op: mulOp, args: [v('x'), { op: addOp, args: [{ const: 1 }, v('y')] }] } },
];
const context = { holds: () => true, value: c => c, constantAttr: value => String(value), constantOp: 'literal', justify: r => r.name };
const p = T.compileTix(readFileSync(resolve(root, 'corpus/tensor/mlp/main.tix'), 'utf8'));
const ops = new Set();
for (const f of p.current.value.functions)
  for (const s of f.statements) {
    const g = new EGraph({ make: () => null, join: () => null });
    const walk = e => (ops.add(exprSig.op(e)), exprSig.args(e).forEach(walk));
    walk(s.expr);
    const root = g.addTerm(exprSig, s.expr);
    const before = g.size;
    const run = g.saturate(rules, context, { maxNodes: 2000, maxIterations: 12 });
    const size = n => ({ own: n.op === mulOp ? 2 : 1, kids: n.args.map(() => 't') });
    const a = g.termCost(root, 't', size), b = g.extract(root, 't', size);
    const show = e => (e.kids.length ? `${e.node.op}(${e.kids.map(show).join(', ')})` : e.node.op === 'literal' ? e.node.attr : e.node.op);
    console.log(`${f.name}.${s.name}: ${before} -> ${g.size} e-nodes, ${run.stop} after ${run.iterations}; cost ${a.cost} -> ${b.cost}; rules ${[...g.explainExtraction(root, b)].join(', ') || '-'}`);
    if (b.cost < a.cost) console.log(`   ${show(b)}`);
  }
console.log(`operators seen: ${[...ops].join(' ')}`);
