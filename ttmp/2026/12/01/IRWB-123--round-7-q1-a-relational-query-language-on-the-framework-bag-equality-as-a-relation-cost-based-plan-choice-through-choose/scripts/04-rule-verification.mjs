#!/usr/bin/env node
// IRWB-123 probe 04: relational-algebra identities verified with the standard library's rule verifier
// (src/stdlib/term/verify.ts `verifyRule`), on enumerated small bags, with and without NULL. Shows: how many cases
// an exhaustive campaign over small bags needs and how long it takes; that a missing side condition is refuted with
// a counterexample; that an identity true in two-valued logic is refuted once NULL is in the value domain; and the
// strength a differential reports when its case list is in fact exhaustive. Uses dist/ (no rebuild).
//   node ttmp/2026/12/01/IRWB-123--*/scripts/04-rule-verification.mjs > .../scripts/04-rule-verification.out.txt
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const imp = p => import(pathToFileURL(path.resolve(p)).href);
const L = await imp('dist/stdlib/index.js');
const F = await imp('dist/framework/index.js');

// ---------- values: a relation (named columns, a bag of rows) or a predicate `col = v` ----------
const rel = (cols, rows) => ({ kind: 'rel', cols, rows });
const canon = r => r.rows.map(row => JSON.stringify(r.cols.map((c, i) => [c, row[i]]).sort())).sort().join('|');
const sameBag = (x, y) => x.kind === 'rel' && y.kind === 'rel' && canon(x) === canon(y);
// three-valued equality: NULL = v is unknown, and a selection keeps only rows where the predicate is true
const truth = (v, c) => (v === null ? 'unknown' : v === c ? 'true' : 'false');
const notTruth = t => (t === 'unknown' ? 'unknown' : t === 'true' ? 'false' : 'true');
const at = (r, col) => r.cols.indexOf(col);
const interpretation = {
  literal: n => n,
  value(op, [a, b]) {
    switch (op) {
      case 'select': return rel(b.cols, b.rows.filter(row => truth(row[at(b, a.col)], a.eq) === 'true'));
      case 'selectNot': return rel(b.cols, b.rows.filter(row => notTruth(truth(row[at(b, a.col)], a.eq)) === 'true'));
      case 'product': return rel([...a.cols, ...b.cols], a.rows.flatMap(x => b.rows.map(y => [...x, ...y])));
      case 'unionAll': return rel(a.cols, [...a.rows, ...b.rows.map(row => a.cols.map(c => row[at(b, c)]))]);
      default: throw Error(op);
    }
  },
};

// ---------- the case sets: every bag of at most `k` rows over the columns and the value domain ----------
function bags(cols, values, k) {
  const rows = cols.reduce((acc) => acc.flatMap(p => values.map(v => [...p, v])), [[]]);
  const out = [];
  const grow = (start, bag) => {
    out.push(rel(cols, bag));
    if (bag.length === k) return;
    for (let i = start; i < rows.length; i++) grow(i, [...bag, rows[i]]); // multisets: non-decreasing indices
  };
  grow(0, []);
  return out;
}
const preds = (cols, values) => cols.flatMap(col => values.filter(v => v !== null).map(eq => ({ kind: 'pred', col, eq })));
const caseSet = domain => ({ domain, values: domain.slice(0, 8), draw: rng => domain[(rng.next() >>> 0) % domain.length] });
const semantics = (values, k) => ({
  interpretation,
  cases: {
    L: caseSet(bags(['a', 'b'], values, k)),
    R: caseSet(bags(['c', 'd'], values, k)),
    p: caseSet(preds(['a', 'b', 'c', 'd'], values)),
    q: caseSet(preds(['a', 'b'], values)),
  },
  // the side condition `colsOf: [p, L]`: the predicate reads only columns of L
  holds: (g, env) => (g.colsOf ? env[g.colsOf[1]].cols.includes(env[g.colsOf[0]].col) : true),
  agree: sameBag,
});

const v = name => ({ var: name });
const op = (o, ...args) => ({ op: o, args });
const RULES = [
  { name: 'select-push-product', where: [{ colsOf: ['p', 'L'] }], lhs: op('select', v('p'), op('product', v('L'), v('R'))), rhs: op('product', op('select', v('p'), v('L')), v('R')) },
  { name: 'select-push-product (no side condition)', lhs: op('select', v('p'), op('product', v('L'), v('R'))), rhs: op('product', op('select', v('p'), v('L')), v('R')) },
  { name: 'product-commute', lhs: op('product', v('L'), v('R')), rhs: op('product', v('R'), v('L')) },
  { name: 'select-commute', lhs: op('select', v('p'), op('select', v('q'), v('L'))), rhs: op('select', v('q'), op('select', v('p'), v('L'))) },
  { name: 'select-split (p or not p keeps every row)', lhs: op('unionAll', op('select', v('q'), v('L')), op('selectNot', v('q'), v('L'))), rhs: v('L') },
];

console.log('# Probe 04: relational identities through stdlib verifyRule\n');
for (const [label, values, k] of [
  ['two-valued: values {0, 1}, bags of at most 2 rows', [0, 1], 2],
  ['with NULL: values {0, 1, NULL}, bags of at most 2 rows', [0, 1, null], 2],
  ['with NULL: values {0, 1, NULL}, bags of at most 3 rows', [0, 1, null], 3],
]) {
  const sem = semantics(values, k);
  console.log(`## ${label}: ${sem.cases.L.domain.length} bags per relation variable, ${sem.cases.p.domain.length} predicates p`);
  for (const rule of RULES) {
    const t = performance.now();
    const r = L.verifyRule(rule, sem, { random: 2000, seed: 7, enumerate: 2 ** 22 });
    const ms = (performance.now() - t).toFixed(0);
    const methods = r.methods.map(m => `${m.method} ${m.verdict} ${m.cases}`).join(', ');
    const cx = r.counterexample
      ? `; counterexample ${JSON.stringify(Object.fromEntries(Object.entries(r.counterexample.bindings).map(([k2, x]) => [k2, x.kind === 'rel' ? x.rows : `${x.col}=${x.eq}`])))}`
      : '';
    console.log(`  ${r.verdict.padEnd(8)} ${rule.name}: ${methods} (${ms} ms)${cx}`);
  }
  console.log('');
}

// ---------- a differential whose case list is every database of a small domain ----------
const all2 = bags(['a', 'b'], [0, 1], 2);
const ir = F.defineIR({ id: 'probe.q', version: '1', description: 'q', validate: () => {}, entities: () => [] });
const inv = F.differential({
  id: 'probe.exhaustive', version: '1', description: 'every bag of at most 2 rows over {0,1}',
  inputs: { baseline: ir, subject: ir }, baseline: 'baseline', subject: 'subject',
  count: all2.length, cases: () => all2,
  run: (side, _artifact, R) => interpretation.value('select', [{ col: 'a', eq: 1 }, side === 'baseline' ? R : interpretation.value('select', [{ col: 'a', eq: 1 }, R])]),
  compare: sameBag,
});
const e = F.runDifferential(F.differentialSpec(inv), { baseline: {}, subject: {} });
console.log(`## a differential over all ${all2.length} databases of its domain (select(p, R) against select(p, select(p, R)))`);
console.log(`  verdict ${e.verdict}, strength ${e.strength}, method ${e.method}, counts ${JSON.stringify(e.counts)}`);
console.log('  (the case list is the whole bounded domain, so the claim is decided for that domain; the tally cannot say so)');
