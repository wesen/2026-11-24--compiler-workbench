import { readdirSync, readFileSync } from 'node:fs';
import { planCost } from '../../../../../../dist/query/cost.js';
import { compileQuery, optimizeQuery } from '../../../../../../dist/query/index.js';
import { fixedPlanners, materialize, planners } from '../../../../../../dist/query/lower.js';

for (const dir of readdirSync('corpus/query', { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  const origin = compileQuery(readFileSync(`corpus/query/${dir.name}/main.sql`, 'utf8'));
  const { certificate, physical } = optimizeQuery(origin);
  const rewritten = certificate.steps.find(
    step => step.id === 'query.join-order' || step.id === 'query.lower',
  ).outcome.result.before.value;
  const raw = materialize(origin.value, fixedPlanners.naive(origin.value), 'naive', 'binder').output;
  const syntactic = materialize(rewritten, planners.cost(rewritten), 'cost', 'syntactic').output;
  const { catalog } = origin.value;
  let binderTotal = 0;
  let chosenTotal = 0;
  for (const [i, plan] of physical.value.queries.entries()) {
    const chosen = planCost(plan, catalog);
    const baseline = planCost(raw.queries[i], catalog);
    binderTotal += baseline.total;
    chosenTotal += chosen.total;
    if (plan.name === 'threshold' || chosen.total > baseline.total)
      console.log(
        `${dir.name}.${plan.name}: unrewritten ${JSON.stringify(baseline)} → chosen ${JSON.stringify(chosen)}`,
      );
    if (chosen.total > planCost(syntactic.queries[i], catalog).total)
      console.log(`${dir.name}.${plan.name}: chosen exceeds rewritten syntactic plan`);
  }
  console.log(`${dir.name}: unrewritten module ${binderTotal} → chosen module ${chosenTotal}`);
}
