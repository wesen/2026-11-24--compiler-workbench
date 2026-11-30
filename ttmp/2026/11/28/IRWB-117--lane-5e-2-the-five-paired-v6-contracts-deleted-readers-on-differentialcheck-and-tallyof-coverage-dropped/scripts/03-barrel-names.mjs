// IRWB-117: which framework names the domains import, against the public barrel. Run from the worktree root:
//   node <ticket>/scripts/03-barrel-names.mjs
// The rule is public-api.test.mjs's last test (named imports and awaited destructured dynamic imports, by the
// imported name), applied to every import whose path contains /framework/ (the domains do not import the barrel
// yet: that is 5P-2), over src/typed, src/tensor, src/workbench, src/labs, src/conformance, tools, site-src.
// Prints the names imported but not in the barrel, and the names in the barrel no domain imports.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const files = dir =>
  readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const f = path.join(dir, e.name);
    return e.isDirectory() ? files(f) : /\.(?:ts|js|mjs)$/.test(f) ? [f] : [];
  });
const parse = f => ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);
const names = new Map();
for (const file of ['src/typed', 'src/tensor', 'src/workbench', 'src/labs', 'src/conformance', 'tools', 'site-src'].flatMap(files)) {
  const visit = node => {
    let spec;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier))
      spec = node.moduleSpecifier.text;
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0]))
      spec = node.arguments[0].text;
    if (spec && spec.includes('/framework/')) {
      const add = n => names.set(n, [...(names.get(n) ?? []), file]);
      if (ts.isImportDeclaration(node) && node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings))
        for (const el of node.importClause.namedBindings.elements) add((el.propertyName ?? el.name).text);
      if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause))
        for (const el of node.exportClause.elements) add((el.propertyName ?? el.name).text);
      if (ts.isCallExpression(node) && ts.isAwaitExpression(node.parent) && ts.isVariableDeclaration(node.parent.parent)) {
        const b = node.parent.parent.name;
        if (ts.isObjectBindingPattern(b)) for (const el of b.elements) add((el.propertyName ?? el.name).text);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(parse(file));
}
const barrel = new Set(
  parse('src/framework/index.ts')
    .statements.filter(ts.isExportDeclaration)
    .flatMap(s => (s.exportClause && ts.isNamedExports(s.exportClause) ? s.exportClause.elements.map(e => (e.propertyName ?? e.name).text) : [])),
);
const imported = [...names.keys()].sort();
console.log(`imported names: ${imported.length}; barrel names (by source name): ${barrel.size}`);
console.log('imported, not in the barrel:', imported.filter(n => !barrel.has(n)).map(n => `${n} (${[...new Set(names.get(n))].join(', ')})`));
console.log('in the barrel, imported by no domain:', [...barrel].filter(n => !names.has(n)).sort());
for (const n of ['contractCheck', 'defineTransformation', 'ContractError', 'differentialCheck', 'tallyOf', 'DifferentialCheck', 'TransformationDefinition', 'fromDifferential', 'differentialSpec', 'Application', 'makeCorrespondence', 'semanticCorrespondence'])
  console.log(`${n}: ${[...new Set(names.get(n) ?? [])].join(', ') || '-'}`);
