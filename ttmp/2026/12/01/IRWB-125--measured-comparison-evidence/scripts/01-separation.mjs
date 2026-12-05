// CPU replay of IRWB-122 probe 02. Reuse its measurements, seed, draw order, sample sizes and effects.
// The recorded MW column is context from the original probe. The public API produces an HL decision.
import { readFileSync } from 'node:fs';
import { compareSampled } from '../../../../../../dist/framework/check/index.js';

const source = new URL(
  '../../IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/',
  import.meta.url,
);
const readRows = name =>
  readFileSync(new URL(name, source), 'utf8')
    .trim()
    .split('\n')
    .map(line => JSON.parse(line));

const prior = new Map(readRows('02-separation.out.txt').map(row => [row.name, row.power]));
const rows = readRows('01-noise-and-cost.out.txt');

let seed = 12345;
const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const draw = (pool, n) => Array.from({ length: n }, () => pool[Math.floor(random() * pool.length)]);
const options = { margin: 0.01, confidence: 0.95 };
const trials = 2000;

for (const row of rows) {
  const pool = row.between.gpuMs;
  const original = prior.get(row.name);
  for (const [size, effects] of Object.entries(original)) {
    const n = Number(size);
    for (const [effect, reference] of Object.entries(effects)) {
      if (effect === 'hlConfidence') continue;
      let holds = 0;
      let lowerAtMargin = 0;
      let pooledTies = 0;
      for (let trial = 0; trial < trials; trial++) {
        const a = draw(pool, n);
        const b = draw(pool, n).map(value => value * (1 + Number(effect)));
        const evidence = compareSampled({ key: 'a', values: a }, { key: 'b', values: b }, options);
        if (evidence.verdict === 'holds') holds++;
        if (evidence.detail.speedup.lower === 1 + options.margin) lowerAtMargin++;
        if (new Set([...a, ...b]).size < a.length + b.length) pooledTies++;
      }
      console.log(
        JSON.stringify({
          program: row.name,
          n,
          effect: Number(effect),
          probeMW: reference.mw,
          probeHL: reference.hl,
          comparisonHL: holds / trials,
          delta: +(holds / trials - reference.hl).toFixed(4),
          pooledTies,
          lowerAtMargin,
        }),
      );
    }
  }
}
