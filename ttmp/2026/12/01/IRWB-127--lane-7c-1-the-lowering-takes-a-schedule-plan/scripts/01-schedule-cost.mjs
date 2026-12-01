// IRWB-127 (lane 7C-1), probe 01: what one schedule costs, per corpus function, without the memo.
//
// It times, per Tix corpus program (r0 and after `inline` + `split-sum`) and per function, three things:
//   - `memo`:   today's `scheduleFunction(fn, true)`, which the memo answers after the first call (the map hit);
//   - `rule`:   the phases the scheduling rule runs, built directly with `applyTransformationSync` and no memo:
//               `initialSchedule` -> `fusePass(chooseFusion)` -> `loopsPass(chooseLoops)`, and for the split
//               strategy the split-aware decisions plus `warpPass(chooseWarps)`;
//   - `emit`:   `emitScheduleProgram` on the result, for scale (the lowering's own cost is beside it).
// Each is repeated until at least 30 ms elapsed (at least 5 calls), and the median is reported in ms.
//
// Run: node ttmp/2026/12/01/IRWB-127--*/scripts/01-schedule-cost.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { applyTransformationSync } from '../../../../../../dist/framework/index.js';
import { compileTix, optimizeTix } from '../../../../../../dist/tensor/index.js';
import { emitScheduleProgram } from '../../../../../../dist/tensor/cuda-source.js';
import { chooseFusion, chooseLoops, chooseWarps, scheduleFunction } from '../../../../../../dist/tensor/strategy.js';
import { fusePass, initialSchedule, loopsPass, warpPass } from '../../../../../../dist/tensor/schedule.js';

const dir = new URL('../../../../../../corpus/tensor/', import.meta.url);
const names = readdirSync(dir).sort();

const median = xs => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
/** The median wall time of one call of `f`, in ms, from at least 5 calls and at least 30 ms of them. */
function time(f) {
  const samples = [];
  const start = performance.now();
  do {
    const t0 = performance.now();
    f();
    samples.push(performance.now() - t0);
  } while (performance.now() - start < 30 || samples.length < 5);
  return { median: median(samples), n: samples.length, max: Math.max(...samples) };
}

/** The scheduling rule without the memo: the phases `scheduleWith` runs, applied to fresh artifacts each time. */
function scheduleRule(fn, { fuse = true, split = false } = {}) {
  const initial = initialSchedule(fn);
  if (!fuse) return { schedule: initial, results: [] };
  const results = [];
  let current = initial;
  const apply = (pass, params) => {
    const result = applyTransformationSync(pass, current, { params });
    results.push(result);
    current = result.artifact;
  };
  apply(fusePass, chooseFusion(fn, { split }));
  apply(loopsPass, chooseLoops(current.value, { split }));
  if (split) apply(warpPass, chooseWarps(current.value));
  return { schedule: current, results };
}

const rows = [];
for (const name of names) {
  const r0 = compileTix(readFileSync(new URL(name + '/main.tix', dir), 'utf8'));
  const programs = [
    ['r0', r0],
    ['optimized', optimizeTix(r0, ['inline', 'split-sum']).program],
  ];
  for (const [label, program] of programs)
    for (const fn of program.current.value.functions)
      for (const split of [false, true]) {
        scheduleFunction(fn, true); // warm the memo
        // three rounds, the least loaded reported: another agent shares this machine, and one round under
        // contention says nothing about what a call costs
        const rounds = [0, 1, 2].map(() => ({
          memo: time(() => scheduleFunction(fn, true)),
          rule: time(() => scheduleRule(fn, { split })),
        }));
        const least = k => rounds.reduce((a, b) => (b[k].median < a[k].median ? b : a))[k];
        const memo = least('memo');
        const rule = least('rule');
        const built = scheduleRule(fn, { split }).schedule;
        const emit = time(() => emitScheduleProgram(built.value));
        rows.push({
          program: name,
          label,
          fn: fn.name,
          statements: fn.statements.length,
          split,
          kernels: built.value.kernels.length,
          memo,
          rule,
          emit,
        });
      }
}

const fmt = x => x.median.toFixed(3);
console.log('program    label      fn         stmts split kernels  memo_ms  rule_ms  emit_ms   n');
for (const r of rows)
  console.log(
    [
      r.program.padEnd(10),
      r.label.padEnd(10),
      r.fn.padEnd(10),
      String(r.statements).padStart(5),
      String(r.split).padStart(5),
      String(r.kernels).padStart(7),
      fmt(r.memo).padStart(8),
      fmt(r.rule).padStart(8),
      fmt(r.emit).padStart(8),
      String(r.rule.n).padStart(4),
    ].join(' '),
  );
const rules = rows.map(r => r.rule.median);
console.log(
  `\nrule: ${rows.length} lowerings; median ${median(rules).toFixed(3)} ms, ` +
    `max ${Math.max(...rules).toFixed(3)} ms (${rows.find(r => r.rule.median === Math.max(...rules)).program}), ` +
    `min ${Math.min(...rules).toFixed(3)} ms`,
);
const memos = rows.map(r => r.memo.median);
console.log(`memo hit: median ${median(memos).toFixed(4)} ms, max ${Math.max(...memos).toFixed(4)} ms`);
