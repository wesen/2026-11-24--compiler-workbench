// IRWB-078-A script 08: count the floating-point instructions nvcc emits for matmul's CUDA unit, uncontracted and
// contracted: the unit is compiled to a cubin for sm_121 on the GPU machine and disassembled (cuobjdump -sass).
//   node scripts/08-sass-count.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cudaSource } from '../../../../../../dist/tensor/index.js';
import { corpus, programs } from './00-lib.mjs';

const host = process.env.CUDA_REMOTE_HOST ?? 'manuel@bling';
const nvcc = process.env.CUDA_REMOTE_NVCC ?? '/usr/local/cuda-13.0/bin/nvcc';
const sides = programs(corpus('matmul'));
const dir = mkdtempSync(join(tmpdir(), 'irwb-078-sass-'));
try {
  for (const [side, program] of Object.entries(sides)) {
    const file = join(dir, side + '.cu');
    writeFileSync(file, cudaSource(program, 'matmul'));
    const remote = execFileSync('ssh', [host, 'mktemp -d']).toString().trim();
    execFileSync('scp', ['-q', file, `${host}:${remote}/main.cu`]);
    const sass = execFileSync('ssh', [
      host,
      `cd ${remote} && ${nvcc} -O3 -arch=sm_121 -cubin -o main.cubin main.cu && ${nvcc.replace(/nvcc$/, 'cuobjdump')} -sass main.cubin; rm -rf ${remote}`,
    ], { maxBuffer: 1 << 28 }).toString();
    const count = op => (sass.match(new RegExp(`\\b${op}\\b`, 'g')) ?? []).length;
    console.log(JSON.stringify({ side, FFMA: count('FFMA'), FMUL: count('FMUL'), FADD: count('FADD'), lines: sass.split('\n').length }));
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
