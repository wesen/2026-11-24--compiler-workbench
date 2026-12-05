# IR Workbench

An inspectable compiler workbench in TypeScript: a framework for **checked compilation**, and three languages compiled on it.

Every compilation step is a transformation that produces a candidate. A check then compares the candidate with what the step consumed, and the candidate is published only if the check holds. A compilation is a chain of such steps, and each step leaves a record of what it established. That record includes the relation it claims (exact, or within a named error bound), the evidence for it, and which entities of the output came from which entities of the input. Where a compiler has to choose between correct alternatives, it does so with `choose`. Every alternative is checked before it is costed, and the choice is recorded with the measurements that decided it.

## The three languages

- **Typed → RV32** (`src/typed/`): a small statically typed language compiled to 32-bit RISC-V machine code.
  - It has an evaluator that serves as the language's meaning.
  - It has an optimizer whose passes are each checked against that meaning (`r0`, `O2` and `speed` pipelines).
  - Its backend is a sequence of checked steps (selection, coalescing, allocation, encoding). `rv32.image-agrees` checks the image against the evaluator on an RV32IM emulator, including calling-convention checks at every call and return.
  - The corpus is in `corpus/projects/`. The larger programs include a chess search and Candela, a path tracer (`corpus/candela-gallery/`).
- **Tix → CUDA** (`src/tensor/`): an index-notation tensor language compiled to CUDA kernels.
  - Its f32 evaluator is the meaning. Passes that change rounding are checked `within` an error bound (for example, a running sum in binary32) of the source.
  - The schedule is a chain of decided steps: fusion, loop order and warp mapping. Kernel fusion, tiled contractions, split reductions and the lowering to CUDA are each checked on the GPU.
  - `autotuneTix` chooses among checked schedules and split widths by measured GPU time. Each choice is recorded with its samples and can be replayed.
  - The corpus is in `corpus/tensor/`: attention, conv2d, layernorm, matmul, mlp and softmax.
- **Q1, a relational query language** (`src/query/`): a SQL subset compiled to physical plans and run by an interpreted executor.
  - The meaning is a reference evaluator with three-valued NULL. The relation is equality of the query result as a bag (or a list under `ORDER BY`), and `within` an error bound where FLOAT sums are reassociated.
  - The rewrite rules are verified, and the normal form proves each join reordering.
  - The cost model counts the rows the executor touches. Join order comes from a DPccp planner, applied as a checked decision.
  - `optimizeQuery` uses `choose` to pick among three strategies for each query (`eachPart`). The cost is the estimate, the work counted on a sample database, or, through `optimizeQueryAsync`, measured time.
  - The corpus is in `corpus/query/`: the schemas shop, uni, graph and star, with 40 queries.

## Layout

| Directory | What it holds |
|---|---|
| `src/framework/` | the framework. The public API is the barrel `index.ts`. Its parts: artifacts and IR adapters (`ir/`); transformations, decisions and the runner (`passes/`); evidence and checks (`check/`, `contracts/`); costs, observations and replay (`measure/`); chain terms `step`, `seq`, `attemptStep`, `bind`, `choose` and `eachPart`, with certificates (`strategy/`); the incremental runtime (`core/`); dataflow (`dataflow/`). `node.ts` is the Node-only part (file-backed observation stores) |
| `src/stdlib/` | domain-independent algorithms with their tests: dataflow solvers and liveness (`flow/`), graphs and DPccp enumeration (`graph/`), lattices, affine forms, binary32/binary64 error bounds, exact sums and medians (`num/`), and term rewriting and case campaigns (`term/`) |
| `src/typed/`, `src/tensor/`, `src/query/` | the three languages |
| `src/workbench/`, `site-src/` | the inspectable workbench: the API behind the browser site, and the site. Query projects open in a generic plan view |
| `src/labs/`, `src/conformance/` | experimental engines, and conformance checks of the runtime |
| `tests/` | one suite per area: `framework`, `stdlib`, `typed`, `tensor`, `query`, `workbench`, `labs` |
| `tools/` | corpus, site, Candela, mutation-scoring, GPU tooling (`cuda-remote.mjs`) and the query CLI (`query.mjs`) |
| `corpus/` | the Typed projects, the Tix programs, the query schemas, the book chapters of the site, and `reference.md` |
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

To run one suite, run its test files, for example `node --test tests/query/*.test.mjs`. The project's own checks run the suites one at a time, because several of them are heavy.

To compile and optimize a query file and print every revision, the certificate, the strategy choice and a sample result:

```sh
node tools/query.mjs corpus/query/star/main.sql --cost work --rows 5
```

To build and serve the workbench site:

```sh
npm run build:site     # dist/site
npm run serve:site     # http://127.0.0.1:8765/ (loopback only)
```

## Reading the code

Start with these, in this order:

- **The API, from a rule to a pipeline:** `ttmp/2026/12/01/IRWB-122--*/reference/02-compiler-api-showcase.md`. It quotes the code of a rewrite rule, a pass, a decision, a cross-IR lowering, and the chain term that composes them into Q1's optimizer, then shows the same constructs in Tix.
- **Tix through the API:** `ttmp/2026/12/01/IRWB-122--*/reference/03-tix-api-walkthrough.md`. It gives the API's grammar in pseudocode and follows `layernorm` from source to a checked CUDA unit.
- **The intern guides** of the latest round: `ttmp/2026/12/01/IRWB-122--*/design-doc/` (choosing by measured cost, and the autotuner) and `ttmp/2026/12/01/IRWB-123--*/design-doc/` (Q1).

## The GPU

The `tests/tensor/*-gpu.test.mjs` files, the CUDA lowering's checks and the autotuner's `gpuTime` compile and run kernels on a remote CUDA machine over ssh, through `tools/cuda-remote.mjs`. The machine is set by `CUDA_REMOTE_HOST` (or `--host`); the script's header documents its options, and `--describe` prints the device. Timing runs take an exclusive lock on the GPU. Without a GPU, the CPU suites run; the `*-gpu` files need the remote machine.

## Branches

| Branch | State |
|---|---|
| `main` | v7 of the framework through phase 4 (PR #1): one runner, the standard library, derivations, cross-IR lowering, decisions as data, term rules |
| `research/r5` | the consolidation round (phases 1–5: one spelling per concept, the public barrel, evidence-only results, obligations as checks) and round 7 (`choose` and `bind`, measured costs, the Tix autotuner, Q1, the plan view) |
| lane branches (`<round>-<cell>/irwb-<n>`) | each coding agent's work, one branch per agent and ticket. Accepted work was cherry-picked into the round's branch. The other branches, including the losers of model comparisons and blind reviews, are kept as reference code; their reports are in the tickets |

## How the work is done

The project is developed in research rounds. Each round has a ticket under `ttmp/` with:
- an intern guide to the system and the round;
- briefs for coding agents, each working in its own git worktree;
- the agents' own diaries and reports;
- the coordinator's diary.

A change is accepted when the baselines are unchanged and every suite passes. The baselines are the image hashes, instruction counts, edit records, CUDA source and revisions for every corpus program, checked by `ttmp/2026/11/27/IRWB-039--*/scripts/02-baselines.mjs check`. A change that is meant to alter behaviour goes behind a new option, pass or pipeline. GPU suites run at every merge that touches the chain or Tix, with the GPU used by one job at a time.
