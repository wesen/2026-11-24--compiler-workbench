import test from 'node:test';
import assert from 'node:assert/strict';
import { bindQuery } from '../../dist/query/bind.js';
import { parseQuery } from '../../dist/query/parser.js';
import { skeleton } from '../../dist/query/normal-form.js';
import { blocksOf } from '../../dist/query/reorder.js';

test('join block order is observed through a partial sort and LIMIT and masked by a total sort', () => {
  const {
    catalog,
    queries: [query],
  } = bindQuery(
    parseQuery(`
    CREATE TABLE a (id INT, label STRING);
    CREATE TABLE b (id INT);
    QUERY joined AS SELECT a.id, a.label FROM a JOIN b ON a.id = b.id ORDER BY a.id LIMIT 2;
  `),
  );
  const limit = query.nodes[query.root];
  const sort = query.nodes[limit.input];
  const [block] = blocksOf(query, catalog);
  const join = query.nodes[block.root];
  const swapped = q => ({
    ...q,
    nodes: { ...q.nodes, [block.root]: { ...join, left: join.right, right: join.left } },
  });

  assert.equal(block.refusal, undefined);
  assert.equal(skeleton(query), skeleton(swapped(query)));

  // An enclosing bag still observes the order that selects which rows survive LIMIT.
  const partial = {
    ...query,
    ordered: false,
    nodes: { ...query.nodes, [limit.input]: { ...sort, keys: sort.keys.slice(0, 1) } },
  };
  assert.equal(blocksOf(partial, catalog)[0].refusal, 'the order of its rows reaches the observation');
  assert.notEqual(skeleton(partial), skeleton(swapped(partial)));
});
