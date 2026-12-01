// IRWB-137: the T7 acceptance (IRWB-122 guide section 9, items 1-5) for the Tix autotuner, on the GPU machine.
// One GPU job at a time; the coordinator runs it at the end of the round on the full corpus shapes (the default).
//
//   node 03-acceptance.mjs [--reduced] [--programs softmax,layernorm,attention,mlp,matmul] [--store <dir>]
//     (from the worktree root, after npm run build; output: a table on stdout and <store>/acceptance.json)
//
// Per program:
//   1. autotuneTix returns a unit whose tensor.cuda-meaning holds (checkCudaLowering on the chosen program and
//      unit), and every alternative with an observation was accepted first (the record has a status for each).
//   2. Never slower beyond noise: a fresh session of the chosen unit and today's default, 15 samples each,
//      interleaved, does not give `holds` for "default faster than chosen by 2 %" (compareSampled at 95 %). Where
//      the chosen unit is not the default, some record has a `holds` comparison for the switch.
//   3. Reported: on layernorm and attention probe 03 found split alternatives 18 % and 11 % faster (full shapes);
//      the line says whether the autotuner left the default, and why not if it did not.
//   4. The words are right at full size: for a chosen split program, the chosen unit's output words at the workload
//      equal those of the scalar lowering (fuse: false) of the same program, which is checked on the GPU first.
//   5. The evidence reproduces: every record's comparisons and winner recomputed from its observations with the
//      framework's `decide` (no GPU); a second autotuneTix on the same file store takes no new sample (the session
//      files are unchanged).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decide } from '../../../../../../dist/framework/index.js';
import { compareSampled } from '../../../../../../dist/framework/check/compare.js';
import { driveAsync } from '../../../../../../dist/framework/core/steps.js';
import { seededRandom } from '../../../../../../dist/framework/index.js';
import {
  autotuneTix,
  compileTix,
  describeDevice,
  gpuTime,
  lowerTixCuda,
  runCudaUnit,
  runTixCuda,
} from '../../../../../../dist/tensor/index.js';
import { checkCudaLowering } from '../../../../../../dist/tensor/cuda-contract.js';

const full = {
  softmax: { x: [4096, 1024] },
  layernorm: { x: [4096, 1024], gamma: [1024], beta: [1024], eps: [1] },
  attention: { q: [1024, 64], k: [1024, 64], v: [1024, 64] },
  mlp: { x: [1024, 256], w: [256, 1024], bias: [1024], v: [1024, 256], outBias: [256] },
  matmul: { a: [512, 512], b: [512, 512] },
};
const reduced = {
  softmax: { x: [1024, 256] },
  layernorm: { x: [1024, 256], gamma: [256], beta: [256], eps: [1] },
  attention: { q: [256, 64], k: [256, 64], v: [256, 64] },
  mlp: { x: [256, 64], w: [64, 256], bias: [256], v: [256, 64], outBias: [64] },
  matmul: { a: [256, 256], b: [256, 256] },
};
// layernorm's eps is a constant of the workload, not data (probe 03 of the guide used 1e-5)
const values = { layernorm: { eps: Float32Array.of(1e-5) } };

const args = process.argv.slice(2);
const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const shapesOf = args.includes('--reduced') ? reduced : full;
const programs = (opt('--programs') ?? Object.keys(full).join(',')).split(',');
const store =
  opt('--store') ??
  new URL(`../various/03-acceptance-${args.includes('--reduced') ? 'reduced' : 'full'}/`, import.meta.url)
    .pathname;
mkdirSync(store, { recursive: true });
const root = new URL('../../../../../../', import.meta.url);

const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const snapshot = dir =>
  Object.fromEntries(
    readdirSync(dir)
      .filter(f => f.endsWith('.json') && f !== 'acceptance.json')
      .sort()
      .map(f => [f, readFileSync(join(dir, f), 'utf8')]),
  );
function replay(record) {
  const accepted = record.alternatives.filter(a => a.observation);
  if (!record.looks) return { chosen: record.chosen, comparisons: true };
  let winner,
    same = true;
  for (let i = 0; i < record.looks; i++) {
    const n = record.options.looks[i];
    const look = decide(
      record.cost,
      accepted.map(a => ({ ...a.observation, values: a.observation.values.slice(0, n) })),
      record.options,
    );
    same &&= JSON.stringify(look.comparisons) === JSON.stringify([record.comparisons[i]]);
    winner = accepted[look.winner].name;
  }
  return { chosen: winner, comparisons: same };
}
const sameWords = (a, b) => {
  const wa = new Uint32Array(a.data.buffer, a.data.byteOffset, a.data.length);
  const wb = new Uint32Array(b.data.buffer, b.data.byteOffset, b.data.length);
  return (
    wa.length === wb.length &&
    wa.every((w, i) => w === wb[i] || (Number.isNaN(a.data[i]) && Number.isNaN(b.data[i])))
  );
};

const device = await describeDevice();
console.log(`device: ${device}\nshapes: ${args.includes('--reduced') ? 'reduced' : 'full'}; store: ${store}`);
const report = { device, shapes: args.includes('--reduced') ? 'reduced' : 'full', programs: {} };
for (const name of programs) {
  const program = compileTix(readFileSync(new URL(`corpus/tensor/${name}/main.tix`, root), 'utf8'));
  const options = { shapes: shapesOf[name], values: values[name], device, storeDir: join(store, name) };
  const line = { shapes: shapesOf[name] };
  let t = performance.now();
  const result = await autotuneTix(program, name, options);
  line.autotuneSeconds = +((performance.now() - t) / 1000).toFixed(1);
  line.plan = result.plan ?? 'default';
  line.choices = result.choices.map(c => ({
    id: c.id,
    chosen: c.chosen,
    reason: c.reason,
    looks: c.looks,
    alternatives: c.alternatives.map(a => ({
      name: a.name,
      status: a.status,
      ...(a.observation && {
        n: a.observation.values.length,
        median: +median(a.observation.values).toFixed(5),
      }),
    })),
    comparisons: c.comparisons.map(e => ({ verdict: e.verdict, speedup: e.detail?.speedup })),
  }));
  // 1
  const verdict = await checkCudaLowering(result.program.current, name, result.unit);
  line.item1 = {
    checked: verdict.accepted,
    measuredOnlyAccepted: result.choices.every(c =>
      c.alternatives.every(a => !a.observation || a.status === 'accepted' || a.status === 'unchanged'),
    ),
    refused: result.choices.flatMap(c =>
      c.alternatives
        .filter(a => a.status !== 'accepted' && a.status !== 'unchanged')
        .map(a => `${c.id}:${a.name}:${a.status}`),
    ),
  };
  // 2
  const defaultUnit = lowerTixCuda(program, name).artifact;
  const isDefault = defaultUnit.value.source === result.unit.value.source;
  const switches = result.choices.filter(c => c.chosen !== c.incumbent);
  line.item2 = {
    chosenIsDefault: isDefault,
    switchesHold: switches.every(c => c.comparisons.at(-1)?.verdict === 'holds'),
  };
  if (!isDefault) {
    t = performance.now();
    const cost = gpuTime(program, name, { ...options, storeDir: undefined });
    const [d, c] = await driveAsync(cost.observe([defaultUnit, result.unit], 15));
    const e = compareSampled(d, c, { margin: 0.02, confidence: 0.95 });
    line.item2.fresh = {
      seconds: +((performance.now() - t) / 1000).toFixed(1),
      medians: { default: +median(d.values).toFixed(5), chosen: +median(c.values).toFixed(5) },
      defaultFaster: e.verdict,
      speedupOfDefault: e.detail?.speedup,
      ratio: +(median(c.values) / median(d.values)).toFixed(3),
    };
    line.item2.neverSlower = e.verdict !== 'holds';
  } else line.item2.neverSlower = true;
  // 3
  line.item3 = isDefault
    ? `kept the default: ${result.choices.map(c => `${c.id.split('.').slice(3).join('.')}=${c.reason}`).join(', ')}`
    : `left the default for ${result.choices.at(-1).chosen}`;
  // 4
  if (result.program.current !== program.current) {
    const random = seededRandom(20);
    const inputs = Object.fromEntries(
      program.current.value.functions
        .find(f => f.name === name)
        .params.map(p => {
          const shape = shapesOf[name][p.name];
          const n = shape.reduce((a, b) => a * b, 1);
          return [
            p.name,
            {
              shape,
              data: values[name]?.[p.name] ?? Float32Array.from({ length: n }, () => 0.2 * random() - 0.1),
            },
          ];
        }),
    );
    const chosen = await runCudaUnit(result.program, name, result.unit, inputs);
    const scalar = await runTixCuda(result.program, name, inputs, { fuse: false });
    line.item4 = { sameWords: sameWords(chosen, scalar), elements: chosen.data.length };
  } else line.item4 = 'not a split program';
  // 5
  const replays = result.choices.map(c => ({ id: c.id, ...replay(c) }));
  line.item5 = {
    replaySameChoices: replays.every((r, i) => r.chosen === result.choices[i].chosen),
    replaySameComparisons: replays.every(r => r.comparisons),
  };
  const before = snapshot(options.storeDir);
  t = performance.now();
  const again = await autotuneTix(program, name, options);
  line.item5.secondRunSeconds = +((performance.now() - t) / 1000).toFixed(1);
  line.item5.noNewSample = JSON.stringify(snapshot(options.storeDir)) === JSON.stringify(before);
  line.item5.sameChoicesSecondRun =
    JSON.stringify(again.choices.map(c => [c.id, c.chosen])) ===
    JSON.stringify(result.choices.map(c => [c.id, c.chosen]));
  report.programs[name] = line;
  console.log(`\n== ${name} ${JSON.stringify(shapesOf[name])}: ${line.autotuneSeconds} s`);
  for (const c of line.choices)
    console.log(
      `  ${c.id}: ${c.chosen} (${c.reason}, ${c.looks} looks) | ` +
        c.alternatives.map(a => `${a.name} ${a.status === 'accepted' ? (a.median ?? '-') : a.status}`).join('; ') +
        ' | ' +
        c.comparisons
          .map(e => `${e.verdict} [${e.speedup?.lower?.toFixed(3)}, ${e.speedup?.upper?.toFixed(3)}]`)
          .join(' '),
    );
  console.log('  item1', JSON.stringify(line.item1));
  console.log('  item2', JSON.stringify(line.item2));
  console.log('  item3', line.item3);
  console.log('  item4', JSON.stringify(line.item4));
  console.log('  item5', JSON.stringify(line.item5));
  writeFileSync(join(store, 'acceptance.json'), JSON.stringify(report, null, 1));
}
