#!/usr/bin/env node
// IRWB-100-A probe 05: exported names of src/framework at two git revisions, by c0-laws' rule (declarations and
// export lists, unique per file), and the names added and removed per file.
//   node 05-names-diff.mjs [from=p2-base] [to=HEAD]        (run inside the repository)
import { execFileSync } from 'node:child_process';
const [from = 'p2-base', to = 'HEAD'] = process.argv.slice(2);
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
function names(rev) {
  const out = new Map();
  for (const f of git('ls-tree', '-r', '--name-only', rev, 'src/framework').split('\n').filter(f => f.endsWith('.ts'))) {
    const s = git('show', `${rev}:${f}`);
    const set = new Set();
    for (const m of s.matchAll(
      /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
    ))
      set.add(m[1]);
    for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
      for (const part of m[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, '');
        if (name) set.add(name);
      }
    out.set(f, set);
  }
  return out;
}
const a = names(from), b = names(to);
const count = m => [...m.values()].reduce((n, s) => n + s.size, 0);
console.log(`${from}: ${count(a)} names; ${to}: ${count(b)} names`);
for (const f of new Set([...a.keys(), ...b.keys()])) {
  const x = a.get(f) ?? new Set(), y = b.get(f) ?? new Set();
  const added = [...y].filter(n => !x.has(n)), removed = [...x].filter(n => !y.has(n));
  if (added.length || removed.length) console.log(`${f}: +[${added.join(', ')}] -[${removed.join(', ')}]`);
}
