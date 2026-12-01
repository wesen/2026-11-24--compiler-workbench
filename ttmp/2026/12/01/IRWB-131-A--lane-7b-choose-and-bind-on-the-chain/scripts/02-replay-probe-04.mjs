// IRWB-131-A script 02: the guide's probe 04, rerun through what this lane built instead of the probe's own rule.
//   1. Replay: probe 03's measured GPU candidates (four programs), each a toy alternative of one `choose` run by the
//      chain (`run`, sampled cost serving each candidate's samples in the order they were taken). Compared with
//      probe 04's replay: the winner, the look and the verdict.
//   2. Simulation: probe 04's null and 5 % trials on probe 01's between-process samples, through `decide` (7A's
//      compareSampled, the challenger skipping the incumbent's key). Fewer trials than probe 04 (500, seeded).
// Reads the IRWB-122 probe outputs (read-only). Run from the worktree root after `npm run build`:
//   node ttmp/2026/12/01/IRWB-131-A--*/scripts/02-replay-probe-04.mjs <IRWB-122 scripts dir>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('../../../../../../', import.meta.url);
const { installVendor } = await import(new URL('tools/node-vendor.mjs', root));
await installVendor();
const dist = p => import(new URL(`dist/${p}`, root));
const { createArtifact } = await dist('framework/contracts/index.js');
const { transformation } = await dist('framework/passes/index.js');
const { sampledCost } = await dist('framework/measure/index.js');
const { driveAsync } = await dist('framework/core/steps.js');
const { run, choose, step, decide } = await dist('framework/strategy/index.js');
const { ExpressionIR, expressionAdapter, exampleExpression } = await dist('labs/expressions.js');

const dir = process.argv[2];
const lines = f => readFileSync(join(dir, f), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const sweep = lines('03-knob-sweep.out.txt');
const probe04 = lines('04-choose-rule.out.txt').filter(l => l.replay);
const noise = lines('01-noise-and-cost.out.txt');

const tag = (name, i) =>
  transformation({
    id: `s02.${i}`,
    version: '1',
    description: name,
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] },
    relation: 'exact',
    prepare: ({ before }) => ({
      native: { ...before.value, nodes: { ...before.value.nodes, [`t_${i}`]: { op: 'constant', value: i } } },
    }),
  });
const indexOf = a => Object.keys(a.value.nodes).filter(k => k.startsWith('t_')).map(k => a.value.nodes[k].value)[0] ?? -1;

console.log('1. replay of probe 03 through choose (run, sampled cost serving the recorded samples)');
for (const p of probe04) {
  const cands = sweep.filter(l => l.program === p.replay && l.candidate && l.check === 'exact' && l.samples.length);
  const taken = new Map();
  const cost = sampledCost({
    id: 'probe03.gpu-time', version: '1', unit: 'ms', device: 'GB10', workload: p.replay, protocol: 'probe 03',
    key: a => String(indexOf(a)),
    *sample(candidates) {
      return candidates.map(c => {
        const i = indexOf(c), n = taken.get(i) ?? 0;
        taken.set(i, n + 1);
        return [cands[i].samples[n]];
      });
    },
  });
  const alternatives = cands.map((c, i) => ({ name: c.candidate, term: step(tag(c.candidate, i)) }));
  const o = await run(choose(`replay.${p.replay}`, alternatives, cost), createArtifact(ExpressionIR, 'e', exampleExpression()));
  const [r] = o.certificate.choices;
  const last = r.comparisons.at(-1);
  console.log(JSON.stringify({
    program: p.replay,
    lane: { chosen: r.chosen, reason: r.reason, look: [5, 10, 15][r.looks - 1], verdict: last?.verdict,
            speedup: last && [last.detail.speedup.lower, last.detail.speedup.estimate, last.detail.speedup.upper].map(v => +v.toFixed(4)) },
    probe04: { chosen: p.winner, look: p.look, verdict: p.comparison.verdict, speedup: p.comparison.speedup },
    same: r.chosen === p.winner && [5, 10, 15][r.looks - 1] === p.look && last?.verdict === p.comparison.verdict,
  }));
}

console.log('2. simulation through decide (500 trials per row, seeded)');
let seed = 777;
const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const draw = (xs, n) => Array.from({ length: n }, () => xs[Math.floor(random() * xs.length)]);
const trials = 500;
for (const r of noise) {
  const pool = r.between.gpuMs;
  const rows = {};
  for (const k of [1, 8])
    for (const d of [0, 0.05]) {
      let switched = 0, found = 0, samples = 0;
      for (let t = 0; t < trials; t++) {
        const obs = [{ key: 'incumbent', kind: 'sampled', unit: 'ms', values: draw(pool, 15) }];
        for (let j = 0; j < k; j++)
          obs.push({ key: `a${j}`, kind: 'sampled', unit: 'ms', values: draw(pool, 15).map(x => (j === 0 ? x / (1 + d) : x)) });
        const served = { id: 'sim', version: '1', unit: 'ms', kind: 'sampled', *observe() { return obs; } };
        const out = await driveAsync(decide(served, obs.map(() => null), {}));
        if (out.winner !== 0) switched++;
        if (out.winner === 1) found++;
        samples += [5, 10, 15][out.looks - 1] * (k + 1);
      }
      rows[`k=${k},d=${d}`] = { switched: switched / trials, foundFaster: found / trials, meanSamples: samples / trials };
    }
  console.log(JSON.stringify({ simulation: r.name, rows }));
}
