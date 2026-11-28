import fs from 'node:fs';
import assert from 'node:assert/strict';
import { compileTix, checkLowering } from '../../../../../../dist/tensor/index.js';
import { contractPass } from '../../../../../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';
import { cases, seed, runningVerdict } from '../../../../../../dist/tensor/contract.js';
import { evaluate, evaluateBounded } from '../../../../../../dist/tensor/evaluate.js';
for (const name of fs.readdirSync('corpus/tensor')) {
  const program = compileTix(fs.readFileSync('corpus/tensor/' + name + '/main.tix', 'utf8'));
  const current = applyTransformationSync(contractPass, program.current, {
    inputs: { origin: program.origin },
  }).artifact;
  const p = { ...program, current };
  for (const [j, fn] of p.current.value.functions.entries()) {
    const orig = p.origin.value.functions[j];
    let count = 0,
      changed = 0,
      error64 = 0,
      error32 = 0,
      ratio = 0,
      noClaim = 0;
    for (const c of cases(orig, orig, 'tolerance', seededRandom(seed), false, 'running')) {
      const ref = evaluateBounded(orig, c.inputs),
        own = evaluateBounded(fn, c.inputs);
      const old = evaluate(orig, c.inputs, 'f32'),
        got = evaluate(fn, c.inputs, 'f32');
      got.data.forEach((x, i) => {
        for (const t of [ref, own]) assert.notEqual(runningVerdict(t.data[i], t.bound[i], x), 'differ');
        if (!Number.isFinite(own.bound[i]) || !Number.isFinite(x)) {
          noClaim++;
          return;
        }
        count++;
        if (!Object.is(x, old.data[i])) changed++;
        error32 = Math.max(error32, Math.abs(x - old.data[i]));
        error64 = Math.max(error64, Math.abs(x - ref.data[i]));
        if (own.bound[i]) ratio = Math.max(ratio, Math.abs(x - own.data[i]) / own.bound[i]);
      });
    }
    console.log(JSON.stringify({ name, count, changed, error64, error32, ratio, noClaim }));
    if (process.argv.includes('--gpu')) {
      const result = await checkLowering(p, fn.name);
      console.log(fn.name, result);
      assert.ok(result.accepted, result.reason);
    }
  }
}
