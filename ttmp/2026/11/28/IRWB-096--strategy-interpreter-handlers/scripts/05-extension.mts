// Run from the repository root after npm run build with node --experimental-strip-types.
import assert from 'node:assert/strict';
import { AlgorithmRegistry, deserialize, execute, executeSync, insertAfter, plan, registerStrategyLeaf, sequence, serialize, validate, walk, type NodeBase } from '../../../../../../dist/framework/strategy/index.js';
declare module '../../../../../../dist/framework/strategy/ir.js' {
  interface StrategyLeafNodes {
    'probe.note': NodeBase & { kind: 'probe.note'; label: string };
  }
}
const node = { kind: 'probe.note', id: 'note', label: 'hello' } as const;
const raw = { formatVersion: 1, id: 'probe', root: node };
assert.equal(validate(raw).valid, false);
registerStrategyLeaf('probe.note', {
  fields: [],
  validate(n, path, { issue }) {
    if (typeof n.label !== 'string') issue(path, 'label-required', 'Note needs a label');
  },
}, function* (n, { current, evidence }) {
  evidence(n.label, current);
  return current;
});
assert.equal(validate({ ...raw, root: { kind: node.kind, id: node.id } }).issues[0].code, 'label-required');
const p = insertAfter(plan('probe', sequence('root', node)), 'note', { ...node, id: 'next' });
assert.deepEqual(walk(deserialize(serialize(p))).map(v => v.node.id), ['root', 'note', 'next']);
const r = new AlgorithmRegistry();
for (const result of [executeSync(p, r, 7), await execute(p, r, 7)]) {
  assert.equal(result.value, 7);
  assert.deepEqual(result.records[1].evidence, [{ label: 'hello', data: 7 }]);
}
console.log('External leaf passed validation, editing, serialization and both drivers.');
