// Inject an invalidation between discharge and publication to test a batch of held contracts.
import {
  AnalysisManager,
  FiniteNumber,
  createArtifact,
  defineAnalysis,
  defineInvariant,
  defineTransformation,
} from '../../../../../../dist/framework/contracts/index.js';
import { IRStore } from '../../../../../../dist/framework/ir/index.js';
import { transformation } from '../../../../../../dist/framework/passes/index.js';
import { run, seq, spanning } from '../../../../../../dist/framework/strategy/index.js';
import {
  ExpressionIR,
  exampleExpression,
  expressionAdapter,
} from '../../../../../../dist/labs/expressions.js';

const input = createArtifact(ExpressionIR, 'expressions', exampleExpression());
const manager = new AnalysisManager();
const store = new IRStore();
store.retain(input);
const count = defineAnalysis({
  id: 'probe.count',
  version: '1',
  description: 'Count nodes',
  input: ExpressionIR,
  output: FiniteNumber,
  run: (_ctx, artifact) => Object.keys(artifact.value.nodes).length,
});
manager.analyseSync(count, input);

const pass = (id, check) => {
  const invariant = defineInvariant({
    id: id + '.condition',
    version: '1',
    description: 'Check during discharge',
    inputs: { origin: ExpressionIR },
    check,
  });
  const contract = defineTransformation({
    id: id + '.contract',
    version: '1',
    description: 'Hold one contract execution',
    inputs: { input: ExpressionIR, origin: ExpressionIR },
    outputs: { output: ExpressionIR },
    requires: [{ invariant, bindings: { origin: { from: 'inputs', port: 'origin' } } }],
  });
  return transformation({
    id,
    version: '1',
    description: 'Add an unused constant',
    relation: 'exact',
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['contains'] },
    prepare: ({ before }) => ({
      native: { ...before.value, nodes: { ...before.value.nodes, [id]: { op: 'constant', value: 0 } } },
    }),
    obligations: { ensures: [contract] },
  });
};
const first = pass('first', () => ({ ok: true }));
const second = pass('second', async (ctx, { origin }) => ({
  ok: (await ctx.analysis(count, origin)) > 0,
}));
const term = spanning(seq(first, second), {
  id: 'probe.invalidate',
  version: '1',
  run() {
    manager.invalidate(count, input, 'probe: invalidate between discharge and publication');
    return { claim: 'probe.invalidate', verdict: 'holds', strength: 'proved', method: 'probe', premises: [] };
  },
});
try {
  const outcome = await run(term, input, { manager, store, mode: 'fused' });
  console.log('outcome:', outcome.status);
} catch (error) {
  console.log('publication error:', error.message);
}
console.log('head unchanged:', store.head(input.id).revision === input.revision);
console.log(
  'executions:',
  manager.snapshot().executions.map(e => [e.transformation.id, e.status]),
);
