// Run on the final per-file TAP logs. Check that every requested CPU file finished.
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const results = fileURLToPath(new URL('../various/final-cpu/', import.meta.url));
const fields = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
console.log(['suite', 'files', ...fields].join('\t'));
for (const suite of ['framework', 'stdlib', 'tensor', 'workbench', 'typed']) {
  const files = readdirSync(join('tests', suite)).filter(f => f.endsWith('.test.mjs') && !f.endsWith('-gpu.test.mjs'));
  const counts = Object.fromEntries(fields.map(field => [field, 0]));
  for (const file of files) {
    const log = readFileSync(join(results, suite + '-' + basename(file) + '.tap'), 'utf8');
    for (const field of fields) {
      const match = log.match(new RegExp('^# ' + field + ' (\\d+)$', 'm'));
      if (!match) throw Error('Missing TAP summary for ' + suite + '/' + file);
      counts[field] += Number(match[1]);
    }
  }
  console.log([suite, files.length, ...Object.values(counts)].join('\t'));
  if (counts.fail || counts.cancelled) process.exitCode = 1;
}
