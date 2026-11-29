#!/usr/bin/env node
// IRWB-097-B lane K4: the two numbers the lane reports (design-doc/01, "Evidence").
//   node scripts/02-surface.mjs [label]
// Exported names of src/framework, counted exactly as tests/framework/c0-laws.test.mjs counts them (a declaration's
// name, or a name in an `export { ... }` list, unique per file); and lines of src/framework (every .ts file, `wc -l`
// semantics: the number of newline characters).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const label = process.argv[2] ?? 'before';
const files = [];
const walk = d => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith('.ts')) files.push(p);
  }
};
walk('src/framework');
let count = 0,
  lines = 0;
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  lines += (s.match(/\n/g) ?? []).length;
  const names = new Set();
  for (const m of s.matchAll(
    /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
  ))
    names.add(m[1]);
  for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const name = part
        .trim()
        .split(/\s+as\s+/)
        .pop()
        ?.replace(/^type\s+/, '');
      if (name) names.add(name);
    }
  count += names.size;
}
console.log(JSON.stringify({ label, files: files.length, exportedNames: count, lines }, null, 2));
