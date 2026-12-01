import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { bindQuery } from '../../dist/query/bind.js';
import { parseQuery } from '../../dist/query/parser.js';
import { columnTypes } from '../../dist/query/physical.js';

const corpus = new URL('../../corpus/query/', import.meta.url);
export function* corpusExpressions() {
  function* walk(expr, scope) {
    yield [expr, scope];
    if ('args' in expr) for (const arg of expr.args) yield* walk(arg, scope);
    if ('arg' in expr) yield* walk(expr.arg, scope);
  }
  for (const dir of readdirSync(corpus).sort()) {
    const file = new URL(dir + '/main.sql', corpus);
    if (!existsSync(file)) continue;
    const { catalog, queries } = bindQuery(parseQuery(readFileSync(file, 'utf8')));
    for (const query of queries) {
      const types = columnTypes(query, catalog);
      const expressions = [];
      for (const [id, node] of Object.entries(query.nodes)) {
        const scope = types.get('input' in node ? node.input : id);
        if ('pred' in node) expressions.push(...walk(node.pred, scope));
        if ('cond' in node) expressions.push(...walk(node.cond, scope));
        if ('exprs' in node) for (const item of node.exprs) expressions.push(...walk(item.expr, scope));
        if ('aggs' in node)
          for (const agg of node.aggs) if (agg.arg) expressions.push(...walk(agg.arg, scope));
        if ('keys' in node) for (const key of node.keys) expressions.push(...walk(key.expr, scope));
      }
      yield [dir + '/' + query.name, expressions];
    }
  }
}
