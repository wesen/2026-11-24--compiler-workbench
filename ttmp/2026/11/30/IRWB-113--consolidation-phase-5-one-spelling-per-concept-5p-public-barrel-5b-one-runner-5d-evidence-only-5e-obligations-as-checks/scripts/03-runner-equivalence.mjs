// IRWB-113 probe 03: is `applyTransformation*` the same as a one-step chain?
//
// For each case, the same transformation on the same input is applied twice on fresh managers: once through the
// runner's drivers (`applyOutcome` / `applyOutcomeSync`, and `applyTransformation*` for the thrown form) and once
// through the chain (`run` / `runSync` of `step(t)`). It prints what differs: status, the artifact's revision, the
// result's fields, the evidence's claim and method, the obligations, the thrown error's code and message, and the
// manager's records. This is what a "thin alias of a one-step chain" (design 14.3, lane 5B) would change.
//
// Run from the repository root after `npm run build`:  node <ticket>/scripts/03-runner-equivalence.mjs
const root = new URL('../../../../../../', import.meta.url);
const imp = p => import(new URL(p, root).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const P = await imp('dist/framework/passes/index.js');
const C = await imp('dist/framework/contracts/index.js');
const S = await imp('dist/framework/strategy/index.js');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { PASSES, optimizationContract } = await imp('dist/typed/passes.js');
const B = await imp('dist/typed/backend/index.js');
const T = await imp('dist/tensor/index.js');
const TP = await imp('dist/tensor/passes.js');
const { readFileSync } = await import('node:fs');

const program = id => Program.fromProject(projectSource(id, projectFiles(id)));
const summary = o => {
  if (!o) return o;
  const r = o.result;
  return {
    status: o.status,
    revision: r?.artifact?.revision ?? o.candidate?.revision,
    resultKeys: r ? Object.keys(r).sort().join(',') : undefined,
    pass: r?.pass ? `${r.pass.id}@${r.pass.version}` : undefined,
    changed: r?.changed,
    edits: r?.edits,
    relation: r?.relation,
    pending: r?.pending,
    contract: r ? ('contract' in r ? (r.contract?.execution ? 'PreparedTransformation' : typeof r.contract) : 'absent') : undefined,
    evidence: `${o.evidence.claim} ${o.evidence.verdict}/${o.evidence.strength} ${o.evidence.method} parts=${o.evidence.parts?.length ?? 0}`,
    obligations: o.obligations.map(x => `${x.phase}:${x.id}${x.status ? ':' + x.status : ''}`).join(' '),
    error: o.error ? `${o.error.code}: ${o.error.message.split('\n')[0].slice(0, 90)}` : undefined,
  };
};
const records = m =>
  m.snapshot().executions.map(x => `${x.transformation.id} ${x.status} [${x.checks.map(c => c.phase).join(',')}]`).join('; ');
function compare(name, a, b, ma, mb) {
  const sa = summary(a), sb = summary(b);
  const diffs = Object.keys({ ...sa, ...sb }).filter(k => JSON.stringify(sa[k]) !== JSON.stringify(sb[k]));
  console.log(`\n== ${name}`);
  if (!diffs.length) console.log('   same on every summarized field');
  for (const k of diffs) console.log(`   ${k}:\n     driver: ${JSON.stringify(sa[k])}\n     chain:  ${JSON.stringify(sb[k])}`);
  if (ma && mb) {
    const ra = records(ma), rb = records(mb);
    console.log(ra === rb ? `   manager records equal: ${ra || '(none)'}` : `   manager records:\n     driver: ${ra}\n     chain:  ${rb}`);
  }
}
const thrown = async f => {
  try {
    await f();
    return 'no error';
  } catch (e) {
    return `${e.constructor.name} ${e.code ?? ''}: ${e.message.split('\n')[0].slice(0, 100)}`;
  }
};

// 1. A Typed pass with the optimization contract, accepted (blend: cfg changes r0)
{
  const p = program('blend');
  const contract = optimizationContract({ inputs: p.inputs, count: 8, seed: 7 });
  const ma = new C.AnalysisManager(), mb = new C.AnalysisManager();
  const a = await P.applyOutcome(PASSES.cfg, p.head, { manager: ma, ensures: [contract], inputs: { origin: p.origin } });
  const b = await S.run(S.step(PASSES.cfg, { also: [contract] }), p.head, { manager: mb, origin: p.origin });
  compare('Typed cfg on blend with typed.optimization (accepted)', a, b, ma, mb);
}
// 2. The same pass where it changes nothing: run it twice
{
  const p = program('blend');
  const once = await P.applyTransformation(PASSES.cfg, p.head, { manager: new C.AnalysisManager() });
  const a = await P.applyOutcome(PASSES.cfg, once.artifact, { manager: new C.AnalysisManager() });
  const b = await S.run(PASSES.cfg, once.artifact, { manager: new C.AnalysisManager() });
  compare('Typed cfg on its own output (unchanged)', a, b);
}
// 3. The deliberately wrong pass, rejected by the optimization contract
{
  let found = false;
  for (const id of ['blend', 'first-steps', 'div-magic', 'regalloc-lab']) {
    const p = program(id);
    const contract = optimizationContract({ inputs: p.inputs, count: 40, seed: 7 });
    const ma = new C.AnalysisManager(), mb = new C.AnalysisManager();
    const a = await P.applyOutcome(PASSES['div-to-shift'], p.head, { manager: ma, ensures: [contract], inputs: { origin: p.origin } });
    if (a.status !== 'rejected') continue;
    const b = await S.run(S.step(PASSES['div-to-shift'], { also: [contract] }), p.head, { manager: mb, origin: p.origin });
    compare(`Typed div-to-shift on ${id} (rejected)`, a, b, ma, mb);
    const ta = await thrown(() => P.applyTransformation(PASSES['div-to-shift'], p.head, { manager: new C.AnalysisManager(), ensures: [contract], inputs: { origin: p.origin } }));
    const tb = await thrown(async () => P.orThrow(await S.run(S.step(PASSES['div-to-shift'], { also: [contract] }), p.head, { manager: new C.AnalysisManager(), origin: p.origin })));
    console.log(`   thrown, driver: ${ta}\n   thrown, chain:  ${tb}`);
    found = true;
    break;
  }
  if (!found) console.log('\n== div-to-shift: no rejected application among the sampled projects');
}
// 4. The pending lowering (lowerToImage's application): the baselines' image
{
  const p = program('blend');
  const pending = { reason: 'probe' };
  const a = P.applyOutcomeSync(B.imageLowering(), p.artifact(), { params: { options: {}, facts: {} }, pending });
  const b = S.runSync(S.step(B.imageLowering(), { params: { options: {}, facts: {} } }), p.artifact(), { pending });
  compare('typed.lower-rv32 pending (lowerToImage)', a, b);
  console.log(`   lowerToImage's image: ${B.lowerToImage(p.artifact()).image.revision}`);
}
// 5. The checked lowering (lowerImageChecked's application), accepted
{
  const p = program('blend');
  const ma = new C.AnalysisManager(), mb = new C.AnalysisManager();
  const t = B.imageLowering({ count: 8 }, 'needs');
  const a = await P.applyOutcome(t, p.artifact(), { manager: ma, params: { options: {} } });
  const b = await S.run(S.step(t, { params: { options: {} } }), p.artifact(), { manager: mb });
  compare('typed.lower-rv32 checked (lowerImageChecked)', a, b, ma, mb);
}
// 6. A Tix pass with its meaning gate, under the synchronous driver
{
  const src = readFileSync(new URL('corpus/tensor/attention/main.tix', root), 'utf8');
  const prog = T.compileTix(src);
  const a = P.applyOutcomeSync(TP.inlinePass, prog.current, { inputs: { origin: prog.origin } });
  const b = S.runSync(TP.inlinePass, prog.current, { origin: prog.origin });
  compare('Tix inline on attention (sync)', a, b);
}
// 7. An ineligible application
{
  const p = program('blend');
  const never = { ...PASSES.cfg, eligible: () => ({ ok: false, reason: 'probe: never' }) };
  const a = await P.applyOutcome(never, p.head, { manager: new C.AnalysisManager() });
  const b = await S.run(never, p.head, { manager: new C.AnalysisManager() });
  compare('an ineligible application', a, b);
  const ta = await thrown(() => P.applyTransformation(never, p.head, { manager: new C.AnalysisManager() }));
  const tb = await thrown(async () => P.orThrow(await S.run(never, p.head, { manager: new C.AnalysisManager() })));
  console.log(`   thrown, driver: ${ta}\n   thrown, chain:  ${tb}`);
}
// 8. The synchronous driver on a check that answers asynchronously: the error's text
{
  const src = readFileSync(new URL('corpus/tensor/attention/main.tix', root), 'utf8');
  const prog = T.compileTix(src);
  const async = { ...TP.inlinePass, obligations: { ...TP.inlinePass.obligations, ensures: [{ id: 'later', check: async () => ({ ok: true }) }] } };
  const ta = await thrown(() => P.applyTransformationSync(async, prog.current));
  const tb = await thrown(() => S.runSync(async, prog.current));
  console.log(`\n== the synchronous driver meets a promise\n   driver: ${ta}\n   chain:  ${tb}`);
}
// 9. A CheckResult-returning ensures (the baselines' timing gate) through both
{
  const src = readFileSync(new URL('corpus/tensor/attention/main.tix', root), 'utf8');
  const prog = T.compileTix(src);
  const unchecked = { ...TP.inlinePass, obligations: { ...TP.inlinePass.obligations, ensures: [{ id: 'gate', check: () => ({ ok: true }) }] } };
  const a = P.applyOutcomeSync(unchecked, prog.current);
  const b = S.runSync(unchecked, prog.current);
  compare("the baselines' timing application (ensures returns { ok: true })", a, b);
}
