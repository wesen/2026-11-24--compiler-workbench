// Exported-name count of src/framework at a git revision, by the rule of tests/framework/c0-laws.test.mjs
// (exportedNames), plus physical lines of src/framework/**/*.ts. Reads blobs with git; touches no files.
// Usage (repository root): node <ticket>/scripts/02-names-at.mjs [rev ...]   (default: k-merged HEAD)
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 });
function names(s) {
  const found = new Set();
  for (const m of s.matchAll(
    /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
  ))
    found.add(m[1]);
  for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const name = part
        .trim()
        .split(/\s+as\s+/)
        .pop()
        ?.replace(/^type\s+/, '');
      if (name) found.add(name);
    }
  return found;
}
const revs = process.argv.slice(2);
for (const rev of revs.length ? revs : ['k-merged', 'HEAD']) {
  const files = git('ls-tree', '-r', '--name-only', rev, '--', 'src/framework')
    .split('\n')
    .filter(f => f.endsWith('.ts'));
  let count = 0,
    lines = 0;
  const strategy = {};
  for (const f of files) {
    const s = git('show', `${rev}:${f}`);
    const n = names(s);
    count += n.size;
    lines += s.split('\n').length - (s.endsWith('\n') ? 1 : 0);
    if (f.startsWith('src/framework/strategy/')) strategy[f.slice('src/framework/strategy/'.length)] = n.size;
  }
  console.log(`${rev}: exported names ${count}, TypeScript lines ${lines}, strategy/ ${JSON.stringify(strategy)}`);
}
