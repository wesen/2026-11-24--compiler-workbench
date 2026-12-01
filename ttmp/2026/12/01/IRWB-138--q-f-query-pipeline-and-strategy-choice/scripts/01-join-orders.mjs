import { readdirSync, readFileSync } from 'node:fs';
import {
  attemptStep,
  createIRArtifact,
  orThrow,
  runSync,
  seq,
} from '../../../../../../dist/framework/index.js';
import { bindQuery } from '../../../../../../dist/query/bind.js';
import { logicalAdapter } from '../../../../../../dist/query/ir.js';
import { parseQuery } from '../../../../../../dist/query/parser.js';
import { REWRITE_PASSES } from '../../../../../../dist/query/passes.js';
import { joinStep } from '../../../../../../dist/query/reorder.js';

export function joinShape(query) {
  function visit(id) {
    const node = query.nodes[id];
    if ('alias' in node) return node.alias;
    if ('left' in node) return '(' + [visit(node.left), visit(node.right)].join(' ⋈ ') + ')';
    return visit(node.input);
  }
  return visit(query.root);
}

if (import.meta.main) {
  let total = 0;
  for (const entry of readdirSync('corpus/query', { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const source = readFileSync(`corpus/query/${entry.name}/main.sql`, 'utf8');
    const origin = createIRArtifact(logicalAdapter, entry.name, bindQuery(parseQuery(source)));
    const result = runSync(seq(...REWRITE_PASSES.map(pass => attemptStep(pass)), joinStep()), origin);
    for (const [i, query] of orThrow(result).artifact.value.queries.entries()) {
      const before = joinShape(origin.value.queries[i]);
      const after = joinShape(query);
      if (before === after) continue;
      total++;
      console.log(`${entry.name}.${query.name}  ${before} → ${after}`);
    }
  }
  console.log(`${total} changed join trees`);
}
