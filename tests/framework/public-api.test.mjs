import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import * as api from '../../dist/framework/index.js';

const root = path.resolve('src/framework');
const barrel = path.join(root, 'index.ts');
const checked = ['src', 'tools', 'site-src', 'tests/typed', 'tests/tensor', 'tests/query', 'tests/workbench', 'tests/labs'];
const allow = new Set([path.resolve('dist/framework/contracts/differential.js')]);
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? files(file) : /\.(?:ts|js|mjs)$/.test(file) ? [file] : [];
  });
}
function parse(file) {
  return ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
}
function exportsOfBarrel() {
  return parse(barrel)
    .statements.filter(ts.isExportDeclaration)
    .flatMap(statement =>
      statement.exportClause && ts.isNamedExports(statement.exportClause)
        ? statement.exportClause.elements.map(element => ({
            name: element.name.text,
            typeOnly: statement.isTypeOnly || element.isTypeOnly,
          }))
        : [],
    );
}
function imports(file) {
  const source = parse(file);
  const result = [];
  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    )
      result.push({ spec: node.moduleSpecifier.text, node });
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    )
      result.push({ spec: node.arguments[0].text, node });
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}
function resolved(file, spec) {
  return path.resolve(path.dirname(file), spec);
}

test('every value the barrel names exists', () => {
  for (const { name, typeOnly } of exportsOfBarrel())
    if (!typeOnly) assert.notEqual(api[name], undefined, name);
});

test('outside the framework imports use its barrel', () => {
  for (const file of checked
    .flatMap(files)
    .filter(file => !path.resolve(file).startsWith(`${root}${path.sep}`))) {
    for (const { spec } of imports(file)) {
      if (!spec.includes('/framework/')) continue;
      const target = resolved(file, spec);
      assert.ok(
        /\/framework\/index\.(?:js|ts)$/.test(target) || allow.has(target) ||
          (/\/framework\/node\.(?:js|ts)$/.test(target) &&
            (file.startsWith('tools/') || file === 'src/tensor/autotune.ts')),
        `${file} imports ${spec}`,
      );
    }
  }
});

test('the barrel exports exactly what domains import', () => {
  const names = new Set();
  for (const file of [
    'src/typed',
    'src/tensor',
    'src/query',
    'src/workbench',
    'src/labs',
    'src/conformance',
    'tools',
    'site-src',
    // IRWB-121 (rule R2): a domain test imports like a domain, so the names only its group of the barrel carries are
    // part of what the barrel must export
    'tests/typed',
    'tests/tensor',
    'tests/query',
    'tests/workbench',
    'tests/labs',
  ].flatMap(files)) {
    for (const { spec, node } of imports(file)) {
      if (!/\/framework\/index\.(?:js|ts)$/.test(spec)) continue;
      if (
        ts.isImportDeclaration(node) &&
        node.importClause?.namedBindings &&
        ts.isNamedImports(node.importClause.namedBindings)
      )
        for (const element of node.importClause.namedBindings.elements)
          names.add((element.propertyName ?? element.name).text);
      if (
        ts.isCallExpression(node) &&
        ts.isAwaitExpression(node.parent) &&
        ts.isVariableDeclaration(node.parent.parent)
      ) {
        const binding = node.parent.parent.name;
        if (ts.isObjectBindingPattern(binding))
          for (const element of binding.elements) names.add((element.propertyName ?? element.name).text);
      }
    }
  }
  assert.deepEqual(
    [...names].sort(),
    exportsOfBarrel()
      .map(item => item.name)
      .sort(),
  );
});

test('no framework module imports the public barrel', () => {
  for (const file of files(root).filter(file => file !== barrel)) {
    for (const { spec } of imports(file)) {
      const target = resolved(file, spec).replace(/\.js$/, '.ts');
      assert.notEqual(target, barrel, `${file} imports ${spec}`);
    }
  }
});

// Follow source imports, including re-exports and dynamic imports, from every site entry.
test('site-reachable modules cannot import the Node-only framework entry', () => {
  const seen = new Set();
  const visit = file => {
    file = path.resolve(file);
    if (seen.has(file)) return;
    seen.add(file);
    for (const { spec } of imports(file)) {
      if (!spec.startsWith('.')) continue;
      const target = resolved(file, spec);
      assert.ok(!/\/framework\/(?:node|measure\/file-store)\.(?:js|ts)$/.test(target), `${file} imports ${spec}`);
      const source = target.replace(/\.js$/, '.ts');
      if (existsSync(source)) visit(source);
      else if (existsSync(target)) visit(target);
    }
  };
  for (const file of files('site-src')) visit(file);
});
