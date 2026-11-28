// IRWB-077-A script 02: apply split-k (and split-max) to a program and print the split strategy's CUDA source.
//   node 02-split-source.mjs <program.tix | inline source> <width> [stmt,...|-] [--max width] [--kernel kN]
import { readFileSync, existsSync } from 'node:fs';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { splitKPass, splitMaxPass } from '../../../../../../dist/tensor/split-k.js';
import { lowerSplitCuda } from '../../../../../../dist/tensor/split-lowering.js';
const args = process.argv.slice(2);
const opt = n => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const [src, width, stmts] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const text = existsSync(src) ? readFileSync(src, 'utf8') : src;
const p = compileTix(text);
const inputs = { origin: p.origin, toleranceRule: 'running' };
const params = { width: +width, ...(stmts && stmts !== '-' && { statements: stmts.split(',') }) };
let current = applyTransformationSync(splitKPass, p.current, { params, inputs }).artifact;
if (opt('--max'))
  current = applyTransformationSync(splitMaxPass, current, { params: { ...params, width: +opt('--max') }, inputs }).artifact;
const q = { origin: p.origin, current };
const fn = current.value.functions[0].name;
const unit = lowerSplitCuda(q, fn);
const s = unit.value.source;
const k = opt('--kernel');
console.log(k ? s.slice(s.indexOf(`// ${k}`)) : s);
console.error(JSON.stringify(unit.value.kernels));
