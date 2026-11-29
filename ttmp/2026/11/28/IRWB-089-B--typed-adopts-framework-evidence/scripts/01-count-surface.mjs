import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function* tsFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* tsFiles(path);
    else if (path.endsWith('.ts')) yield path;
  }
}

function measure(paths) {
  let lines = 0;
  let exports = 0;
  for (const path of paths) {
    const source = readFileSync(path, 'utf8');
    lines += source.split('\n').length - 1;
    const names = new Set();
    for (const match of source.matchAll(
      /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
    ))
      names.add(match[1]);
    for (const match of source.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
      for (const part of match[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/).pop().replace(/^type\s+/, '');
        if (name) names.add(name);
      }
    exports += names.size;
  }
  return { lines, exports };
}

for (const domain of ['framework', 'typed', 'tensor'])
  console.log(domain, measure(tsFiles(`src/${domain}`)));
for (const path of process.argv.slice(2)) console.log(path, measure([path]));
