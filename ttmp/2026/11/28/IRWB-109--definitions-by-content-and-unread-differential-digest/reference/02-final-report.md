---
Title: Final report
Ticket: IRWB-109
Status: complete
---

# Final report

The registry accepts distinct definitions with equal canonical descriptors, registers their dependencies and keeps the first definition. A reuse miss skips the digest when `caseInputsKey` is supplied. No exports or maps were removed: neither change makes any scoped machinery unused.

## Changes and tests

- `src/framework/contracts/registry.ts`: compare descriptor canonical text, register equal copies' dependencies and return the first object.
- `src/framework/contracts/differential.ts`: compute the digest only for reuse entries without a case input key.
- `tests/framework/contracts.test.mjs`: the existing `typed definitions, exact registry versions, immutable manifests and artifacts are reusable` test now changes the description before expecting rejection, because an equal copy is accepted; new `registry accepts equal descriptors and returns the first definition` checks registration and lookup identity. No other test changed.
- `tests/typed/meaning-memo.test.mjs:190` pins repeated `meaningKept` calls with the same negative-zero input to the same memoized object, while distinguishing other floating configurations. It still holds; this lane does not remove that memo.

Before/after framework exports: 377 / 377. Before/after TypeScript lines under `src/framework`, `src/typed`, `src/tensor`: 42,109 / 42,112 (+3). Counted with `find ... -name '*.ts' ... wc -l`; export count is the c0 laws diagnostic. The three additional lines implement dependency registration and canonical equality; nothing in scope became unused.

After `npm run build`, targeted contracts, Typed meaning memo, and differential (`ext-e5`) tests passed 31/31. `npm run check` passed, and Prettier checked both changed TypeScript files. `node tools/build-site.mjs` built successfully. The IRWB-039 baseline check printed `no differences`.

| CPU suite | Passed | Failed | Skipped | Todo |
| --- | ---: | ---: | ---: | ---: |
| Typed | 271 | 0 | 2 | 0 |
| Framework | 247 | 0 | 0 | 1 |
| Workbench | 35 | 0 | 1 | 0 |
| Standard library | 93 | 0 | 0 | 0 |
| Tensor, excluding GPU files | 106 | 0 | 0 | 0 |

The framework todo is the existing future round target of at most 269 exports. The GPU suites were excluded as instructed.

## Closure version review

`createCudaLowering` captures the profile and batch executor in `tensor.cuda-meaning@2` without naming them in its version. Registering two such definitions in one manager would therefore be unsound; current usage does not do that. Separately, `meaningKeptStrong` hashes `canonicalJson` of its inputs, which uses JSON serialization and conflates `-0` with `0` and nonfinite values with `null`; those values can affect generated cases, so its version key may fail to distinguish captured inputs. Its existing memo also uses that key. The ordinary `meaningKept` explicitly distinguishes these values. Other inspected Typed differential factories include their configuration in their versions; this is an inspection, not a proof covering arbitrary external factory definitions.

## Later

- Include CUDA profile and executor identity in its version when that factory must support multiple configurations in one manager.
- Address strong meaning's special-number key before relying on separate definitions for those configurations.
- Deferred phase 3 query and memo-map work is outside this lane.
