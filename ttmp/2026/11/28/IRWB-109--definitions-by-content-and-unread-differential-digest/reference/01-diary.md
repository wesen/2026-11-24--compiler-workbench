---
Title: Diary
Ticket: IRWB-109
Status: active
---

# Diary

## 1. Orient and design

Read the requested phase guide, inspected registry and digest paths, created the ticket and wrote the design before code. The initial source census is 42,109 lines and 377 framework exports.

### Prompt Context

> ## Your task: lane 3C-1, definitions identified by content (guide section 7.2), and one unread digest
> 1. **The registry rule** (`src/framework/contracts/registry.ts`): a second definition under an id and version the registry already holds is **accepted when its descriptor's canonical text equals the first's** (`describeDefinition`, `definitions.ts:228-237`); the registry keeps and returns the first, and registers the dependencies as today. A different descriptor still throws "cannot be redefined". Guide 7.2 has the sketch. `tests/framework/contracts.test.mjs:18` asserts that `register({ ...positive })` throws: change it to a definition with a different description or schema, which must still throw, and add a test that an equal-descriptor copy is accepted and returns the first object.
> 2. **The unread digest** (`src/framework/contracts/differential.ts:248`): a reuse miss computes `caseDigest(cases)` every time, but its only reader is the hit path at `:239`, which runs only when the spec declares no `caseInputsKey`. Compute it only in that case (store it lazily or only when `caseKey === undefined`); behaviour must not change.
> Note for the report, not to build: `createCudaLowering` (`cuda-contract.ts:315`) builds `tensor.cuda-meaning@2` without the profile in its version; under the new rule that would be unsound if it were ever registered twice in one manager (it is not today, guide finding 12). Say whether you see any other factory whose version does not name what its closures capture.

### What I did

Read guide sections 1–3, 7, 10–11 and inspected the implementation. Created the ticket with docmgr. Built with `npm run build`; counted with `find src/framework src/typed src/tensor -type f -name '*.ts' -print0 | xargs -0 wc -l` and `node tests/framework/c0-laws.test.mjs`.

### Why

The descriptor comparison has an explicit versioning assumption; measuring before edits makes the census comparable.

### What worked

Build succeeded; the direct test reports 377 exports and its expected future-target todo.

### What didn't work

Before building, `node --test tests/framework/c0-laws.test.mjs` reported `test failed`; after building it passed. The file-level test runner hides individual diagnostics, so direct execution exposed the count.

### What I learned

The case digest is only read without a case key. Descriptor schema replaces functions with a placeholder.

### What was tricky

Equal descriptors do not prove equal closure behavior; the version must name captured values.

### What warrants a second pair of eyes

Dependency registration on equal but distinct definitions and the closure-version inventory.

### Code review instructions

Read the design, then inspect the registry and differential changes and the accompanying tests.

## 2. Implement the scoped changes

Committed the design as `4f1a13d`, then changed the registry, digest and registry tests. The targeted tests pass (31 tests).

### Prompt Context

See step 1.

### What I did

Compared canonical descriptors for distinct definitions, registered their dependencies and returned the original. Skipped a new case digest when the reuse key already contains a case-input key. Updated the rejection fixture and added an equal-copy identity test. Ran `npm run build`, `npm run check`, and `npx --no-install prettier --check src/framework/contracts/registry.ts src/framework/contracts/differential.ts` successfully.

### Why

The defined registry rule permits equivalent construction; keyed case inputs make the miss digest unread.

### What worked

The targeted contracts, meaning memo, and differential files passed: 31 passed, zero failed. Both TypeScript files pass formatting.

### What didn't work

`git add ... && git commit -m 'IRWB-109: document content identity design'` initially failed with `fatal: Unable to create .../index.lock: Read-only file system`; escalation allowed the commit. `tmux new-session -d -s irwb109-validation ...` initially failed with `error connecting to /tmp/tmux-1000/default (Operation not permitted)`; escalation started validation.

### What I learned

`meaning-memo.test.mjs` pins memoized factory object identity for the identical negative-zero input, distinct from other floating configurations; this lane leaves that map intact. The strong meaning factory uses JSON serialization, which can conflate negative zero and zero or nonfinite values, unlike the ordinary meaning factory's special handling.

### What was tricky

Dependencies of a distinct equal descriptor must still be registered; the unchanged same-object fast path avoids recursion cycles.

### What warrants a second pair of eyes

The strong factory's serialization and closure versioning, especially if its memo is later removed.

### Code review instructions

Review the registry equality branch and its dependency loop, the conditional digest and tests, then inspect the final validation report.

## 3. Validate the implementation

The baseline oracle reports no differences, and the site build succeeds. The full requested CPU test groups run in tmux.

### Prompt Context

See step 1.

### What I did

Ran the IRWB-039 baseline check after the build, `node tools/build-site.mjs`, and the targeted tests. Measured the after census at 42,112 TypeScript lines and 377 framework exports.

### Why

The baseline compares compiler outputs and edit records; the census makes the size effect visible.

### What worked

The baseline printed `no differences`; the site built. The targeted tests passed 31/31. The source delta is +3 lines and the export delta is zero.

### What didn't work

No further failures at this step.

### What I learned

The code adds a dependency loop and a canonical comparison, while suppressing an unread digest computation; it introduces no new exported machinery.

### What was tricky

Baseline execution takes time and produces its result only at completion.

### What warrants a second pair of eyes

The source count increases slightly despite the deletion-phase objective; no existing scoped machinery becomes unused.

### Code review instructions

Compare the census with the initial step and read the suite results in the final report.

## 4. Finish CPU validation and report

All five requested CPU groups completed without failures. The final report records the test changes, counts, baseline and closure-version review.

### Prompt Context

See step 1.

### What I did

Ran each `tests/{typed,framework,workbench,stdlib,tensor}/*.test.mjs` group, excluding tensor `*-gpu.test.mjs`, in the tmux validation session. Wrote the final report with the census and findings.

### Why

These suites exercise the unchanged compiler behavior across both domains and the framework.

### What worked

Typed 271 passed, 2 skipped; framework 247 passed, 1 todo; workbench 35 passed, 1 skipped; standard library 93 passed; tensor 106 passed. Zero failed in each. The baseline printed `no differences`.

### What didn't work

No suite failed. The framework todo intentionally reports the unmet phase-5 export target, not a failing test.

### What I learned

The only additional version-key issue found in the inspected factories is strong meaning's special-number JSON collision; the CUDA profile and executor caveat remains.

### What was tricky

Suite counts distinguish passes from skips and the existing todo. The CPU tensor group excludes GPU-suffixed files.

### What warrants a second pair of eyes

The version-key finding is an inspection, not a proof over arbitrary user-defined factories.

### Code review instructions

Read the report and the source diff; run the targeted files or the baseline oracle as needed.
