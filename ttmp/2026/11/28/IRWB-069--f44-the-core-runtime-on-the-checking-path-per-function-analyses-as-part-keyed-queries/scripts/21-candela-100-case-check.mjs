// IRWB-069 probe: the last statement of tests/typed/candela.test.mjs's gated test (IRWB_CANDELA=1), on its own:
// the meaning check of Candela against itself with 100 cases per function. It fails with `RangeError: Invalid
// string length` in differential.ts's caseDigest (the digest text of 33,200 cases with their memory images is
// longer than a JavaScript string can be), in the base build as in this one.
//   node 21-candela-100-case-check.mjs <dist> [count=100]
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../../../../../..', import.meta.url));
const [dist = 'dist', count = '100'] = process.argv.slice(2);
const load = path => import(pathToFileURL(resolve(root, path)).href);
const { installVendor } = await load('tools/node-vendor.mjs');
const { candelaInputs, candelaSource, MAX_SOURCE } = await load('tools/candela.mjs');
await installVendor();
const { setVendor } = await load(`${dist}/typed/vendor.js`);
setVendor({
  typedTape: globalThis.typedTape,
  typedWasm: globalThis.typedWasm,
  typedRv32Interp: globalThis.typedRv32Interp,
});
const { ingest } = await load(`${dist}/typed/lift.js`);
const { meaningKept } = await load(`${dist}/typed/evaluate.js`);
const { blocksAdapter } = await load(`${dist}/typed/ir.js`);
const { createIRArtifact } = await load(`${dist}/framework/ir/index.js`);
const { AnalysisManager } = await load(`${dist}/framework/contracts/index.js`);
const st = ingest('candela', candelaSource(), { tape: true, maxSourceLength: MAX_SOURCE });
const r0 = createIRArtifact(blocksAdapter, 'candela', st.toNative());
try {
  const check = meaningKept({ inputs: candelaInputs(st), count: +count });
  const result = await new AnalysisManager().checkInvariant(check, { origin: r0, candidate: r0 });
  console.log(JSON.stringify({ dist, count: +count, ok: result.ok, reason: result.reason }));
} catch (error) {
  console.log(JSON.stringify({ dist, count: +count, error: `${error.name}: ${error.message}`, at: String(error.stack).split('\n').slice(1, 4).map(l => l.trim().replace(/file:.*\/(dist\/)/, '$1')) }));
}
