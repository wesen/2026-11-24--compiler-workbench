# IR Workbench

An inspectable compiler workbench in TypeScript: a framework for **checked compilation**, and two compilers built on it.

Every compilation step is a transformation that produces a candidate. A check then compares the candidate with what the step consumed, and the candidate is published only if the check holds. A compilation is a chain of such steps, and each step leaves a record of what it established. That record includes the relation it claims (exact, or within a tolerance), the evidence for it, and which entities of the output came from which entities of the input.

## The two compilers

- **Typed → RV32** (`src/typed/`): a small statically typed language compiled to 32-bit RISC-V machine code.
  - It has an evaluator that serves as the language's meaning.
  - It has an optimizer whose passes are each checked against that meaning (`r0`, `O2` and `speed` pipelines).
  - Its backend lowers to an RV32 image, and `rv32.image-agrees` checks the image against the evaluator on an RV32IM emulator, including calling-convention checks at every call and return. On `research/r5` the backend is also a sequence of checked steps: selection, coalescing, allocation and encoding.
  - The corpus is in `corpus/projects/`. The larger programs include a chess search and Candela, a path tracer (`corpus/candela-gallery/`).
- **Tix → CUDA** (`src/tensor/`): an index-notation tensor language compiled to CUDA kernels.
  - Its f32 evaluator is the meaning. Passes that change rounding are checked under a tolerance against the source evaluated in higher precision. On `research/r5` the tolerance can be a derived running error bound.
  - Kernel fusion, tiled contractions and the lowering to CUDA are each checked on the GPU.
  - The corpus is in `corpus/tensor/`: attention, conv2d, layernorm, matmul, mlp and softmax.

## Layout

| Directory | What it holds |
|---|---|
| `src/framework/` | the framework: artifacts and IR adapters (`ir/`), transformations and the runner (`passes/`), checks and the analysis manager (`contracts/`), the incremental runtime (`core/`), strategy plans (`strategy/`), dataflow (`dataflow/`) |
| `src/stdlib/` | domain-independent algorithms with their tests: dataflow solvers and liveness (`flow/`), graphs, lattices, affine forms, binary32 arithmetic (`num/`), and term rewriting (`term/`, on later branches) |
| `src/typed/`, `src/tensor/` | the two compilers |
| `src/workbench/` | the inspectable workbench: the API behind the browser site |
| `src/labs/`, `src/conformance/` | experimental engines, and conformance checks of the runtime |
| `tests/` | one suite per area: `framework`, `stdlib`, `typed`, `tensor`, `workbench` |
| `tools/` | corpus, site, Candela, mutation-scoring and GPU tooling |
| `corpus/` | the Typed projects, the Tix programs, the book chapters of the site, and `reference.md` |
| `ttmp/` | research tickets (docmgr workspaces): design docs, intern guides, diaries, reports and the scripts behind every measurement |
| `BACKLOG.md` | the research backlog: tracks, open items and what was done where |

## Getting started

Node 22 or later:

```sh
npm ci
npm run build          # tsc → dist/
npm run check          # type check only
npm run test:only      # every suite, after a build (npm test builds first)
```

To run one suite, run its test files, for example `node --test tests/typed/*.test.mjs`. The suites are run one file at a time in the project's own checks, because several of them are heavy.

To build and serve the workbench site:

```sh
npm run build:site     # dist/site
npm run serve:site     # http://127.0.0.1:8765/ (loopback only)
```

## The GPU

The `tests/tensor/*-gpu.test.mjs` files and the CUDA lowering's checks compile and run kernels on a remote CUDA machine over ssh, through `tools/cuda-remote.mjs`. The machine is set by `CUDA_REMOTE_HOST` (or `--host`); the script's header documents its options. Timing runs pass `--timed`, which takes an exclusive lock on the GPU for the run. Without a GPU, the CPU suites run; the `*-gpu` files need the remote machine.

## Branches

| Branch | State |
|---|---|
| `main` | the framework through v7 phase 3: one runner, the standard library, Typed and Tix migrated |
| `irwb-001/import-v6-prototype` | v7 complete (phase 4: derivations, cross-IR lowering, decisions as data, term rules, staged choice, attribution as queries); open as PR #1 |
| `research/r5` | the research rounds after v7 and the consolidation round, cut from the v7 branch |

## How the work is done

The project is developed in research rounds. Each round has a ticket under `ttmp/` with:
- an intern guide to the system and the round;
- briefs for coding agents, each working in its own git worktree;
- the agents' own diaries and reports;
- the coordinator's diary.

A change is accepted when the baselines are unchanged and every suite passes. The baselines are the image hashes, instruction counts, edit records, CUDA source and revisions for every corpus program, checked by `ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`. A change that is meant to alter behaviour goes behind a new option, pass or pipeline.
