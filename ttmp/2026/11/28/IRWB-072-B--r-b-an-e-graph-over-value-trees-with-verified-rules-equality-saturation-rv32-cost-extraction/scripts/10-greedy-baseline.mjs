#!/usr/bin/env node
// IRWB-072-B: the simplest alternative to equality saturation, measured. A directed rule table written from the
// same hot shapes (constants moved outward and folded, common factors taken out, shift amounts reduced), applied
// first-match by the existing table machinery (`tableBody`), in the places where the +egraph pipelines run eqsat.
// The pass and its rules exist only in this script. Each rule is verified with verifyAlgebraRule first.
//   node 10-greedy-baseline.mjs <pipeline> <out.json> [project...]
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectIds, projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');
const { measure } = await imp('dist/typed/strategies.js');
const { PIPELINES, typedPass, simplify } = await imp('dist/typed/passes.js');
const { tableBody } = await imp('dist/typed/rules/compile.js');
const { rule, op, v, kv, c, same, ruleText } = await imp('dist/typed/rules/form.js');
const { ALGEBRA_RULES } = await imp('dist/typed/rules/algebra.js');
const { verifyAlgebraRule } = await imp('dist/typed/rules/decide.js');

const K = (...names) => Object.fromEntries(names.map(n => [n, 'i32']));
const ev = (o, ...args) => c({ eval: o, args });
const pure = (...names) => ({ where: names.map(n => ({ pure: n })) });
const fromAlgebra = name => ALGEBRA_RULES.rules.find(r => r.name === name);
// a common factor in each of the four operand positions: a first-match table has no commutativity to lean on
const factor = (m, a) => [
  rule(`${m}-${a}-factor-rr`, K('x', 'y', 'z'), op(a, op(m, v('x'), v('z')), op(m, v('y'), same('z'))), op(m, op(a, v('x'), v('y')), v('z')), pure('z')),
  rule(`${m}-${a}-factor-ll`, K('x', 'y', 'z'), op(a, op(m, v('z'), v('x')), op(m, same('z'), v('y'))), op(m, v('z'), op(a, v('x'), v('y'))), pure('z')),
  rule(`${m}-${a}-factor-lr`, K('x', 'y', 'z'), op(a, op(m, v('z'), v('x')), op(m, v('y'), same('z'))), op(m, v('z'), op(a, v('x'), v('y'))), pure('z', 'x', 'y')),
  rule(`${m}-${a}-factor-rl`, K('x', 'y', 'z'), op(a, op(m, v('x'), v('z')), op(m, same('z'), v('y'))), op(m, op(a, v('x'), v('y')), v('z')), pure('z', 'x', 'y')),
];
const DIRECTED = [
  rule('add-const-assoc', K('x', 'a', 'b'), op('add', op('add', v('x'), kv('a')), kv('b')), op('add', v('x'), ev('add', 'a', 'b'))),
  rule('shl-add-const', K('x', 'a', 'k'), op('shl', op('add', v('x'), kv('a')), kv('k')), op('add', op('shl', v('x'), v('k')), ev('shl', 'a', 'k')), pure('k')),
  rule('mul-add-const', K('x', 'a', 'b'), op('mul', op('add', v('x'), kv('a')), kv('b')), op('add', op('mul', v('x'), v('b')), ev('mul', 'a', 'b')), pure('b')),
  rule('mul-sub-const', K('x', 'a', 'b'), op('mul', op('sub', v('x'), kv('a')), kv('b')), op('sub', op('mul', v('x'), v('b')), ev('mul', 'a', 'b')), pure('b')),
  rule('sub-const-add', K('c', 'y', 'd'), op('sub', kv('c'), op('add', v('y'), kv('d'))), op('sub', ev('sub', 'c', 'd'), v('y'))),
  rule('sub-const-sub', K('c', 'y', 'd'), op('sub', kv('c'), op('sub', v('y'), kv('d'))), op('sub', ev('add', 'c', 'd'), v('y'))),
  ...['shl-amount-32', 'shr-amount-32', 'shru-amount-32', 'xor-self', 'and-self', 'or-self'].map(fromAlgebra),
  ...factor('and', 'xor'),
  ...factor('and', 'or'),
  ...factor('mul', 'add'),
];
let sound = true;
for (const r of DIRECTED) {
  const e = verifyAlgebraRule(r, { random: 20000, maxW8: 65536 });
  if (e.verdict !== 'sound') sound = false;
  console.error(`${r.name.padEnd(20)} ${(e.verdict === 'sound' ? e.strength : 'UNSOUND ' + (e.reason ?? JSON.stringify(e.counterexample))).padEnd(10)} ${ruleText(r)}`);
}
if (!sound) throw new Error('a directed rule is unsound');
const firings = new Map();
const greedy = typedPass({ ...simplify.typed, name: 'algebra-greedy', about: 'a directed algebra table, first match', body: tableBody(DIRECTED, firings, 'directed') });

const [pipe, outFile, ...only] = process.argv.slice(2);
const names = PIPELINES[`${pipe}+egraph`];
const out = { variant: `${pipe}+greedy`, passes: names.map(n => (n === 'eqsat' ? 'algebra-greedy x3' : n)), params: {}, projects: {} };
for (const id of only.length ? only : projectIds()) {
  const row = { rejected: [], checks: [], edits: [], stats: { regions: 0, rewritten: 0, saturated: 0, hitNodes: 0, hitIterations: 0, nodes: 0, ms: 0 }, eqsatApplyMs: 0 };
  try {
    const p = Program.fromProject(projectSource(id, projectFiles(id)));
    const t0 = performance.now();
    for (const name of names) {
      // up to three applications where eqsat runs once: a first-match walk is one bottom-up pass
      for (let i = 0; i < (name === 'eqsat' ? 3 : 1); i++) {
        try {
          const r = await p.apply(name === 'eqsat' ? greedy : name);
          if (!r.changed) break;
        } catch (e) {
          if (e.code !== 'contractRejected') throw e;
          row.rejected.push(`${name}: ${e.message.split('\n')[0]}`);
          break;
        }
      }
    }
    row.ms = Math.round(performance.now() - t0);
    const m = s => measure(p, p.artifact(), s);
    const a = m({ count: 10, seed: 7 }), b = m({ count: 20, seed: 1103 });
    Object.assign(row, { instructions: a.instructions, heldout: b.instructions, limited: a.limited + b.limited, bytes: a.bytes });
    for (const r of p.revisions.slice(1))
      for (const e of r.edits) {
        if (e.kind !== 'replace') continue;
        const steps = r.derivation?.steps ?? [];
        row.edits.push({ pass: r.pass, stmt: e.stmt, rules: [...new Set((e.steps ?? []).map(i => steps[i]?.by).filter(b => b && b.rule).map(b => `${b.table}/${b.rule}`))] });
      }
  } catch (e) {
    row.error = String(e.message).slice(0, 300);
  }
  out.projects[id] = row;
  console.error(`${out.variant} ${id}: ${row.error ?? `${row.instructions} / ${row.heldout}, ${row.ms} ms${row.rejected.length ? ', REJECTED ' + row.rejected.join('; ') : ''}`}`);
}
out.firings = Object.fromEntries(firings);
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(`${out.variant}: instructions ${Object.values(out.projects).reduce((n, r) => n + (r.instructions ?? 0), 0)}, held-out ${Object.values(out.projects).reduce((n, r) => n + (r.heldout ?? 0), 0)}; firings ${JSON.stringify(out.firings)}`);
