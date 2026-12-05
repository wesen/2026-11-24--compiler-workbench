// IRWB-079 probe 01: which exports of src/framework and src/stdlib have a user outside their own layer?
// Reads source text only (no code is run). For every `export` name in src/framework/** and src/stdlib/**,
// count the files that mention the name as a word in: the other framework files, src/stdlib, src/typed,
// src/tensor, src/workbench, src/labs, src/conformance, tests/, tools/.
// Usage: node 01-export-usage.mjs [--json]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = new URL('../../../../../../', import.meta.url).pathname;
const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|mjs|js)$/.test(name)) out.push(p);
  }
  return out;
};
const areas = {
  framework: walk(join(root, 'src/framework')),
  stdlib: walk(join(root, 'src/stdlib')),
  typed: walk(join(root, 'src/typed')),
  tensor: walk(join(root, 'src/tensor')),
  workbench: walk(join(root, 'src/workbench')),
  labs: walk(join(root, 'src/labs')),
  conformance: walk(join(root, 'src/conformance')),
  tests: walk(join(root, 'tests')),
  tools: walk(join(root, 'tools')),
};
const text = new Map();
for (const files of Object.values(areas)) for (const f of files) text.set(f, readFileSync(f, 'utf8'));
const exportsOf = file => {
  const names = new Set();
  const src = text.get(file);
  for (const m of src.matchAll(
    /^export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|const|let|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm,
  ))
    names.add(m[1]);
  for (const m of src.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm))
    for (const part of m[1].split(',')) {
      const n = part.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, '').trim();
      if (n) names.add(n);
    }
  return names;
};
const rows = [];
for (const layer of ['framework', 'stdlib']) {
  for (const file of areas[layer]) {
    for (const name of exportsOf(file)) {
      const re = new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`);
      const users = {};
      for (const [area, files] of Object.entries(areas)) {
        let n = 0;
        for (const f of files) if (f !== file && re.test(text.get(f))) n++;
        users[area] = n;
      }
      rows.push({ layer, file: relative(root, file), name, users });
    }
  }
}
const domains = r => r.users.typed + r.users.tensor;
const outside = r =>
  Object.entries(r.users)
    .filter(([a]) => a !== r.layer)
    .reduce((s, [, n]) => s + n, 0);
if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
else {
  for (const layer of ['framework', 'stdlib']) {
    const mine = rows.filter(r => r.layer === layer);
    const noDomain = mine.filter(r => domains(r) === 0);
    const oneDomain = mine.filter(r => (r.users.typed > 0) !== (r.users.tensor > 0));
    const both = mine.filter(r => r.users.typed > 0 && r.users.tensor > 0);
    const testsOnly = mine.filter(r => outside(r) > 0 && outside(r) === r.users.tests);
    const nobody = mine.filter(r => outside(r) === 0 && r.users[layer] === 0);
    console.log(`\n== ${layer}: ${mine.length} exported names`);
    console.log(`used by both domains: ${both.length}`);
    console.log(`used by exactly one domain: ${oneDomain.length}`);
    console.log(`used by neither domain: ${noDomain.length}`);
    console.log(`  of those, used outside the layer only by tests: ${testsOnly.length}`);
    console.log(`  of those, mentioned by no other file at all: ${nobody.length}`);
    const byFile = new Map();
    for (const r of mine) {
      const e = byFile.get(r.file) ?? { total: 0, both: 0, one: 0, none: 0 };
      e.total++;
      if (r.users.typed > 0 && r.users.tensor > 0) e.both++;
      else if (domains(r) > 0) e.one++;
      else e.none++;
      byFile.set(r.file, e);
    }
    console.log('file\ttotal\tboth\tone\tneither');
    for (const [f, e] of [...byFile].sort()) console.log(`${f}\t${e.total}\t${e.both}\t${e.one}\t${e.none}`);
    console.log('\nnames mentioned by no other file:', nobody.map(r => `${r.name} (${r.file})`).join(', '));
    console.log(
      '\nnames used only by tests:',
      testsOnly.map(r => `${r.name} (${r.file.replace(/^src\//, '')})`).join(', '),
    );
  }
}
