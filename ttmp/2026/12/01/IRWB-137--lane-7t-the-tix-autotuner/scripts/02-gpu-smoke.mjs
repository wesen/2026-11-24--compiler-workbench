// IRWB-137 probe 02 (GPU, small): one autotuneTix run end to end on the GB10 at a small shape, with a small space,
// to see the device string, the per-stage wall clock and the records; then the same call again on the same file
// store, which must take no new sample (law L8) and give the same choices.
//   node 02-gpu-smoke.mjs <program> <shape json> [space json]    (from the worktree root, after npm run build)
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { autotuneTix, compileTix, describeDevice } from '../../../../../../dist/tensor/index.js';

const [name = 'softmax', shapes = '{"x":[256,256]}', space = '{"partitions":2,"widths":[32]}'] = process.argv.slice(2);
const root = new URL('../../../../../../', import.meta.url);
const store = new URL(`../various/02-store-${name}/`, import.meta.url).pathname;
rmSync(store, { recursive: true, force: true });
const program = compileTix(readFileSync(new URL(`corpus/tensor/${name}/main.tix`, root), 'utf8'));
let t = performance.now();
const device = await describeDevice();
console.log('device', JSON.stringify(device), `${(performance.now() - t).toFixed(0)} ms`);
const files = () => readdirSync(store).sort().map(f => f + ':' + readFileSync(store + f, 'utf8').length);
for (const pass of [1, 2]) {
  t = performance.now();
  const r = await autotuneTix(program, name, { shapes: JSON.parse(shapes), space: JSON.parse(space), device, storeDir: store });
  console.log(`run ${pass}: ${((performance.now() - t) / 1000).toFixed(1)} s; plan ${JSON.stringify(r.plan)}; relation ${r.certificate.relation.kind}; evidence ${r.certificate.evidence.verdict}/${r.certificate.evidence.strength}`);
  for (const c of r.choices)
    console.log(
      `  ${c.id}: ${c.chosen} (${c.reason}, looks ${c.looks})`,
      c.alternatives.map(a => `${a.name}=${a.status}${a.observation ? ' med ' + median(a.observation.values).toFixed(4) + ' n ' + a.observation.values.length : ''}`).join('; '),
      c.comparisons.map(e => `${e.verdict} [${e.detail?.speedup?.lower?.toFixed(3)}, ${e.detail?.speedup?.upper?.toFixed(3)}]`).join(' '),
    );
  console.log('  store', files().join(' '));
}
function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
}
