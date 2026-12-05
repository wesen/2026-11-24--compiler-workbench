// IRWB-127 (lane 7C-1, T7 guide §7.4): the Tix lowering takes a schedule plan.
//   - a plan that names today's decisions prints today's source byte for byte, on every corpus program (r0 and after
//     `inline` + `split-sum`): `{ fusion: 'rule', loops: 'rule' }` for the fused lowering, the same plus
//     `warps: 'rule'` for the split one, and `{ fusion: 'unfused', loops: 'none' }` for stage 2. `{ fusion: 'rule',
//     loops: 'rule', warps: 'rule' }` is today's fused source on every corpus program *as written* (the brief's
//     test); after `split-sum` the explicit warp rule adds lanes today's plain strategy never asks for, which is
//     what the field is for;
//   - `{ fusion: 'unfused', loops: 'rule' }` is the combination today's `fuse: false` cannot say: every statement in
//     its own kernel, with the tileable contractions tiled;
//   - an ineligible `FusionChoice` is an `ineligible` outcome with `fusionEligible`'s reason, not a throw;
//   - the plan is in the schedule memo's key (decision T7-10), a plan's absent `split` follows the caller's, and the
//     split strategy (`split-lowering.ts`) passes its plan the same way.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { run, runSync } from '../../dist/framework/index.js';
import { compileTix, cudaSource, optimizeTix } from '../../dist/tensor/index.js';
import { cudaLowering, cudaLoweringStep } from '../../dist/tensor/cuda-contract.js';
import { fusionEligible } from '../../dist/tensor/fusion.js';
import { lowerSplitCuda } from '../../dist/tensor/split-lowering.js';
import { scheduleFunction, scheduleSplitFunction, scheduleWithPlan } from '../../dist/tensor/strategy.js';

const dir = new URL('../../corpus/tensor/', import.meta.url);
const names = readdirSync(dir).sort();
/** Every corpus program as written and after `inline` + `split-sum`, with each of its functions. */
function* programs() {
  for (const name of names) {
    const r0 = compileTix(readFileSync(new URL(name + '/main.tix', dir), 'utf8'));
    for (const [label, program] of [
      ['r0', r0],
      ['optimized', optimizeTix(r0, ['inline', 'split-sum']).program],
    ])
      for (const f of program.current.value.functions) yield { name, label, program, f };
  }
}
const RULES = { fusion: 'rule', loops: 'rule', warps: 'rule' };
/** Byte identity, reported by digest (a whole CUDA unit in an assertion message is unreadable). */
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 16);
const sameBytes = (got, want, what) => assert.ok(got === want, `${what}: ${digest(got)} is not ${digest(want)}`);
const otherBytes = (got, want, what) => assert.ok(got !== want, `${what}: both ${digest(got)}`);

test('a plan that names today’s decisions prints today’s source byte for byte, on every corpus program', () => {
  let lowerings = 0,
    kernels = 0;
  for (const { name, label, program, f } of programs()) {
    const what = `${name} ${label} ${f.name}`;
    // the fused lowering: today's `schedulePlan` is the fusion and the loops, with no warp decision
    sameBytes(
      cudaSource(program, f.name, { schedule: { fusion: 'rule', loops: 'rule' } }),
      cudaSource(program, f.name),
      what,
    );
    // stage 2: `fuse: false` is no fusion and no tiling, which the plan spells out
    sameBytes(
      cudaSource(program, f.name, { fuse: false, schedule: { fusion: 'unfused', loops: 'none' } }),
      cudaSource(program, f.name, { fuse: false }),
      what + ' stage 2',
    );
    // the split lowering: today's `splitSchedulePlan` adds the warp decision, so the plan does too
    sameBytes(
      cudaSource(program, f.name, { split: true, schedule: RULES }),
      cudaSource(program, f.name, { split: true }),
      what + ' split',
    );
    lowerings += 3;
    kernels += scheduleWithPlan(f, RULES).schedule.value.kernels.length;
  }
  assert.deepEqual([...names], ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax']);
  // the test is not vacuous: 12 corpus functions, three lowerings each, and the plans had kernels to schedule
  assert.equal(lowerings, 36);
  assert.ok(kernels >= 12, `${kernels} kernels over 12 schedules`);
});

test('the brief’s plan — all three rules — is today’s fused source on every corpus program as written', () => {
  for (const name of names) {
    const r0 = compileTix(readFileSync(new URL(name + '/main.tix', dir), 'utf8'));
    for (const f of r0.current.value.functions)
      sameBytes(cudaSource(r0, f.name, { schedule: RULES }), cudaSource(r0, f.name), `${name} ${f.name}`);
  }
  // after `split-sum` a reduction is a split one, and `warps: 'rule'` gives its kernel lanes: today's plain
  // strategy never asks for them (`schedulePlan` has no warp node), so the same plan is a different unit there.
  // That is what the field is for, and why a plan that reproduces a plain lowering leaves it out.
  const matmul = optimizeTix(compileTix(readFileSync(new URL('matmul/main.tix', dir), 'utf8')), [
    'inline',
    'split-sum',
  ]).program;
  const f = matmul.current.value.functions[0];
  otherBytes(cudaSource(matmul, f.name, { schedule: RULES }), cudaSource(matmul, f.name), 'matmul after split-sum');
});

test('{ fusion: "unfused", loops: "rule" } tiles the contractions and keeps every statement in its own kernel', () => {
  const tiled = new Set();
  for (const name of names) {
    const r0 = compileTix(readFileSync(new URL(name + '/main.tix', dir), 'utf8'));
    for (const f of r0.current.value.functions) {
      const what = `${name} ${f.name}`;
      const plan = { fusion: 'unfused', loops: 'rule' };
      // every statement in its own kernel, each computing exactly one statement
      const { kernels } = scheduleWithPlan(f, plan).schedule.value;
      assert.deepEqual(kernels.map(k => k.group.statements), f.statements.map(s => [s.name]), what);
      // where the function has a contraction it is tiled and the unit is not stage 2; where it has none (softmax,
      // layernorm: row reductions, not contractions) unfused-and-tiled is stage 2 exactly
      const contractions = kernels.filter(k => k.kind === 'contraction');
      for (const k of contractions) {
        assert.ok(k.variants.length > 1, `${what} ${k.name}`);
        tiled.add(name);
      }
      const source = cudaSource(r0, f.name, { schedule: plan });
      if (contractions.length) otherBytes(source, cudaSource(r0, f.name, { fuse: false }), what);
      else sameBytes(source, cudaSource(r0, f.name, { fuse: false }), what + ' (no contraction)');
    }
  }
  // the corpus has tileable contractions (matmul, attention, mlp, conv2d); softmax and layernorm have none
  assert.deepEqual([...tiled].sort(), ['attention', 'conv2d', 'matmul', 'mlp']);
  // after `split-sum` the contraction is a split one, which only the split-aware decisions tile: the plan says so
  const attention = optimizeTix(compileTix(readFileSync(new URL('attention/main.tix', dir), 'utf8')), [
    'inline',
    'split-sum',
  ]).program;
  const f = attention.current.value.functions[0];
  const untiled = scheduleWithPlan(f, { fusion: 'unfused', loops: 'rule' }).schedule.value.kernels;
  assert.ok(untiled.every(k => k.kind !== 'contraction'));
  const splitTiled = scheduleWithPlan(f, { fusion: 'unfused', loops: 'rule', split: true }).schedule.value.kernels;
  assert.deepEqual(
    splitTiled.filter(k => k.kind === 'contraction').map(k => k.group.statements),
    [['score']],
  );
});

test('an ineligible FusionChoice is an ineligible outcome with fusionEligible’s reason, not a throw', async () => {
  const program = compileTix(
    'fn f(x:f32[N,N]):f32[N,N] { s[i] = sum(j) x[i,j]; y[i,j] = x[i,j] - s[i]; z[i,j] = y[j,i] + s[j]; return z; }',
  );
  const f = program.current.value.functions[0];
  // z reads y and s at another row, so the three cannot share one kernel: `fusionEligible` says why
  const illegal = { groups: [{ statements: ['s', 'y', 'z'], depth: 1, reasons: [] }], refusals: [] };
  const refused = fusionEligible(f, illegal);
  assert.equal(refused.ok, false);
  const params = { fn: f.name, fuse: true, schedule: { fusion: illegal, loops: 'rule' } };
  const outcome = runSync(cudaLoweringStep(cudaLowering), program.current, { params });
  assert.equal(outcome.status, 'ineligible');
  assert.ok(!('result' in outcome));
  assert.match(outcome.reason, /^Pass tensor\.lower-cuda: /);
  assert.ok(outcome.reason.includes(refused.reason), outcome.reason);
  // the asynchronous driver answers the same, and the rule's own plan on the same program lowers
  const asynchronously = await run(cudaLoweringStep(cudaLowering), program.current, { params });
  assert.equal(asynchronously.status, 'ineligible');
  assert.equal(asynchronously.reason, outcome.reason);
  assert.ok(cudaSource(program, f.name, { schedule: { fusion: 'rule' } }).length > 0);
});

test('the memo is keyed by the plan: equal plans share a schedule, different plans do not', () => {
  const program = compileTix(readFileSync(new URL('matmul/main.tix', dir), 'utf8'));
  const f = program.current.value.functions[0];
  const a = scheduleWithPlan(f, { fusion: 'rule', loops: 'rule' });
  assert.equal(scheduleWithPlan(f, { fusion: 'rule', loops: 'rule' }), a);
  // the same plan written in another key order is the same entry
  assert.equal(scheduleWithPlan(f, { loops: 'rule', fusion: 'rule' }), a);
  assert.notEqual(scheduleWithPlan(f, { fusion: 'rule', loops: 'none' }), a);
  // the rules are the rule's own schedule, and no plan interpreter ran to build it
  assert.equal(a.schedule.revision, scheduleFunction(f, true).schedule.revision);
  assert.equal(a.execution, undefined);
  assert.deepEqual(
    a.results.map(r => r.changed),
    [false, true],
  );
  for (const result of a.results.filter(r => r.changed)) assert.ok(result.correspondence);
  // an unfused plan is the fusion pass alone; without tiling it is the initial schedule itself
  const stage2 = scheduleWithPlan(f, { fusion: 'unfused', loops: 'none' });
  assert.equal(stage2.schedule.revision, stage2.initial.revision);
  assert.equal(stage2.results.length, 1);
});

test('the split strategy is a plan too: its decisions are the plan’s `split`, or the caller’s when absent', () => {
  for (const { name, label, f } of programs()) {
    const what = `${name} ${label} ${f.name}`;
    // the split strategy's three decisions, as a plan
    assert.equal(
      scheduleWithPlan(f, RULES, { split: true }).schedule.revision,
      scheduleSplitFunction(f, true).schedule.revision,
      what,
    );
    // the plain strategy's two, as a plan: the warp field left out, as `schedulePlan` leaves it out
    assert.equal(
      scheduleWithPlan(f, { fusion: 'rule', loops: 'rule' }).schedule.revision,
      scheduleFunction(f, true).schedule.revision,
      what,
    );
    assert.equal(
      scheduleWithPlan(f, { fusion: 'rule', loops: 'rule', warps: 'none' }).schedule.revision,
      scheduleFunction(f, true).schedule.revision,
      what,
    );
    // the plan's own flag wins over the caller's
    assert.equal(
      scheduleWithPlan(f, { ...RULES, split: true }).schedule.revision,
      scheduleSplitFunction(f, true).schedule.revision,
      what,
    );
  }
});

test('split-lowering.ts passes the plan the same way the plain lowering does', () => {
  const program = compileTix(readFileSync(new URL('attention/main.tix', dir), 'utf8'));
  const f = program.current.value.functions[0];
  const planned = lowerSplitCuda(program, f.name, { schedule: RULES });
  assert.equal(planned.value.source, cudaSource(program, f.name, { split: true }));
  assert.equal(planned.value.kernels.filter(k => k.mapping === 'tiled').length, 2); // score and out
  // the same plan without tiling is another unit, and it is the plan that made the difference
  const untiled = lowerSplitCuda(program, f.name, { schedule: { fusion: 'rule', loops: 'none' } });
  assert.notEqual(untiled.value.source, planned.value.source);
  assert.equal(
    untiled.value.source,
    cudaSource(program, f.name, { split: true, schedule: { fusion: 'rule', loops: 'none' } }),
  );
});
