// IRWB-122: CPU-only artifacts for the Tix API showcase (reference/03-tix-api-walkthrough.md): layernorm's IR,
// the program after split-k on `mean` (width 8), and the CUDA kernels of both lowerings (unchecked: `pending`).
import { readFileSync } from 'node:fs';
import { runSync, seq } from '../../../../../../dist/framework/index.js';
import { compileTix, lowerTixCuda } from '../../../../../../dist/tensor/index.js';
import { tixStep } from '../../../../../../dist/tensor/passes.js';
import { splitKPass } from '../../../../../../dist/tensor/split-k.js';

const root = new URL('../../../../../../', import.meta.url);
const program = compileTix(readFileSync(new URL('corpus/tensor/layernorm/main.tix', root), 'utf8'));
const fn = program.current.value.functions[0];
console.log('== IR of `mean` (JSON)');
console.log(JSON.stringify(fn.statements[0], null, 1).replace(/\n\s*/g, ' '));

const aff = a => [...a.terms.map(([v, c]) => (c === 1 ? v : `${c}*${v}`)), ...(a.constant || !a.terms.length ? [a.constant] : [])].join(' + ');
const ext = x => (x.kind === 'dim' ? aff(x.dim) : x.kind === 'blocks' ? `blocks(${aff(x.dim)}, ${x.width ?? 'w'})` : `tail(${aff(x.dim)} of ${x.block}, ${x.width ?? 'w'})`);
const expr = e =>
  e.kind === 'literal' ? e.text
  : e.kind === 'shape' ? e.name
  : e.kind === 'load' ? `${e.name}[${e.indices.map(aff).join(',')}]`
  : e.kind === 'reduce' ? `${e.op}(${e.axes.map(a => `${a.id} in ${ext(a.extent)}`).join(', ')}) ${expr(e.body)}`
  : ['+', '-', '*', '/'].includes(e.op) ? `(${expr(e.args[0])} ${e.op} ${expr(e.args[1])})`
  : `${e.op}(${e.args.map(expr).join(', ')})`;

const split = runSync(seq(tixStep(splitKPass, 'running', { width: 8, statements: ['mean'] })), program.current, {
  origin: program.origin, inputs: { toleranceRule: 'running' },
});
console.log('\n== split-k mean=8:', split.status, `${split.evidence.verdict}/${split.evidence.strength}`, JSON.stringify(split.certificate.relation));
const after = split.result.artifact.value.functions[0];
console.log(`mean = ${expr(after.statements[0].expr)}`);

for (const [name, prog, opts] of [
  ['default', program, {}],
  ['mean=8', { ...program, current: split.result.artifact }, { schedule: { fusion: 'rule', loops: 'rule', warps: 'rule', split: true } }],
]) {
  const unit = lowerTixCuda(prog, 'layernorm', opts).artifact.value;
  console.log(`\n== lowering ${name}: ${unit.kernels.map(k => `${k.name} ${k.mapping} [${k.statements.join(',')}]`).join(' | ')}`);
  console.log(unit.source.split('\n').filter(l => /__global__|for \(|__shfl|atomic|__syncthreads/.test(l)).slice(0, 14).join('\n'));
}
