import { pathToFileURL } from 'node:url';
const W = process.argv[2];
const imp = p => import(pathToFileURL(`${W}/${p}`).href);
const C = await imp('dist/framework/contracts/index.js');
const Pz = await imp('dist/framework/passes/index.js');
const S = await imp('dist/framework/strategy/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('dist/labs/expressions.js');
const lower = Pz.transformation({ id: 'p.cross', version: '1', description: 'x', from: { ir: ExpressionIR, adapter: expressionAdapter }, to: { ir: ExpressionIR, adapter: expressionAdapter }, relation: 'exact',
  prepare: ({ before }) => ({ output: structuredClone(before.value), outputId: 'lowered', correspondence: [] }),
  obligations: { ensures: [{ id: 'p.look', check: ctx => { const early = [...ctx.correspondence.sourceEntities]; void ctx.correspondence.entries; const late = [...ctx.correspondence.sourceEntities]; globalThis.r = { same: JSON.stringify(early) === JSON.stringify(late), early: early.slice(0, 4), late: late.slice(0, 4) }; return { ok: true }; } }] } });
S.runSync(S.seq(lower), C.createArtifact(ExpressionIR, 'e', exampleExpression()), { mode: 'fused' });
console.log(JSON.stringify(globalThis.r));
