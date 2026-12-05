// exported names of src/framework at a git revision, by the c0-laws rule (a copy of IRWB-099 probe 03's namesOf)
import { execFileSync } from 'node:child_process';
const [repo, rev] = process.argv.slice(2);
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 1 << 28 });
const files = git('ls-tree', '-r', '--name-only', rev, 'src/framework').split('\n').filter(f => f.endsWith('.ts'));
const namesOf = s => {
  const names = new Set();
  for (const m of s.matchAll(/^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of s.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) { const name = part.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, ''); if (name) names.add(name); }
  return names;
};
for (const f of files) for (const n of namesOf(git('show', `${rev}:${f}`))) console.log(`${f} ${n}`);
