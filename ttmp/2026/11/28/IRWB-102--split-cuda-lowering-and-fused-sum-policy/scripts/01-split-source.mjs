// Run from the repository root before and after changing the lowering.
// Both invocations exercise the historical split API. Use --parameter after the change.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix, lowerTixCuda } from '../../../../../../dist/tensor/index.js';
import { splitKPass } from '../../../../../../dist/tensor/split-k.js';
import { lowerSplitCuda } from '../../../../../../dist/tensor/split-lowering.js';

const cases = readdirSync('corpus/tensor', { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => [entry.name, readFileSync(`corpus/tensor/${entry.name}/main.tix`, 'utf8')]);
cases.push(['row-sum', 'fn r(x: f32[N,C]): f32[N] { s[i] = sum(j) x[i,j]; return s; }']);
for (const [name, text] of cases) {
  const p = compileTix(text);
  const width = name === 'matmul' ? 256 : 32; // widths in the split contraction and warp tests
  const split = applyTransformationSync(splitKPass, p.current, {
    params: { width }, inputs: { origin: p.origin, toleranceRule: 'running' },
  });
  for (const [label, current] of [['plain', p.current], ['split-k', split.artifact]]) {
    const fn = current.value.functions[0].name;
    for (const fuse of [false, true]) {
      const program = { ...p, current };
      const unit = process.argv.includes('--parameter')
        ? lowerTixCuda(program, fn, { fuse, split: true }).artifact
        : lowerSplitCuda(program, fn, { fuse });
      const digest = createHash('sha256').update(unit.value.source).digest('hex');
      console.log([name, label, fuse, digest].join(' '));
    }
  }
}
