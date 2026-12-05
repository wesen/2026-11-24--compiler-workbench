#!/usr/bin/env node
// IRWB-099 probe 03: exported names of src/framework per file, by the rule of tests/framework/c0-laws.test.mjs
// (exportedNames, lines 211-241), and the lines of src/framework, src/typed and src/tensor; with --names, the names.
//   node 03-surface-by-file.mjs [--names] [file-substring ...]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../../../..');
const args = process.argv.slice(2);
const showNames = args.includes('--names');
const filters = args.filter(a => a !== '--names');
const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts')) out.push(p);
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
let total = 0;
for (const f of walk(resolve(root, 'src/framework')).sort()) {
  const names = namesOf(readFileSync(f, 'utf8'));
  total += names.size;
  const rel = relative(root, f);
  if (filters.length && !filters.some(x => rel.includes(x))) continue;
  console.log(`${String(names.size).padStart(4)}  ${rel}${showNames ? '  ' + [...names].join(' ') : ''}`);
}
console.log(`total exported names in src/framework: ${total}`);
const lines = d => walk(resolve(root, d)).reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').length - 1, 0);
const [fw, ty, te] = ['src/framework', 'src/typed', 'src/tensor'].map(lines);
console.log(`lines: src/framework ${fw}, src/typed ${ty}, src/tensor ${te}, total ${fw + ty + te}`);
