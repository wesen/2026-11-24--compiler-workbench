#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { parseArgs } from 'node:util';
import { seededRandom } from '../dist/framework/index.js';
import { QueryError } from '../dist/query/evaluate.js';
import { databases } from '../dist/query/generate.js';
import { compileQuery, explain, optimizeQueryAsync, runQuery } from '../dist/query/index.js';

async function main() {
  const { positionals, values } = parseArgs({
    options: {
      cost: { type: 'string', default: 'estimate' },
      choice: { type: 'string', default: 'query' },
      query: { type: 'string' },
      rows: { type: 'string' },
    },
    allowPositionals: true,
  });
  if (positionals.length !== 1) {
    throw new Error(
      'Usage: node tools/query.mjs <file.sql> [--cost estimate|work|time] [--choice query|module] [--query name] [--rows n]',
    );
  }
  const { cost, choice, query } = values;
  if (!['estimate', 'work', 'time'].includes(cost)) throw new Error('Expected --cost estimate, work or time');
  if (choice !== 'query' && choice !== 'module') throw new Error('Expected --choice query or module');
  const limit = values.rows === undefined ? Infinity : Number(values.rows);
  if (values.rows !== undefined && (!/^\d+$/.test(values.rows) || !Number.isSafeInteger(limit)))
    throw new Error('Expected --rows to be a nonnegative safe integer');

  const origin = compileQuery(readFileSync(positionals[0], 'utf8'));
  if (query !== undefined && !origin.value.queries.some(plan => plan.name === query))
    throw new Error(`Unknown query ${query}`);
  // The asynchronous driver serves every cost; `time` (measured, sampled) needs it.
  const device = `${cpus()[0]?.model ?? 'cpu'} x${cpus().length}, node ${process.version}`;
  const result = await optimizeQueryAsync(origin, { cost, choice, device });
  console.log(explain(result));

  // The generator gives empty and singleton databases first, followed by the seeded random sample.
  const db = databases(origin.value, seededRandom(138), 3).at(-1);
  for (const plan of result.physical.value.queries) {
    if (query !== undefined && plan.name !== query) continue;
    try {
      const { rows, work } = runQuery(result.physical, plan.name, db);
      console.log(
        `\nResult ${plan.name} (${rows.length} rows, ${work} work)\n${JSON.stringify(plan.output.map(c => c.name))}`,
      );
      for (const row of rows.slice(0, limit)) console.log(JSON.stringify(plan.output.map(c => row[c.id])));
    } catch (error) {
      if (!(error instanceof QueryError)) throw error;
      console.log(`\nResult ${plan.name} (error ${error.code}) ${error.message}`);
    }
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
