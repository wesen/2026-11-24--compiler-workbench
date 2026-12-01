#!/usr/bin/env node
// IRWB-123 probe 01: which framework names a third domain (a relational query language) needs, and which of them
// the public barrel (src/framework/index.ts) exports today. Read-only: parses sources with the repository's
// TypeScript; imports nothing from src. Run from the repository root:
//   node ttmp/2026/12/01/IRWB-123--*/scripts/01-barrel-needs.mjs > .../scripts/01-barrel-needs.out.txt
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve('src/framework');
const parse = f => ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);

// 1. the barrel's exports: name -> { typeOnly, from, as }
const barrel = new Map();
for (const s of parse(path.join(root, 'index.ts')).statements) {
  if (!ts.isExportDeclaration(s) || !s.exportClause || !ts.isNamedExports(s.exportClause)) continue;
  for (const e of s.exportClause.elements)
    barrel.set(e.name.text, {
      typeOnly: s.isTypeOnly || e.isTypeOnly,
      from: s.moduleSpecifier.text,
      original: (e.propertyName ?? e.name).text,
    });
}

// 2. every exported declaration in src/framework, by name -> modules
const files = d =>
  readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith('.ts') ? [path.join(d, e.name)] : [],
  );
const defined = new Map();
for (const f of files(root)) {
  if (f.endsWith('index.ts')) continue;
  for (const s of parse(f).statements) {
    const exported = s.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!exported) continue;
    const names = ts.isVariableStatement(s)
      ? s.declarationList.declarations.map(d => d.name.getText())
      : s.name
        ? [s.name.text]
        : [];
    for (const n of names) {
      const rel = path.relative(root, f);
      const line = parse(f).getLineAndCharacterOfPosition(s.getStart()).line + 1;
      (defined.get(n) ?? defined.set(n, []).get(n)).push(`${rel}:${line}`);
    }
  }
}

// 3. what a query domain needs, grouped by the design section that needs it (guide section 3)
const needs = {
  'IR (3.2)': ['defineIR', 'defineAdapter', 'createIRArtifact', 'IRAdapter', 'IREntity', 'IRRelation', 'IRType', 'Artifact', 'openIR', 'IRStore'],
  'provenance (3.2, 3.5)': ['makeDerivation', 'Derivation', 'DerivationStep', 'CorrespondenceEntry', 'composeCorrespondence', 'DerivationCoverage', 'NativeResult', 'CrossResult'],
  'transformations (3.5)': ['transformation', 'Transformation', 'CrossTransformation', 'EnsuresCheck', 'decision', 'Outcome', 'orThrow'],
  'relations (3.4)': ['exact', 'within', 'composeRelation', 'relationOf', 'Relation'],
  'checks (3.7)': ['Check', 'Evidence', 'Verdict', 'Strength', 'Counts', 'Application', 'all', 'either', 'firstDecided', 'byParts', 'declared', 'differential', 'differentialCheck', 'differentialSpec', 'runDifferential', 'seededRandom', 'DifferentialSpec', 'Ports', 'PortValues', 'ValueType', 'defineType'],
  'chain (3.6)': ['run', 'runSync', 'seq', 'step', 'attemptStep', 'spanning', 'Certificate', 'RunContext', 'composeCertificate', 'Term', 'StepTerm', 'StepOptions'],
  'plans and cost (3.6)': ['plan', 'fork', 'chooseBest', 'execute', 'executeSync', 'AlgorithmRegistry', 'algorithm', 'apply', 'StrategyAlgorithm'],
  'queries / caches (3.6)': ['QueryRuntime', 'task', 'Task', 'fingerprint', 'canonical', 'AnalysisManager', 'defineAnalysis', 'AnalysisDefinition'],
};

console.log('# Probe 01: the public barrel against a query domain\'s needs');
console.log(`barrel: ${barrel.size} names (${[...barrel.values()].filter(x => x.typeOnly).length} type-only)\n`);
let missing = 0;
for (const [group, names] of Object.entries(needs)) {
  console.log(`## ${group}`);
  for (const n of names) {
    const b = barrel.get(n);
    if (b) {
      const note = b.original !== n ? ` (as ${b.original})` : '';
      console.log(`  ok       ${n.padEnd(22)} ${b.typeOnly ? 'type ' : 'value'} ${b.from}${note}`);
    } else {
      missing++;
      console.log(`  MISSING  ${n.padEnd(22)} defined at ${(defined.get(n) ?? ['nowhere']).join(', ')}`);
    }
  }
  console.log('');
}
console.log(`missing from the barrel: ${missing}\n`);

// 4. the name `Relation`: which declaration the barrel's name is
const rel = barrel.get('Relation');
console.log('## the name Relation');
console.log(`  the barrel's Relation comes from ${rel?.from} (${rel?.typeOnly ? 'type' : 'value'})`);
console.log(`  declarations named Relation: ${defined.get('Relation').join(', ')}`);
for (const where of defined.get('Relation')) {
  const [file, line] = where.split(':');
  const text = readFileSync(path.join(root, file), 'utf8').split('\n');
  console.log(`    ${where}: ${text[+line - 1].trim()}${text[+line].trim().startsWith('|') ? ' ' + text[+line].trim() + ' ' + (text[+line + 1] ?? '').trim() : ''}`);
}

// 5. the barrel-exactness test's directory list (tests/framework/public-api.test.mjs)
const t = readFileSync('tests/framework/public-api.test.mjs', 'utf8');
const lists = [...t.matchAll(/\[\s*((?:'[^']+',?\s*(?:\/\/[^\n]*\n\s*)*)+)\]/g)].map(m => m[1].match(/'[^']+'/g).join(' '));
console.log('\n## the directory lists in tests/framework/public-api.test.mjs');
for (const l of lists) console.log(`  ${l}`);
