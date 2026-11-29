import { readFileSync } from 'node:fs';

const profile = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const nodes = new Map(profile.nodes.map(n => [n.id, n]));
const parents = new Map(profile.nodes.flatMap(n => (n.children ?? []).map(id => [id, n.id])));
const rows = new Map();
const add = (key, ms) => rows.set(key, (rows.get(key) ?? 0) + ms);
for (const [i, id] of profile.samples.entries()) {
  const stack = [];
  for (let n = id; n; n = parents.get(n)) stack.push(nodes.get(n).callFrame.functionName);
  const route = stack.includes('runChain') ? 'chain' : 'single';
  const stage = [
    'contractSteps',
    'prepareCross',
    'runDifferential',
    'covered',
    'makeCorrespondence',
    'compareImageCase',
    'simulate',
    'project',
    'verifyTransformationSteps',
  ].filter(n => stack.includes(n));
  const ms = profile.timeDeltas[i] / 1000;
  for (const n of stage) add(route + ' / ' + n, ms);
  if (stack.includes('contractSteps')) add(route + ' contract leaf / ' + (stack[0] || '<anonymous>'), ms);
}
for (const [key, ms] of [...rows].sort((a, b) => b[1] - a[1]).slice(0, 35))
  console.log(ms.toFixed(0).padStart(7), key);
