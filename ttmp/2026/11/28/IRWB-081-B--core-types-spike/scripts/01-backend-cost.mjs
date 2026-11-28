// Run after npm run build. Each block rotates all four arms to share warmup and host drift.
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';

const root = new URL('../../../../../../', import.meta.url);
const load = path => import(new URL(path, root));
await (await load('tools/node-vendor.mjs')).installVendor();
const { projectIds, projectFiles } = await load('tools/corpus.mjs');
const { AnalysisManager } = await load('dist/framework/contracts/index.js');
const { run } = await load('dist/framework/strategy/index.js');
const { Program } = await load('dist/typed/program.js');
const { projectSource } = await load('dist/typed/project.js');
const { backendChain, lowerImageStepped, lowerImageValidated } = await load('dist/typed/backend/index.js');

const median = samples => [...samples].sort((a, b) => a - b)[Math.floor(samples.length / 2)];
const pct = (value, baseline) => 100 * (value / baseline - 1);
const repetitions = 5;
const rows = [];
for (const id of projectIds()) {
  let blocks;
  try {
    blocks = Program.fromProject(projectSource(id, projectFiles(id))).artifact();
  } catch (err) {
    rows.push({ id, error: err.message });
    console.error(id, err.message);
    continue;
  }
  const arms = [
    async manager => (await lowerImageStepped(blocks, {}, { manager })).image,
    async manager => (await run(backendChain({}), blocks, { manager, mode: 'stepwise' })).artifact,
    async manager => (await lowerImageValidated(blocks, {}, { manager })).image,
    async manager => (await run(backendChain({}), blocks, { manager, mode: 'fused' })).artifact,
  ];
  const samples = arms.map(() => []);
  let revision;
  for (let round = -1; round < repetitions; round++) {
    for (let j = 0; j < arms.length; j++) {
      const arm = (j + round + 1) % arms.length;
      const manager = new AnalysisManager();
      const t = performance.now();
      const image = await arms[arm](manager);
      const ms = performance.now() - t;
      assert.equal(image.kind, 'rv32.image', id);
      revision ??= image.revision;
      assert.equal(image.revision, revision, id);
      if (round >= 0) samples[arm].push(ms);
    }
  }
  const [stepped, stepwise, validated, fused] = samples.map(median);
  rows.push({
    id,
    stepped,
    stepwise,
    validated,
    fused,
    stepDelta: pct(stepwise, stepped),
    fusedDelta: pct(fused, validated),
    samples,
  });
  console.error(id, 'done');
}
console.log(JSON.stringify({ node: process.version, repetitions, rows }, null, 2));
