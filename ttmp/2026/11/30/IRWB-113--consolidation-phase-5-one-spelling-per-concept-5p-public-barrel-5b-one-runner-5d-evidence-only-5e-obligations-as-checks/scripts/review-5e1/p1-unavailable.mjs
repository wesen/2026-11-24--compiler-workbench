// Probe 1: onUnavailable against a memo that already holds some verdicts. Usage: node p1-unavailable.mjs <worktree>
const W = process.argv[2];
const C = await import(`${W}/dist/framework/contracts/index.js`);
const K = await import(`${W}/dist/framework/check/index.js`);
const Num = C.defineType({ id: 'p1.num', version: '1', description: 'n', validate() {} });
const spec = (id, decide, subjectKey) => ({
  id, version: '1', description: 'd', inputs: { a: Num, b: Num }, baseline: 'a', subject: 'b', count: 4,
  cases: () => [0, 1, 2, 3], run: (_s, v, n) => n, compare: (x, y) => x === y,
  baselineKey: () => 'base', subjectKey, decide,
});
const show = (label, e) => {
  const d = e.detail;
  console.log(label, JSON.stringify({ verdict: e.verdict, counts: e.counts, witness: e.witness, reason: e.reason,
    tally: { status: d.status, verdict: d.verdict, agree: d.agree, disagree: d.disagree, inconclusive: d.inconclusive,
      undecided: d.undecided, total: d.total, cx: d.counterexamples.length } }));
};
// (a) case 0 memoized as a disagreement, then the executor is gone
{
  const key = (v, n) => (n === 0 ? 'shared' : `a${v}:${n}`);
  const first = C.differential(spec('p1.a', (_i, _c, todo) =>
    Promise.resolve(todo.map(i => (i === 0 ? { v: 'disagree', reason: 'case 0 differs' } : { v: 'agree' }))), key));
  await C.differentialCheck(first, x => x).run({ a: 0, b: 0 });
  const second = C.differential(spec('p1.a', () => Promise.reject(new Error('GPU unreachable')), key));
  const e = await C.differentialCheck(second, x => x).run({ a: 0, b: 1 });
  show('memo disagree + unavailable:', e);
  // what the runner would do: the obligation's verdict decides the outcome
  console.log('  K.all over it ->', K.all('step', e).verdict);
}
// (b) case 0 memoized as agree, the rest unavailable
{
  const key = (v, n) => (n === 0 ? 'shared' : `b${v}:${n}`);
  const first = C.differential(spec('p1.b', (_i, _c, todo) => Promise.resolve(todo.map(() => ({ v: 'agree' }))), key));
  await C.differentialCheck(first, x => x).run({ a: 0, b: 0 });
  const second = C.differential(spec('p1.b', () => Promise.reject(new Error('GPU unreachable')), key));
  show('memo agree + unavailable:   ', await C.differentialCheck(second, x => x).run({ a: 0, b: 1 }));
}
// (c) nothing memoized
{
  const inv = C.differential(spec('p1.c', () => Promise.reject(new Error('GPU unreachable')), (v, n) => `c${v}:${n}`));
  show('nothing memoized:           ', await C.differentialCheck(inv, x => x).run({ a: 0, b: 0 }));
}
// (d) the invariant path is unchanged: rejection propagates
{
  const inv = C.differential(spec('p1.d', () => Promise.reject(new Error('GPU unreachable')), (v, n) => `d${v}:${n}`));
  try { await inv.check(null, { a: 0, b: 0 }); console.log('invariant: no throw'); }
  catch (e) { console.log('invariant: throws', e.message); }
}
// (e) a non-Error rejection
{
  const inv = C.differential(spec('p1.e', () => Promise.reject('plain string'), (v, n) => `e${v}:${n}`));
  show('non-Error rejection:        ', await C.differentialCheck(inv, x => x).run({ a: 0, b: 0 }));
}
