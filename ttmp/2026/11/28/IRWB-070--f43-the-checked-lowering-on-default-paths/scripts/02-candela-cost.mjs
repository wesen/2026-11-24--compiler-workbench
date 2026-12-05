// IRWB-070 step 3: the cost of the checked lowering on Candela (332 functions) at r0, with the check inputs the
// workbench and tools give it (candelaInputs) and the default limits, for each case count given (default 40, the
// default path's). One run per count (a run is minutes; the spread is reported from the corpus table instead).
// Run from the repository root after `npm run build`: node <ticket>/scripts/02-candela-cost.mjs [counts...]
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { candelaInputs, candelaSource, MAX_SOURCE } from '../../../../../../tools/candela.mjs';
await installVendor();
const { AnalysisManager } = await import('../../../../../../dist/framework/contracts/index.js');
const { createIRArtifact } = await import('../../../../../../dist/framework/ir/index.js');
const { blocksAdapter } = await import('../../../../../../dist/typed/ir.js');
const { ingest } = await import('../../../../../../dist/typed/lift.js');
const B = await import('../../../../../../dist/typed/backend/index.js');

const counts = process.argv.slice(2).map(Number);
const st = ingest('candela', candelaSource(), { tape: true, maxSourceLength: MAX_SOURCE });
const art = createIRArtifact(blocksAdapter, 'candela', st.toNative());
const inputs = candelaInputs(st);
let t = performance.now();
const plain = B.lowerToImage(art);
console.log(JSON.stringify({ fns: plain.image.value.fnOrder.length, plainMs: +(performance.now() - t).toFixed(0) }));
for (const count of counts.length ? counts : [40]) {
  const manager = new AnalysisManager();
  t = performance.now();
  let ok = true,
    error;
  try {
    await B.lowerImageChecked(art, {}, { manager, check: { count, inputs } });
  } catch (e) {
    ok = false;
    error = String(e.message).slice(0, 200);
  }
  const ms = performance.now() - t;
  const ev = manager.snapshot().executions.at(-1)?.checks.find(c => c.phase === 'ensures')?.evidence;
  console.log(
    JSON.stringify({
      count,
      checkedMs: +ms.toFixed(0),
      accepted: ok,
      error,
      total: ev?.total,
      agree: ev?.agree,
      disagree: ev?.disagree,
      inconclusive: ev?.inconclusive,
      first: ev?.counterexamples?.[0],
    }),
  );
}
