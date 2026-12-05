// IRWB-121 (5P-2) script 04: the lines the framework imports span, before (HEAD) and after the rewrite.
//
// For every file the rewrite covers, the lines spanned by its framework import declarations: the static
// `import … from '…/framework/…'` declarations, the dynamic `await import('…/framework/…')` statements, and the
// single declaration from the barrel after the rewrite. HEAD's version of each file is read with `git show`, so
// the "before" column is the committed tree, not a guess.
//
// Usage (from the repository root): node <ticket>/scripts/04-import-lines.mjs
import path from 'node:path';
// this worktree has no node_modules of its own; the checkout above it has one
const ts = (await import(
  path.join(
    (() => {
      for (let dir = process.cwd(); dir !== path.dirname(dir); dir = path.dirname(dir))
        if (fs.existsSync(path.join(dir, 'node_modules', 'typescript', 'lib', 'typescript.js'))) return dir;
      throw new Error('typescript not found above ' + process.cwd());
    })(),
    'node_modules/typescript/lib/typescript.js',
  )
)).default;
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const files = execFileSync('git', ['diff', '--name-only', 'HEAD', '--', 'src/typed', 'src/tensor', 'src/workbench', 'src/labs', 'src/conformance', 'tools', 'site-src', 'tests/typed', 'tests/tensor', 'tests/workbench', 'tests/labs'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter(Boolean);

function lines(text, file) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true);
  let spanned = 0;
  let declarations = 0;
  const visit = node => {
    const isFramework = spec =>
      typeof spec === 'string' && /\/framework\/|framework\/index/.test(spec);
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && isFramework(node.moduleSpecifier.text)) {
      const a = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
      const b = sf.getLineAndCharacterOfPosition(node.getEnd()).line;
      spanned += b - a + 1;
      declarations++;
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword && node.arguments[0] && ts.isStringLiteral(node.arguments[0]) && isFramework(node.arguments[0].text)) {
      const a = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line;
      const b = sf.getLineAndCharacterOfPosition(node.getEnd()).line;
      spanned += b - a + 1;
      declarations++;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return { spanned, declarations };
}

const area = file => (file.startsWith('src/') ? file.split('/').slice(0, 2).join('/') : file.split('/')[0]);
const per = {};
let before = 0;
let after = 0;
let beforeDecl = 0;
let afterDecl = 0;
for (const file of files) {
  const head = execFileSync('git', ['show', `HEAD:${file}`], { encoding: 'utf8', maxBuffer: 1 << 24 });
  const b = lines(head, file);
  const a = lines(fs.readFileSync(file, 'utf8'), file);
  before += b.spanned;
  after += a.spanned;
  beforeDecl += b.declarations;
  afterDecl += a.declarations;
  const p = (per[area(file)] ??= { files: 0, before: 0, after: 0, beforeDecl: 0, afterDecl: 0 });
  p.files++;
  p.before += b.spanned;
  p.after += a.spanned;
  p.beforeDecl += b.declarations;
  p.afterDecl += a.declarations;
}
console.log(`files: ${files.length}`);
console.log(`framework import lines: ${before} -> ${after} (${after - before >= 0 ? '+' : ''}${after - before})`);
console.log(`framework import declarations: ${beforeDecl} -> ${afterDecl}`);
console.log('');
console.log('| Area | Files | Lines before | Lines after | Declarations before | Declarations after |');
console.log('|---|---:|---:|---:|---:|---:|');
for (const [name, p] of Object.entries(per).sort())
  console.log(`| ${name} | ${p.files} | ${p.before} | ${p.after} | ${p.beforeDecl} | ${p.afterDecl} |`);
