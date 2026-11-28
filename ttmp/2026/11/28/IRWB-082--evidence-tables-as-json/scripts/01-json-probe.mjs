import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'irwb082-'));
try {
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dir, 'data.json'), '{"x":1}');
  writeFileSync(join(dir, 'main.ts'), "import data from './data.json' with { type: 'json' }; console.log(data.x);\n");
  execFileSync(resolve('node_modules/.bin/tsc'), ['--module', 'NodeNext', '--moduleResolution', 'NodeNext', '--target', 'ES2022', '--resolveJsonModule', '--outDir', join(dir, 'out'), join(dir, 'main.ts')], { stdio: 'inherit' });
  console.log('JSON copied:', existsSync(join(dir, 'out/data.json')));
  execFileSync(process.execPath, [join(dir, 'out/main.js')], { stdio: 'inherit' });
} finally { rmSync(dir, { recursive: true, force: true }); }
