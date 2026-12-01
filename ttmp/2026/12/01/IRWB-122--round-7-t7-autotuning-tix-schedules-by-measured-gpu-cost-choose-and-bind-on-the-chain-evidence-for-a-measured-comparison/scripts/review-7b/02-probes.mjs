// Review 7B probes: the behaviours the specification fixes and the clients depend on, run against one lane's dist/.
// Usage: node 02-probes.mjs <worktree root>    (prints one line per probe: `<id> <json>`)
// Fixtures: the labs expression IR; `tag(name, v)` adds a constant node t_<name> = v; an artifact's price is the
// sum of its t_* constants; exact cost = price; sampled cost = price * (1 + jitter[i]) for the i-th sample of a key.
import path from 'node:path';
const root = path.resolve(process.argv[2]);
const D = p => import(path.join(root, 'dist', p));
const { createArtifact } = await D('framework/contracts/index.js');
const { transformation } = await D('framework/passes/index.js');
const { IRStore } = await D('framework/ir/index.js');
const { within } = await D('framework/relation.js');
const { exactCost, sampledCost, memoryStore } = await D('framework/measure/index.js');
const { compareSampled } = await D('framework/check/compare.js');
const S = await D('framework/strategy/index.js');
const { run, runSync, seq, step, choose, bind, spanning } = S;
const { ExpressionIR, expressionAdapter, exampleExpression } = await D('labs/expressions.js');

const out = (id, v) => console.log(id, JSON.stringify(v));
const r0 = () => createArtifact(ExpressionIR, 'e', exampleExpression());
const ev = (claim, verdict = 'holds') => ({ claim, verdict, strength: 'proved', method: 'probe', premises: [] });
let prepares = {};
const tag = (name, value, extra = {}) =>
  transformation({
    id: `p.${name}`,
    version: '1',
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] },
    relation: 'exact',
    prepare: ({ before, params }) => {
      prepares[name] = (prepares[name] ?? 0) + 1;
      return {
        native: {
          ...before.value,
          nodes: { ...before.value.nodes, [`t_${name}`]: { op: 'constant', value: params?.value ?? value } },
        },
      };
    },
    ...extra,
  });
const price = a => Object.entries(a.value.nodes).reduce((n, [k, v]) => n + (k.startsWith('t_') ? v.value : 0), 0);
const alt = (name, t) => ({ name, term: 'kind' in t ? t : step(t) });
let exactCalls = 0;
const exact = () => exactCost('p.price', '1', 'u', a => (exactCalls++, price(a)));
const JIT = [0, 0.004, -0.003, 0.006, -0.002, 0.001, -0.005, 0.003, 0.002, -0.001, 0.005, -0.004, 0, 0.002, -0.002];
function timed({ store = memoryStore(), jitter = JIT, fresh = false, scale = () => 1 } = {}) {
  const calls = { rounds: 0, samples: 0 };
  const seen = new Map();
  const cost = sampledCost({
    id: 'p.time', version: '1', unit: 'ms', device: 'cpu', workload: 'toy', protocol: 'scripted', store, fresh,
    key: a => a.contentHash,
    *sample(cands) {
      calls.rounds++;
      return cands.map(c => {
        const i = seen.get(c.contentHash) ?? 0;
        seen.set(c.contentHash, i + 1);
        calls.samples++;
        return [price(c) * scale(calls.rounds) * (1 + jitter[i % jitter.length])];
      });
    },
  });
  return { cost, calls };
}
const never = kind => ({ id: 'p.never', version: '1', unit: 'u', kind, *observe() { throw new Error('observed'); } });
const A = tag('a', 100), B = tag('b', 99), C = tag('c', 80), P = tag('p', 1), Q = tag('q', 2);
const INEL = tag('inel', 1, { eligible: () => ({ ok: false, reason: 'not here' }) });
const REJ = tag('rej', 1, { obligations: { ensures: [{ id: 'p.meaning', check: () => ({ ok: false, reason: 'values differ' }) }] } });
const UND = tag('und', 1, {
  obligations: { ensures: [{ id: 'p.meaning', check: () => ({ ...ev('p.meaning', 'unknown'), strength: 'sampled', reason: 'no case' }) }] },
});
const safe = async (id, f) => {
  try {
    out(id, await f());
  } catch (e) {
    out(id, { threw: String(e.message ?? e).slice(0, 160) });
  }
};
const label = a => Object.keys(a.value.nodes).filter(k => k.startsWith('t_')).map(k => k.slice(2)).join('+') || 'x';
const strip = c => {
  const { choices, ...rest } = c;
  return JSON.parse(JSON.stringify({ ...rest, steps: rest.steps.map(s => [s.id, s.status, s.evidence]), chain: c.chain.length }));
};
// canonical JSON (sorted keys), so key order does not count as a difference
const canon = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const eq = (x, y) => canon(x) === canon(y);

// ---- L1 with a refused single alternative (and accepted), full equality of the outcome
await safe('L1', async () => {
  const res = {};
  for (const mode of ['stepwise', 'fused'])
    for (const [n, t] of [['a', step(A)], ['inel', step(INEL)], ['rej', step(REJ)], ['und', step(UND)], ['p;rej', seq(P, REJ)]]) {
      const o = await run(choose('one', [alt(n, t)], never('sampled')), r0(), { mode });
      const d = await run(t, r0(), { mode });
      res[`${mode}:${n}`] = {
        status: o.status === d.status,
        error: o.error?.message === d.error?.message,
        refused: eq(o.refused, d.refused),
        evidence: eq(o.evidence, d.evidence),
        certNoChoices: eq(strip(o.certificate), strip(d.certificate)),
        obligations: eq(o.obligations.map(x => x.id), d.obligations.map(x => x.id)),
        reason: o.certificate.choices?.[0]?.reason,
      };
    }
  return res;
});

// ---- L3 with a sampled cost
await safe('L3', async () => {
  const r = {};
  for (const [n, list] of [
    ['[a,a]', [['a', A], ['a2', A]]],
    ['[a,a,c]', [['a', A], ['a2', A], ['c', C]]],
    ['[a,c,a]', [['a', A], ['c', C], ['a2', A]]],
    ['[a,a,b99]', [['a', A], ['a2', A], ['b', B]]],
  ]) {
    const t = timed();
    const o = await run(choose('l3', list.map(([k, x]) => alt(k, x)), t.cost), r0());
    const c = o.certificate.choices[0];
    r[n] = { chosen: c.chosen, reason: c.reason, looks: c.looks, comps: c.comparisons.map(e => e.verdict), samples: t.calls.samples };
  }
  const single = timed();
  const o1 = await run(choose('l3', [alt('a', A)], single.cost), r0());
  r['[a] samples'] = single.calls.samples;
  r['[a] reason'] = o1.certificate.choices[0].reason;
  return r;
});

// ---- point 1: refusing evidence in the record (also when none accepted)
await safe('point1', () => {
  const o = runSync(choose('r', [alt('inel', INEL), alt('rej', REJ), alt('und', UND), alt('a', A), alt('c', C)], exact()), r0());
  const none = runSync(choose('r', [alt('rej', REJ), alt('inel', INEL)], never('exact')), r0());
  const show = rec => rec.alternatives.map(a => ({ n: a.name, st: a.status, ev: a.evidence && { claim: a.evidence.claim, v: a.evidence.verdict, parts: a.evidence.parts?.map(p => `${p.claim}:${p.verdict}`) }, refusal: a.refusal, rel: a.relation?.kind }));
  return { incumbent: o.certificate.choices[0].incumbent, chosen: o.certificate.choices[0].chosen, alts: show(o.certificate.choices[0]), none: { status: none.status, err: none.error?.message, alts: show(none.certificate.choices[0]) } };
});

// ---- point 2: certificate relation is the chosen alternative's; each alternative's relation recorded
await safe('point2', () => {
  const loose = within(ExpressionIR.id, 'p.bound');
  const o = runSync(seq(P, choose('c', [alt('a', A), alt('c', step(C, { relation: loose }))], exact())), r0(), { origin: r0() });
  const o2 = runSync(seq(P, choose('c', [alt('a', step(A, { relation: loose })), alt('c', C)], exact())), r0(), { origin: r0() });
  return {
    withinWins: { rel: o.certificate.relation?.kind, recorded: o.certificate.choices[0].alternatives.map(a => a.relation?.kind) },
    exactWins: { rel: o2.certificate.relation?.kind, recorded: o2.certificate.choices[0].alternatives.map(a => a.relation?.kind) },
  };
});

// ---- point 3: drivers
await safe('point3', async () => {
  const r = {};
  exactCalls = 0;
  r.exactSync = runSync(choose('d', [alt('a', A), alt('c', C)], exact()), r0()).certificate.choices[0].chosen;
  r.exactCalls = exactCalls;
  try {
    runSync(choose('d', [alt('a', A), alt('c', C)], timed().cost), r0());
    r.sampledSync = 'ran';
  } catch (e) {
    r.sampledSync = 'threw: ' + e.message;
  }
  r.sampledAsync = (await run(choose('d', [alt('a', A), alt('c', C)], timed().cost), r0())).certificate.choices[0].chosen;
  // runSteps driven synchronously by a caller (a public generator)
  const { driveSync } = await D('framework/core/steps.js');
  try {
    driveSync(S.runSteps(choose('d', [alt('a', A), alt('c', C)], timed().cost), r0(), {}), 'custom');
    r.sampledRunStepsDriveSync = 'ran (sampled synchronously)';
  } catch (e) {
    r.sampledRunStepsDriveSync = 'threw: ' + e.message;
  }
  return r;
});

// ---- point 4: bind records the decided value; decider calls with and without a store
await safe('point4', () => {
  let calls = 0;
  const param = tag('param', 0);
  const decider = { id: 'p.dec', version: '1', decide: a => (calls++, { value: Object.keys(a.value.nodes).length }) };
  const r = {};
  for (const mode of ['stepwise', 'fused']) {
    calls = 0;
    const o = runSync(seq(P, bind(decider, param)), r0(), { mode });
    r[mode] = { decided: o.certificate.steps[1].decided, calls };
    calls = 0;
    const store = new IRStore();
    const input = store.retain(r0());
    const c = runSync(choose('b', [alt('a', A), alt('bound', bind(decider, param))], exact()), input, { mode, store });
    r[mode + ':inChooseWithStore'] = { chosen: c.certificate.choices[0].chosen, deciderCalls: calls, decided: c.certificate.steps[0].decided };
  }
  return r;
});

// ---- point 5: step() refuses what transformation() refuses
await safe('point5', () => {
  const r = {};
  for (const [n, rel] of [['bag', { kind: 'bag', observe: 'x', anchor: 'input' }], ["'exact'", 'exact'], ["'tolerance'", 'tolerance'], ['{}', {}], ['null', null], ['within', within(ExpressionIR.id, 'b')]]) {
    let s, t;
    try { step(A, { relation: rel }); s = 'ok'; } catch (e) { s = 'refused'; }
    try { transformation({ id: 'p.t', version: '1', ir: ExpressionIR, adapter: expressionAdapter, writes: { entities: [], relations: [] }, relation: rel, prepare: () => ({}) }); t = 'ok'; } catch (e) { t = 'refused'; }
    r[n] = { step: s, transformation: t };
  }
  return r;
});

// ---- fused versus stepwise with a store: what is published, how often
await safe('publish', () => {
  const r = {};
  for (const mode of ['stepwise', 'fused']) {
    const store = new IRStore();
    const input = store.retain(r0());
    let publishes = 0;
    const orig = store.publish.bind(store);
    store.publish = (...args) => (publishes++, orig(...args));
    const g0 = store.generation(input.id);
    const o = runSync(seq(P, choose('s', [alt('a', A), alt('b', B), alt('c', seq(Q, C))], exact()), tag('z', 3)), input, { mode, store });
    r[mode] = { status: o.status, revisions: store.revisions(input.id).map(label), publishCalls: publishes, generations: store.generation(input.id) - g0, head: label(store.head(input.id)) };
  }
  // the same without a choose, for reference
  for (const mode of ['stepwise', 'fused']) {
    const store = new IRStore();
    const input = store.retain(r0());
    runSync(seq(P, Q, C, tag('z', 3)), input, { mode, store });
    r[mode + ':written'] = store.revisions(input.id).map(label);
  }
  return r;
});

// ---- held contract records: committed only for the winner? (an obligation that holds a record)
await safe('heldRecords', () => {
  const r = {};
  for (const mode of ['stepwise', 'fused'])
    for (const withStore of [false, true]) {
      const events = [];
      const holding = {
        id: 'hold', version: '1',
        run(app) {
          const n = label(app.candidate);
          events.push('check ' + n);
          app.publication.hold({ execution: {}, commit: () => events.push('commit ' + n), rollback: () => events.push('rollback ' + n) });
          return ev('hold');
        },
      };
      const store = withStore ? new IRStore() : undefined;
      const input = store ? store.retain(r0()) : r0();
      runSync(choose('h', [alt('a', step(A, { obligations: [holding] })), alt('c', step(C, { obligations: [holding] }))], exact()), input, { mode, store });
      r[`${mode}:${withStore ? 'store' : 'nostore'}`] = events;
    }
  return r;
});

// ---- pending with an ineligible incumbent
await safe('pendingInelIncumbent', async () => {
  const r = {};
  for (const mode of ['stepwise', 'fused']) {
    prepares = {};
    const o = await run(seq(P, choose('p', [alt('inel', INEL), alt('a', A), alt('c', C)], never('sampled')), Q), r0(), { mode, pending: { reason: 'off' } });
    const real = await run(seq(P, choose('p', [alt('inel', INEL), alt('a', A), alt('c', C)], exact()), Q), r0(), { mode });
    r[mode] = { status: o.status, err: o.error?.message, chosen: o.certificate.choices?.[0]?.chosen, reason: o.certificate.choices?.[0]?.reason, recorded: o.certificate.choices?.[0]?.alternatives.map(a => a.status), prepared: prepares, realRunChosen: real.certificate.choices[0].chosen };
  }
  return r;
});

// ---- a synchronous pending run of a term containing a sampled choose (a printer like cudaSource)
await safe('syncPendingSampled', () => {
  const t = timed();
  try {
    const o = runSync(seq(P, choose('p', [alt('a', A), alt('c', C)], t.cost)), r0(), { pending: { reason: 'print only' } });
    return { status: o.status, chosen: o.certificate.choices[0].chosen, reason: o.certificate.choices[0].reason, samples: t.calls.samples };
  } catch (e) {
    return { threw: e.message, samples: t.calls.samples };
  }
});

// ---- L8 replay: (a) from a store holding the session; (b) from the record alone, every comparison recomputed
const recompute = rec => {
  // every comparison must be reproducible from data in the record: observations, plus earlierLooks if present
  const pools = [rec.alternatives.filter(a => a.observation).map(a => a.observation), ...(rec.earlierLooks ?? [])];
  return rec.comparisons.map(c => {
    const [ka, kb] = c.detail.keys;
    const [na, nb] = c.detail.n;
    for (const pool of pools) {
      const a = pool.find(o => o.key === ka), b = pool.find(o => o.key === kb);
      if (!a || !b || a.values.length < na) continue;
      const e = compareSampled({ key: ka, values: a.values.slice(0, na) }, { key: kb, values: b.values.slice(0, nb) }, { margin: c.detail.margin, confidence: 1 - 0.05 / 3, premises: c.premises }); // the default looks and alpha
      if (canon(e) === canon(c)) return 'reproduced';
    }
    return 'NOT reproducible from the record';
  });
};
await safe('L8', async () => {
  const r = {};
  const WIDE = [0, 0.1, -0.08, 0.06, -0.1, 0.09, -0.05, 0.03, -0.09, 0.08, -0.02, 0.07, -0.07, 0.05, -0.04];
  const store = memoryStore();
  const term = cost => choose('l8', [alt('a', A), alt('d', tag('d', 96))], cost);
  const t1 = timed({ store, jitter: WIDE });
  const o = await run(term(t1.cost), r0());
  const t2 = timed({ store, jitter: WIDE });
  const o2 = await run(term(t2.cost), r0(), { mode: 'fused' });
  r.store = { firstSamples: t1.calls.samples, replaySamples: t2.calls.samples, sameRecord: eq(o.certificate.choices, o2.certificate.choices), looks: o.certificate.choices[0].looks };
  r.fromRecord = recompute(o.certificate.choices[0]);
  // fresh: true, a cost that starts a new session at each look (drifting device: each round scaled differently)
  const f = timed({ jitter: WIDE, fresh: true, scale: k => 1 + 0.03 * (k % 3) });
  const of = await run(term(f.cost), r0());
  const rec = of.certificate.choices[0];
  r.fresh = { looks: rec.looks, verdicts: rec.comparisons.map(e => e.verdict), recordedValues: rec.alternatives.map(a => a.observation?.values.length), earlierLooks: rec.earlierLooks?.length ?? 0, fromRecord: recompute(rec) };
  return r;
});

// ---- a choose nested inside an alternative, with a store; a nested sampled choose with a fresh cost
await safe('nested', async () => {
  const r = {};
  for (const mode of ['stepwise', 'fused']) {
    const store = new IRStore();
    const input = store.retain(r0());
    exactCalls = 0;
    const o = runSync(choose('outer', [alt('a', A), alt('inner', choose('inner', [alt('b', B), alt('c', C)], exact()))], exact()), input, { mode, store });
    r[mode + ':exact'] = { chosen: o.certificate.choices.map(c => `${c.id}=${c.chosen}`), head: label(store.head(input.id)), exactCalls };
  }
  // nested sampled choice inside the winning alternative; fresh sampling flips the inner winner on a second session
  for (const mode of ['stepwise', 'fused']) {
    const store = new IRStore();
    const input = store.retain(r0());
    let session = 0;
    const flip = sampledCost({
      id: 'p.flip', version: '1', unit: 'ms', device: 'cpu', workload: 'toy', protocol: 'scripted', fresh: true,
      key: a => a.contentHash,
      *sample(cands) {
        return cands.map(c => [label(c).includes('e1') === (session % 2 === 0) ? 50 : 100]);
      },
    });
    const counting = { ...flip, *observe(c, n) { if (n === 5 || n === 1) session++; return yield* flip.observe(c, n); } };
    const E1 = tag('e1', 1), E2 = tag('e2', 1);
    try {
      const o = await run(choose('outer', [alt('a', A), alt('inner', choose('inner', [alt('e1', E1), alt('e2', E2)], counting))], exact()), input, { mode, store });
      r[mode + ':sampledFresh'] = { status: o.status, chosen: o.certificate.choices.map(c => `${c.id}=${c.chosen}`), head: label(store.head(input.id)), sessions: session };
    } catch (e) {
      r[mode + ':sampledFresh'] = { threw: e.message, sessions: session };
    }
  }
  // a proposer is called how many times (with a store)
  let proposed = 0;
  const proposer = { id: 'p.prop', version: '1', alternatives: () => (proposed++, [alt('a', A), alt('c', C)]) };
  const store = new IRStore();
  const input = store.retain(r0());
  runSync(seq(P, choose('pp', proposer, exact())), input, { store });
  r.proposerCallsWithStore = proposed;
  return r;
});

// ---- spanning obligations of a chosen alternative
await safe('spanningInAlternative', () => {
  const r = {};
  const span = { id: 'span', version: '1', run: () => ev('span') };
  for (const mode of ['stepwise', 'fused']) {
    const o = runSync(seq(P, choose('s', [alt('sp', spanning(seq(step(A)), span))], never('exact')), Q), r0(), { mode });
    const direct = runSync(spanning(seq(P, A, Q), span), r0(), { mode });
    const flatParts = e => (e.parts ?? [e]).flatMap(p => (p.parts ? p.parts.map(x => x.claim) : [p.claim]));
    r[mode] = { obligations: o.obligations.map(x => x.id), evidenceClaims: flatParts(o.certificate.evidence), directObligations: direct.obligations.map(x => x.id) };
  }
  return r;
});

// ---- the head moves during measurement (another writer publishes on the input's lineage)
await safe('headMovesDuringCost', () => {
  const r = {};
  for (const mode of ['stepwise', 'fused']) {
    const store = new IRStore();
    const input = store.retain(r0());
    let moved = false;
    const k = exactCost('p.race', '1', 'u', a => {
      if (!moved) {
        moved = true;
        runSync(tag('other', 7), input, { store });
      }
      return price(a);
    });
    try {
      const o = runSync(choose('race', [alt('a', A), alt('c', C)], k), input, { mode, store });
      r[mode] = { status: o.status, revisions: store.revisions(input.id).map(label), head: label(store.head(input.id)) };
    } catch (e) {
      r[mode] = { threw: e.message.slice(0, 120), revisions: store.revisions(input.id).map(label), head: label(store.head(input.id)) };
    }
  }
  return r;
});

// ---- an explicit margin with an exact cost
await safe('exactMargin', () => {
  const o = runSync(choose('m', [alt('a', A), alt('c', C)], exact(), { margin: 0.5 }), r0());
  const o0 = runSync(choose('m', [alt('a', A), alt('c', C)], exact()), r0());
  return { margin50: o.certificate.choices[0].chosen, comps50: o.certificate.choices[0].comparisons.map(e => [e.verdict, e.detail?.margin]), default: o0.certificate.choices[0].chosen };
});

// ---- duplicate names and zero alternatives
await safe('names', () => {
  const r = {};
  try { const o = runSync(choose('n', [alt('a', A), alt('a', C)], exact()), r0()); r.duplicate = 'ran; chosen ' + o.certificate.choices[0].chosen + ', result ' + label(o.result.artifact); } catch (e) { r.duplicate = 'refused: ' + e.message; }
  try { runSync(choose('n', [], exact()), r0()); r.empty = 'ran'; } catch (e) { r.empty = 'refused: ' + e.message; }
  return r;
});

// ---- L7: stepwise and fused give the same choice, record and artifact; a refused prefix in fused mode
await safe('L7', async () => {
  const r = {};
  for (const [n, mk] of [['exact', exact], ['sampled', () => timed().cost]]) {
    const term = () => seq(P, choose('l7', [alt('a', A), alt('b', B), alt('c', C)], mk()), Q);
    const s = await run(term(), r0(), { mode: 'stepwise' });
    const f = await run(term(), r0(), { mode: 'fused' });
    r[n] = { sameRevision: s.result.artifact.revision === f.result.artifact.revision, sameRecord: eq(s.certificate.choices, f.certificate.choices), sameCert: eq(strip(s.certificate), strip(f.certificate)) };
  }
  const t = timed();
  const o = await run(seq(REJ, choose('l7', [alt('a', A), alt('c', C)], t.cost)), r0(), { mode: 'fused' });
  r.fusedRefusedPrefix = { status: o.status, samplesTaken: t.calls.samples, choices: o.certificate.choices?.length ?? 0 };
  return r;
});

// ---- fused atomicity: a refusal after the choose; what reaches the store
await safe('fusedAtomicity', () => {
  const r = {};
  for (const mode of ['stepwise', 'fused']) {
    const store = new IRStore();
    const input = store.retain(r0());
    const o = runSync(seq(P, choose('s', [alt('a', A), alt('c', C)], exact()), REJ), input, { mode, store });
    r[mode] = { status: o.status, revisions: store.revisions(input.id).map(label), head: label(store.head(input.id)) };
    const store2 = new IRStore();
    const input2 = store2.retain(r0());
    runSync(seq(P, Q, REJ), input2, { mode, store: store2 });
    r[mode + ':noChoose'] = store2.revisions(input2.id).map(label);
  }
  return r;
});

// ---- a Proposer's alternatives in the record
await safe('proposer', () => {
  const proposer = { id: 'p.prop', version: '2', alternatives: cur => (cur.value.nodes.t_p ? [alt('a', A), alt('c', C)] : [alt('a', A)]) };
  const o = runSync(seq(P, choose('pp', proposer, exact())), r0());
  return { proposer: o.certificate.choices[0].proposer, chosen: o.certificate.choices[0].chosen };
});
