// IRWB-117: is the ported replay test non-vacuous? The same check on the same ports, without the invariant run
// first, must replay nothing (so `replayed === total` in the test comes from the invariant's memo). Run from the
// worktree root after `npm run build`.
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';
await installVendor();
const root = new URL('../../../../../../', import.meta.url);
const C = await import(new URL('dist/framework/contracts/index.js', root));
const T = await import(new URL('dist/framework/passes/index.js', root));
const P = await import(new URL('dist/typed/passes.js', root));
const { meaningKept } = await import(new URL('dist/typed/evaluate.js', root));
const { projectSource, ingestProject } = await import(new URL('dist/typed/project.js', root));
C.setDifferentialReuse(true);
const p = projectSource('blend', projectFiles('blend')), r0 = ingestProject(p);
const params = { inputs: p.meta.inputs, count: 13, seed: 101 };
const candidate = (await T.applyTransformation(P.PASSES.cfg, r0, { manager: new C.AnalysisManager() })).artifact;
const check = C.differentialCheck(meaningKept(params), a => ({ origin: a.origin, candidate: a.candidate }));
C.differentialStats(true);
const cold = await check.run({ origin: r0, candidate });
console.log('cold check:', C.differentialStats(true), 'total', cold.detail.total);
const again = await check.run({ origin: r0, candidate });
console.log('second check:', C.differentialStats(true), 'total', again.detail.total);
