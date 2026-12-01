#!/usr/bin/env node
// IRWB-123 probe 03: a toy logical plan IR and a toy physical plan IR on the framework, through the public barrel
// only: defineIR/defineAdapter, a same-IR rewrite (selection pushdown) whose obligation is a differential check
// comparing result bags, a cross-IR lowering (logical -> physical) with the same check, and a chain with its
// certificate. Also a wrong rewrite, to see the refusal. Records the friction met. Uses dist/ (no rebuild).
//   node ttmp/2026/12/01/IRWB-123--*/scripts/03-toy-logical-ir.mjs > .../scripts/03-toy-logical-ir.out.txt
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const F = await import(pathToFileURL(path.resolve('dist/framework/index.js')).href);
const t0 = performance.now();

// ---------- the toy IRs: a plan is { root, nodes: { id: node } }; a node reads its inputs by id ----------
// logical ops: scan(table) | select(pred, input) | join(on: [l, r], left, right); pred = { col, eq }
const SCHEMA = { R: ['R.a', 'R.b'], S: ['S.b', 'S.c'] };
const colsOf = (plan, id) => {
  const n = plan.nodes[id];
  return n.op === 'scan' || n.op === 'seqscan' ? SCHEMA[n.table] : n.op === 'select' || n.op === 'filter' ? colsOf(plan, n.input) : [...colsOf(plan, n.left), ...colsOf(plan, n.right)];
};
const inputsOf = n => ('input' in n ? [n.input] : 'left' in n ? [n.left, n.right] : []);
const planIR = (id, ops) => {
  const validate = v => {
    if (!v?.nodes?.[v.root]) throw Error(`${id}: no root`);
    for (const n of Object.values(v.nodes)) if (!ops.includes(n.op)) throw Error(`${id}: unknown op ${n.op}`);
  };
  const ir = F.defineIR({ id, version: '1', description: id, validate, entities: v => Object.keys(v.nodes) });
  const adapter = F.defineAdapter({
    id: id + '.adapter', version: '1', description: id, kind: id, schemaVersion: '1', validate,
    relationKinds: { input: 'dependency' },
    entities: function* (v) { for (const [k, n] of Object.entries(v.nodes)) yield { id: k, kind: n.op, attributes: { ...n } }; },
    relations: function* (v) {
      for (const [k, n] of Object.entries(v.nodes))
        for (const [i, to] of inputsOf(n).entries()) yield { id: `input/${k}/${i}`, kind: 'input', category: 'dependency', from: k, to, order: i };
    },
    resolve: (v, k) => (v.nodes[k] ? { id: k, kind: v.nodes[k].op, attributes: { ...v.nodes[k] } } : undefined),
    describe: (v, k) => ({ label: `${k}: ${v.nodes[k]?.op}` }),
  });
  return { ir, adapter };
};
const Logical = planIR('query.logical', ['scan', 'select', 'join']);
const Physical = planIR('query.physical', ['seqscan', 'filter', 'hashjoin', 'nljoin']);

// ---------- reference semantics: a plan on a database gives a bag of rows (records keyed by column) ----------
function evaluate(plan, db, id = plan.root) {
  const n = plan.nodes[id];
  switch (n.op) {
    case 'scan': case 'seqscan': return db[n.table].map(r => Object.fromEntries(SCHEMA[n.table].map((c, i) => [c, r[i]])));
    case 'select': case 'filter': return evaluate(plan, db, n.input).filter(r => r[n.pred.col] === n.pred.eq);
    case 'join': case 'nljoin': {
      const L = evaluate(plan, db, n.left), R = evaluate(plan, db, n.right);
      return L.flatMap(l => R.filter(r => l[n.on[0]] === r[n.on[1]]).map(r => ({ ...l, ...r })));
    }
    case 'hashjoin': {
      const L = evaluate(plan, db, n.left), table = new Map();
      for (const r of evaluate(plan, db, n.right)) (table.get(r[n.on[1]]) ?? table.set(r[n.on[1]], []).get(r[n.on[1]])).push(r);
      return L.flatMap(l => (table.get(l[n.on[0]]) ?? []).map(r => ({ ...l, ...r })));
    }
  }
}
// the bag observation: each row as canonical text, sorted. Two bags are equal iff these lists are equal.
const bag = rows => rows.map(r => JSON.stringify(Object.keys(r).sort().map(k => [k, r[k]]))).sort();
const sameBag = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// ---------- the differential: generated databases, both sides evaluated, bags compared ----------
const randomDb = (random, count) =>
  Array.from({ length: count }, () => ({
    R: Array.from({ length: Math.floor(random() * 5) }, () => [Math.floor(random() * 3), Math.floor(random() * 3)]),
    S: Array.from({ length: Math.floor(random() * 5) }, () => [Math.floor(random() * 3), Math.floor(random() * 3)]),
  }));
const bagInvariant = (id, baselineIR, subjectIR) =>
  F.differential({
    id, version: '1', description: 'result bags agree on generated databases',
    inputs: { baseline: baselineIR, subject: subjectIR }, baseline: 'baseline', subject: 'subject',
    count: 200, seed: 1,
    cases: (_inputs, random, count) => randomDb(random, count),
    run: (_side, artifact, db) => bag(evaluate(artifact.value, db)),
    compare: (a, b) => (sameBag(a, b) ? true : { ok: false, reason: `bags differ: ${a.length} rows against ${b.length}` }),
  });
const sameBagCheck = (baselineIR, subjectIR) =>
  F.differentialCheck(bagInvariant('query.bag-equal', baselineIR, subjectIR), app => ({ baseline: app.before, subject: app.candidate }));

// ---------- a rewrite: selection pushdown below a join, with its side condition ----------
const BAG = F.exact('query.bag');
function pushdown(plan, { wrongSide = false } = {}) {
  for (const [id, n] of Object.entries(plan.nodes)) {
    if (n.op !== 'select' || plan.nodes[n.input].op !== 'join') continue;
    const j = plan.nodes[n.input];
    const side = colsOf(plan, j.left).includes(n.pred.col) ? 'left' : 'right';
    const into = wrongSide ? (side === 'left' ? 'right' : 'left') : side;
    // the select node keeps its id and moves below the join; the join takes the select's place
    const nodes = { ...plan.nodes, [id]: { ...n, input: j[into] }, [n.input]: { ...j, [into]: id } };
    const root = plan.root === id ? n.input : plan.root;
    for (const [k, m] of Object.entries(nodes)) {
      if (k === id || k === n.input) continue;
      if (m.input === id) nodes[k] = { ...m, input: n.input };
      if (m.left === id) nodes[k] = { ...m, left: n.input };
      if (m.right === id) nodes[k] = { ...m, right: n.input };
    }
    return { root, nodes };
  }
  return plan;
}
const pushdownPass = (options = {}) =>
  F.transformation({
    id: options.wrongSide ? 'query.pushdown-wrong' : 'query.pushdown',
    version: '1', description: 'σ_p(L ⋈ R) → σ_p(L) ⋈ R when cols(p) ⊆ cols(L)',
    ir: Logical.ir, adapter: Logical.adapter,
    writes: { entities: ['select', 'join'], relations: ['input'] },
    relation: BAG,
    prepare: ({ before }) => {
      const after = pushdown(before.value, options);
      return { native: after, correspondence: Object.keys(after.nodes).map(k => ({ from: [k], to: [k], relation: 'same' })) };
    },
    obligations: { ensures: [sameBagCheck(Logical.ir, Logical.ir)] },
  });

// ---------- a lowering: logical -> physical (equi-join -> hash join), same node ids ----------
const lower = F.transformation({
  id: 'query.lower', version: '1', description: 'choose physical operators',
  from: { ir: Logical.ir, adapter: Logical.adapter }, to: { ir: Physical.ir, adapter: Physical.adapter },
  relation: BAG,
  prepare: ({ before }) => {
    const op = { scan: 'seqscan', select: 'filter', join: 'hashjoin' };
    const nodes = Object.fromEntries(Object.entries(before.value.nodes).map(([k, n]) => [k, { ...n, op: op[n.op] }]));
    return { output: { root: before.value.root, nodes }, outputId: before.id + '.physical', correspondence: Object.keys(nodes).map(k => ({ from: [k], to: [k], relation: 'implements' })) };
  },
  obligations: { ensures: [sameBagCheck(Logical.ir, Physical.ir)] },
});

// ---------- run ----------
const q = { root: 'sel', nodes: { r: { op: 'scan', table: 'R' }, s: { op: 'scan', table: 'S' }, j: { op: 'join', on: ['R.b', 'S.b'], left: 'r', right: 's' }, sel: { op: 'select', pred: { col: 'R.a', eq: 1 }, input: 'j' } } };
const origin = F.createIRArtifact(Logical.adapter, 'q1', q);
console.log('# Probe 03: a toy logical and physical plan IR on the framework (barrel only)\n');
console.log(`origin ${origin.revision.slice(0, 12)}: root ${q.root}; ${Object.keys(q.nodes).length} nodes`);

const ok = F.runSync(F.seq(F.step(pushdownPass()), F.step(lower)), origin, { origin });
const c = ok.certificate;
console.log(`\n## seq(pushdown, lower)\nstatus ${ok.status}; result kind ${ok.result.artifact.kind}; root ${ok.result.artifact.value.root}`);
console.log(`plan: ${JSON.stringify(ok.result.artifact.value.nodes)}`);
console.log(`certificate.relation ${JSON.stringify(c.relation)}`);
console.log(`certificate.evidence ${c.evidence.verdict}/${c.evidence.strength} via ${c.evidence.method}; parts: ${c.evidence.parts.map(p => `${p.claim} ${p.verdict}/${p.strength} counts ${JSON.stringify(p.counts ?? p.parts?.[0]?.counts)}`).join('; ')}`);
console.log(`composed correspondence pairs (logical origin -> physical): ${F.correspondencePairs(c.correspondence).size} (${[...F.correspondencePairs(c.correspondence)].join(", ")})`);

const bad = F.runSync(F.step(pushdownPass({ wrongSide: true })), origin, { origin });
console.log(`\n## pushdown to the wrong side\nstatus ${bad.status}; evidence ${bad.evidence.verdict}/${bad.evidence.strength}; reason: ${bad.evidence.reason}`);
const tally = bad.evidence.parts?.[0]?.detail ?? bad.evidence.detail;
console.log(`tally: agree ${tally?.agree} disagree ${tally?.disagree} inconclusive ${tally?.inconclusive}; witness: ${JSON.stringify(bad.evidence.parts?.[0]?.witness ?? bad.evidence.witness)}`);
console.log(`(the comparison is exact equality of bags, so one disagreeing database refutes the rewrite: the design's 'fails/proved'; the tally says '${bad.evidence.strength}')`);

// the join order today: two runs (the second's parameter computed from the first's result) and composeCertificate
const first = F.runSync(F.step(pushdownPass()), origin, { origin });
const second = F.runSync(F.step(lower), F.orThrow(first).artifact, { origin });
const composed = F.composeCertificate(first.certificate, second.certificate);
console.log(`\n## two runs and composeCertificate (what Q1 does without bind)`);
console.log(`composed: ${composed ? `relation ${JSON.stringify(composed.relation)}; evidence ${composed.evidence.verdict}/${composed.evidence.strength}; steps ${composed.steps.map(s => s.id).join(', ')}; origin is r0: ${composed.origin.revision === origin.revision}; pairs ${F.correspondencePairs(composed.correspondence).size}` : 'undefined'}`);

console.log(`\nelapsed ${(performance.now() - t0).toFixed(0)} ms`);
