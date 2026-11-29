import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';

// IRWB-093: a copy of IRWB-080's census (scripts/01-census.mjs), writing into this ticket's various/ instead.
const ticket = 'ttmp/2026/11/29/IRWB-094-B--delete-the-old-pass-spelling-port-callers-and-tests-to-transformation-and-applytransformation';
const suffix = process.argv[2] ?? 'run'; // IRWB-094-B: writes <ticket>/various/0<suffix>-census.json
const roots = ['src', 'tests', 'tools'];
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : /\.(?:ts|mjs|js)$/.test(p) && !p.endsWith('.d.ts') ? [p] : [];
  });
}
const files = roots.flatMap(walk).sort();
const opts = { allowJs: true, checkJs: false, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022, skipLibCheck: true, noEmit: true };
const host = ts.createCompilerHost(opts);
host.resolveModuleNames = (names, containing) => names.map(name => {
  let n = name;
  if (name.includes('/dist/')) n = name.replace('/dist/', '/src/');
  return ts.resolveModuleName(n, containing, opts, host).resolvedModule;
});
const program = ts.createProgram(files, opts, host);
const checker = program.getTypeChecker();
const relative = p => path.relative(process.cwd(), p).replaceAll('\\', '/');
const area = p => p.startsWith('src/') ? p.split('/').slice(0, 2).join('/') : p.split('/')[0];
const inLib = p => p.startsWith('src/framework/') || p.startsWith('src/stdlib/');
function target(s) {
  if (!s) return undefined;
  const seen = new Set();
  while (s.flags & ts.SymbolFlags.Alias && !seen.has(s)) { seen.add(s); s = checker.getAliasedSymbol(s); }
  return s;
}
const exports = new Map(), symbolRows = new Map();
for (const sf of program.getSourceFiles()) {
  const file = relative(sf.fileName);
  if (!inLib(file)) continue;
  const module = checker.getSymbolAtLocation(sf);
  if (!module) continue;
  for (const exp of checker.getExportsOfModule(module)) {
    const sym = target(exp); if (!sym) continue;
    const decl = sym.declarations?.find(d => inLib(relative(d.getSourceFile().fileName)));
    if (!decl) continue;
    const origin = relative(decl.getSourceFile().fileName);
    const key = `${origin}#${sym.getName()}`;
    if (!exports.has(key)) exports.set(key, { name: sym.getName(), definition: origin, exportedAs: [], users: {} });
    exports.get(key).exportedAs.push(`${file}#${exp.getName()}`);
    symbolRows.set(sym, key);
  }
}
function add(sym, file) {
  const key = symbolRows.get(target(sym));
  if (!key || exports.get(key).definition === file) return;
  const users = exports.get(key).users; const a = area(file);
  (users[a] ??= new Set()).add(file);
}
const kinds = ['apply','sequence','parallel','fork','chooseBest','conditional','repeatUntilStable','forEach','require','verify','checkpoint','attempt','scope'];
const strategies = Object.fromEntries(kinds.map(k => [k, { builders: [], literals: [] }]));
const special = Object.fromEntries(['beginTransformation','beginFrom','verifyTransformation','verifyTransformationSync','verifyTransformationSteps','execute','setPassPolicy','removePassPolicy','recordExtension','why','history','alternatives','explainCache','compare'].map(k => [k, []]));
const unresolved = [];
for (const sf of program.getSourceFiles()) {
  const file = relative(sf.fileName); if (!files.includes(file)) continue;
  function loc(n) { return `${file}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`; }
  function visit(n) {
    if (ts.isImportDeclaration(n) && n.importClause) {
      const c=n.importClause;
      if(c.name) add(checker.getSymbolAtLocation(c.name),file);
      if(c.namedBindings && ts.isNamedImports(c.namedBindings)) for(const e of c.namedBindings.elements) add(checker.getSymbolAtLocation(e.name),file);
    }
    if (ts.isImportEqualsDeclaration(n)) add(checker.getSymbolAtLocation(n.name),file);
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer) {
      const init = ts.isAwaitExpression(n.initializer) ? n.initializer.expression : n.initializer;
      if (ts.isCallExpression(init) && (init.expression.kind === ts.SyntaxKind.ImportKeyword || init.expression.getText(sf) === 'require') && init.arguments.length === 1 && ts.isStringLiteral(init.arguments[0])) {
        const resolved = host.resolveModuleNames([init.arguments[0].text], sf.fileName)[0];
        const imported = resolved && program.getSourceFile(resolved.resolvedFileName);
        const module = imported && checker.getSymbolAtLocation(imported);
        if (module) for (const binding of n.name.elements) {
          const name = (binding.propertyName ?? binding.name).getText(sf);
          add(checker.getExportsOfModule(module).find(x => x.getName() === name), file);
        }
      }
    }
    if (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) {
      const name = ts.isPropertyAccessExpression(n) ? n.name : n.argumentExpression;
      if (name && (ts.isIdentifier(name) || ts.isStringLiteral(name))) {
        add(checker.getSymbolAtLocation(name), file);
        if (!file.startsWith('src/framework/') && Object.hasOwn(special, name.text)) special[name.text].push(loc(n));
      } else if (ts.isElementAccessExpression(n)) unresolved.push(loc(n));
    }
    if (!file.startsWith('src/framework/')) {
      if (ts.isCallExpression(n)) {
        const s = target(checker.getSymbolAtLocation(ts.isPropertyAccessExpression(n.expression) ? n.expression.name : n.expression));
        const d = s?.declarations?.[0];
        if (d && relative(d.getSourceFile().fileName) === 'src/framework/strategy/builders.ts') {
          const name=s.getName();
          const expands = name === 'passSequence' ? ['sequence','apply','attempt'] : [name];
          for (const k of expands) if (Object.hasOwn(strategies, k)) strategies[k].builders.push(`${loc(n)} (${name})`);
        }
      }
      if (ts.isPropertyAssignment(n) && n.name.getText(sf) === 'kind' && ts.isStringLiteral(n.initializer) && Object.hasOwn(strategies, n.initializer.text)) strategies[n.initializer.text].literals.push(loc(n));
    }
    ts.forEachChild(n, visit);
  }
  visit(sf);
}
const rows = [...exports.values()].sort((a,b) => (a.definition+'#'+a.name).localeCompare(b.definition+'#'+b.name));
for (const row of rows) { row.exportedAs.sort(); for (const a of Object.keys(row.users)) row.users[a] = [...row.users[a]].sort(); const external = Object.keys(row.users).filter(a => a !== 'src/framework' && a !== 'src/stdlib'); row.category = external.length === 0 ? 'no external users' : external.every(a => a === 'tests') ? 'tests only' : external.every(a => a === 'src/labs') ? 'labs only' : external.join(', '); }
const contracts = {};
for (const category of ['Transformation','Invariant','Property','Analysis','Effect','Objective','Resource']) {
  contracts[category.toLowerCase()] = rows.filter(r => r.definition.startsWith('src/framework/contracts/') && (r.name === `define${category}` || r.name === `${category}Definition` || (category === 'Resource' && /Resource/.test(r.name)))).map(r => ({name:r.name,users:r.users}));
}
const data = { generatedBy: 'scripts/01-census.mjs (IRWB-094-B copy of IRWB-093\'s)', exports: rows, strategies, contracts, members: special, computedAccesses: unresolved };
fs.writeFileSync(`${ticket}/various/0${suffix}-census.json`, JSON.stringify(data,null,2)+'\n');
const esc = s => String(s).replaceAll('|','\\|');
const userText = users => Object.entries(users).map(([a,f]) => `${a}: ${f.join(', ')}`).join('<br>') || '—';
const md = ['# Import usage census (IRWB-094-B: ' + suffix + ')','',`Found ${rows.length} distinct defining symbols. A row is a defining symbol; aliases and barrel exports resolve to that row. Each area lists importing files. Property accesses are attributed when the TypeScript checker resolves them. Dynamic or computed access is not proof of use or non-use.`, '', '| Definition | Export | Category | Importing files by area |','|---|---|---|---|', ...rows.map(r => `| ${esc(r.definition)} | ${esc(r.name)} | ${esc(r.category)} | ${esc(userText(r.users))} |`), '', '## Strategy node kinds', '', '| Kind | Builder calls | Literal kind locations |','|---|---|---|', ...Object.entries(strategies).map(([k,v])=>`| ${k} | ${v.builders.join('<br>') || '—'} | ${v.literals.join('<br>') || '—'} |`), '', 'Literal `kind` matches are candidates and can describe unrelated objects; passSequence expands to sequence and apply, and conditionally attempt.', '', '## Contract definitions', '', '| Category | Names and importing files |','|---|---|',...Object.entries(contracts).map(([k,v])=>`| ${k} | ${esc(v.map(x=>`${x.name}: ${userText(x.users)}`).join('<br>') || '—')} |`), '', '## Transaction and runtime member references', '', '| Feature | Locations outside framework |','|---|---|', ...Object.entries(special).map(([k,v])=>`| ${k} | ${v.join('<br>') || '—'} |`), '', 'Member references are syntactic candidates; inspect receivers before attributing them to the runtime or contract manager.'];
const domainUnused=rows.filter(r=>!r.users['src/typed'] && !r.users['src/tensor']);
md.push('', '## Comparison with the design', '', `This revision has ${domainUnused.length} of ${rows.length} defining symbols with no Typed or Tix import; the design reported 262 of 404 names by word match at an earlier revision. The units, source revision, and detection method differ; these numbers are not a controlled before/after measurement.`, `Of 13 node kinds, ${Object.entries(strategies).filter(([,v])=>!v.builders.length&&!v.literals.length).map(([k])=>k).join(', ') || 'none'} have neither an external builder call nor a literal candidate. Restricting builder calls to Typed and Tix, ${Object.entries(strategies).filter(([,v])=>!v.builders.some(x=>x.startsWith('src/typed/')||x.startsWith('src/tensor/'))).map(([k])=>k).join(', ')} have no domain builder call. Literal candidates may be unrelated; passSequence expands conditional attempt.`, '', '## Limits', '', 'Import records include type-only imports and imports that are never executed. Literal kinds and member names need receiver/context review. Computed accesses are listed in JSON for audit. Tests import built output, mapped to corresponding source modules; modules outside the enumerated roots are out of scope.');
fs.writeFileSync(`${ticket}/various/0${suffix}-census-report.md`,md.join('\n')+'\n');
console.log(JSON.stringify({files:files.length,exports:rows.length,domainUnused:domainUnused.length,computed:unresolved.length},null,2));
