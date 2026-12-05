// IRWB-142 (lane Q-G): a strategy per query, and the measured-time cost.
//   - per-query choice (`eachPart`) is never worse, query by query, than the module-level choice under an exact
//     cost (the estimate on the full catalogs; counted work at rows / 200), and so not worse in total either;
//   - every per-query `ChoiceRecord` replays (`replayChoice`) to its choice and comparisons;
//   - `optimizeQueryAsync` gives the synchronous result under the estimate;
//   - `cost: 'time'` is a sampled cost: its records carry provenance and sampled comparisons and replay, and the
//     synchronous entry refuses it; the CLI's `--cost time` runs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { replayChoice, seededRandom } from '../../dist/framework/index.js';
import { planCost } from '../../dist/query/cost.js';
import { execute } from '../../dist/query/execute.js';
import { sampleDatabase } from '../../dist/query/generate.js';
import { compileQuery, optimizeQuery, optimizeQueryAsync } from '../../dist/query/index.js';

const corpus = new URL('../../corpus/query/', import.meta.url);
const schemas = readdirSync(corpus, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(({ name }) => ({ name, source: readFileSync(new URL(name + '/main.sql', corpus), 'utf8') }));
const scaled = source =>
  source.replace(/\bROWS (\d+)/g, (_, rows) => `ROWS ${Math.ceil(Number(rows) / 200)}`);

function work(plan, catalog, db) {
  let charged;
  try {
    return execute(plan, catalog, db, w => (charged = w)).work;
  } catch (error) {
    if (charged === undefined) throw error;
    return charged;
  }
}
const plain = value => JSON.parse(JSON.stringify(value));
function replays(record) {
  const replayed = replayChoice(record);
  assert.equal(replayed.chosen, record.chosen, `${record.part}: replayed choice`);
  assert.deepEqual(
    plain(replayed.comparisons),
    plain(record.comparisons),
    `${record.part}: replayed comparisons`,
  );
}

for (const { name, source } of schemas)
  for (const cost of ['estimate', 'work'])
    test(`${name} / ${cost}: per-query choice is never worse per query than the module-level choice, and replays`, () => {
      const origin = compileQuery(cost === 'work' ? scaled(source) : source);
      const perQuery = optimizeQuery(origin, { cost });
      const perModule = optimizeQuery(origin, { cost, choice: 'module' });
      const { catalog } = origin.value;
      const db = cost === 'work' && sampleDatabase(origin.value, seededRandom(1));
      const of = plan => (cost === 'work' ? work(plan, catalog, db) : planCost(plan, catalog).total);
      let totals = [0, 0];
      for (const [i, plan] of perQuery.physical.value.queries.entries()) {
        const other = perModule.physical.value.queries[i];
        assert.equal(plan.name, other.name);
        assert.ok(of(plan) <= of(other), `${plan.name}: ${of(plan)} > ${of(other)}`);
        totals = [totals[0] + of(plan), totals[1] + of(other)];
      }
      assert.ok(totals[0] <= totals[1]);
      const records = perQuery.certificate.choices;
      assert.deepEqual(
        records.map(r => r.part),
        origin.value.queries.map(q => q.name),
      );
      // the module's record ranks the sums of what the per-query records observed
      const [module] = perModule.certificate.choices;
      assert.equal(module.part, undefined);
      for (const [k, alternative] of module.alternatives.entries()) {
        const sum = records.reduce((s, r) => s + r.alternatives[k].observation.values[0], 0);
        assert.ok(
          Math.abs(sum - alternative.observation.values[0]) <= 1e-6 * sum,
          `${alternative.name} total`,
        );
      }
      for (const record of [...records, module]) replays(record);
      assert.deepEqual(perQuery.certificate.relation, perModule.certificate.relation);
      assert.deepEqual(
        [perQuery.certificate.evidence.verdict, perQuery.certificate.evidence.strength],
        ['holds', 'sampled'],
      );
    });

test('optimizeQueryAsync gives the synchronous result under the estimate', async () => {
  const origin = compileQuery(schemas.find(s => s.name === 'uni').source);
  const sync = optimizeQuery(origin);
  const async = await optimizeQueryAsync(origin);
  assert.equal(async.physical.revision, sync.physical.revision);
  assert.deepEqual(plain(async.certificate.choices), plain(sync.certificate.choices));
});

const SMALL = `
  CREATE TABLE t (k INT NOT NULL, v INT, x FLOAT, PRIMARY KEY (k));
  CREATE TABLE u (k INT NOT NULL, w INT, PRIMARY KEY (k));
  STATS t ROWS 40;
  STATS u ROWS 30;
  QUERY joined AS SELECT t.v, u.w FROM t JOIN u ON t.k = u.k WHERE t.v > 1;
  QUERY total AS SELECT SUM(x) AS s FROM t;
`;

test('the time cost: sampled records with provenance that replay; the synchronous entry refuses it', async () => {
  const origin = compileQuery(SMALL);
  assert.throws(() => optimizeQuery(origin, { cost: 'time' }), /optimizeQueryAsync/);
  const { certificate } = await optimizeQueryAsync(origin, { cost: 'time', device: 'test device' });
  assert.deepEqual([certificate.evidence.verdict, certificate.evidence.strength], ['holds', 'sampled']);
  const records = certificate.choices;
  assert.deepEqual(
    records.map(r => r.part),
    ['joined', 'total'],
  );
  const db = sampleDatabase(origin.value, seededRandom(1));
  for (const record of records) {
    assert.deepEqual(record.cost, { id: 'query.time', version: '1', kind: 'sampled', unit: 'ms' });
    assert.deepEqual(Object.keys(record.provenance).sort(), ['data', 'device', 'protocol', 'workload']);
    assert.equal(record.provenance.device, 'test device');
    assert.equal(record.provenance.workload, `t=${db.t.length}, u=${db.u.length}; seed 1`);
    assert.ok(record.looks >= 1);
    for (const alternative of record.alternatives) {
      assert.equal(alternative.status, 'accepted');
      assert.ok(alternative.observation.values.length >= 5);
      assert.ok(alternative.observation.values.every(v => v >= 0));
    }
    assert.ok(record.comparisons.every(e => e.strength === 'sampled'));
    replays(record);
  }
});

test('the CLI runs with --cost time', () => {
  const dir = mkdtempSync(join(tmpdir(), 'irwb-142-'));
  try {
    const file = join(dir, 'small.sql');
    writeFileSync(file, SMALL);
    const cli = spawnSync(process.execPath, ['tools/query.mjs', file, '--cost', 'time', '--rows', '2'], {
      encoding: 'utf8',
    });
    assert.equal(cli.status, 0, cli.stderr);
    assert.match(cli.stdout, /Per query \(strategy, relation, evidence, costs\)\njoined: \w+ .* median/);
    assert.match(cli.stdout, /"id": "query\.time"/);
    assert.match(cli.stdout, /Result joined/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
