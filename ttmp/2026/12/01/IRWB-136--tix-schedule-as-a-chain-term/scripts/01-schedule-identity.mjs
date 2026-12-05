import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { bind, canonical, runSync, seq } from '../../../../../../dist/framework/index.js';
import { emitScheduleProgram } from '../../../../../../dist/tensor/cuda-source.js';
import { unfusedChoice } from '../../../../../../dist/tensor/fusion.js';
import { compileTix, optimizeTix } from '../../../../../../dist/tensor/index.js';
import { fusePass, initialSchedule } from '../../../../../../dist/tensor/schedule.js';
import {
  scheduleFunction,
  scheduleSplitFunction,
  scheduleWithPlan,
} from '../../../../../../dist/tensor/strategy.js';

const corpus = new URL('../../../../../../corpus/tensor/', import.meta.url);
const readProgram = name => compileTix(readFileSync(new URL(name + '/main.tix', corpus), 'utf8'));
const fn = readProgram('matmul').current.value.functions[0];
const initial = initialSchedule(fn);
const empty = runSync(seq(), initial);
assert.equal(empty.status, 'unchanged');
assert.equal(empty.result.artifact, initial);
assert.deepEqual(empty.certificate.steps, []);
const bound = runSync(
  seq(bind({ id: 'probe.unfused', version: '1', decide: s => unfusedChoice(s.value.fn) }, fusePass)),
  initial,
);
assert.equal(bound.status, 'unchanged');
assert.equal(bound.certificate.steps[0].outcome.result.artifact, initial);
assert.equal(bound.certificate.steps[0].decided.by, 'probe.unfused@1');
console.log('runSync: empty seq is identity; unchanged bind records the decision and result');

const hash = createHash('sha256');
let cases = 0;
function record(label, { initial, schedule, results }) {
  hash.update(
    canonical({
      label,
      initial: initial.revision,
      schedule: schedule.revision,
      emitted: emitScheduleProgram(schedule.value),
      results: results.map(({ pass, before, artifact, changed, edits, correspondence }) => ({
        pass,
        before: before.revision,
        after: artifact.revision,
        changed,
        edits,
        ...(correspondence && { correspondence }),
      })),
    }),
  );
  cases++;
}

for (const name of readdirSync(corpus).sort()) {
  const original = readProgram(name);
  const splitSum = optimizeTix(original, ['inline', 'split-sum']).program;
  for (const [revision, program] of [
    ['r0', original],
    ['split-sum', splitSum],
  ]) {
    for (const fn of program.current.value.functions) {
      for (const split of [false, true]) {
        for (const fuse of [false, true]) {
          record(
            [name, revision, fn.name, split, fuse],
            (split ? scheduleSplitFunction : scheduleFunction)(fn, fuse),
          );
        }
        for (const fusion of [undefined, 'rule', 'unfused', unfusedChoice(fn)])
          for (const loops of [undefined, 'rule', 'none'])
            for (const warps of [undefined, 'rule', 'none'])
              for (const override of [undefined, false, true]) {
                const plan = {
                  ...(fusion !== undefined && { fusion }),
                  ...(loops !== undefined && { loops }),
                  ...(warps !== undefined && { warps }),
                  ...(override !== undefined && { split: override }),
                };
                record([name, revision, fn.name, split, plan], scheduleWithPlan(fn, plan, { split }));
              }
      }
    }
  }
}
console.log(`${cases} schedule and CUDA cases: ${hash.digest('hex')}`);
