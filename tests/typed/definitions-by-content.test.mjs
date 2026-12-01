// IRWB-112-A (lane 3C-2): the definition memo maps are deleted, so each factory call builds a fresh definition
// object. The contract registry (3C-1, IRWB-109) accepts a second definition whose descriptor equals the first's
// and returns the first. These are the lane's two todo tests: the paths that before the deletion relied on the
// maps — the optimization contract on one manager, and the checked lowering with equal parameters — succeed when
// called twice, where a registry that refused a second object would throw `cannot be redefined` at the second.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installVendor } from '../../tools/node-vendor.mjs';
import { projectFiles } from '../../tools/corpus.mjs';

await installVendor();
const C = await import('../../dist/framework/contracts/index.js');
const { projectSource } = await import('../../dist/typed/project.js');
const { Program } = await import('../../dist/typed/program.js');
const P = await import('../../dist/typed/passes.js');
const B = await import('../../dist/typed/backend/index.js');

const source = projectSource('calls', projectFiles('calls'));

test('the optimization contract built twice is accepted by one manager', async () => {
  const p = Program.fromProject(source, { inputs: source.meta.inputs });
  const r0 = p.artifact();
  const manager = new C.AnalysisManager();
  // each call builds typed.optimization fresh; verifying it on the manager registers it. The second definition has
  // an equal descriptor (the version carries the parameter hash) and is accepted, keeping the first; a registry
  // that refused a second object would throw `cannot be redefined` here
  const ports = { input: r0, origin: r0 };
  const first = manager.verifyTransformationSync(ports, { output: r0 }, P.optimizationContract({
    inputs: source.meta.inputs,
  }));
  const second = manager.verifyTransformationSync(ports, { output: r0 }, P.optimizationContract({
    inputs: source.meta.inputs,
  }));
  first.commit();
  second.commit();
  const definitions = manager.snapshot().definitions.map(d => `${d.id}@${d.version}`);
  assert.deepEqual(definitions.filter(x => x.startsWith('typed.optimization@')).length, 1);
});

test('lowerImageChecked twice with equal parameters succeeds on one manager', async () => {
  const p = Program.fromProject(source, { inputs: source.meta.inputs });
  const art = p.artifact();
  const manager = new C.AnalysisManager();
  const opts = { manager, check: { count: 6, inputs: source.meta.inputs } };
  // the second application registers a fresh typed.lower-rv32 and rv32.image-agrees with equal descriptors
  const first = await B.lowerImageChecked(art, {}, opts);
  const second = await B.lowerImageChecked(art, {}, opts);
  assert.equal(second.image.revision, first.image.revision);
  assert.ok(second.result.changed || first.result.changed);
});
