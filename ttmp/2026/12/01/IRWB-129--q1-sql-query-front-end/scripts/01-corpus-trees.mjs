import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createIRArtifact } from '../../../../../../dist/framework/index.js';
import { bindQuery } from '../../../../../../dist/query/bind.js';
import { logicalAdapter } from '../../../../../../dist/query/ir.js';
import { parseQuery } from '../../../../../../dist/query/parser.js';
import { printLogicalQuery } from '../../../../../../dist/query/print.js';

const root = new URL('../../../../../../', import.meta.url);
for (const project of ['shop', 'uni', 'graph']) {
  const file = new URL(`corpus/query/${project}/main.sql`, root);
  const module = bindQuery(parseQuery(readFileSync(file, 'utf8')));
  createIRArtifact(logicalAdapter, project, module);
  for (const query of module.queries) {
    const postorder = [];
    function visit(id) {
      const node = query.nodes[id];
      if ('left' in node) {
        visit(node.left);
        visit(node.right);
      }
      if ('input' in node) visit(node.input);
      postorder.push(id);
    }
    visit(query.root);
    assert.deepEqual(
      postorder,
      postorder.map((_, i) => `n${i + 1}`),
    );
  }
  const expected = module.queries.map(printLogicalQuery).join('\n\n');
  process.stdout.write(`  ${project}: \`${expected}\`,\n`);
}
