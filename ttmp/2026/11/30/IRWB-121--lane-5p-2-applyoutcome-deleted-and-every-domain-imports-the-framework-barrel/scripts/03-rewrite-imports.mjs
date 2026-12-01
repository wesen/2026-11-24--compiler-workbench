// IRWB-121 (5P-2) script 03: rewrite every framework import outside src/framework into one declaration from the
// public barrel.
//
// Files: src/typed, src/tensor, src/workbench, src/labs, src/conformance, tools/, site-src/engine-worker.js and the
// domain tests (every test outside tests/framework and tests/stdlib: rule R2 of IRWB-113 guide section 3.3).
//
//   - each static `import { … } from '…/framework/<module>.js'` is resolved with the TypeScript checker to the
//     declaration it names, looked up in src/framework/index.ts's export list, and emitted as one declaration from
//     the barrel: `import { a, type B } from '<rel>/framework/index.js'`, or `import type { … }` when every name is
//     a type. A name the barrel exports under another public name (`diff` from strategy/editing is `diffPlans`)
//     becomes `publicName as localName`;
//   - `import * as X from '<framework module>'` and `const X = await import('<framework module>')` become named
//     imports, and `X.foo` is rewritten to `foo` (or to the barrel's public name);
//   - `const { a, b } = await import('<framework module>')` keeps its destructuring and names the barrel instead;
//   - tools and tests name `…/dist/framework/index.js`, src and site-src name `…/src/framework/index.js` (the site
//     bundles TypeScript sources, so engine-worker.js keeps the `.ts` extension);
//   - the three differential measurement hooks (setDifferentialReuse, differentialStats, runDifferentialAsync) are
//     not in the barrel: they stay reachable through the one allow-listed module path,
//     dist/framework/contracts/differential.js, in their own declaration.
// Nothing else is rewritten. A name with no barrel spelling is reported and left alone.
//
// Usage (from the repository root): node <ticket>/scripts/03-rewrite-imports.mjs [--dry]
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const dry = process.argv.includes('--dry');
const barrelFile = 'src/framework/index.ts';
const internal = new Set(['setDifferentialReuse', 'differentialStats', 'runDifferentialAsync']);
const internalModule = 'framework/contracts/differential';
const barrelModule = 'framework/index';
const dirs = [
  'src/typed',
  'src/tensor',
  'src/workbench',
  'src/labs',
  'src/conformance',
  'tools',
  'tests/typed',
  'tests/tensor',
  'tests/workbench',
  'tests/labs',
];
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(p);
    if (p.endsWith('.d.ts') || !/\.(?:ts|mjs|js)$/.test(p)) return [];
    return [p];
  });
}
const files = [...dirs.flatMap(walk), 'site-src/engine-worker.js'].sort();

// ---------- one TypeScript program over the sources (dist/ specifiers resolve to src/) ----------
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
  names.map(name =>
    ts.resolveModuleName(name.replace('/dist/', '/src/'), containing, opts, host).resolvedModule,
  );
const program = ts.createProgram([barrelFile, ...files], opts, host);
const checker = program.getTypeChecker();
const rel = p => path.relative(process.cwd(), p).replaceAll('\\', '/');
const inFramework = p => p.startsWith('src/framework/');
const resolve = (spec, from) => {
  const r = host.resolveModuleNames([spec], from)[0];
  return r ? rel(r.resolvedFileName) : undefined;
};

// 'src/framework/x.ts#name' -> { public, typeOnly }
const barrel = new Map();
{
  const mod = checker.getSymbolAtLocation(program.getSourceFile(path.resolve(barrelFile)));
  for (const exported of checker.getExportsOfModule(mod)) {
    let target = exported;
    if (target.flags & ts.SymbolFlags.Alias) target = checker.getAliasedSymbol(target);
    const decl = target.declarations?.find(d => inFramework(rel(d.getSourceFile().fileName)));
    if (!decl) continue;
    barrel.set(`${rel(decl.getSourceFile().fileName)}#${target.getName()}`, {
      public: exported.getName(),
      typeOnly: !(target.flags & ts.SymbolFlags.Value),
    });
  }
}
const barrelNames = new Set([...barrel.values()].map(v => v.public));

function aliasTarget(symbol) {
  let s = symbol;
  const seen = new Set();
  while (s && s.flags & ts.SymbolFlags.Alias && !seen.has(s)) {
    seen.add(s);
    s = checker.getAliasedSymbol(s);
  }
  return s;
}
function publicOf(symbol) {
  const target = aliasTarget(symbol);
  const decl = target?.declarations?.find(d => inFramework(rel(d.getSourceFile().fileName)));
  if (!decl) return undefined;
  return barrel.get(`${rel(decl.getSourceFile().fileName)}#${target.getName()}`);
}

/** The framework path a file names for a module: src files stay relative to src, tools and tests to dist. */
function specifier(file, module, extension = file.startsWith('site-src/') ? '.ts' : '.js') {
  const root = file.startsWith('src/') || file.startsWith('site-src/') ? 'src' : 'dist';
  const s = path.relative(path.dirname(file), `${root}/${module}${extension}`).replaceAll('\\', '/');
  return s.startsWith('.') ? s : `./${s}`;
}
/**
 * The second pass: a file that still declares the barrel twice at its top level (a namespace expansion beside a
 * destructured import) gets one declaration; an import inside a function is left where it is, so nothing becomes eager.
 */
function mergeTopLevelBarrelDeclarations(text, file, barrelPath) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  const sites = [];
  for (const statement of sf.statements) {
    if (!ts.isVariableStatement(statement) || statement.declarationList.declarations.length !== 1) continue;
    const declaration = statement.declarationList.declarations[0];
    const init = declaration.initializer && ts.isAwaitExpression(declaration.initializer) ? declaration.initializer.expression : undefined;
    if (!init || !ts.isCallExpression(init) || init.expression.kind !== ts.SyntaxKind.ImportKeyword) continue;
    if (!init.arguments[0] || !ts.isStringLiteral(init.arguments[0]) || init.arguments[0].text !== barrelPath) continue;
    if (!ts.isObjectBindingPattern(declaration.name)) continue;
    sites.push({ statement, names: declaration.name.elements.map(e => e.getText(sf)) });
  }
  if (sites.length < 2) return text;
  const names = [...new Set(sites.flatMap(site => site.names))].sort((a, b) => {
    const plain = n => n.split(/[\s:]+/)[0];
    return plain(a).localeCompare(plain(b));
  });
  const declaration = prettierFormat(
    `const { ${names.join(', ')} } = await import('${barrelPath}');\n`,
    `${file}.ts`,
  ).trimEnd();
  const edits = [{ start: sites[0].statement.getStart(sf), end: sites[0].statement.getStart(sf), text: `${declaration}\n` }];
  for (const site of sites) {
    const end = text[site.statement.getEnd()] === '\n' ? site.statement.getEnd() + 1 : site.statement.getEnd();
    edits.push({ start: site.statement.getStart(sf), end, text: '' });
  }
  let out = text;
  for (const e of edits.sort((a, b) => b.start - a.start || b.end - a.end)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  return out;
}

function prettierFormat(text, file) {
  for (let dir = process.cwd(); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const bin = path.join(dir, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
    if (fs.existsSync(bin)) return execFileSync(bin, ['--stdin-filepath', file], { input: text, encoding: 'utf8' });
  }
  throw new Error('prettier not found above ' + process.cwd());
}

// ---------- one file ----------
const summary = [];
const misses = [];
for (const file of files) {
  const sf = program.getSourceFile(path.resolve(file));
  if (!sf) {
    misses.push(`${file}: not in the program`);
    continue;
  }
  const edits = []; // { start, end, text }
  const names = new Map(); // local -> { public, typeOnly, hook }
  const imports = []; // static framework import declarations to remove
  const namespaces = new Map(); // namespace local -> { node, names: the locals its property accesses became }
  const dynamic = []; // { declaration, literal, binding }
  // module-scope declarations of the file: a name a namespace expansion would import must not shadow one of them
  const taken = new Set();
  for (const statement of sf.statements) {
    if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement) || ts.isEnumDeclaration(statement)) {
      if (statement.name) taken.add(statement.name.text);
    }
    if (ts.isVariableStatement(statement))
      for (const declaration of statement.declarationList.declarations)
        if (ts.isIdentifier(declaration.name)) taken.add(declaration.name.text);
  }
  const aliases = new Map(); // the property name -> the local name it is imported as
  const localFor = name => {
    if (aliases.has(name)) return aliases.get(name);
    const local = taken.has(name) ? `framework${name[0].toUpperCase()}${name.slice(1)}` : name;
    if (local !== name) aliases.set(name, local);
    return local;
  };
  // idempotence: a file whose every framework specifier already names the barrel or the allow-listed module is done
  {
    const specs = [];
    const scan = node => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier))
        specs.push(node.moduleSpecifier.text);
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0]))
        specs.push(node.arguments[0].text);
      ts.forEachChild(node, scan);
    };
    scan(sf);
    const allowed = new Set(['src/framework/index.ts', 'src/framework/contracts/differential.ts']);
    const frameworkSpecs = specs.map(spec => resolve(spec, sf.fileName)).filter(target => target && inFramework(target));
    if (frameworkSpecs.length && frameworkSpecs.every(target => allowed.has(target))) continue;
  }
  const add = (local, found, hook = false) => {
    // a copy: the barrel's records are shared by every file, and one file's `import type` must not leak into another
    const record = { public: found?.public ?? local, typeOnly: found?.typeOnly ?? false, hook };
    const old = names.get(local);
    if (old && (old.public !== record.public || old.hook !== record.hook))
      misses.push(`${file}: ${local} is bound twice, to ${old.public} and to ${record.public}`);
    names.set(local, record);
  };

  const visit = node => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const resolved = resolve(node.moduleSpecifier.text, sf.fileName);
      if (resolved && inFramework(resolved)) {
        const clause = node.importClause;
        if (!clause) {
          misses.push(`${file}: a side-effect import of ${node.moduleSpecifier.text}`);
          return;
        }
        imports.push(node);
        if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
          for (const element of clause.namedBindings.elements) {
            const local = element.name.text;
            if (internal.has(local) && !barrelNames.has(local)) {
              add(local, undefined, true);
              continue;
            }
            const found = publicOf(checker.getSymbolAtLocation(element.name));
            if (!found) {
              misses.push(`${file}: ${local} from ${node.moduleSpecifier.text} has no barrel spelling`);
              continue;
            }
            add(local, { public: found.public, typeOnly: found.typeOnly || clause.isTypeOnly || element.isTypeOnly });
          }
        } else if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
          namespaces.set(clause.namedBindings.name.text, { node: clause.namedBindings.name, names: new Set() });
        } else {
          misses.push(`${file}: a default import of ${node.moduleSpecifier.text}`);
        }
        return;
      }
    }
    if (ts.isVariableDeclaration(node) && node.initializer) {
      const init = ts.isAwaitExpression(node.initializer) ? node.initializer.expression : node.initializer;
      if (
        ts.isCallExpression(init) &&
        init.expression.kind === ts.SyntaxKind.ImportKeyword &&
        init.arguments.length === 1 &&
        ts.isStringLiteral(init.arguments[0])
      ) {
        const resolved = resolve(init.arguments[0].text, sf.fileName);
        if (resolved && inFramework(resolved)) {
          if (ts.isObjectBindingPattern(node.name)) dynamic.push({ declaration: node, literal: init.arguments[0], binding: node.name });
          else if (ts.isIdentifier(node.name)) namespaces.set(node.name.text, { node: node.name, names: new Set() });
          else misses.push(`${file}: an unusual dynamic import binding`);
          return;
        }
      }
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const ns = namespaces.get(node.expression.text);
      if (ns) {
        const name = node.name.text;
        const found = publicOf(checker.getSymbolAtLocation(node.name));
        const local = localFor(name);
        if (internal.has(name) && !found) add(local, undefined, true);
        else if (found) add(local, { public: found.public, typeOnly: found.typeOnly });
        else {
          misses.push(`${file}: ${node.getText(sf)} has no barrel spelling`);
          return;
        }
        ns.names.add(local);
        edits.push({ start: node.expression.getStart(sf), end: node.name.getStart(sf), text: '' });
        const binding = names.get(local);
        const text = binding.public === local ? name : local;
        if (text !== name) edits.push({ start: node.name.getStart(sf), end: node.name.getEnd(), text });
        return;
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  // a namespace that is used other than as `X.name` cannot be expanded
  const bareNamespaces = new Set();
  for (const [local, entry] of namespaces) {
    const declaration = entry.node;
    let bare = 0;
    const scan = node => {
      if (ts.isIdentifier(node) && node.text === local) {
        const parent = node.parent;
        const isProperty = ts.isPropertyAccessExpression(parent) && parent.expression === node;
        const isDeclaration = node === declaration;
        if (!isProperty && !isDeclaration && !ts.isVariableDeclaration(parent)) bare++;
      }
      ts.forEachChild(node, scan);
    };
    scan(sf);
    if (bare) {
      bareNamespaces.add(local);
      misses.push(`${file}: the namespace ${local} is used as a value (${bare} place(s))`);
    }
  }
  for (const { binding, literal } of dynamic) {
    const target = resolve(literal.text, sf.fileName);
    for (const element of binding.elements) {
      const local = element.name.text;
      const name = (element.propertyName ?? element.name).getText(sf);
      const module = program.getSourceFile(path.resolve(target));
      const symbol = checker.getSymbolAtLocation(module);
      const exported = symbol && checker.getExportsOfModule(symbol).find(x => x.getName() === name);
      if (!exported) {
        misses.push(`${file}: ${name} from ${literal.text} has no barrel spelling`);
        continue;
      }
      if (internal.has(name)) add(local, undefined, true);
      else {
        const found = publicOf(exported);
        if (!found) {
          misses.push(`${file}: ${name} from ${literal.text} has no barrel spelling`);
          continue;
        }
        add(local, { public: found.public, typeOnly: found.typeOnly });
      }
    }
  }

  // a `const X = await import('<framework module>')` becomes the destructuring of the names its uses became: where
  // it stood, so the file's load order is unchanged
  for (const [local, entry] of namespaces) {
    if (bareNamespaces.has(local)) continue;
    const declaration = entry.node;
    if (declaration.parent && ts.isNamespaceImport(declaration.parent)) continue; // a static import, already removed
    const statement = declaration.parent?.parent?.parent; // VariableStatement
    if (!statement || !ts.isVariableStatement(statement)) {
      misses.push(`${file}: the dynamic namespace ${local} could not be replaced`);
      continue;
    }
    const fromBarrel = [...entry.names].filter(l => !names.get(l).hook);
    const fromInternal = [...entry.names].filter(l => names.get(l).hook);
    const decl = k =>
      `const { ${k
        .map(l => (names.get(l).public === l ? l : `${names.get(l).public}: ${l}`))
        .sort()
        .join(', ')} } = await import('${specifier(file, k === fromInternal ? internalModule : barrelModule)}');`;
    const text = [fromBarrel.length ? decl(fromBarrel) : '', fromInternal.length ? decl(fromInternal) : '']
      .filter(Boolean)
      .map(t => prettierFormat(`${t}\n`, `${file}.ts`).trimEnd())
      .join('\n');
    if (!text) {
      misses.push(`${file}: the dynamic namespace ${local} became nothing`);
      continue;
    }
    edits.push({ start: statement.getStart(sf), end: statement.getEnd(), text });
  }

  if (!imports.length && !dynamic.length && !edits.length) continue;

  // a dynamic namespace's names are declared where the namespace was, not in the static declaration
  const dynamicNamespaceNames = new Set();
  for (const [local, entry] of namespaces) {
    if (entry.node.parent && ts.isNamespaceImport(entry.node.parent)) continue;
    if (bareNamespaces.has(local)) continue;
    for (const name of entry.names) dynamicNamespaceNames.add(name);
  }

  // the barrel declaration replaces the static imports at the first of them; dynamic imports change their specifier
  if (imports.length) {
    const first = imports.reduce((a, b) => (a.getStart(sf) <= b.getStart(sf) ? a : b));
    for (const node of imports) {
      const end = sf.getFullText()[node.getEnd()] === '\n' ? node.getEnd() + 1 : node.getEnd();
      edits.push({ start: node.getStart(sf), end, text: '' });
    }
    const values = [...names].filter(([l, n]) => !n.hook && !dynamicNamespaceNames.has(l));
    const hooks = [...names].filter(([l, n]) => n.hook && !dynamicNamespaceNames.has(l));
    const allTypes = values.every(([, n]) => n.typeOnly);
    const list = values
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([local, n]) => {
        const spelling = n.public === local ? local : `${n.public} as ${local}`;
        return n.typeOnly && !allTypes ? `type ${spelling}` : spelling;
      });
    const lines = [];
    if (list.length) lines.push(`import ${allTypes ? 'type ' : ''}{ ${list.join(', ')} } from '${specifier(file, barrelModule)}';`);
    if (hooks.length)
      lines.push(
        `import { ${hooks
          .map(([local, n]) => (n.public === local ? local : `${n.public} as ${local}`))
          .sort()
          .join(', ')} } from '${specifier(file, internalModule)}';`,
      );
    // the declaration is formatted by prettier (wrapping a long list one name per line at 110 columns)
    const declaration = lines.length ? prettierFormat(`${lines.join('\n')}\n`, `${file}.ts`).trimEnd() : '';
    edits.push({ start: first.getStart(sf), end: first.getStart(sf), text: `${declaration}\n` });
  }

  // dynamic imports: the barrel for the domains' names, the allow-listed module for the hooks. The file's *top-level*
  // ones are merged into one declaration (they all load the same module); a dynamic import inside a function keeps its
  // own, so nothing becomes eager.
  const statement = entry => entry.declaration.parent?.parent; // VariableDeclaration -> VariableStatement
  const topLevel = dynamic.filter(
    entry => statement(entry) && ts.isVariableStatement(statement(entry)) && statement(entry).parent === sf,
  );
  const mergeable = topLevel.filter(entry => entry.binding.elements.every(e => !names.get(e.name.text)?.hook));
  const merged = mergeable.flatMap(entry => entry.binding.elements.map(e => e.name.text).filter(l => names.has(l)));
  if (mergeable.length > 1) {
    const first = mergeable
      .map(statement)
      .reduce((a, b) => (a.getStart(sf) <= b.getStart(sf) ? a : b));
    const list = [...new Set(merged)].sort((a, b) => a.localeCompare(b));
    const declaration = prettierFormat(
      `const { ${list
        .map(l => (names.get(l).public === l ? l : `${names.get(l).public}: ${l}`))
        .join(', ')} } = await import('${specifier(file, barrelModule)}');\n`,
      `${file}.ts`,
    ).trimEnd();
    edits.push({ start: first.getStart(sf), end: first.getStart(sf), text: `${declaration}\n` });
    for (const entry of mergeable) {
      const node = statement(entry);
      const end = sf.getFullText()[node.getEnd()] === '\n' ? node.getEnd() + 1 : node.getEnd();
      edits.push({ start: node.getStart(sf), end, text: '' });
    }
  }
  for (const { declaration, literal, binding } of dynamic) {
    if (mergeable.length > 1 && mergeable.some(m => m.declaration === declaration)) continue;
    const locals = binding.elements.map(e => e.name.text).filter(l => names.has(l));
    if (!locals.length) continue;
    const domain = locals.filter(l => !names.get(l).hook);
    const hook = locals.filter(l => names.get(l).hook);
    if (!hook.length) {
      edits.push({ start: literal.getStart(sf), end: literal.getEnd(), text: `'${specifier(file, barrelModule)}'` });
      continue;
    }
    const text = [
      domain.length
        ? `const ${declaration.name.getText(sf).replace(/\{[\s\S]*\}/, `{ ${domain
            .map(l => (names.get(l).public === l ? l : `${names.get(l).public}: ${l}`))
            .join(', ')} }`)} = await import('${specifier(file, barrelModule)}');`
        : '',
      `const { ${hook.map(l => (names.get(l).public === l ? l : `${names.get(l).public}: ${l}`)).join(', ')} } = await import('${specifier(file, internalModule)}');`,
    ]
      .filter(Boolean)
      .join('\n');
    edits.push({ start: declaration.getStart(sf), end: declaration.getEnd(), text });
  }

  let out = sf.getFullText();
  for (const e of edits.sort((a, b) => b.start - a.start || b.end - a.end)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  // src/**/*.ts is prettier-clean before the rewrite (npm run format:check), so formatting the whole file touches
  // only this lane's lines; everywhere else only the declarations this script wrote are formatted, so the file
  // changes in its import lines and nothing else.
  out = mergeTopLevelBarrelDeclarations(out, file, specifier(file, barrelModule));
  let formatted = out;
  if (file.startsWith('src/')) formatted = prettierFormat(out, file);
  if (formatted !== sf.getFullText()) {
    summary.push(`${file}: ${imports.length} static + ${dynamic.length} dynamic framework import(s)`);
    if (!dry) fs.writeFileSync(file, formatted);
  }
}

console.log(`${summary.length} file(s) ${dry ? 'would change' : 'changed'}, ${misses.length} report(s):`);
for (const line of summary) console.log(`  ${line}`);
for (const line of misses) console.log(`  MISS ${line}`);
console.log(`barrel names: ${barrelNames.size}`);
