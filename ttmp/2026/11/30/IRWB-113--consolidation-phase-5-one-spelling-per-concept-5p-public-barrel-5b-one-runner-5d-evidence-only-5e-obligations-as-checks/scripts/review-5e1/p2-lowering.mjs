// Probe 2: the 5E-2 shape of typed.lower-rv32 (coverage + differentialCheck) against the paired contract, on corpus
import { isDeepStrictEqual as deq } from 'node:util';
// projects; plus the same with a producer that maps nothing. Usage: node p2-lowering.mjs <worktree>
const W = process.argv[2];
const { installVendor } = await import(`${W}/tools/node-vendor.mjs`);
const { projectFiles } = await import(`${W}/tools/corpus.mjs`);
await installVendor();
const C = await import(`${W}/dist/framework/contracts/index.js`);
const K = await import(`${W}/dist/framework/check/index.js`);
const T = await import(`${W}/dist/framework/passes/index.js`);
const { projectSource, ingestProject } = await import(`${W}/dist/typed/project.js`);
const { imageLowering } = await import(`${W}/dist/typed/backend/compile.js`);
const { imageAgrees, loweringContract } = await import(`${W}/dist/typed/backend/run.js`);
const { BlocksIR } = await import(`${W}/dist/typed/ir.js`);
const { ImageIR } = await import(`${W}/dist/typed/backend/image.js`);

const pair = (params, coverageValue = 'nonempty') => [
  K.coverage({ id: 'covers', relation: 'covered-by', coverage: coverageValue, from: BlocksIR, to: ImageIR }),
  C.differentialCheck(imageAgrees(params), app => ({ program: app.before, image: app.candidate }), { claim: 'typed.lower-rv32' }),
];
const withEnsures = (t, ensures, emptyMap = false) => ({
  ...t,
  ...(emptyMap ? { prepare: (...a) => ({ ...t.prepare(...a), correspondence: [] }) } : {}),
  obligations: { ...t.obligations, ensures },
});
let n = 0, same = 0;
for (const id of ['blend', 'algebra', 'across-calls', 'bounds-lab']) {
  const p = projectSource(id, projectFiles(id));
  const r0 = ingestProject(p);
  const params = { inputs: p.meta.inputs, count: 8 };
  const base = imageLowering(params);
  for (const emptyMap of [false, true]) {
    const m = new C.AnalysisManager();
    const viaContract = await T.applyOutcome(withEnsures(base, [loweringContract(params)], emptyMap), r0, { manager: m });
    const viaChecks = await T.applyOutcome(withEnsures(base, pair(params), emptyMap), r0);
    const rec = m.snapshot().executions.at(-1)?.checks.find(c => c.phase === 'correspondence')?.evidence;
    const cov = viaChecks.obligations.find(o => o.check.claim === 'covers')?.check;
    const tc = K.tallyOf(viaContract.evidence), tk = K.tallyOf(viaChecks.evidence);
    const eq = deq(rec, cov?.detail) && deq(tc, tk) &&
      viaContract.status === viaChecks.status;
    n++; same += eq;
    console.log(id, emptyMap ? 'producer maps nothing' : 'producer map', '| contract', viaContract.status,
      '| checks', viaChecks.status, '| covers', cov?.verdict, cov?.reason ?? '', '| tally', tk?.agree + '/' + tk?.total,
      '| record equal', deq(rec, cov?.detail), '| tally equal', deq(tc, tk),
      '| obligations', viaChecks.obligations.map(o => o.check.claim + ':' + o.check.verdict).join(','));
  }
}
console.log(`equal ${same}/${n}`);
