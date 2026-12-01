// IRWB-092-B (lane 1D): the workbench consumers of `Outcome` on their non-accepted outcomes:
//   - `checkedImage` (workbench/checked.ts) with a planted lowering — the seam answers the application's outcome:
//     an `ineligible` lowering is thrown (a refusal that is not the image check's verdict), and an owed one
//     (a pending application: outcome `undecided` with its result) answers as today's pending lowering did —
//     accepted with no evidence. The rejected and accepted answers are pinned by checked-lowering.test.mjs.
//   - the workbench pipeline loop (programs.ts), on a pass its meaning gate refuses: recorded with today's
//     message, nothing published, the pipeline continues.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWb } from './helpers.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const B = await import('../../dist/typed/backend/index.js');
const { run, step } = await import('../../dist/framework/strategy/index.js');
const { PassError } = await import('../../dist/framework/passes/index.js');
const { checkedImage } = await import('../../dist/workbench/checked.js');

/**
 * One step of `t` without the chain's certificate: what the deleted `applyOutcome` gave (IRWB-121, 5P-2).
 */
const outcomeOf = async (t, input, { ensures, outputId, params, ...ctx } = {}) => {
  const { certificate, ...outcome } = await run(step(t, { also: ensures, outputId, params }), input, {
    ...ctx,
    params,
  });
  return outcome;
};

const program = async () => {
  const p = Program.fromProject(projectSource('pressure', projectFiles('pressure')));
  await p.pipeline('O2');
  return p;
};

test('checkedImage: an ineligible planted lowering is thrown, not reported', async () => {
  const p = await program();
  const refused = {
    ...B.imageLowering({ inputs: p.inputs }, 'needs'),
    eligible: () => ({ ok: false, reason: 'not on a Tuesday' }),
  };
  await assert.rejects(
    checkedImage(
      p.head,
      {},
      { check: { inputs: p.inputs }, lower: (b, o, opts) => outcomeOf(refused, b, opts) },
    ),
    e => e instanceof PassError && e.code === 'illegal' && /not on a Tuesday/.test(e.message),
  );
});

test('checkedImage: an owed outcome (a pending application) answers as today’s pending lowering did', async () => {
  const p = await program();
  const owed = (b, o, opts) =>
    outcomeOf(B.imageLowering(), b, { ...opts, pending: { reason: 'planted: owed' } });
  const { lowered, verdict } = await checkedImage(p.head, {}, { check: { inputs: p.inputs }, lower: owed });
  assert.equal(verdict.status, 'accepted');
  assert.equal(verdict.strength, 'declared');
  assert.equal(verdict.total, 0);
  assert.deepEqual(verdict.counterexamples, []);
  assert.ok(lowered.image.revision, 'the owed image is returned, as a pending lowering returned it');
});

test('the workbench pipeline records a pass its gate refuses, and nothing is published', async () => {
  const { wb } = makeWb();
  wb.projects.open('wrong-shift');
  const run = await wb.current.pipeline('broken', { enabled: {} });
  assert.equal(run.kind, 'pipelineRun');
  assert.deepEqual(
    run.steps.map(s => ({ pass: s.pass, changed: s.changed, rejected: 'rejected' in s })),
    [{ pass: 'div-to-shift', changed: false, rejected: true }],
  );
  assert.match(run.steps[0].rejected, /disagree/);
  assert.equal(wb.current.rev, 'r0');
});

test('workbench pipeline preserves disabled positions and the object form of checkEach', async () => {
  const { wb } = makeWb();
  wb.projects.open('wrong-shift');
  const run = await wb.current.pipeline(
    { passes: ['cfg', 'div-to-shift', 'cfg'], checkEach: false },
    { enabled: { cfg: false } },
  );
  assert.equal(run.pipeline, 'adhoc');
  assert.deepEqual(run.steps[0], { pass: 'cfg', skipped: true });
  assert.deepEqual(run.steps[2], { pass: 'cfg', skipped: true });
  assert.equal(run.steps[1].changed, true);
  assert.equal(run.steps[1].check, undefined);
  assert.equal(wb.current.rev, 'r1');
});
