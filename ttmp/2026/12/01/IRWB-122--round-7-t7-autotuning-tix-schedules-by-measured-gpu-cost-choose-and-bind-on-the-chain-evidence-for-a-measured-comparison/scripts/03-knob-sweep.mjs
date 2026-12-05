// IRWB-122 probe 03: how much the schedule's knobs change GPU time on corpus programs.
//
// A candidate is a CUDA unit built the way an autotuner would build it: the program (the origin, or a split-k /
// split-max revision of it, checked against the origin under the running rule), then a schedule made by the checked
// decisions of schedule.ts with a chosen plan (`fusePass` with a FusionChoice, `loopsPass` with `chooseLoops`,
// `warpPass` with `chooseWarps` under the split strategy), printed by `emitScheduleProgram`. Every candidate's unit is
// checked once on the GPU (`checkCudaLowering` with the unit supplied: tensor.cuda-meaning, exact against the
// candidate's own program). Then `rounds` rounds, each one benchmark call per candidate in a fixed shuffled order,
// each call one batch of `batch` copies of one case (so one call gives `batch` samples, each a median of three
// timed launches after a warm-up).
//
// Candidate names:
//   default           today's lowering (lowerTixCuda, fused); the builder's 'greedy' must print the same source
//   stage2            fuse: false (one pointwise kernel per statement, nothing tiled: today's "fusion off")
//   unfused+tiled     every statement alone, contractions still tiled (fusion off, loops on)
//   p:<groups>        a fusion partition, e.g. p:m|e,s,y (each group at its deepest eligible depth)
//   split:<spec>      the split program (spec: stmt=width for sums, stmt^width for maxes, comma separated), split
//                     strategy, greedy fusion
//
//   node 03-knob-sweep.mjs [--rounds 5] [--batch 5] program ...
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { applyTransformationSync, seededRandom } from '../../../../../../dist/framework/index.js';
import { compileTix, lowerTixCuda } from '../../../../../../dist/tensor/index.js';
import { checkCudaLowering, cudaArtifact } from '../../../../../../dist/tensor/cuda-contract.js';
import { runCudaBatch } from '../../../../../../dist/tensor/cuda-runtime.js';
import { emitScheduleProgram } from '../../../../../../dist/tensor/cuda-source.js';
import { fusionEligible, unfusedChoice } from '../../../../../../dist/tensor/fusion.js';
import { fusePass, initialSchedule, loopsPass, warpPass } from '../../../../../../dist/tensor/schedule.js';
import { splitKPass, splitMaxPass } from '../../../../../../dist/tensor/split-k.js';
import { chooseFusion, chooseLoops, chooseWarps } from '../../../../../../dist/tensor/strategy.js';

const root = new URL('../../../../../../', import.meta.url);
const corpus = name => readFileSync(new URL(`corpus/tensor/${name}/main.tix`, root), 'utf8');
const programs = {
  softmax: {
    shapes: { x: [4096, 1024] },
    candidates: ['default', 'stage2', 'partitions', 'split:s=32,m^32', 'split:s=8,m^8'],
  },
  layernorm: {
    shapes: { x: [4096, 1024], gamma: [1024], beta: [1024], eps: [1] },
    candidates: [
      'default',
      'stage2',
      'partitions',
      'split:mean=16,variance=16',
      'split:mean=64,variance=64',
      'split:mean=128,variance=128',
      'split:mean=64',
      'split:variance=64',
    ],
  },
  attention: {
    shapes: { q: [1024, 64], k: [1024, 64], v: [1024, 64] },
    candidates: [
      'default',
      'stage2',
      'unfused+tiled',
      'split:out=128',
      'split:out=256',
      'split:out=256,z=32,shift^32',
      'split:score=32',
      'split:score=32,out=256,z=32,shift^32',
    ],
  },
  mlp: {
    shapes: { x: [1024, 256], w: [256, 1024], bias: [1024], v: [1024, 256], outBias: [256] },
    candidates: ['default', 'stage2', 'unfused+tiled', 'p:h|g|y', 'split:y=256', 'split:y=128', 'split:h=64', 'split:h=256,y=256'],
  },
};

const args = process.argv.slice(2);
const opt = (name, d) => (args.includes(name) ? +args[args.indexOf(name) + 1] : d);
const rounds = opt('--rounds', 5),
  batch = opt('--batch', 5);
const names = args.filter((a, i) => !a.startsWith('--') && !['--rounds', '--batch'].includes(args[i - 1]));

const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const digest = d => createHash('sha256').update(new Uint8Array(d.buffer, d.byteOffset, d.byteLength)).digest('hex').slice(0, 12);
function inputsOf(fn, shapes) {
  const random = seededRandom(20);
  return Object.fromEntries(
    fn.params.map(p => {
      const shape = shapes[p.name];
      const n = shape.reduce((a, b) => a * b, 1);
      const data = p.name === 'eps' ? Float32Array.of(1e-5) : Float32Array.from({ length: n }, () => 0.2 * random() - 0.1);
      return [p.name, { shape, data }];
    }),
  );
}
/** Every contiguous partition of the statements, each group at its deepest eligible depth; ineligible ones dropped. */
function partitions(fn) {
  const names = fn.statements.map(s => s.name);
  const out = [];
  for (let mask = 0; mask < 1 << (names.length - 1); mask++) {
    const groups = [[names[0]]];
    for (let i = 1; i < names.length; i++) (mask >> (i - 1)) & 1 ? groups.push([names[i]]) : groups.at(-1).push(names[i]);
    const choice = { groups: [], refusals: [] };
    let ok = true;
    for (const g of groups) {
      const ranks = g.map(n => fn.statements.find(s => s.name === n).axes.length);
      let found;
      for (let depth = g.length === 1 ? ranks[0] : Math.min(...ranks); depth >= 1 && !found; depth--) {
        const trial = { groups: [...choice.groups, { statements: g, depth, reasons: [] }], refusals: [] };
        const prefix = { ...fn, statements: fn.statements.filter(s => trial.groups.some(t => t.statements.includes(s.name))) };
        if (fusionEligible(prefix, trial).ok) found = depth;
      }
      if (!found) { ok = false; break; }
      choice.groups.push({ statements: g, depth: found, reasons: [] });
    }
    if (ok && fusionEligible(fn, choice).ok) out.push(choice);
  }
  return out;
}
const label = choice => 'p:' + choice.groups.map(g => g.statements.join(',')).join('|');
/** The schedule an autotuner would build: fusion by `choice`, loops and warps by today's rules. */
function build(fn, choice, split) {
  let s = initialSchedule(fn);
  s = applyTransformationSync(fusePass, s, { params: choice }).artifact;
  s = applyTransformationSync(loopsPass, s, { params: chooseLoops(s.value, { split }) }).artifact;
  if (split) s = applyTransformationSync(warpPass, s, { params: chooseWarps(s.value) }).artifact;
  const { source, kernels } = emitScheduleProgram(s.value);
  return { unit: cudaArtifact(fn.name, source, kernels), schedule: s.value };
}
function splitProgram(program, spec) {
  let current = program.current;
  for (const part of spec.split(',')) {
    const max = part.includes('^');
    const [stmt, width] = part.split(max ? '^' : '=');
    current = applyTransformationSync(max ? splitMaxPass : splitKPass, current, {
      params: { width: +width, statements: [stmt] },
      origin: program.origin,
      inputs: { toleranceRule: 'running' },
    }).artifact;
  }
  return { origin: program.origin, current };
}

for (const name of names) {
  const { shapes, candidates: wanted } = programs[name];
  const program = compileTix(corpus(name));
  const fn = program.current.value.functions[0];
  const inputs = inputsOf(fn, shapes);
  const today = lowerTixCuda(program, fn.name).artifact;
  const greedy = build(fn, chooseFusion(fn), false);
  const sanity = greedy.unit.value.source === today.value.source;
  const candidates = [];
  for (const c of wanted) {
    if (c === 'default') candidates.push({ name: c, program, unit: today });
    else if (c === 'stage2') candidates.push({ name: c, program, unit: lowerTixCuda(program, fn.name, { fuse: false }).artifact });
    else if (c === 'unfused+tiled') candidates.push({ name: c, program, ...build(fn, unfusedChoice(fn), false) });
    else if (c === 'partitions')
      for (const p of partitions(fn)) {
        const n = label(p);
        if (n === label(chooseFusion(fn)) || p.groups.length === fn.statements.length) continue; // default, unfused
        candidates.push({ name: n, program, ...build(fn, p, false) });
      }
    else if (c.startsWith('p:')) {
      const groups = c.slice(2).split('|').map(g => g.split(','));
      const p = partitions(fn).find(q => label(q) === c);
      if (!p) throw Error('ineligible partition ' + c + ' ' + JSON.stringify(groups));
      candidates.push({ name: c, program, ...build(fn, p, false) });
    } else if (c.startsWith('split:')) {
      const sp = splitProgram(program, c.slice(6));
      const sfn = sp.current.value.functions[0];
      candidates.push({ name: c, program: sp, ...build(sfn, chooseFusion(sfn, { split: true }), true) });
    } else throw Error('unknown candidate ' + c);
  }
  for (const c of candidates) {
    c.kernels = c.unit.value.kernels.map(k => `${k.name}:${k.mapping}[${k.statements}]${k.variants ? '/v' + k.variants : ''}${k.gated ? '/gated' : ''}`);
    const t0 = performance.now();
    const v = await checkCudaLowering(c.program.current, fn.name, c.unit);
    c.checkMs = +(performance.now() - t0).toFixed(0);
    c.check = v.accepted ? 'exact' : `${v.status}: ${v.reason}`;
    c.samples = [];
    c.digests = new Set();
    c.callMs = [];
  }
  const order = candidates.map((_, i) => i);
  const random = seededRandom(7);
  for (let r = 0; r < rounds; r++) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (const i of order) {
      const c = candidates[i];
      if (c.check !== 'exact') continue;
      const t0 = performance.now();
      const out = await runCudaBatch(c.unit.value.source, c.program.current.value.functions[0], Array.from({ length: batch }, () => inputs), {
        benchmark: true,
        kernels: c.unit.value.kernels,
      });
      c.callMs.push(+(performance.now() - t0).toFixed(0));
      for (const o of out) {
        c.samples.push(+o.gpuMs.toFixed(5));
        c.digests.add(digest(o.data));
      }
    }
  }
  const base = median(candidates[0].samples);
  console.log(JSON.stringify({ program: name, shapes, rounds, batch, builderEqualsToday: sanity }));
  for (const c of candidates)
    console.log(
      JSON.stringify({
        program: name,
        candidate: c.name,
        kernels: c.kernels,
        check: c.check,
        checkMs: c.checkMs,
        median: c.samples.length ? +median(c.samples).toFixed(4) : null,
        ratio: c.samples.length ? +(median(c.samples) / base).toFixed(3) : null,
        samples: c.samples,
        callMs: c.callMs,
        digests: [...c.digests],
      }),
    );
}
