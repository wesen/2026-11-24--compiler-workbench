import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../../../../../src', import.meta.url));
const files = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : path.endsWith('.ts') ? [path] : [];
  });
const declarations = source =>
  [
    ...source.matchAll(
      /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|function\*?|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
    ),
  ].map(match => match[1]);
const listed = source =>
  [...source.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)].flatMap(match =>
    match[1]
      .split(',')
      .map(part =>
        part
          .trim()
          .split(/\s+as\s+/)
          .at(-1)
          .replace(/^type\s+/, ''),
      )
      .filter(Boolean),
  );
const lines = source => source.split('\n').length - 1; // Same convention as wc -l.

const barrel = join(src, 'framework', 'index.ts');
const framework = files(join(src, 'framework'));
let oldCount = 0;
let declarationCount = 0;
for (const path of framework) {
  const source = readFileSync(path, 'utf8');
  const names = declarations(source);
  oldCount += new Set([...names, ...listed(source)]).size;
  if (!path.endsWith('/index.ts')) declarationCount += new Set(names).size;
}
const barrelSource = existsSync(barrel) ? readFileSync(barrel, 'utf8') : undefined;
const domainLines = Object.fromEntries(
  ['framework', 'typed', 'tensor'].map(domain => [
    domain,
    files(join(src, domain)).reduce((sum, path) => sum + lines(readFileSync(path, 'utf8')), 0),
  ]),
);
const total = Object.values(domainLines).reduce((sum, count) => sum + count, 0);
console.log(
  JSON.stringify(
    {
      declarations: declarationCount,
      oldExportedNames: oldCount,
      publicBarrelNames: barrelSource === undefined ? null : listed(barrelSource).length,
      lines: domainLines,
      total,
      totalWithoutBarrel: total - (barrelSource === undefined ? 0 : lines(barrelSource)),
    },
    null,
    2,
  ),
);
