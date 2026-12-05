// IRWB-113 probe 02: the public barrel inventory.
//
// For every file outside src/framework (src/*, tools/, tests/, site-src/), every import of a
// src/framework module: the imported name, the symbol it resolves to (its defining file), the
// specifier it was imported through (normalized to a framework-relative path), and whether the
// import is type-only. Static imports, `export ... from`, `import * as X` (attributed by the
// property accesses on X), and `const { a, b } = await import('...')` are covered.
//
// Writes various/04-barrel-inventory.json and various/05-barrel-inventory.md; prints a summary.
// Run from the repository root: node <ticket>/scripts/02-barrel-inventory.mjs
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';

const ticket =
  'ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks';
const roots = ['src', 'tests', 'tools', 'site-src'];
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(?:ts|mjs|js)$/.test(p) && !p.endsWith('.d.ts') ? [p] : [];
  });
}
const files = roots.flatMap(walk).sort();
const opts = {
  allowJs: true,
  checkJs: false,
  allowImportingTsExtensions: true,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  target: ts.ScriptTarget.ES2022,
  skipLibCheck: true,
  noEmit: true,
};
const host = ts.createCompilerHost(opts);
host.resolveModuleNames = (names, containing) =>
  names.map(name => {
    let n = name;
    if (name.includes('/dist/')) n = name.replace('/dist/', '/src/');
    return ts.resolveModuleName(n, containing, opts, host).resolvedModule;
  });
const program = ts.createProgram(files, opts, host);
const checker = program.getTypeChecker();
const rel = p => path.relative(process.cwd(), p).replaceAll('\\', '/');
const area = p => (p.startsWith('src/') ? p.split('/').slice(0, 2).join('/') : p.split('/')[0]);
const inFw = p => p.startsWith('src/framework/');
function target(s) {
  const seen = new Set();
  while (s && s.flags & ts.SymbolFlags.Alias && !seen.has(s)) {
    seen.add(s);
    s = checker.getAliasedSymbol(s);
  }
  return s;
}
function resolveSpec(spec, from) {
  const r = host.resolveModuleNames([spec], from)[0];
  return r ? rel(r.resolvedFileName) : undefined;
}
const fwPath = file => file.replace(/^src\/framework\//, '').replace(/\.ts$/, '');

const rows = []; // { importer, area, spec, name, definition, typeOnly, how }
function record(importer, spec, sym, local, typeOnly, how) {
  const t = target(sym);
  const decl = t?.declarations?.find(d => inFw(rel(d.getSourceFile().fileName)));
  rows.push({
    importer,
    area: area(importer),
    spec,
    name: t?.getName() ?? local,
    importedAs: local,
    definition: decl ? fwPath(rel(decl.getSourceFile().fileName)) : '(unresolved)',
    typeOnly,
    how,
  });
}

for (const sf of program.getSourceFiles()) {
  const file = rel(sf.fileName);
  if (!files.includes(file) || inFw(file)) continue;
  const namespaces = new Map(); // local symbol -> spec
  const visit = n => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      const resolved = resolveSpec(n.moduleSpecifier.text, sf.fileName);
      if (resolved && inFw(resolved)) {
        const spec = fwPath(resolved);
        if (ts.isImportDeclaration(n) && n.importClause) {
          const c = n.importClause;
          const declTypeOnly = c.isTypeOnly;
          if (c.namedBindings && ts.isNamedImports(c.namedBindings))
            for (const e of c.namedBindings.elements)
              record(file, spec, checker.getSymbolAtLocation(e.name), e.name.text, declTypeOnly || e.isTypeOnly, 'import');
          if (c.namedBindings && ts.isNamespaceImport(c.namedBindings))
            namespaces.set(checker.getSymbolAtLocation(c.namedBindings.name), spec);
        }
        if (ts.isExportDeclaration(n)) {
          if (n.exportClause && ts.isNamedExports(n.exportClause))
            for (const e of n.exportClause.elements)
              record(file, spec, checker.getSymbolAtLocation(e.name), e.name.text, n.isTypeOnly || e.isTypeOnly, 're-export');
          else rows.push({ importer: file, area: area(file), spec, name: '*', importedAs: '*', definition: spec, typeOnly: false, how: 'export *' });
        }
      }
    }
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer) {
      // const C = await import('.../framework/x.js'): a namespace, attributed by property accesses on C.
      const init = ts.isAwaitExpression(n.initializer) ? n.initializer.expression : n.initializer;
      if (ts.isCallExpression(init) && init.expression.kind === ts.SyntaxKind.ImportKeyword && init.arguments.length === 1 && ts.isStringLiteral(init.arguments[0])) {
        const resolved = resolveSpec(init.arguments[0].text, sf.fileName);
        if (resolved && inFw(resolved)) namespaces.set(checker.getSymbolAtLocation(n.name), fwPath(resolved));
      }
    }
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer) {
      const init = ts.isAwaitExpression(n.initializer) ? n.initializer.expression : n.initializer;
      if (
        ts.isCallExpression(init) &&
        init.expression.kind === ts.SyntaxKind.ImportKeyword &&
        init.arguments.length === 1 &&
        ts.isStringLiteral(init.arguments[0])
      ) {
        const resolved = resolveSpec(init.arguments[0].text, sf.fileName);
        const imported = resolved && program.getSourceFile(path.resolve(resolved));
        const module = imported && checker.getSymbolAtLocation(imported);
        if (resolved && inFw(resolved) && module)
          for (const b of n.name.elements) {
            const name = (b.propertyName ?? b.name).getText(sf);
            const exp = checker.getExportsOfModule(module).find(x => x.getName() === name);
            if (exp) record(file, fwPath(resolved), exp, name, false, 'dynamic');
            else rows.push({ importer: file, area: area(file), spec: fwPath(resolved), name, importedAs: name, definition: '(not exported)', typeOnly: false, how: 'dynamic' });
          }
      }
    }
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression)) {
      const s = checker.getSymbolAtLocation(n.expression);
      if (s && namespaces.has(s)) record(file, namespaces.get(s), checker.getSymbolAtLocation(n.name), n.name.text, false, 'namespace');
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

// Aggregate: by defining symbol (definition#name), the specs used and importing areas.
const byName = new Map();
for (const r of rows) {
  const key = `${r.definition}#${r.name}`;
  if (!byName.has(key)) byName.set(key, { name: r.name, definition: r.definition, specs: new Set(), areas: {}, typeOnlyEverywhere: true });
  const e = byName.get(key);
  e.specs.add(r.spec);
  (e.areas[r.area] ??= new Set()).add(r.importer);
  if (!r.typeOnly) e.typeOnlyEverywhere = false;
}
const domainAreas = ['src/typed', 'src/tensor', 'src/workbench', 'src/labs', 'tools'];
const extraAreas = ['src/conformance', 'site-src', 'src/stdlib'];
const list = [...byName.values()]
  .map(e => ({
    ...e,
    specs: [...e.specs].sort(),
    areas: Object.fromEntries(Object.entries(e.areas).map(([a, s]) => [a, [...s].sort()])),
  }))
  .sort((a, b) => (a.definition + '#' + a.name).localeCompare(b.definition + '#' + b.name));
for (const e of list) {
  const as = Object.keys(e.areas);
  e.domain = as.some(a => domainAreas.includes(a));
  e.extra = as.some(a => extraAreas.includes(a));
  e.testsOnly = as.every(a => a === 'tests');
}
const specCounts = {};
for (const r of rows) {
  const k = `${r.area}\t${r.spec}`;
  specCounts[k] = (specCounts[k] ?? 0) + 1;
}
const importersOutside = new Set(rows.filter(r => r.area !== 'tests').map(r => r.importer));
const domainNames = list.filter(e => e.domain);
const extraOnly = list.filter(e => !e.domain && e.extra);
const testsOnly = list.filter(e => e.testsOnly);
fs.writeFileSync(`${ticket}/various/04-barrel-inventory.json`, JSON.stringify({ rows, names: list, specCounts }, null, 2) + '\n');

const esc = s => String(s).replaceAll('|', '\\|');
const areaText = a =>
  Object.entries(a)
    .map(([k, v]) => `${k} (${v.length})`)
    .join(', ');
const md = [
  '# Public barrel inventory (IRWB-113 probe 02)',
  '',
  `Rows: ${rows.length} import bindings of src/framework symbols from ${new Set(rows.map(r => r.importer)).size} files outside src/framework (${importersOutside.size} of them outside tests/).`,
  `Distinct framework symbols imported: ${list.length}. By a domain area (${domainAreas.join(', ')}): ${domainNames.length}. Only by ${extraAreas.join(', ')}: ${extraOnly.length}. Only by tests: ${testsOnly.length}.`,
  '',
  '## Names imported by the domain areas',
  '',
  '| Name | Defined in | Imported through | Importing areas (files) | Type only |',
  '|---|---|---|---|---|',
  ...domainNames.map(e => `| ${esc(e.name)} | ${e.definition} | ${e.specs.join(', ')} | ${areaText(e.areas)} | ${e.typeOnlyEverywhere ? 'yes' : ''} |`),
  '',
  '## Names imported only by src/conformance, site-src or src/stdlib (not by a domain area)',
  '',
  '| Name | Defined in | Imported through | Importing areas (files) |',
  '|---|---|---|---|',
  ...extraOnly.map(e => `| ${esc(e.name)} | ${e.definition} | ${e.specs.join(', ')} | ${areaText(e.areas)} |`),
  '',
  '## Names imported only by tests',
  '',
  '| Name | Defined in | Imported through | Test files |',
  '|---|---|---|---|',
  ...testsOnly.map(e => `| ${esc(e.name)} | ${e.definition} | ${e.specs.join(', ')} | ${e.areas.tests.length} |`),
  '',
  '## Specifiers by area (import bindings)',
  '',
  '| Area | Specifier | Bindings |',
  '|---|---|---:|',
  ...Object.entries(specCounts)
    .sort()
    .map(([k, v]) => `| ${k.split('\t')[0]} | ${k.split('\t')[1]} | ${v} |`),
];
fs.writeFileSync(`${ticket}/various/05-barrel-inventory.md`, md.join('\n') + '\n');
console.log(
  JSON.stringify(
    {
      bindings: rows.length,
      importingFiles: new Set(rows.map(r => r.importer)).size,
      symbols: list.length,
      domain: domainNames.length,
      domainValues: domainNames.filter(e => !e.typeOnlyEverywhere).length,
      domainTypesOnly: domainNames.filter(e => e.typeOnlyEverywhere).length,
      extraOnly: extraOnly.map(e => e.name),
      testsOnly: testsOnly.length,
      unresolved: rows.filter(r => r.definition.startsWith('(')).map(r => `${r.importer}:${r.name}:${r.definition}`),
      exportStar: rows.filter(r => r.how === 'export *').map(r => `${r.importer} <- ${r.spec}`),
    },
    null,
    2,
  ),
);
