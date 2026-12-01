// IRWB-137 (T7 lane 7T): the Tix autotuner on the GB10, at reduced shapes (softmax [1024, 256], attention [256, 64]).
// Needs the GPU machine (tools/cuda-remote.mjs); several minutes. What is checked: the chosen unit passes
// tensor.cuda-meaning against the chosen program; every switch away from an incumbent rests on a `holds`
// comparison; every alternative with an observation was accepted first; replaying each record from its observations
// gives its choice.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decide } from '../../dist/framework/index.js';
import { autotuneTix, compileTix } from '../../dist/tensor/index.js';
import { checkCudaLowering } from '../../dist/tensor/cuda-contract.js';

const corpus = name =>
  compileTix(readFileSync(new URL(`../../corpus/tensor/${name}/main.tix`, import.meta.url), 'utf8'));

/** The winner of every look, recomputed from the record's observations with the framework's `decide`. */
function replay(record) {
  const accepted = record.alternatives.filter(a => a.observation);
  if (!record.looks) return record.chosen;
  let winner;
  for (let i = 0; i < record.looks; i++) {
    const n = record.options.looks[i];
    const observations = accepted.map(a => ({ ...a.observation, values: a.observation.values.slice(0, n) }));
    const look = decide(record.cost, observations, record.options);
    assert.deepEqual(look.comparisons, [record.comparisons[i]], `${record.id} look ${i + 1}`);
    winner = accepted[look.winner].name;
  }
  return winner;
}

for (const [fn, shapes] of [
  ['softmax', { x: [1024, 256] }],
  ['attention', { q: [256, 64], k: [256, 64], v: [256, 64] }],
])
  test(`${fn}: the chosen unit is checked, every switch holds, and the records replay`, async t => {
    const program = corpus(fn);
    const result = await autotuneTix(program, fn, { shapes });
    const verdict = await checkCudaLowering(result.program.current, fn, result.unit);
    assert.equal(verdict.accepted, true, verdict.reason);
    assert.equal(result.certificate.evidence.verdict, 'holds');
    for (const record of result.choices) {
      for (const a of record.alternatives) if (a.observation) assert.equal(a.status, 'accepted', a.name);
      t.diagnostic(`${record.id}: ${record.chosen} (${record.reason}, ${record.looks} looks)`);
      if (record.chosen !== record.incumbent) {
        assert.equal(record.reason, 'faster', record.id);
        assert.equal(record.comparisons.at(-1).verdict, 'holds', record.id);
      }
      assert.equal(replay(record), record.chosen, record.id);
    }
  });
