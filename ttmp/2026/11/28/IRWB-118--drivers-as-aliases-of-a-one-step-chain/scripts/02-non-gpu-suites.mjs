// Run at the repo root after npm run build.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

for (const suite of ['typed', 'framework', 'workbench', 'stdlib', 'tensor']) {
  const directory = `tests/${suite}`;
  const files = readdirSync(directory)
    .filter(file => file.endsWith('.test.mjs') && !file.endsWith('-gpu.test.mjs'))
    .map(file => `${directory}/${file}`);
  console.log(`\n${suite} (${files.length} files)`);
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], {
    encoding: 'utf8',
  });
  if (run.status === 0) {
    console.log(
      run.stdout
        .split('\n')
        .filter(line => line.startsWith('ℹ '))
        .join('\n'),
    );
  } else {
    console.log(run.stdout);
    console.error(run.error ?? run.stderr);
    process.exitCode = 1;
  }
}
