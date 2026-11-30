# Changelog

## 2026-11-29

- Initial workspace created

## 2026-11-30

- Ticket, design note and the port probe; the design note committed before any source change
- `manifests`/`emittedKernels` deleted, `runCudaBatch`'s `kernels` required (with its error), the five table-dependent test assertions ported
- `checkers`/`checkerFor` deleted: the GPU host is an input port of `tensor.lower-cuda` and `tensor.cuda-meaning`, read by `subjectKey` and by the batch options; `tensor.cuda-meaning` 2 -> 3, `tensor.lower-cuda` 4 -> 5
- New `tests/tensor/cuda-host.test.mjs`; the new tests shown to fail on the old verdict key
- Measures: 377 framework names (unchanged), 42,109 -> 42,121 lines, baselines `no differences`, five CPU suites green, tsc clean
- Report written
