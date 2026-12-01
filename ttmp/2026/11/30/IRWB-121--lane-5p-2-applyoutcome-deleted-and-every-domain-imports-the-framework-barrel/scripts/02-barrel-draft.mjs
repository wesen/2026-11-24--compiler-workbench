// IRWB-113 probe 04 copied into IRWB-121 (5P-2): a draft of the public barrel, and what 5P costs in lines.
//
// Reads probe 02's inventory (various/04-barrel-inventory.json; run probe 02 first). For every framework symbol a
// domain area imports (src/typed, src/tensor, src/workbench, src/labs, src/conformance, tools/, site-src/), it
// decides whether the symbol is a value or only a type (with the TypeScript checker), groups the names by their
// defining module, flags the names two modules export, and writes a draft `index.ts` with `export { … } from` and
// `export type { … } from` lists into various/06-barrel-draft.ts (NOT into src/). It formats the draft with the
// repository's prettier and counts its lines. Then, per importing file outside tests/, it counts the lines the
// file's framework import declarations span today, and the lines of the one import from the barrel that would
// replace them (formatted by prettier), so the lines measure of 5P can be estimated.
//
// Run from the repository root: node <ticket>/scripts/02-barrel-draft.mjs
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ticket =
  'ttmp/2026/11/30/IRWB-121--lane-5p-2-applyoutcome-deleted-and-every-domain-imports-the-framework-barrel';
const inv = JSON.parse(fs.readFileSync(`${ticket}/various/04-barrel-inventory.json`, 'utf8'));
const domainAreas = new Set(['src/typed', 'src/tensor', 'src/workbench', 'src/labs', 'src/conformance', 'tools', 'site-src']);

// value or type: ask the checker about each defining module's export
const fwFiles = [];
const walk = d => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.ts')) fwFiles.push(p);
  }
};
walk('src/framework');
const program = ts.createProgram(fwFiles, { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022, noEmit: true, skipLibCheck: true });
const checker = program.getTypeChecker();
const isValue = new Map(); // "module#name" -> boolean
for (const sf of program.getSourceFiles()) {
  const rel = path.relative(process.cwd(), sf.fileName).replaceAll('\\', '/');
  if (!rel.startsWith('src/framework/')) continue;
  const mod = checker.getSymbolAtLocation(sf);
  if (!mod) continue;
  const key = rel.replace(/^src\/framework\//, '').replace(/\.ts$/, '');
  for (const exp of checker.getExportsOfModule(mod)) {
    let s = exp;
    if (s.flags & ts.SymbolFlags.Alias) s = checker.getAliasedSymbol(s);
    isValue.set(`${key}#${exp.getName()}`, !!(s.flags & ts.SymbolFlags.Value));
  }
}

const names = inv.names.filter(e => Object.keys(e.areas).some(a => domainAreas.has(a)));
const byName = new Map();
for (const e of names) (byName.get(e.name) ?? byName.set(e.name, []).get(e.name)).push(e.definition);
const collisions = [...byName].filter(([, defs]) => defs.length > 1);
const byModule = new Map();
for (const e of names) {
  const m = byModule.get(e.definition) ?? byModule.set(e.definition, { values: [], types: [] }).get(e.definition);
  const value = isValue.get(`${e.definition}#${e.name}`);
  const clash = byName.get(e.name).length > 1;
  const local = clash ? `${e.name} as ${e.name}_${e.definition.replace(/\W/g, '_')}` : e.name;
  (value ? m.values : m.types).push(local);
}
const out = [
  '// DRAFT (IRWB-113 probe 04): the public barrel as the domains import it at c6fa016. Not part of src/.',
  '// Names two modules export are aliased with their module as a suffix until a lane renames one of them.',
];
for (const [mod, { values, types }] of [...byModule].sort()) {
  if (values.length) out.push(`export { ${values.sort().join(', ')} } from './${mod}.js';`);
  if (types.length) out.push(`export type { ${types.sort().join(', ')} } from './${mod}.js';`);
}
const draft = `${ticket}/various/06-barrel-draft.ts`;
fs.writeFileSync(draft, out.join('\n') + '\n');
// IRWB-121: this worktree has no node_modules of its own; the checkout above it has one. Resolve prettier there.
const prettier = (() => {
  for (let dir = process.cwd(); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error('prettier not found above ' + process.cwd());
})();
const format = (text, file = 'x.ts') => execFileSync(prettier, ['--stdin-filepath', file], { input: text, encoding: 'utf8' });
const formatted = format(fs.readFileSync(draft, 'utf8'), draft);
fs.writeFileSync(draft, formatted);

// lines per importing file: today's framework import declarations against one barrel import
const rows = inv.rows.filter(r => r.area !== 'tests');
const files = [...new Set(rows.map(r => r.importer))].sort();
let before = 0,
  after = 0;
const perArea = {};
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  let spanned = 0;
  const bound = new Map(); // local name -> type only
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) && !ts.isExportDeclaration(st)) continue;
    const spec = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? st.moduleSpecifier.text : '';
    if (!/framework\//.test(spec) || !spec.startsWith('.')) continue;
    if (ts.isExportDeclaration(st)) continue; // the two re-exports in typed/backend/index.ts stay as they are
    const a = sf.getLineAndCharacterOfPosition(st.getStart(sf)).line,
      b = sf.getLineAndCharacterOfPosition(st.getEnd()).line;
    spanned += b - a + 1;
    const c = st.importClause;
    if (c?.namedBindings && ts.isNamedImports(c.namedBindings))
      for (const e of c.namedBindings.elements)
        bound.set(e.getText(sf).replace(/^type\s+/, ''), c.isTypeOnly || e.isTypeOnly);
  }
  if (!spanned) continue; // dynamic imports (tools) or namespace imports: counted as one line each below
  const depth = path.relative(path.dirname(file), 'src/framework/index.js').replaceAll('\\', '/');
  const spec = depth.startsWith('.') ? depth : './' + depth;
  const allTypes = [...bound.values()].every(Boolean);
  const list = [...bound].sort(([x], [y]) => x.localeCompare(y)).map(([n, t]) => (t && !allTypes ? `type ${n}` : n));
  const one = `import ${allTypes ? 'type ' : ''}{ ${list.join(', ')} } from '${spec}';\n`;
  const merged = format(one, file).trimEnd().split('\n').length;
  before += spanned;
  after += merged;
  const ar = file.startsWith('src/') ? file.split('/').slice(0, 2).join('/') : file.split('/')[0];
  const p = (perArea[ar] ??= { files: 0, before: 0, after: 0 });
  p.files++;
  p.before += spanned;
  p.after += merged;
}
const draftLines = formatted.trimEnd().split('\n').length;
// the per-name table the guide prints (section 3.2): name, value or type, the specifiers used today, importing areas
const table = names.map(e => ({
  name: e.name,
  module: e.definition,
  value: !!isValue.get(`${e.definition}#${e.name}`),
  through: e.specs,
  areas: Object.fromEntries(Object.entries(e.areas).map(([a, f]) => [a, f.length])),
}));
fs.writeFileSync(`${ticket}/various/07-barrel-names.json`, JSON.stringify(table, null, 1) + '\n');
console.log(
  JSON.stringify(
    {
      barrelNames: names.length,
      values: names.filter(e => isValue.get(`${e.definition}#${e.name}`)).length,
      typesOnly: names.filter(e => !isValue.get(`${e.definition}#${e.name}`)).length,
      modules: byModule.size,
      collisions: collisions.map(([n, d]) => `${n}: ${d.join(' / ')}`),
      draft,
      draftLinesFormatted: draftLines,
      importLinesToday: before,
      importLinesWithBarrel: after,
      perArea,
    },
    null,
    2,
  ),
);
