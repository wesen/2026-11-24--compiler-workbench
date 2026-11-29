// From the repository root. Pass a revision to read runtime.ts from this worktree's history.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const path = 'src/framework/core/runtime.ts';
const source = process.argv[2]
  ? execFileSync('git', ['show', process.argv[2] + ':' + path], { encoding: 'utf8' })
  : readFileSync(path, 'utf8');
const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
const names = new Set([
  'executeSteps', 'beginInvocation', 'withContext', 'accept', 'checkReplay', 'replayChanges',
  'recordRequest', 'addDependency', 'canonicalize', 'storeResult', 'recordDerivations',
  'dependencyContext', 'resolveChild', 'querySteps', 'resolveSerialSteps', 'assertNoError', 'synchronous', 'publishReplay',
]);
function walk(node) {
  const declaration = ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isVariableDeclaration(node);
  if (declaration && node.name && names.has(node.name.getText(file))) {
    const first = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
    const last = file.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
    console.log(node.name.getText(file), first, last, last - first + 1);
  }
  ts.forEachChild(node, walk);
}
walk(file);
