// IRWB-107-B (lane 2D): Typed's four pipeline loops are one chain run (`pipelineTerm`: tolerate
// ['rejected', 'undecided'], refusedBy ['ensures']). Each loop's refusal behaviour is unchanged through the
// chain: a rejected or undecided meaning check is recorded and skipped, the pipeline continues, nothing is
// published for the refused pass; `ineligible` and a false preservation claim end the run with today's
// errors (`illegal`, `preserveViolated`). What each loop can reach is tested here: `runPipeline` resolves
// only frozen `PASSES` (so its unreachable refusals are pinned at the framework level by
// tests/framework/c2-chain.test.mjs items 1 and 10); `runPasses` resolves through `passNamed`; the workbench
// handle cannot prime its kernel's analysis manager, so a preservation lie (which is checked only when the
// fact is cached on the input) is unreachable through it, as it was before. The gate-rejection records are
// pinned by tests/typed/outcome-consumers.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const { projectSource, ingestProject, runPipeline } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const P = await import('../../dist/typed/passes.js');
const { runPasses } = await import('../../dist/typed/sccp.js');
const { USER_PASSES } = await import('../../dist/typed/builder.js');
const { loopsAnalysis } = await import('../../dist/typed/analyses.js');
const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
const { PassError } = await import('../../dist/framework/passes/index.js');
const { makeWb } = await import('../workbench/helpers.mjs');

const source = id => projectSource(id, projectFiles(id));

test('runPipeline: an undecided gate (no decided case) is recorded and skipped, as a rejection is', async () => {
  const src = source('first-steps'),
    r0 = ingestProject(src);
  // every case inconclusive at a one-statement limit: the gate cannot decide (runPipeline takes `limit`)
  const run = await runPipeline(r0, ['fold', 'cfg'], {
    manager: new AnalysisManager(),
    inputs: src.meta.inputs,
    limit: 1,
  });
  assert.deepEqual(
    run.steps.map(s => ({ pass: s.pass, changed: s.changed, rejected: 'rejected' in s })),
    [
      { pass: 'fold', changed: false, rejected: true },
      { pass: 'cfg', changed: false, rejected: false },
    ],
  );
  assert.match(run.steps[0].rejected, /no decided case/);
  assert.equal(run.artifact.revision, r0.revision, 'the refused pass published nothing');
});

test("Program.pipeline: an ineligible pass and a false preservation claim end the run with today's errors", async () => {
  // ineligible: a planted user pass whose `eligible` says no — today `pipeline` throws `outcome.error`
  const p = Program.fromProject(source('first-steps'));
  const refusing = { ...P.PASSES.fold, eligible: () => ({ ok: false, reason: 'not on a Tuesday' }) };
  USER_PASSES.set('irwb-107-refuses', refusing);
  try {
    await assert.rejects(
      p.pipeline(['irwb-107-refuses']),
      e => e instanceof PassError && e.code === 'illegal' && /not on a Tuesday/.test(e.message),
    );
    assert.equal(p.rev, 0, 'nothing was published');
  } finally {
    USER_PASSES.delete('irwb-107-refuses');
  }

  // a false preservation claim (lvn claiming loops, as tests/typed/outcome-consumers.test.mjs plants it)
  const q = Program.fromProject(source('value-numbering'));
  await q.pipeline(['cfg', 'simplify', 'licm']);
  await q.manager.analyse(loopsAnalysis, q.head);
  const lying = P.typedPass({
    ...P.lvn.typed,
    name: 'irwb-107-lvn-lies',
    preserves: ['cfg', 'dominators', 'loops'],
  });
  USER_PASSES.set('irwb-107-lvn-lies', lying);
  const before = q.rev;
  try {
    await assert.rejects(
      q.pipeline(['irwb-107-lvn-lies']),
      e => e instanceof PassError && e.code === 'preserveViolated',
    );
    assert.equal(q.rev, before, 'the passes before the lie stay on the timeline');
  } finally {
    USER_PASSES.delete('irwb-107-lvn-lies');
  }
});

test("runPasses: a gate rejection is recorded and the pipeline continues (it is Program.pipeline's run)", async () => {
  const p = Program.fromProject(source('wrong-shift'));
  const steps = await runPasses(p, ['div-to-shift', 'cfg']);
  assert.equal(steps.length, 2);
  assert.equal(steps[0].pass, 'div-to-shift');
  assert.match(steps[0].rejected, /disagree/);
  assert.deepEqual(steps[1], { pass: 'cfg' });
  assert.equal(p.rev, 1, 'the pipeline continued past the rejected pass');
});

test('the workbench pipeline: the unchecked path runs the gate-free chain; disabled steps are skipped in place', async () => {
  const { wb } = makeWb();
  wb.projects.open('blend');
  // checkEach: false — no gate: every changed step carries its edits and none a check
  const run = await wb.current.pipeline('O2', { checkEach: false });
  assert.equal(run.kind, 'pipelineRun');
  const changed = run.steps.filter(s => s.changed);
  assert.ok(changed.length >= 5, JSON.stringify(run.steps.map(s => s.pass)));
  assert.ok(
    changed.every(s => !('check' in s)),
    'no gate ran',
  );
  assert.ok(
    changed.every(s => s.kinds && s.ms !== undefined),
    "today's unchecked step shape",
  );

  // steps switched off: the skipped record sits in place, the others run (a fresh program: cfg must change)
  const fresh = makeWb().wb;
  fresh.projects.open('blend');
  const run2 = await fresh.current.pipeline(['cfg', 'fold', 'simplify'], {
    enabled: { fold: false },
    checkEach: false,
  });
  assert.deepEqual(
    run2.steps.map(s => ({ pass: s.pass, skipped: 'skipped' in s, changed: 'changed' in s && s.changed })),
    [
      { pass: 'cfg', skipped: false, changed: true },
      { pass: 'fold', skipped: true, changed: false },
      { pass: 'simplify', skipped: false, changed: true },
    ],
  );
});
