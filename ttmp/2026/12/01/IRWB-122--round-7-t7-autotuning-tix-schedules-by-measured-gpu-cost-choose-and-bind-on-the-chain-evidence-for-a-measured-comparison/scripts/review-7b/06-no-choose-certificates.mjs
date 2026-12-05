// Review 7B: with no `choose` in the term, the outcome and certificate must equal today's (tag r7w2-base).
// Usage: node 06-no-choose-certificates.mjs <root with dist/>  → one canonical JSON line per case; diff the outputs.
// base-build/ is `git archive r7w2-base` built with tsc in this directory.
import path from 'node:path';
const root = path.resolve(process.argv[2]);
const D = p => import(path.join(root, 'dist', p));
const { createArtifact } = await D('framework/contracts/index.js');
const { transformation } = await D('framework/passes/index.js');
const { IRStore, correspondencePairs } = await D('framework/ir/index.js');
const { within } = await D('framework/relation.js');
const { run, runSync, seq, step, attemptStep, spanning, composeCertificate } = await D('framework/strategy/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await D('labs/expressions.js');

const canon = x =>
  JSON.stringify(x, (k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );
const r0 = () => createArtifact(ExpressionIR, 'e', exampleExpression());
const ev = (claim, verdict = 'holds') => ({ claim, verdict, strength: 'proved', method: 'probe', premises: [] });
const tag = (name, value, extra = {}) =>
  transformation({
    id: `p.${name}`, version: '1', ir: ExpressionIR, adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] }, relation: 'exact',
    prepare: ({ before }) => ({ native: { ...before.value, nodes: { ...before.value.nodes, [`t_${name}`]: { op: 'constant', value } } } }),
    ...extra,
  });
const label = a => Object.keys(a.value.nodes).filter(k => k.startsWith('t_')).map(k => k.slice(2)).join('+') || 'x';
const P = tag('p', 1), Q = tag('q', 2), C = tag('c', 3);
const INEL = tag('inel', 1, { eligible: () => ({ ok: false, reason: 'not here' }) });
const REJ = tag('rej', 1, { obligations: { ensures: [{ id: 'p.meaning', check: () => ({ ok: false, reason: 'values differ' }) }] } });
const span = verdict => ({ id: 'span', version: '1', run: () => ev('span', verdict) });
const view = (o, store, input) => ({
  status: o.status,
  error: o.error?.message,
  reason: o.reason,
  refused: o.refused,
  evidence: o.evidence,
  obligations: o.obligations.map(x => [x.id, x.phase, x.check?.verdict]),
  result: o.result && { revision: o.result.artifact.revision, changed: o.result.changed, pending: o.result.pending },
  cert: {
    origin: o.certificate.origin, input: o.certificate.input, result: o.certificate.result,
    relation: o.certificate.relation, evidence: o.certificate.evidence,
    steps: o.certificate.steps.map(s => [s.id, s.status, s.evidence, 'decided' in s]),
    chain: o.certificate.chain.length,
    pairs: o.certificate.correspondence ? [...correspondencePairs(o.certificate.correspondence)].sort() : null,
    hasChoices: 'choices' in o.certificate,
  },
  store: store ? store.revisions(input.id).map(label) : null,
});
const cases = {
  step: () => step(C),
  seq: () => seq(P, Q, C),
  seqWithin: () => seq(P, step(Q, { relation: within(ExpressionIR.id, 'b') }), C),
  attemptTolerated: () => seq(P, attemptStep(INEL), C),
  refusedMiddle: () => seq(P, REJ, C),
  ineligibleFirst: () => seq(INEL, P),
  spanningHolds: () => spanning(seq(P, C), span('holds')),
  spanningFails: () => spanning(seq(P, C), span('fails')),
  transformationOnly: () => C,
};
for (const [name, mk] of Object.entries(cases))
  for (const mode of ['stepwise', 'fused'])
    for (const variant of ['plain', 'store', 'pending', 'origin', 'async']) {
      let line;
      try {
        const store = variant === 'store' ? new IRStore() : undefined;
        const input = store ? store.retain(r0()) : r0();
        const ctx = { mode, ...(store && { store }), ...(variant === 'pending' && { pending: { reason: 'off' } }), ...(variant === 'origin' && { origin: r0() }) };
        const o = variant === 'async' ? await run(mk(), input, ctx) : runSync(mk(), input, ctx);
        line = view(o, store, input);
      } catch (e) {
        line = { threw: e.message };
      }
      console.log(`${name}:${mode}:${variant}`, canon(line));
    }
// composeCertificate of two plain certificates
const a = runSync(P, r0());
const b = runSync(C, a.result.artifact);
const c = composeCertificate(a.certificate, b.certificate);
console.log('compose', canon({ ...c, chain: c.chain.length, correspondence: undefined }));
