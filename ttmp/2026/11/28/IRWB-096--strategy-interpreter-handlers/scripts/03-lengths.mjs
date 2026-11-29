// Count physical lines, inclusive of each AST node's first and last tokens.
import ts from 'typescript';
import { readFileSync, existsSync } from 'node:fs';
const core = 'src/framework/strategy/interpreter.ts';
const lab = 'src/labs/strategy.ts';
function measure(path, revision) {
  const source = revision ? readFileSync(0, 'utf8') : readFileSync(path, 'utf8');
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const line = pos => file.getLineAndCharacterOfPosition(pos).line + 1;
  function visit(n) {
    const name = n.name?.getText(file);
    if (name === 'executeSteps' && ts.isFunctionDeclaration(n) ||
        ts.isCaseClause(n) && n.parent.parent.expression.getText(file) === 'node.kind' ||
        ts.isMethodDeclaration(n) && n.asteriskToken) {
      console.log(path, name ?? n.expression.text, line(n.end) - line(n.getStart(file)) + 1);
    }
    ts.forEachChild(n, visit);
  }
  visit(file);
}
measure(core, process.argv[2]);
if (!process.argv[2] && existsSync(lab)) measure(lab);
