# Diary

## Step 1: Establish scope and measurement approach

Read the consolidation guide sections 1–4 and 7 and selected parser-based symbol resolution for the census. Created the ticket and wrote the design before writing scripts.

### Prompt Context
**User prompt (verbatim):** “Your task: lane 0B, the usage census (design doc sections 3.4 and 7.2) ... Measure by imports, with the TypeScript parser ... Write the tables into your report, and the raw data as JSON in your ticket. Your scripts must be re-runnable.” The complete authored request is the conversation's preceding user message.
**Assistant interpretation:** Measure framework and stdlib usage without changing source, and run the specified acceptance checks.
**Inferred user intent:** Give deletion lanes reproducible, precise evidence.

### What I did
- Read the guide, docmgr and diary instructions; created IRWB-080 with docmgr.
- Probed `node -e "const ts=require('typescript'); console.log(ts.version, typeof ts.createProgram)"`: `5.9.3 function`.
- Wrote the measurement design.

### Why
- Symbol resolution follows re-exports and avoids word-match false positives.

### What worked
- The TypeScript parser is installed and docmgr created the requested dated ticket.

### What didn't work
- `cat AGENTS.md` returned `cat: AGENTS.md: No such file or directory`; the user-supplied global instructions apply.

### What I learned
- The earlier counts were explicitly upper bounds on use, taken before later merges.

### What was tricky
- Static usage and runtime use are different claims, especially for namespace or computed access.

### What warrants a second pair of eyes
- Whether symbol aliases and namespace access are attributed to the intended definition.

### Code review instructions
- Read `design-doc/01-measurement-design.md`, then review the script and its emitted locations.

## Step 2: Implement and measure the parser census

Implemented a TypeScript compiler API probe, emitted symbol and location evidence, and compared it with the earlier inventory. The initial commit is `7a6166b`.

### Prompt Context
See Step 1. The user requires reproducible import evidence and a comparison with the earlier word counts.

### What I did
- Wrote `scripts/01-census.mjs`; it resolves aliases and maps test imports of `dist` to `src`.
- Generated `reference/02-census.json` and `reference/03-report.md`.
- Started the requested build, baseline, type check, and non-GPU suites.

### Why
- Symbol identities connect barrel imports to definitions; retaining locations makes questionable cases reviewable.

### What worked
- The first successful run found 516 defining symbols, 348 without a domain import, across 328 files.

### What didn't work
- `git add ... && git commit -m 'IRWB-080: design import usage census'` failed with `fatal: Unable to create .../index.lock: Read-only file system`; retrying the same Git operation with escalation succeeded.
- The first `node .../scripts/01-census.mjs` failed with `TypeError: special[name.text].push is not a function` at line 75. Inherited object properties collided with member names; checking `Object.hasOwn` fixed it.

### What I learned
- Six node kinds unused by the domains are not necessarily unused in tests or labs. Literal `kind` values can be unrelated to strategy nodes.

### What was tricky
- JavaScript tests reference built JS whereas the census must identify source declarations. The resolver substitutes source paths for dist paths.

### What warrants a second pair of eyes
- Verify dynamic imports and computed namespace accesses before using absence as deletion evidence; member-name candidates require receiver checks.

### Code review instructions
- Run `node ttmp/2026/11/28/IRWB-080--import-usage-census/scripts/01-census.mjs`, inspect JSON and report against representative imports and call sites.

## Step 3: Check import forms and expand dynamic destructuring

Inspection of tools found destructuring from dynamic imports, which static import declarations alone do not cover. The probe now resolves those binding names through the imported module's exports.

### Prompt Context
See Step 1. The coordinator needs a rerunnable census, including tools.

### What I did
- Inspected dynamic-import sites and added support for destructured `await import()` and `require()`.
- Regenerated the report and data; the overall domain count remains 348 of 516.

### Why
- Tool users would otherwise be omitted. Namespace and computed access remain a review issue.

### What worked
- `node .../scripts/01-census.mjs` completed successfully and the domain counts remained stable.

### What didn't work
- No new command failure observed.

### What I learned
- The six domain builder omissions match the guide: parallel, conditional, forEach, verify, checkpoint, and scope. Tests exercise all of them.

### What was tricky
- A literal `kind` value or runtime member name is not enough to identify its receiver.

### What warrants a second pair of eyes
- Runtime and literal rows are candidate locations, not exact semantic use; the import table should not alone authorize deletion.

### Code review instructions
- Inspect dynamic destructuring in the visitor and compare the report with `tools/parity.mjs`.

## Step 4: Acceptance checks and transaction path

The build, static type check, and baseline check passed. I also added candidate call sites for the manager's `execute` transaction body and verification methods after reading their implementations.

### Prompt Context
See Step 1. The user requires unchanged corpus baselines and non-GPU tests.

### What I did
- Ran `npm run build` followed by the specified `02-baselines.mjs check`.
- Ran `npm run check` and started all requested non-GPU test files.
- Added transaction-body and verification method names to the parser output.

### Why
- `execute` calls `beginTransformation`, invokes the definition body, then verifies; simply searching `beginTransformation` misses its callers.

### What worked
- Build and check exited 0; baseline output included `no differences from .../various/baselines/main.json`.

### What didn't work
- No failures observed in these completed commands. The suite is still running at this step.

### What I learned
- Distinguishing manager `execute` from strategy `execute` requires receiver identity, so the script labels the locations as candidates.

### What was tricky
- Long corpus checks and tests compete for resources; their results must not be inferred before completion.

### What warrants a second pair of eyes
- Inspect the candidate receiver at each transaction call before asserting that it invokes the manager.

### Code review instructions
- Read `src/framework/contracts/analysis-manager.ts` around `execute` and the matching report rows.

## Step 5: Diagnose sandbox test failures

The suite completed with four failing files. An individual run exposed the expected sandbox restriction; rerunning those four outside the sandbox passed.

### Prompt Context
See Step 1. The user specifically directs escalation when spawned Node processes fail with EPERM.

### What I did
- Ran `node --test` over all requested non-GPU files: 99 passed, 4 failed, 103 total.
- Ran `node tests/typed/format.test.mjs`: `Error: spawnSync /home/manuel/.nvm/versions/node/v24.18.0/bin/node EPERM`.
- Reran `node --test tests/typed/format.test.mjs tests/typed/reference-check.test.mjs tests/workbench/candela.test.mjs tests/workbench/site.test.mjs` with escalation: 15 passed, 0 failed, 1 skipped.
- Added validation and precision limitations to the report.

### Why
- The aggregate reporter showed file failures without underlying diagnostics; direct execution showed the sandbox error.

### What worked
- All four failing files passed outside the sandbox; the skip was the existing `IRWB_FULL=1` gated test.

### What didn't work
- The sandbox suite failed those four files. The escalation resolved them; no source changes were made.

### What I learned
- The census still has candidate-only runtime and literal rows and must not be presented as deletion-grade exact evidence.

### What was tricky
- The aggregate run counts files, while the escalated rerun counts individual tests; they cannot be added as if they had identical units.

### What warrants a second pair of eyes
- Finish receiver-aware attribution and computed-access resolution before deletion decisions.

### Code review instructions
- Review `reference/03-report.md`, the JSON, and `scripts/01-census.mjs`; repeat the listed acceptance commands as needed.
