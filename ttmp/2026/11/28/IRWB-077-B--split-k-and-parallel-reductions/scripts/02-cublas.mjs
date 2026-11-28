import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';

const source = String.raw`
#include <cuda_runtime.h>
#include <cublas_v2.h>
#include <algorithm>
#include <array>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>

template<class Status> void check(Status status) {
  if (status != 0) {
    std::fprintf(stderr, "CUDA/cuBLAS status %d\n", static_cast<int>(status));
    std::exit(1);
  }
}

float* upload(FILE* input, int count) {
  std::vector<float> host(count);
  if (std::fread(host.data(), sizeof(float), count, input) != static_cast<size_t>(count)) std::exit(2);
  float* device;
  check(cudaMalloc(&device, count * sizeof(float)));
  check(cudaMemcpy(device, host.data(), count * sizeof(float), cudaMemcpyHostToDevice));
  return device;
}

int main(int argc, char** argv) {
  if (argc != 2) return 2;
  const bool score = std::strcmp(argv[1], "attention-score") == 0;
  const int m = 1024, n = score ? 1024 : 64, k = score ? 64 : 1024;
  FILE* input = std::fopen("inputs.bin", "rb");
  if (!input) return 2;
  float* left = upload(input, m * k);
  float* right = upload(input, k * n);
  std::fclose(input);
  float* result;
  check(cudaMalloc(&result, m * n * sizeof(float)));
  cublasHandle_t handle;
  check(cublasCreate(&handle));
  const float alpha = score ? 0.125f : 1.0f, beta = 0.0f;
  auto launch = [&]() {
    // Column-major cuBLAS produces the transpose of the row-major result.
    check(cublasSgemm(handle, score ? CUBLAS_OP_T : CUBLAS_OP_N, CUBLAS_OP_N,
      n, m, k, &alpha, right, score ? k : n, left, k, &beta, result, n));
  };
  cudaEvent_t start, stop;
  check(cudaEventCreate(&start));
  check(cudaEventCreate(&stop));
  launch();
  check(cudaDeviceSynchronize());
  std::array<float, 3> trials{};
  for (float& ms : trials) {
    check(cudaEventRecord(start));
    launch();
    check(cudaEventRecord(stop));
    check(cudaEventSynchronize(stop));
    check(cudaEventElapsedTime(&ms, start, stop));
  }
  std::sort(trials.begin(), trials.end());
  std::printf("%.9f\n", trials[1]);
  check(cudaEventDestroy(start));
  check(cudaEventDestroy(stop));
  check(cublasDestroy(handle));
  check(cudaFree(left));
  check(cudaFree(right));
  check(cudaFree(result));
}
`;

if (process.argv[2] !== '--timed') throw Error('Use --timed');
const runner = fileURLToPath(new URL('../../../../../../tools/cuda-remote.mjs', import.meta.url));
const cases = [['attention-score', 1024 * 64 * 2], ['attention-out', 1024 * 1024 + 1024 * 64]];
const dir = mkdtempSync(join(tmpdir(), 'irwb-cublas-077b-'));
const times = cases.map(() => []);
try {
  writeFileSync(join(dir, 'main.cu'), source);
  for (let call = 0; call < 5; call++) {
    for (const [i, [name, count]] of cases.entries()) {
      const random = seededRandom(20);
      const inputs = Float32Array.from({ length: count }, () => 0.2 * random() - 0.1);
      writeFileSync(join(dir, 'inputs.bin'), Buffer.from(inputs.buffer));
      const result = JSON.parse(execFileSync(process.execPath,
        [runner, dir, '--timed', '--link', 'cublas', '--runtime-input', 'inputs.bin', '--', name],
        { encoding: 'utf8' }));
      const ms = Number(result.stdout.trim());
      if (result.exit !== 0 || !Number.isFinite(ms) || ms <= 0) throw Error(JSON.stringify(result));
      times[i].push(ms);
    }
  }
  for (const [i, [name]] of cases.entries())
    console.log(JSON.stringify({ name, times: times[i], median: [...times[i]].sort((a,b) => a-b)[2] }));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
