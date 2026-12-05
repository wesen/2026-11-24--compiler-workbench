import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

const suite = process.argv[2];
if (!['typed', 'framework', 'workbench', 'stdlib', 'tensor', 'labs'].includes(suite)) {
  throw new Error('Name one suite: typed, framework, workbench, stdlib, tensor or labs');
}

const path = `tests/${suite}`;
const files = readdirSync(path)
  .filter(file => file.endsWith('.test.mjs') && !file.endsWith('-gpu.test.mjs'))
  .sort()
  .map(file => `${path}/${file}`);
const result = spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...files], {
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
