// IRWB-092-B (lane 1D): the Typed consumers of `Outcome` — `Program.applyWithOutcome` (and `apply`/`pipeline` over
// it), `runPasses` (typed/sccp.ts) and `runPipeline` (typed/project.ts) — on their non-accepted outcomes:
//   - a gate rejection (the deliberately wrong `div-to-shift`): no step, the outcome refused with today's error,
//     recorded by `pipeline`, `runPasses` and `runPipeline` with today's message, and nothing published;
//   - a false preservation claim (lvn claiming loops): refused with a `fails` part claiming `preserves:typed.loops`
//     (proved: recomputed and compared), thrown by `apply` and `pipeline` as today's preservation error is;
//   - `ineligible` is unreachable for Typed passes (no pass declares `requires` or `eligible`; pinned by the
//     workbench's checked-lowering tests, whose seam plants raw transformations).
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
const { PassError } = await import('../../dist/framework/passes/index.js');

const program = id => Program.fromProject(projectSource(id, projectFiles(id)));

test('applyWithOutcome: a gate rejection carries the outcome, and apply throws the same error', async () => {
  const p = program('wrong-shift');
  const applied = await p.applyWithOutcome(P.PASSES['div-to-shift']);
  assert.equal('step' in applied, false, 'a refused application returns no step');
  const o = applied.outcome;
  assert.equal(o.status, 'rejected');
  assert.ok(o.error instanceof PassError);
  assert.equal(o.error.code, 'contractRejected'); // today's error, byte for byte
  assert.equal(o.error.cause, undefined);
  assert.match(o.error.message, /disagree/);
  assert.equal(o.evidence.verdict, 'fails');
  assert.ok(
    !o.evidence.parts.some(x => x.verdict === 'fails' && x.claim.startsWith('preserves:')),
    'the failing part is the meaning gate, not a preservation claim',
  );
  assert.equal(p.rev, 0, 'nothing was published');
  // apply is the same application: it throws the outcome's error
  await assert.rejects(
    p.apply(P.PASSES['div-to-shift']),
    e => e instanceof PassError && e.code === o.error.code && e.message === o.error.message,
  );
});

test('pipeline and runPasses record a gate rejection and continue; runPipeline records it too', async () => {
  const p = program('wrong-shift');
  const run = await p.pipeline(['div-to-shift', 'cfg']);
  assert.deepEqual(
    run.steps.map(s => ({ pass: s.pass, changed: s.changed, rejected: 'rejected' in s })),
    [
      { pass: 'div-to-shift', changed: false, rejected: true },
      { pass: 'cfg', changed: true, rejected: false },
    ],
  );
  assert.match(run.steps[0].rejected, /disagree/);
  assert.equal(p.rev, 1, 'the pipeline continued past the rejected pass');

  const p2 = program('wrong-shift');
  const steps = await runPasses(p2, ['div-to-shift', 'cfg']);
  assert.equal(steps.length, 2);
  assert.equal(steps[0].pass, 'div-to-shift');
  assert.match(steps[0].rejected, /disagree/);
  assert.deepEqual(steps[1], { pass: 'cfg' });

  const source = projectSource('wrong-shift', projectFiles('wrong-shift')),
    r0 = ingestProject(source);
  const { AnalysisManager } = await import('../../dist/framework/contracts/index.js');
  const pip = await runPipeline(r0, 'broken', { manager: new AnalysisManager(), inputs: source.meta.inputs });
  assert.equal(pip.steps.length, 1);
  assert.equal(pip.steps[0].pass, 'div-to-shift');
  assert.equal(pip.steps[0].changed, false);
  assert.match(pip.steps[0].rejected, /disagree/);
  assert.equal(pip.artifact.revision, r0.revision, 'nothing was published');
});

test('a false preservation claim is a refused outcome whose failing part claims preserves:<analysis>', async () => {
  const p = program('value-numbering');
  await p.pipeline(['cfg', 'simplify', 'licm']);
  await p.manager.analyse(loopsAnalysis, p.head); // a claim is checked when the fact exists for the input
  const lying = P.typedPass({
    ...P.lvn.typed,
    name: 'irwb-092-lvn-lies',
    preserves: ['cfg', 'dominators', 'loops'],
  });
  const applied = await p.applyWithOutcome(lying);
  assert.equal('step' in applied, false);
  const o = applied.outcome;
  assert.equal(o.status, 'rejected');
  const failing = o.evidence.parts.find(x => x.verdict === 'fails');
  assert.equal(failing.claim, 'preserves:typed.loops');
  assert.equal(failing.strength, 'proved'); // recomputed and compared: decided for this pair (1A-5)
  assert.ok(o.error instanceof PassError);
  assert.equal(o.error.code, 'preserveViolated'); // today's error, byte for byte
  // apply throws it, as it did before the outcome was read as a value
  await assert.rejects(
    p.apply(lying),
    e => e instanceof PassError && e.code === o.error.code && e.message === o.error.message,
  );
  // and a pipeline does not record a preservation lie as a gate rejection: it throws, as it did
  USER_PASSES.set('irwb-092-lvn-lies', lying);
  await assert.rejects(p.pipeline(['irwb-092-lvn-lies']), e => e.code === 'preserveViolated');
});

// The built-in registries are closed. Plant obligations on their existing passes for the duration
// of each test so all four public callers use their real name resolution and manager.
const callers = {
  runPipeline: id => {
    const p = program(id);
    return async names => (await runPipeline(p.origin, names, { manager: p.manager, inputs: p.inputs })).steps;
  },
  'Program.pipeline': id => {
    const p = program(id);
    return async names => (await p.pipeline(names)).steps;
  },
  runPasses: id => {
    const p = program(id);
    return names => runPasses(p, names);
  },
  'workbench pipeline': async id => {
    const { makeWb } = await import('../workbench/helpers.mjs');
    const { wb } = makeWb();
    wb.projects.open(id);
    return async names => (await wb.current.pipeline(names, { enabled: {} })).steps;
  },
};
for (const [name, open] of Object.entries(callers)) {
  test(`${name} skips rejected and undecided ensures, throws ineligible and preservation refusals`, async () => {
    const run = await open('wrong-shift');
    const refused = await run(['div-to-shift', 'cfg']);
    assert.match(refused[0].rejected, /disagree/);
    assert.equal(refused[1].rejected, undefined);

    const fresh = await open('wrong-shift');
    const { ensures, requires } = P.cfg.obligations;
    ensures.push({ id: 'meaning', check: () => ({ ok: false, verdict: 'unknown', reason: 'no decided case' }) });
    try {
      const steps = await fresh(['cfg', 'div-to-shift']);
      assert.match(steps[0].rejected, /no decided case/);
      assert.match(steps[1].rejected, /disagree/);
    } finally {
      ensures.pop();
    }
    requires.push({ id: 'unavailable', check: () => ({ ok: false, reason: 'unavailable' }) });
    try {
      await assert.rejects(fresh(['cfg']), e => e.code === 'illegal' && /unavailable/.test(e.message));
    } finally {
      requires.pop();
    }
    const optimize = await open('value-numbering');
    P.lvn.needs.loops = loopsAnalysis;
    P.lvn.obligations.preserves.push(loopsAnalysis);
    try {
      await assert.rejects(optimize(['cfg', 'simplify', 'licm', 'lvn']), e => e.code === 'preserveViolated');
    } finally {
      delete P.lvn.needs.loops;
      P.lvn.obligations.preserves.pop();
    }
  });
}
