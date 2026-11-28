---
Title: Diary
Ticket: IRWB-082
Status: active
Topics: [typed]
DocType: reference
---

# Diary

## Step 1: Read the brief and guide, establish the baseline

The lane is a mechanical relocation of generated evidence and must preserve compiler output.

### Prompt Context

> Your task: lane S1, the evidence tables as JSON (design doc section 12). Store each table as JSON next to the rules, replace each .ts file by a small typed loader with the same exports, change only the generators' output step, do not re-run the verifier, show the records are identical, and report src line counts before and after. Run the stated identity check, rule tests, baseline, CPU suites, check and site build; commit a design first and keep a detailed diary.

### What I did

Read guide sections 1–4, 7 and 12; inspected both tables, build configuration, generator output steps, and counted `src/` with `wc -l $(rg --files src) | tail -1`: 57,340 lines. Created the ticket with docmgr.

### Why

The guide identifies generated data as source-size inflation and requires unchanged exports and baselines.

### What worked

The repository uses NodeNext ESM. Node is v24.18.0.

### What didn't work

`node ttmp/2026/11/28/IRWB-082--evidence-tables-as-json/scripts/01-json-probe.mjs` initially failed with `spawnSync .../node_modules/.bin/tsc ENOENT` because dependencies were absent. `npm ci` failed during esbuild installation with `spawnSync .../node_modules/esbuild/bin/esbuild EPERM` despite the subprocess output reporting version 0.25.12. `npm ci --ignore-scripts` installed the lockfile dependencies successfully.

### What I learned

The JSON import attribute and `resolveJsonModule` probe successfully compiled, copied the JSON, and printed `1` under Node 24.

### What was tricky

The sandbox reports EPERM for an apparently successful spawned binary; site and test commands may need escalation.

### What warrants a second pair of eyes

The options constants should retain their existing literal types and agree with the JSON.

### Code review instructions

Read the design note and probe before inspecting implementation. No compiler code has changed at this step.

## Step 2: Convert records and preserve exports

Committed the design as `f2c0d10` before modifying code. Converted the original compiled data to JSON and added import-attribute loaders, keeping options in JSON so a future generator run preserves its actual settings.

### Prompt Context

See step 1.

### What I did

Added `resolveJsonModule`, a reproducible conversion and deep identity script, and changed only the generator output steps. Ran the conversion and rebuilt. Original source had 2,086 and 1,496 lines in the tables. Current TypeScript loaders have 6 lines each before formatting.

### Why

The generator's options can vary, so JSON must carry both options and records. Literal type assertions preserve the existing export types.

### What worked

The conversion compared 67 and 40 records plus both option objects. `npm run build` succeeded. The site build succeeded: 50 projects and 17 chapters.

### What didn't work

`git add ... && git commit -m 'IRWB-082: document evidence JSON move'` failed with `Unable to create .../index.lock: Read-only file system`; escalation committed it. `node ttmp/2026/11/28/IRWB-082--evidence-tables-as-json/scripts/02-convert-and-compare.mjs --write` failed with `spawnSync git EPERM` in the sandbox, despite Git having returned output and status 0. Running the same command escalated succeeded.

### What I learned

The all-file `src/` count includes JSON and therefore barely changes; the TypeScript-only count measures the intended movement more clearly.

### What was tricky

Preserving the original literal option types while ensuring generator options are still runtime data required typed assertions.

### What warrants a second pair of eyes

Review generator output shape and the literal option assertions together when changing verification settings in future.

### Code review instructions

Compare the two generator output blocks and loaders; run `node ttmp/2026/11/28/IRWB-082--evidence-tables-as-json/scripts/02-convert-and-compare.mjs` after a build. The script compares against the pre-change commit.

## Step 3: Validate the committed implementation

Committed the implementation as `c1e2998`, then continued the requested validation. The identity check passes against the rebuilt loaders.

### Prompt Context

See step 1.

### What I did

Ran the identity check, TypeScript check, site build, formatting check, baseline, and CPU test suites. Counted lines after Prettier: 52,952 TypeScript lines and 57,301 lines across all source files; the corresponding initial counts were 56,514 and 57,340.

### Why

The baseline checks unchanged compiler artifacts; the suites and identity check cover the generated data and consumers. JSON remains inside `src/`, so counting all file types includes the moved data.

### What worked

The identity script passed for 67 and 40 records and both options objects, `npm run check` passed, and `node tools/build-site.mjs` built the site. The two changed TypeScript files were formatted with Prettier.

### What didn't work

`npm run format:check` failed on six unchanged files: `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, and `src/typed/model.ts`. They are outside the requested scope. The baseline and suites were still running at this checkpoint.

### What I learned

The source reduction is 3,562 TypeScript lines, while the all-file count drops by 39 because JSON still contains the evidence.

### What was tricky

The broad suite and baseline are computationally substantial and run concurrently; the test log is emitted incrementally.

### What warrants a second pair of eyes

The pre-existing formatting failures and final baseline and test totals should be reviewed separately from the two formatted loaders.

### Code review instructions

Inspect commit `c1e2998`, then run the checks listed in the report. The baseline oracle remains unchanged.

## Step 4: Finish acceptance and report

The baseline and CPU suites completed, and the report records the results and limitations.

### Prompt Context

See step 1.

### What I did

Ran the three named rule files separately and recorded the baseline and combined suite totals. Wrote the report.

### Why

This supplies direct evidence that the generated records, their users, and corpus outputs are unchanged.

### What worked

Named rule tests: 36 passed. Baselines: `no differences`. CPU suite: 671 tests, 658 passed, zero failed, three skipped and ten todo. The todo diagnostics describe explicitly unmerged IRWB-079 phases.

### What didn't work

No acceptance failure. The earlier repository-wide formatting check reports six existing out-of-scope files as described in step 3.

### What I learned

Node reports expected failing todo assertions under a `failing tests` heading even though the final fail count is zero.

### What was tricky

The test suite and baseline are relatively expensive on a shared machine, so their completion was awaited without GPU use or process termination.

### What warrants a second pair of eyes

Check the todo and skipped counts against the round's expected phase-0 status, and review the unchanged formatting warnings if doing repository-wide cleanup.

### Code review instructions

Read the report and rerun its identity and acceptance commands. The final commit changes documentation only after `c1e2998`.
