// IRWB-072-B: the algebra table and its evidence, the two decision procedures, and the eqsat pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const { PIPELINES, PASSES } = await import('../../dist/typed/passes.js');
const { storeOf } = await import('../../dist/typed/ir.js');
const { listing } = await import('../../dist/typed/listing.js');
const { measure } = await import('../../dist/typed/strategies.js');
const { ALGEBRA_RULES } = await import('../../dist/typed/rules/algebra.js');
const { ALGEBRA_EVIDENCE } = await import('../../dist/typed/rules/evidence-algebra.js');
const { ALL_EVIDENCE } = await import('../../dist/typed/rules/listing.js');
const { verifyAlgebraRule, polynomialMethod, shiftAmountMethod } = await import('../../dist/typed/rules/decide.js');
const { ruleFingerprint, verifyRule, fromRuleRecord } = await import('../../dist/typed/rules/verify.js');
const { rule, op, v, c, kv } = await import('../../dist/typed/rules/form.js');
const { EQSAT_TABLES, rv32Cost, eqsatObserver, newStats } = await import('../../dist/typed/eqsat.js');

const program = (source, inputs = {}) =>
  Program.fromProject(projectSource('eqsat-test', { 'main.typed': source, 'project.json': JSON.stringify({ inputs }) }));
const text = p => listing(storeOf(p.head.value));
const XY = { x: 'i32', y: 'i32' };

test('algebra: every rule has recorded evidence for its current form, sound, and none is only sampled', () => {
  const counts = {};
  for (const r of ALGEBRA_RULES.rules) {
    const e = ALGEBRA_EVIDENCE[r.name];
    assert.ok(e, `${r.name} has evidence`);
    assert.equal(e.fingerprint, ruleFingerprint(r), `${r.name} changed since it was verified; re-run 02-algebra-evidence.mjs write`);
    assert.equal(e.verdict, 'sound', r.name);
    assert.notEqual(e.strength, 'sampled', r.name);
    counts[e.strength] = (counts[e.strength] ?? 0) + 1;
    assert.ok(!ALL_EVIDENCE[r.name], `${r.name} does not shadow a rule of another table`);
  }
  assert.deepEqual(counts, { proof: 32, 'reduced-width+argument': 8 });
  assert.match(ALGEBRA_EVIDENCE['gt-swap'].argument, /converse/);
});

test('algebra: the verifier, re-run with fewer samples, reproduces every recorded strength', () => {
  for (const r of ALGEBRA_RULES.rules) {
    // IRWB-089-A: evidence, against the record read through the mapping; the verifier is a firstDecided, so the
    // decision procedures run only when the verifier itself did not prove the rule
    const e = verifyAlgebraRule(r, { random: 2000, maxW8: 65536 }),
      read = fromRuleRecord(ALGEBRA_EVIDENCE[r.name]);
    const core = x => ({ verdict: x.verdict, strength: x.strength, method: x.method, premises: x.premises });
    assert.deepEqual(core(e), core(read), r.name);
    const passed = x => x.methods.filter(m => m.verdict === 'holds').map(m => m.method);
    const procedures = ['symbolic-polynomial', 'shift-amount-congruence'];
    const verifierProved = !procedures.includes(read.method);
    assert.deepEqual(passed(e), passed(read).filter(m => !(verifierProved && procedures.includes(m))), r.name);
  }
});

test('decision procedures: the polynomial normal form proves ring laws and nothing else', () => {
  const pass = r => polynomialMethod(r).verdict;
  const XYZ = { ...XY, z: 'i32' };
  assert.equal(pass(rule('t1', XYZ, op('mul', op('add', v('x'), v('y')), v('z')), op('add', op('mul', v('z'), v('y')), op('mul', v('x'), v('z'))), { where: [{ pure: 'x' }, { pure: 'y' }, { pure: 'z' }] })), 'holds');
  // (x + a) + b = x + (a + b) with the constant computed by the evaluator
  assert.equal(pass(rule('t2', { x: 'i32', a: 'i32', b: 'i32' }, op('add', op('add', v('x'), kv('a')), kv('b')), op('add', v('x'), c({ eval: 'add', args: ['a', 'b'] })))), 'holds');
  assert.equal(pass(rule('t3', { x: 'i32' }, op('shl', op('shl', v('x'), c(1)), c(1)), op('mul', v('x'), c(4)))), 'holds');
  // wrong, or outside the ring: never a pass
  assert.equal(pass(rule('t4', XY, op('mul', v('x'), v('y')), op('add', v('x'), v('y')))), 'unknown');
  assert.equal(pass(rule('t5', XY, op('sub', v('x'), v('y')), op('sub', v('y'), v('x')), { where: [{ pure: 'x' }] })), 'unknown');
  assert.equal(pass(rule('t6', XY, op('and', v('x'), v('y')), op('and', v('y'), v('x')), { where: [{ pure: 'x' }] })), 'unknown');
  assert.equal(pass(rule('t7', XY, op('shl', v('x'), v('y')), op('mul', v('x'), v('y')))), 'unknown');
  // a wrong rule is still rejected by the verifier's sample, whatever the procedures say
  assert.equal(verifyAlgebraRule(rule('t8', XY, op('mul', v('x'), v('y')), op('add', v('x'), v('y'))), { random: 2000 }).verdict, 'fails');
});

test('decision procedures: shift amounts congruent modulo 32, for one shift and one shifted value', () => {
  const amount = (o, a, b, o2 = o) => shiftAmountMethod(rule('s', XY, op(o, v('x'), op('sub', c(a), v('y'))), op(o2, v('x'), op('sub', c(b), v('y'))))).verdict;
  assert.equal(amount('shru', 32, 0), 'holds');
  assert.equal(amount('shl', 64, 0), 'holds');
  assert.equal(amount('shl', 31, 0), 'unknown');
  assert.equal(amount('shl', 16, 0), 'unknown');
  assert.equal(amount('shl', 32, 0, 'shr'), 'unknown');
  // a different shifted value is not this procedure's rule
  assert.equal(shiftAmountMethod(rule('s2', XY, op('shl', v('x'), v('y')), op('shl', v('y'), v('x')), { where: [{ pure: 'x' }] })).verdict, 'unknown');
  // and the rule it proves has only a sample from the verifier itself
  const r = ALGEBRA_RULES.rules.find(x => x.name === 'shl-amount-32');
  assert.equal(verifyRule(r, { random: 2000 }).strength, 'sampled');
  assert.equal(verifyAlgebraRule(r, { random: 2000 }).strength, 'proved');
});

test('cost model: the contexts of backend/select.ts', () => {
  const node = (o, attr = '', args = [], constant) => ({ id: 0, op: o, attr, args, constant });
  const own = (n, ctx, ...consts) => rv32Cost(n, ctx, i => consts[i]).own;
  const k = n => node('const', `:${n}`, [], n);
  assert.deepEqual([own(k(0), 'v'), own(k(5), 'v'), own(k(4096), 'v'), own(k(100000), 'v'), own(k(100000), 'i')], [0, 1, 1, 2, 0]);
  assert.equal(own(node('get', '3'), 'i'), Infinity);
  const bin = o => node(o, '', [1, 2]);
  assert.deepEqual(rv32Cost(bin('add'), 'v', i => [undefined, 7][i]), { own: 1, kids: ['v', 'i'] });
  assert.deepEqual(rv32Cost(bin('add'), 'v', i => [7, undefined][i]), { own: 1, kids: ['i', 'v'] });
  assert.deepEqual(rv32Cost(bin('add'), 'v', i => [undefined, 5000][i]), { own: 1, kids: ['v', 'v'] });
  assert.deepEqual(rv32Cost(bin('sub'), 'v', i => [7, undefined][i]), { own: 1, kids: ['v', 'v'] });
  // x - 2048 is addi x, -2048; x - 2049 has no immediate form
  assert.deepEqual(rv32Cost(bin('sub'), 'v', i => [undefined, 2048][i]), { own: 1, kids: ['v', 'i'] });
  assert.deepEqual(rv32Cost(bin('sub'), 'v', i => [undefined, -2049][i]), { own: 1, kids: ['v', 'v'] });
  assert.deepEqual(rv32Cost(bin('mul'), 'v', i => [undefined, 36][i]), { own: 1, kids: ['v', 'v'] });
  assert.deepEqual(rv32Cost(bin('mul'), 'v', i => [undefined, 32][i]), { own: 1, kids: ['v', 'i'] });
  // comparisons: two instructions for ge, le, eq, ne in a register; free when fused into a branch
  assert.deepEqual([own(bin('lt'), 'v'), own(bin('ge'), 'v'), own(bin('eq'), 'v'), own(bin('eq'), 'v', undefined, 0)], [1, 2, 2, 1]);
  assert.deepEqual(rv32Cost(bin('ge'), 'c', () => undefined), { own: 0, kids: ['v', 'v'] });
  assert.deepEqual(rv32Cost(node('eqz', '', [1]), 'c', () => undefined), { own: 0, kids: ['c'] });
  // an address: a 12-bit constant joins the load's or store's offset
  assert.deepEqual(rv32Cost(bin('add'), 'a4', i => [undefined, 8][i]), { own: 0, kids: ['v', 'i'] });
  // 2044 + 4 does not fit the offset: the add is an addi of its own
  assert.deepEqual(rv32Cost(bin('add'), 'a4', i => [undefined, 2044][i]), { own: 1, kids: ['v', 'i'] });
});

test('eqsat: distribution, folding and reassociation together; each edit cites its rules', async () => {
  const p = program('function f(v: i32): i32 { return ((v + 1) << 1) + 1; }\nfunction g(d: i32): i32 { return 18 - (d - 2) * 36; }');
  const before = measure(p, p.artifact(), {}).instructions;
  const r = await p.apply('eqsat');
  assert.equal(r.changed, true);
  assert.match(r.check, /^(\d+)\/\1$/, 'the meaning check agreed on every case');
  assert.match(text(p), /return \(\(v << 1\) \+ 3\)/);
  // d * -36 + 90, the constant on either side (an immediate both ways): li, mul, addi
  assert.match(text(p), /return \((\(d \* -36\) \+ 90|90 \+ \(d \* -36\))\)/);
  assert.ok(measure(p, p.artifact(), {}).instructions < before);
  const rev = p.revisions.at(-1);
  assert.equal(rev.edits.length, 2);
  for (const e of rev.edits) {
    assert.equal(e.kind, 'replace');
    const rules = e.steps.map(i => rev.derivation.steps[i].by).filter(b => b.rule);
    assert.ok(rules.length >= 3, 'several rules');
    for (const b of rules) assert.ok(EQSAT_TABLES.find(t => t.name === b.table).rules.some(x => x.name === b.rule), b.rule);
  }
  const cited = e => e.steps.map(i => rev.derivation.steps[i].by.rule).filter(Boolean);
  assert.ok(['shl-add-dist', 'fold-shl', 'fold-add'].every(n => cited(rev.edits[0]).includes(n)), cited(rev.edits[0]).join());
  assert.ok(['mul-add-dist', 'sub-as-add', 'fold-mul'].every(n => cited(rev.edits[1]).includes(n)), cited(rev.edits[1]).join());
  // a second application finds nothing: the result is the cheapest term of its class
  assert.equal((await p.apply('eqsat')).changed, false);
});

test('eqsat: an edit\'s cited rules are a proof: replayed alone in a fresh graph they prove the rewrite', async () => {
  const p = program('function f(v: i32): i32 { return ((v + 1) << 1) + 1; }\nfunction g(d: i32): i32 { return 18 - (d - 2) * 36; }\nfunction h(a: i32, b: i32, c: i32): i32 { return ((a & b) ^ (a & c)) ^ (b & c); }');
  eqsatObserver.stats = newStats();
  assert.equal((await p.apply('eqsat', { params: { replay: true } })).changed, true);
  const s = eqsatObserver.stats;
  eqsatObserver.stats = null;
  assert.deepEqual([s.rewritten, s.replayed, s.replayFailed], [3, 3, []]);
});

test('eqsat: effects are kept: calls are not dropped, duplicated or reordered, and a load is not a pure value', async () => {
  const source = `function bump(a: buffer, i: i32): i32 { return a.charCodeAt(i); }
function calls(a: buffer, x: i32): i32 { return (bump(a, 0) + bump(a, 1) * 0) + (bump(a, 2) - bump(a, 2)) + (x - x) + (0 + bump(a, 3)); }
function loads(a: buffer, i: i32): i32 { return (a.charCodeAt(i) - a.charCodeAt(i)) + ((i + 1) + 2); }`;
  const p = program(source, { calls: { a: { buffer: [4, 8], cell: [0, 9] } }, loads: { a: { buffer: [4, 8], cell: [0, 9] }, i: [0, 3] } });
  const callsOf = () => [...text(p).matchAll(/bump\(a, (\d)\)/g)].map(m => +m[1]);
  const order = callsOf();
  assert.deepEqual(order, [0, 1, 2, 2, 3]);
  const r = await p.apply('eqsat');
  assert.equal(r.changed, true);
  assert.match(r.check, /^(\d+)\/\1$/);
  assert.deepEqual(callsOf(), order, 'the same calls, each once, in the same order');
  assert.match(text(p), /\(i \+ 3\)/);
  assert.doesNotMatch(text(p), /x - x/);
  // the two loads stay: a - a needs pure(a), and a load may trap
  assert.equal([...text(p).matchAll(/load16/g)].length, 3);
});

test('eqsat: the budget is a parameter; with one iteration the three-step rewrite is not found', async () => {
  const p = program('function f(v: i32): i32 { return ((v + 1) << 1) + 1; }');
  eqsatObserver.stats = newStats();
  assert.equal((await p.apply('eqsat', { params: { maxIterations: 1 } })).changed, false);
  assert.deepEqual([eqsatObserver.stats.regions, eqsatObserver.stats.hitIterations], [1, 1]);
  eqsatObserver.stats = newStats();
  assert.equal((await p.apply('eqsat')).changed, true);
  assert.deepEqual([eqsatObserver.stats.saturated, eqsatObserver.stats.rewritten], [1, 1]);
  assert.deepEqual(eqsatObserver.stats.predicted.map(x => [x.before, x.after]), [[3, 2]]);
  eqsatObserver.stats = null;
});

test('eqsat: a planted unsound rule is caught twice: by the e-graph (an inconsistency) and by the gate', async () => {
  const p = program('function f(x: i32, y: i32): i32 { return (x + y) * 3; }', { f: { x: [-9, 9], y: [1, 9] } });
  // x + y → x passes no verifier (it is unsound); given to the pass directly it makes a cheaper, wrong term
  const bad = rule('planted', XY, op('add', v('x'), v('y')), v('x'), { where: [{ pure: 'y' }] });
  assert.equal(verifyAlgebraRule(bad, { random: 2000 }).verdict, 'fails');
  const before = text(p);
  // alone, it only shortens the tree: the meaning check rejects the application and nothing is published
  await assert.rejects(p.apply('eqsat', { params: { rules: [bad] } }), e => {
    assert.equal(e.code, 'contractRejected');
    return true;
  });
  assert.equal(text(p), before);
  assert.equal(p.revisions.length, 1);
  // with the tables, saturation derives a contradiction from it before anything is extracted
  const all = [...EQSAT_TABLES.flatMap(t => t.rules), bad];
  await assert.rejects(p.apply('eqsat', { params: { rules: all } }), /two different constants proved equal/);
  assert.equal(text(p), before);
  // the tables alone leave this function as it is
  assert.equal((await p.apply('eqsat')).changed, false);
});

test('pipelines: O2+egraph and speed+egraph are O2 and speed with eqsat added; O2 and speed are as they were', () => {
  const without = n => PIPELINES[n].filter(x => x !== 'eqsat');
  assert.deepEqual(without('O2+egraph'), PIPELINES.O2);
  assert.deepEqual(without('speed+egraph'), PIPELINES.speed);
  assert.ok(!PIPELINES.O2.includes('eqsat') && !PIPELINES.speed.includes('eqsat') && !PIPELINES['O2+'].includes('eqsat'));
  assert.equal(PIPELINES['O2+egraph'].filter(x => x === 'eqsat').length, 3);
  assert.equal(PASSES.eqsat.typed.name, 'eqsat');
});

test('corpus: f32-dsp under O2+egraph runs fewer instructions than under O2, with no rejected pass', async () => {
  const run = async pipe => {
    const p = Program.fromProject(projectSource('f32-dsp', projectFiles('f32-dsp')));
    const r = await p.pipeline(pipe);
    assert.deepEqual(r.steps.filter(s => s.rejected), []);
    return measure(p, p.artifact(), { count: 10, seed: 7 }).instructions;
  };
  const [o2, eg] = [await run('O2'), await run('O2+egraph')];
  assert.equal(o2, 49030, 'the baseline');
  assert.ok(eg < o2, `${eg} < ${o2}`);
});
