#!/usr/bin/env node
// IRWB-084 probe 01: what the analysis manager records after the O2 pipeline, to compare before and after lane 1A.
//   node 01-manager-records.mjs > out.txt      (from the worktree root, after `npm run build`)
// Prints, per project: the property fact ids (hashed together), the analysis record ids (hashed together), and per
// contract execution its status, whether it carries an invocationId, and the keys of its ensures evidence. A
// difference in the fact or analysis hash names a record whose id changed.
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const imp = p => import(pathToFileURL(resolve(root, p)).href);
const sha = x => createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16);
const { installVendor } = await imp('tools/node-vendor.mjs');
await installVendor();
const { projectFiles } = await imp('tools/corpus.mjs');
const { projectSource } = await imp('dist/typed/project.js');
const { Program } = await imp('dist/typed/program.js');

for (const id of ['strength', 'first-steps', 'div-magic', 'strings']) {
  const p = Program.fromProject(projectSource(id, projectFiles(id)));
  try {
    await p.pipeline('O2');
  } catch (e) {
    console.log(id, 'pipeline error', e.message.slice(0, 120));
  }
  const s = p.manager.snapshot();
  const executions = s.executions.map(x => [
    x.status,
    'invocationId' in x ? 'inv' : '-',
    Object.keys(x.checks.find(c => c.phase === 'ensures')?.evidence ?? {}).sort().join(','),
  ]);
  const shapes = {};
  for (const e of executions) shapes[e.join(' ')] = (shapes[e.join(' ')] ?? 0) + 1;
  console.log(
    JSON.stringify({
      id,
      revisions: p.revisions.length,
      head: p.head.revision,
      facts: s.facts.length,
      factIds: sha(s.facts.map(f => f.id)),
      analyses: s.analyses.length,
      analysisIds: sha(s.analyses.map(a => a.id)),
      executions: shapes,
    }),
  );
}

// the one property in src (labs/contracts.ts) through a v6 contract, on the expression lab (tests/framework/one-runner)
{
  const { AnalysisManager, createArtifact } = await imp('dist/framework/contracts/index.js');
  const { applyTransformation, transformation } = await imp('dist/framework/passes/index.js');
  const { ExpressionIR, expressionAdapter, exampleExpression } = await imp('dist/labs/expressions.js');
  const { expressionContract } = await imp('dist/labs/contracts.js');
  const cse = transformation({
    id: 'probe.cse',
    version: '1',
    description: 'merge squareCopy into square',
    ir: ExpressionIR,
    adapter: expressionAdapter,
    writes: { entities: ['expression.*'], relations: ['operand', 'contains'] },
    relation: 'exact',
    prepare({ before }) {
      const ns = structuredClone(before.value.nodes);
      delete ns.squareCopy;
      for (const n of Object.values(ns)) if (n.args) n.args = n.args.map(x => (x === 'squareCopy' ? 'square' : x));
      return {
        native: { root: before.value.root, nodes: ns },
        correspondence: [{ from: ['square', 'squareCopy'], to: ['square'], relation: 'cse' }],
      };
    },
  });
  const manager = new AnalysisManager();
  const r = await applyTransformation(cse, createArtifact(ExpressionIR, 'e', exampleExpression()), {
    manager,
    ensures: [expressionContract],
  });
  const s = manager.snapshot();
  console.log(
    JSON.stringify({
      id: 'labs.expression-contract',
      head: r.artifact.revision,
      facts: s.facts.map(f => f.id),
      analysisIds: sha(s.analyses.map(a => a.id)),
      executions: s.executions.map(x => [x.id, x.status, 'invocationId' in x ? x.invocationId : '-']),
    }),
  );
}
