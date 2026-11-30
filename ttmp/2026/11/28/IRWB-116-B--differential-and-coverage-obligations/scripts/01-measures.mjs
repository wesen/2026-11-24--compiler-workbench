import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, basename } from 'node:path';

const declaration = /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm;
const lists = s => [...s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)].flatMap(m =>
  m[1].split(',').map(part => part.trim().split(/\s+as\s+/).pop().replace(/^type\s+/, '')).filter(Boolean));
function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? sources(path) : path.endsWith('.ts') ? [path] : [];
  });
}
let declarations = 0, old = 0, total = 0;
for (const dir of ['framework', 'typed', 'tensor']) {
  let lines = 0;
  for (const file of sources(join('src', dir))) {
    const s = readFileSync(file, 'utf8');
    lines += s.split('\n').length - 1;
    if (dir !== 'framework') continue;
    const names = new Set([...s.matchAll(declaration)].map(m => m[1]));
    if (basename(file) !== 'index.ts') declarations += names.size;
    old += new Set([...names, ...lists(s)]).size;
  }
  console.log(dir, lines);
  total += lines;
}
const barrel = 'src/framework/index.ts';
console.log({ total, declarations, old, barrel: existsSync(barrel) ? lists(readFileSync(barrel, 'utf8')).length : 'absent' });
