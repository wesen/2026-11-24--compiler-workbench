// Adapts each lane's c7-choose.test.mjs to run against the other lane's dist/ (review-7b cross-run).
// Only renames and API-shape differences are adapted; each adaptation is listed in ADAPT below and printed.
// Usage: node 05-adapt-cross-tests.mjs <worktrees dir> <out dir>
import fs from 'node:fs';
import path from 'node:path';
const [W, OUT] = process.argv.slice(2);
const rewrite = (src, target) =>
  src.replaceAll("'../../dist/", `'${W}/review-7b-${target}/dist/`).replaceAll("'../../tools/", `'${W}/review-7b-${target}/tools/`);
const ADAPT = {
  // X's tests on Y
  x: [
    ['premise string: X writes "cost model <id>@<v>", Y "cost <id>@<v>"',
      "['cost model c7.time@1']", "['cost c7.time@1']"],
    ['sync error text differs (both refuse; same rule)',
      '/choose d: cost c7\\.time@1 is sampled; a measured choice runs only under the asynchronous driver \\(run\\)/',
      '/Sampled cost c7\\.time requires the asynchronous driver/'],
    ['step() error text: X "Step <id> must declare", Y "Pass <id> must declare"',
      '/Step c7\\.a must declare its relation/', '/must declare its relation/'],
    ['bind report: Y adds a params fingerprint; compare by and value only (twice)',
      "assert.deepEqual(o.certificate.steps[1].decided, { by: 'c7.decider@3', value: { value: count } });",
      "{ const { by, value } = o.certificate.steps[1].decided; assert.deepEqual({ by, value }, { by: 'c7.decider@3', value: { value: count } }); }"],
    ['bind report (refusing decider): same',
      "assert.deepEqual(no.certificate.steps[0].decided, { by: 'c7.decider@3', value: { value: -1 } });",
      "{ const { by, value } = no.certificate.steps[0].decided; assert.deepEqual({ by, value }, { by: 'c7.decider@3', value: { value: -1 } }); }"],
    ['decide: X exports a generator decide(cost, candidates, options) with a reason; Y exports rank() with that shape (no reason) and a one-look decide(cost, observations)',
      'const replay = await driveAsync(\n    decide(', 'const replay0 = await driveAsync(\n    YRANK.rank('],
    ['…and derive the reason from the winner index',
      '  assert.equal(measured[replay.winner].name, record.chosen);',
      "  const replay = { ...replay0, reason: replay0.winner ? 'faster' : 'incumbent-not-beaten' };\n  assert.equal(measured[replay.winner].name, record.chosen);"],
    ['import Y rank',
      "const { ExpressionIR, expressionAdapter, exampleExpression }",
      `const YRANK = await import('${W}/review-7b-y/dist/framework/strategy/choose.js');\nconst { ExpressionIR, expressionAdapter, exampleExpression }`],
  ],
  // Y's tests on X
  y: [
    ['premise string: Y writes "cost <id>@<v>", X "cost model <id>@<v>"',
      "assert.deepEqual(e.premises, ['cost count@1']);", "assert.deepEqual(e.premises, ['cost model count@1']);"],
    ['sync error text differs (both refuse; same rule)',
      '/Sampled cost timer requires the asynchronous driver/', '/cost timer@1 is sampled/'],
    ['bind report: X has no params fingerprint; compare by and value only',
      "assert.deepEqual(report.decided, { by: 'planner@2', params: fingerprint(value), value });",
      "assert.deepEqual({ by: report.decided.by, value: report.decided.value }, { by: 'planner@2', value });"],
    ['decide: Y one-look decide(cost, observations, options) → X has no pure one-look function; emulate with X decide over a cost serving the slice, looks [n]',
      "import { decide } from",
      "import { decide as xDecide } from"],
  ],
};
const yShim = `
import { driveSync as __ds } from '${W}/review-7b-x/dist/framework/core/steps.js';
// one look of X's decide: a cost serving exactly these observations, looks [n]
const decide = (cost, observations, options = {}) => {
  const n = observations[0].values.length;
  const served = { ...cost, *observe() { return observations; } };
  const d = __ds(xDecide(served, observations.map(() => ({})), { ...options, looks: [n], alpha: (options.alpha ?? 0.05) / (options.looks ?? [5, 10, 15]).length }), 'decide');
  return d;
};
`;
for (const [from, to] of [['x', 'y'], ['y', 'x']]) {
  let src = rewrite(fs.readFileSync(`${W}/review-7b-${from}/tests/framework/c7-choose.test.mjs`, 'utf8'), to);
  for (const [why, a, b] of ADAPT[from]) {
    if (!src.includes(a)) throw new Error(`adaptation not found (${from}): ${why}`);
    src = src.replace(a, b);
    console.log(`${from} tests on ${to}: ${why}`);
  }
  if (from === 'y') src = src.replace("import { ExpressionIR", yShim + "import { ExpressionIR");
  fs.writeFileSync(path.join(OUT, from === 'x' ? '03-x-tests-on-y.test.mjs' : '04-y-tests-on-x.test.mjs'), src);
}
