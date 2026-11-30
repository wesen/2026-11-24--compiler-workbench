import ts from 'typescript';
import { readFileSync, writeFileSync } from 'node:fs';
const root = 'ttmp/2026/11/28/IRWB-114--phase-5-public-barrel-and-tests';
const source = ts.createSourceFile('draft.ts', readFileSync(`${root}/various/06-barrel-draft.ts`, 'utf8'), ts.ScriptTarget.Latest, true);
const lines = ['// Public framework surface, grouped by defining module.'];
for (const statement of source.statements) {
  if (!ts.isExportDeclaration(statement) || !statement.exportClause || !ts.isNamedExports(statement.exportClause)) continue;
  const module = statement.moduleSpecifier.text;
  lines.push('', `// ${module}`);
  for (const element of statement.exportClause.elements) {
    let name = element.getText(source);
    name = name.replace('Check as Check_check_evidence', 'Check').replace('Check as Check_contracts_definitions', 'Check as CheckResultType').replace('diff as diff_ir_diff', 'diff').replace('diff as diff_strategy_editing', 'diff as diffPlans');
    lines.push(`export ${statement.isTypeOnly ? 'type ' : ''}{ ${name} } from '${module}';`);
  }
}
writeFileSync('src/framework/index.ts', `${lines.join('\n')}\n`);
