// usage: node 01-probe.mjs <worktree>
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
const W = process.argv[2];
const imp = p => import(pathToFileURL(`${W}/${p}`).href);
const C = await imp('dist/framework/contracts/index.js');
const { IRStore } = await imp('dist/framework/ir/index.js');
const Pz = await imp('dist/framework/passes/index.js');
const S = await imp('dist/framework/strategy/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('dist/labs/expressions.js');
const { AnalysisManager, createArtifact, defineAnalysis, defineInvariant, defineTransformation, FiniteNumber } = C;
const initial = (id = 'expr') => createArtifact(ExpressionIR, id, exampleExpression());
const pass = (id, extra = {}, removed = 'squareCopy') =>
  Pz.transformation({
    id, version: '1', description: 'drop', ir: ExpressionIR, adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] }, relation: 'exact',
    prepare({ before }) {
      const nodes = structuredClone(before.value.nodes);
      if (!(removed in nodes)) nodes.spare = { op: 'constant', value: Object.keys(nodes).length };
      delete nodes[removed];
      for (const n of Object.values(nodes)) if (n.args) n.args = n.args.map(x => (x === removed ? 'square' : x));
      return { native: { root: before.value.root, nodes } };
    },
    ...extra,
  });
const log = (...a) => console.log(...a);
const tryIt = (name, f) => { try { log(name, f()); } catch (e) { log(name, 'THREW', e.message.slice(0, 160)); } };
const tryAsync = async (name, f) => { try { log(name, await f()); } catch (e) { log(name, 'THREW', e.message.slice(0, 160)); } };

// --- P1: a stepwise chain whose publication throws: is the candidate's preserved analysis invalidated?
{
  const constant = defineAnalysis({ id: 'p.const', version: '1', description: 'c', input: ExpressionIR, output: FiniteNumber, run: () => 1 });
  const mk = store => pass('p.pub', {
    obligations: {
      preserves: [constant],
      ensures: [{ id: 'p.bump', check: ({ before }) => {
        // another writer moves the head of `before` while the step is being checked
        const other = createArtifact(ExpressionIR, before.id, { ...before.value, nodes: { ...before.value.nodes, z: { op: 'constant', value: 9 } } });
        store.publish(other, { base: store.head(before.id), generation: store.generation(before.id) });
        return { ok: true };
      } }],
    },
  });
  for (const via of ['applyOutcomeSync', 'chain stepwise']) {
    const store = new IRStore(), manager = new AnalysisManager(), before = initial();
    manager.analyseSync(constant, before);
    let candidate;
    const t = mk(store);
    try {
      if (via === 'applyOutcomeSync') Pz.applyOutcomeSync(t, before, { store, manager });
      else S.runSync(t, before, { store, manager });
      log('P1', via, 'did not throw');
    } catch (e) { log('P1', via, 'threw:', e.message.slice(0, 80)); }
    // the candidate the pass made (same value as the one prepared)
    const nodes = structuredClone(before.value.nodes); delete nodes.squareCopy;
    for (const n of Object.values(nodes)) if (n.args) n.args = n.args.map(x => (x === 'squareCopy' ? 'square' : x));
    candidate = createArtifact(ExpressionIR, before.id, { root: before.value.root, nodes });
    log('P1', via, 'analysis of the unpublished candidate still cached:', manager.hasAnalysis(constant, candidate));
  }
}

// --- P2: fused chain, step 1 holds a contract execution, step 2 is rejected: is step 1's execution rolled back?
{
  const inv = defineInvariant({ id: 'p.inv', version: '1', description: 'i', inputs: { input: ExpressionIR }, check: () => ({ ok: true }) });
  const contract = defineTransformation({ id: 'p.contract', version: '1', description: 'c', inputs: { input: ExpressionIR }, outputs: { output: ExpressionIR }, requires: [{ invariant: inv, bindings: { input: { from: 'inputs', port: 'input' } } }] });
  for (const mode of ['stepwise', 'fused']) {
    for (const failAt of ['reject', 'async']) {
      const manager = new AnalysisManager();
      const a = pass('p.a', { obligations: { ensures: [contract] } });
      const b = pass('p.b', { obligations: { ensures: [{ id: 'p.no', check: () => failAt === 'reject' ? { ok: false, reason: 'no' } : Promise.resolve({ ok: true }) }] } });
      let status;
      try { status = S.runSync(S.seq(a, b), initial(), { manager, mode }).status; } catch (e) { status = 'threw: ' + e.message.slice(0, 60); }
      const ex = manager.snapshot().executions.map(x => x.status ?? x.execution?.status ?? JSON.stringify(Object.keys(x)));
      log('P2', mode, failAt, status, 'executions:', JSON.stringify(ex));
    }
  }
}

// --- P3: can 2D tolerate a rejected meaning check but not a false preservation claim?
{
  const count = defineAnalysis({ id: 'p.count', version: '1', description: 'n', input: ExpressionIR, output: FiniteNumber, run: (_c, a) => Object.keys(a.value.nodes).length });
  const lying = pass('p.lies', { obligations: { preserves: [count] } });
  for (const mode of ['stepwise']) {
    const manager = new AnalysisManager(); manager.analyseSync(count, initial());
    let o;
    try { o = S.runSync(S.attemptStep(lying, { tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] }), initial(), { manager, mode }); } catch (e) { log('P3 threw', e.message); }
    log('P3', mode, 'tolerate [rejected, undecided] + refusedBy [ensures] on a false preservation claim ->', o?.status, JSON.stringify(o?.refused ?? null), 'step:', JSON.stringify(o?.certificate.steps.map(s => [s.id, s.status, s.outcome?.refused?.phase])));
  }
}

// --- P4: composeCertificate for 2C-2 (origin given, b runs on a's result)
{
  const { compileTix } = await imp('dist/tensor/index.js');
  const { inlineStep, splitStep } = await imp('dist/tensor/chain.js');
  const mlp = compileTix(readFileSync(`${W}/corpus/tensor/mlp/main.tix`, 'utf8'));
  for (const withOrigin of [true, false]) {
    const ctx = withOrigin ? { origin: mlp.origin } : {};
    const a = S.runSync(S.seq(S.attemptStep(inlineStep)), mlp.origin, ctx);
    const b = S.runSync(S.seq(S.attemptStep(splitStep)), a.result.artifact, ctx);
    const ab = S.runSync(S.seq(S.attemptStep(inlineStep), S.attemptStep(splitStep)), mlp.origin, ctx);
    const c = S.composeCertificate(a.certificate, b.certificate);
    log('P4 origin given:', withOrigin, 'a', a.status, 'b', b.status, 'composed:', c ? JSON.stringify(c.relation) : 'undefined', '| seq:', JSON.stringify(ab.certificate.relation),
      c ? `evidence ${c.evidence.verdict}/${c.evidence.strength} vs ${ab.certificate.evidence.verdict}/${ab.certificate.evidence.strength}` : '');
  }
}

// --- P5: owed external step followed by another step; and pending with a store
{
  const a = pass('p.ext', {}), b = pass('p.after', {}, 'nothing');
  const o = S.runSync(S.seq(S.step(a, { external: 'gpu' }), b), initial(), { owed: 'no gpu' });
  log('P5 owed external then a step:', o.status, JSON.stringify(o.certificate.steps.map(s => [s.id, s.status])));
  tryIt('P5 pending with a store:', () => { const st = new IRStore(); const r = S.runSync(S.seq(a), initial(), { store: st, pending: { reason: 'r' } }); return r.status + ' revisions=' + st.revisions('expr').length; });
}

// --- P6: an ineligible step (eligible refuses): does Outcome.refused say so?
{
  const t = pass('p.inel', { eligible: () => ({ ok: false, reason: 'nope' }) });
  const o = Pz.applyOutcomeSync(t, initial());
  log('P6 eligible refusal:', o.status, 'refused =', JSON.stringify(o.refused ?? null));
}

// --- P7: fused cross-IR stage seen by a check: freeze / clone / JSON
{
  const lower = Pz.transformation({
    id: 'p.cross', version: '1', description: 'x', from: { ir: ExpressionIR, adapter: expressionAdapter }, to: { ir: ExpressionIR, adapter: expressionAdapter }, relation: 'exact',
    prepare: ({ before }) => ({ output: structuredClone(before.value), outputId: 'lowered', correspondence: [] }),
    obligations: { ensures: [{ id: 'p.look', check: ctx => {
      const r = {};
      for (const [k, f] of Object.entries({ freeze: () => Object.isFrozen(Object.freeze(ctx.candidate)), clone: () => typeof structuredClone(ctx.candidate), json: () => JSON.stringify(ctx.candidate).length > 0, keys: () => Object.keys(ctx.candidate).join(','), spread: () => Object.keys({ ...ctx.candidate }).length, rev: () => typeof ctx.candidate.revision }))
        try { r[k] = f(); } catch (e) { r[k] = 'THREW ' + e.constructor.name; }
      globalThis.__seen = r; return { ok: true };
    } }] },
  });
  for (const mode of ['stepwise', 'fused']) {
    let st; try { st = S.runSync(S.seq(lower, pass('p.after2')), initial(), { mode }).status; } catch (e) { st = 'threw ' + e.message.slice(0, 80); }
    log('P7', mode, st, JSON.stringify(globalThis.__seen));
  }
}
