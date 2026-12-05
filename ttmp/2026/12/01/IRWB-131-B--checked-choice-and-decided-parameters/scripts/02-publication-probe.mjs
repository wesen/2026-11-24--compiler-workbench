// Reproduce the guide's two publication options on CPU. Run at the repository root after npm run build.
import assert from 'node:assert/strict';
import { createArtifact } from '../../../../../../dist/framework/contracts/index.js';
import { IRStore } from '../../../../../../dist/framework/ir/index.js';
import { exactCost } from '../../../../../../dist/framework/measure/index.js';
import { transformation } from '../../../../../../dist/framework/passes/index.js';
import { bind, choose, runSync, step } from '../../../../../../dist/framework/strategy/chain.js';
import {
  ExpressionIR,
  expressionAdapter,
  exampleExpression,
} from '../../../../../../dist/labs/expressions.js';

const input = createArtifact(ExpressionIR, 'probe', exampleExpression());
const rootName = a => a.value.nodes.x.name;
let prepares = 0;
let plans = 0;
const rename = transformation({
  id: 'probe.rename',
  version: '1',
  ir: ExpressionIR,
  adapter: expressionAdapter,
  relation: 'exact',
  writes: { entities: ['expression.*'], relations: [] },
  prepare({ before, params }) {
    prepares++;
    return {
      native: {
        ...before.value,
        nodes: { ...before.value.nodes, x: { ...before.value.nodes.x, name: params } },
      },
      correspondence: [],
    };
  },
});
const plansInOrder = { id: 'proposal', version: '1', decide: () => String(++plans) };
const candidates = [
  { name: 'default', term: step(rename, { params: '5' }) },
  { name: 'proposal', term: bind(plansInOrder, rename) },
];
const cost = exactCost('probe.count', '1', 'ops', a => Number(rootName(a)));
const store = new IRStore();
store.retain(input);
const selected = runSync(choose('proposal', candidates, cost), input, { store });
const selectedName = selected.certificate.choices[0].chosen;
const value = rootName(store.head(input.id));
console.log('Held winner', {
  selectedName,
  value,
  plans,
  prepares,
  headAdvances: store.generation(input.id),
});
assert.equal(prepares, 2);
assert.equal(plans, 1);
assert.equal(value, '1');

// The guide also proposes re-running the winning term. Use a separate store to perform that experiment.
const rerun = runSync(candidates.find(c => c.name === selectedName).term, input, { store: new IRStore() });
console.log('Re-run of selected term', {
  value: rootName(rerun.result.artifact),
  plans,
  prepares,
  sameRevision: rerun.result.artifact.revision === selected.result.artifact.revision,
});
assert.notEqual(rerun.result.artifact.revision, selected.result.artifact.revision);
