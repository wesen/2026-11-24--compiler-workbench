// IRWB-116-A: the lane's numbers. Run from the worktree root: node <ticket>/scripts/01-measures.mjs
//   - exported names by c0-laws.test.mjs's rule today (declarations and export { } lists, per file)
//   - framework declarations by guide section 5.3's rule (export const|let|function|class|interface|type|enum,
//     counted once, not re-export lists, not index.ts files)
//   - the public barrel's size (src/framework/index.ts's export lists), when it exists
//   - lines of src/framework + src/typed + src/tensor (*.ts, as `find ... | xargs cat | wc -l`)
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const walk = d =>
  readdirSync(d).flatMap(n => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : [];
  });
const DECL =
  /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm;
const LIST = /^export\s+(?:type\s+)?\{([^}]*)\}/gm;
const listNames = s =>
  [...s.matchAll(LIST)].flatMap(m =>
    m[1]
      .split(',')
      .map(p => p.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, ''))
      .filter(Boolean),
  );

const fw = walk('src/framework');
let old = 0;
const decls = new Set();
for (const f of fw) {
  const s = readFileSync(f, 'utf8');
  const names = new Set([...s.matchAll(DECL)].map(m => m[1]));
  for (const n of listNames(s)) names.add(n);
  old += names.size;
  if (basename(f) !== 'index.ts') for (const m of s.matchAll(DECL)) decls.add(`${f}\0${m[1]}`);
}
const barrel = 'src/framework/index.ts';
const barrelSize = existsSync(barrel) ? new Set(listNames(readFileSync(barrel, 'utf8'))).size : undefined;
const lines = dir => walk(dir).reduce((n, f) => n + readFileSync(f, 'utf8').split('\n').length - 1, 0);
const [a, b, c] = ['src/framework', 'src/typed', 'src/tensor'].map(lines);
console.log(`exported names (c0-laws rule today): ${old}`);
console.log(`framework declarations (guide 5.3 rule): ${decls.size}`);
console.log(`public barrel: ${barrelSize ?? 'absent'}`);
console.log(`lines: framework ${a} + typed ${b} + tensor ${c} = ${a + b + c}`);
