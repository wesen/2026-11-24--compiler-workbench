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
