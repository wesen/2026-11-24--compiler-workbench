// IRWB-083 probe 02 (lane 4A'): split-k's private copy of the Tix term signature differs from passes.ts's
// `exprSig` in one place: passes.ts names a fused sum `reduce:sum:fused` (IRWB-078-A), split-k.ts names it
// `reduce:sum`. So today split-k matches a fused sum, and its right-hand side builds a new reduce without the
// `fused` mark. With the shared signature it would not match. This probe applies `contract` then `split-k` to
// matmul (a GEMM: its sum becomes fused) and reports what split-k did to the fused mark. Reads dist/ only.
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { contractPass } from '../../../../../../dist/tensor/passes.js';
import { splitKPass } from '../../../../../../dist/tensor/split-k.js';
import { visit } from '../../../../../../dist/tensor/model.js';
import fs from 'node:fs';
const root = new URL('../../../../../../', import.meta.url);
const marks = m => {
  let fused = 0, sums = 0, split = 0;
  for (const fn of m.functions) for (const s of fn.statements)
    visit(s.expr, e => {
      if (e.kind === 'reduce' && e.op === 'sum') { sums++; if (e.fused) fused++; if (e.axes.some(a => a.extent.kind !== 'dim')) split++; }
    });
  return { sums, fused, split };
};
for (const name of ['matmul', 'mlp', 'attention']) {
  const p = compileTix(fs.readFileSync(new URL(`corpus/tensor/${name}/main.tix`, root), 'utf8'));
  const inputs = { origin: p.origin, toleranceRule: 'running' };
  const c = applyTransformationSync(contractPass, p.current, { inputs });
  let row = { program: name, contracted: marks(c.artifact.value) };
  try {
    const s = applyTransformationSync(splitKPass, c.artifact, { params: { width: 4 }, inputs });
    row = { ...row, splitChanged: s.changed, afterSplit: marks(s.artifact.value) };
  } catch (e) { row = { ...row, splitError: e.message.split('\n')[0].slice(0, 160) }; }
  console.log(JSON.stringify(row));
}
