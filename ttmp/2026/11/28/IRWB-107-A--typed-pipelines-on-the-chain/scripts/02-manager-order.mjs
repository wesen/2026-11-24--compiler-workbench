// From the worktree root after npm run build. Compare the two real entry points with identical primed caches.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { installVendor } from '../../../../../../tools/node-vendor.mjs';
import { projectFiles } from '../../../../../../tools/corpus.mjs';

await installVendor();
const { createWorkbench } = await import('../../../../../../dist/typed/program.js');
const { loopsAnalysis } = await import('../../../../../../dist/typed/analyses.js');
const { PIPELINES } = await import('../../../../../../dist/typed/passes.js');

async function trace(pipeline) {
  const p = createWorkbench().open('first-steps', projectFiles('first-steps'));
  await p.manager.analyse(loopsAnalysis, p.head);
  const calls = [];
  for (const method of ['analyseSteps', 'hasAnalysis', 'preserveSteps', 'verifyTransformationSteps']) {
    const original = p.manager[method].bind(p.manager);
    p.manager[method] = (...args) => {
      const [first, second, third] = args;
      const event = method === 'verifyTransformationSteps'
        ? [method, third.id, first.origin.revision, first.input.revision, second.output.revision]
        : [method, first.id, second.revision];
      if (method === 'preserveSteps') event.push(third.revision);
      calls.push(event);
      const value = original(...args);
      if (method === 'hasAnalysis') event.push(value);
      return value;
    };
  }
  if (pipeline) await p.pipeline('O2');
  else for (const name of PIPELINES.O2) await p.apply(name);
  return { calls, revisions: p.revisions.map(r => r.artifact.revision) };
}

const single = await trace(false);
const pipeline = await trace(true);
assert.deepEqual(pipeline, single);
const counts = Object.fromEntries([...new Set(single.calls.map(c => c[0]))].map(method =>
  [method, single.calls.filter(c => c[0] === method).length]));
assert.ok(counts.preserveSteps > 0, 'the trace exercised preservation on a cached fact');
const digest = createHash('sha256').update(JSON.stringify(single)).digest('hex');
console.log('Identical ordered calls and revision hashes for first-steps O2 with loops cached on r0.');
console.log({ counts, revisions: single.revisions.length, digest });
