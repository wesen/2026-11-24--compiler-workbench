// IRWB-079 probe 4: the longest functions, methods and arrow bodies in src/ (TypeScript parser, not text matching).
//   node <ticket>/scripts/04-function-lengths.mjs [minLines=80]
// Prints: lines, file:line, kind and name; nested functions are counted inside their parents too.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
const min = Number(process.argv[2] ?? 80);
const files = [];
const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') && files.push(p); } };
walk('src');
const rows = [];
for (const file of files) {
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const line = pos => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const visit = node => {
    if (ts.isFunctionLike(node) && node.body) {
      const n = line(node.end) - line(node.getStart(sf)) + 1;
      if (n >= min) {
        let name = node.name?.getText(sf);
        if (!name && ts.isVariableDeclaration(node.parent)) name = node.parent.name.getText(sf);
        if (!name && ts.isPropertyAssignment(node.parent)) name = node.parent.name.getText(sf);
        rows.push([n, `${file}:${line(node.getStart(sf))}`, ts.SyntaxKind[node.kind], name ?? '(anonymous)']);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}
rows.sort((a, b) => b[0] - a[0]);
for (const r of rows) console.log(String(r[0]).padStart(5), r[1], r[2], r[3]);
