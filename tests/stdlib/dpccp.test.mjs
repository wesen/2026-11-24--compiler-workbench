import test from 'node:test';
import assert from 'node:assert/strict';
import { csgCmpPairs } from '../../dist/stdlib/index.js';

// ---------- DPccp's enumeration ----------

const bit = i => 1 << i;
const graphs = {
  chain: n => Array.from({ length: n }, (_, i) => (i > 0 ? bit(i - 1) : 0) | (i < n - 1 ? bit(i + 1) : 0)),
  star: n => Array.from({ length: n }, (_, i) => (i === 0 ? ((1 << n) - 1) & ~1 : 1)),
  clique: n => Array.from({ length: n }, (_, i) => ((1 << n) - 1) & ~bit(i)),
  cycle: n =>
    Array.from({ length: n }, (_, i) => bit((i + 1) % n) | bit((i + n - 1) % n)).map((m, i) => m & ~bit(i)),
};
/** The closed formulas of Moerkotte and Neumann (VLDB 2006) for the number of csg-cmp pairs. */
const formula = {
  chain: n => (n ** 3 - n) / 6,
  star: n => (n - 1) * 2 ** (n - 2),
  clique: n => (3 ** n - 2 ** (n + 1) + 1) / 2,
};
function connected(adj, set) {
  if (!set) return false;
  let seen = set & -set;
  for (;;) {
    let next = seen;
    for (let v = 0; v < adj.length; v++) if (seen & bit(v)) next |= adj[v] & set;
    if (next === seen) return seen === set;
    seen = next;
  }
}
/** Brute force: unordered pairs of disjoint, connected, adjacent vertex sets. */
function bruteCcp(adj) {
  const n = adj.length,
    pairs = new Set();
  for (let a = 1; a < 1 << n; a++)
    for (let b = a + 1; b < 1 << n; b++) {
      if (a & b || !connected(adj, a) || !connected(adj, b)) continue;
      let touch = false;
      for (let v = 0; v < n; v++) if (a & bit(v) && adj[v] & b) touch = true;
      if (touch) pairs.add(`${a},${b}`);
    }
  return pairs;
}

test("DPccp's enumeration emits every csg-cmp pair exactly once (chain, star, clique, cycle; 2 to 8 vertices)", () => {
  for (const [name, make] of Object.entries(graphs))
    for (let n = 2; n <= 8; n++) {
      const adj = make(n);
      const emitted = csgCmpPairs(adj).map(([a, b]) => (a < b ? `${a},${b}` : `${b},${a}`));
      const expected = bruteCcp(adj);
      assert.equal(new Set(emitted).size, emitted.length, `${name} ${n}: a pair emitted twice`);
      assert.deepEqual(new Set(emitted), expected, `${name} ${n}`);
      if (formula[name]) assert.equal(emitted.length, formula[name](n), `${name} ${n}: the closed formula`);
    }
});
