// IRWB-108 probe 04: the exported names of the framework files phase 3 touches (the rule of
// tests/framework/c0-laws.test.mjs, exportedNames), the total, the three line counts, and for each name in those files
// where outside src/framework it is mentioned (a word match over src/, tools/ and tests/; a lead, not a census).
//   node 04-surface-of-phase-3-files.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
const namesOf = s => {
  const names = new Set();
  for (const m of s.matchAll(/^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, '');
      if (name) names.add(name);
    }
  return names;
};
const framework = walk(join(root, 'src/framework')).filter(p => p.endsWith('.ts'));
let total = 0;
for (const f of framework) total += namesOf(readFileSync(f, 'utf8')).size;
const lines = dir => walk(join(root, dir)).filter(p => p.endsWith('.ts')).reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').length - 1, 0);
const [fw, ty, tx] = ['src/framework', 'src/typed', 'src/tensor'].map(lines);
console.log(`exported names in src/framework: ${total}`);
console.log(`lines: framework ${fw} + typed ${ty} + tensor ${tx} = ${fw + ty + tx}`);

const outside = [...walk(join(root, 'src')).filter(p => !p.includes('/src/framework/') && p.endsWith('.ts')), ...walk(join(root, 'tools')).filter(p => p.endsWith('.mjs')), ...walk(join(root, 'tests')).filter(p => p.endsWith('.mjs'))]
  .map(p => [p.replace(root + '/', ''), readFileSync(p, 'utf8')]);
const phase3 = ['core/runtime.ts', 'core/types.ts', 'core/records.ts', 'core/query.ts', 'core/data.ts', 'contracts/analysis-manager.ts', 'contracts/differential.ts', 'contracts/registry.ts', 'contracts/definitions.ts', 'contracts/types.ts', 'check/evidence.ts', 'check/application.ts', 'passes/define-pass.ts', 'strategy/chain.ts'];
for (const rel of phase3) {
  const file = join(root, 'src/framework', rel);
  const src = readFileSync(file, 'utf8');
  const names = [...namesOf(src)];
  console.log(`\n${rel}: ${names.length} names, ${src.split('\n').length - 1} lines`);
  for (const n of names) {
    const re = new RegExp(`\\b${n}\\b`);
    const where = { src: 0, tools: 0, tests: 0 };
    for (const [p, text] of outside) if (re.test(text)) where[p.split('/')[0]]++;
    console.log(`  ${n.padEnd(28)} files outside the framework: src ${where.src}, tools ${where.tools}, tests ${where.tests}`);
  }
}
