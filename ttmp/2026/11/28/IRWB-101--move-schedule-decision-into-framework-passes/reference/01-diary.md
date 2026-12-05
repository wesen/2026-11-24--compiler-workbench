---
Title: Diary
Ticket: IRWB-101
Status: active
Topics:
    - framework
    - tensor
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-29T15:17:17.242632855-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Goal

<!-- What is the purpose of this reference document? -->

## Context

<!-- Provide background context needed to use this reference -->

## Quick Reference

<!-- Provide copy/paste-ready content, API contracts, or quick-look tables -->

## Usage Examples

<!-- Show how to use this reference in practice -->

## Related

<!-- Link to related documents or resources -->

## Step 1: Locate the required guide and create the ticket

The required phase guide is absent from the current worktree. I created the requested ticket, but did not start design or code work because the brief requires reading the guide first.

### Prompt Context

> Your task: lane 2E, `decision` in the framework (guide section 8). `planPass` (`src/tensor/schedule.ts:365-392`) has nothing tensor-specific but its parameters. Move it into a new `src/framework/passes/decision.ts` as `decision(spec)` with the signature in guide 8.1, export it from `src/framework/passes/index.ts` (one line), and rebuild `fusePass`, `loopsPass` and `warpPass` on it with the same ids, the same ensures id (`tensor.schedule.conforms`) and the same `eligible(ctx)` and `prepare(ctx)` shapes (tests call them directly). Delete `planPass`.

### What I did

Searched the worktree for IRWB-099 and inspected the specified round design sections 4.1 and 13.1. Created IRWB-101 with `docmgr ticket create-ticket` under the requested date and created this diary and a report.

### Why

The missing guide contains the mandatory signature and lane instructions, and the user restricts sources to this worktree.

### What worked

Docmgr created the ticket and documents. The round design exists in the worktree.

### What didn't work

`rg -n '^#{1,3} ' ttmp/2026/11/29/IRWB-099*/design-doc/01-*.md` failed with `zsh:1: no matches found: ttmp/2026/11/29/IRWB-099*/design-doc/01-*.md`. `rg --files ttmp | rg 'IRWB-099|IRWB-101|AGENTS.md'` returned no paths before ticket creation.

### What I learned

The worktree contains neither the named IRWB-099 ticket nor its probes. The round design describes transformations but does not supply the requested guide 8.1 signature.

### What was tricky

Proceeding with a guessed signature would violate the instruction to read the guide first.

### What warrants a second pair of eyes

Confirm that the coordinator's guide is copied into this worktree, including the scripts, before resuming.

### Code review instructions

Review this ticket's blocker report. No source or tests were changed.

## Step 2: Resume on the guide and write the design

The coordinator supplied the guide in the rebased worktree. Its lane specifies a generic wrapper around the existing transformation, with three tensor clients and no Typed adoption.

### Prompt Context

Continuation of step 1; the coordinator identifies `3879b3f` as the base and asks for the whole lane.

### What I did

Read the requested guide sections, ownership and findings, the round design, and the existing ticket. Inspected the wrapper and callers. Created the design note with docmgr and measured 42,220 TypeScript lines in the three requested source trees.

### Why

The guide supplies the required API and clarifies that warp is the third client; the design must be committed before source changes.

### What worked

The guide is present and the source matches it. `find src/framework src/typed src/tensor -type f -name '*.ts' -print0 | xargs -0 wc -l | tail -1` returned `42220 total`. A build and export census were started.

### What didn't work

The earlier missing-guide blocker is resolved; no new failure.

### What I learned

The generic wrapper can use the existing transformation's candidate and conformance checking without changing the runner.

### What was tricky

The guide's broad introduction mentions Typed variants, but finding 20 and the explicit brief exclude them.

### What warrants a second pair of eyes

Check that the generic signature preserves callback shapes and the explicit tensor check ID.

### Code review instructions

Read the design note and compare guide section 8.1 with the current `planPass` before reviewing the implementation.

## Step 3: Extract and exercise the constructor

The generic constructor now wraps the existing runner and all three schedule passes supply their original IDs, writes, and check ID. The focused tests pass.

### Prompt Context

The lane and acceptance criteria are quoted in step 1.

### What I did

Added `decision.ts`, exported it, replaced the tensor wrapper, and added a toy IR test for ineligible, rogue, and conforming plans. Ran `npm run check`, a build, and the five focused test files. Ran Prettier through `npm exec` on changed files.

### Why

This preserves the runner's application and correspondence path while moving the domain-independent constructor.

### What worked

Type checking and all five focused files passed. `node tests/framework/c0-laws.test.mjs` reports 384 starting exported names. `npm exec -- prettier --write` formatted the test; source files were already formatted.

### What didn't work

`./node_modules/.bin/prettier --write ...` failed with `zsh:37: no such file or directory: ./node_modules/.bin/prettier`; `npm exec -- prettier --write ...` succeeded. `npm run format:check` reports existing issues in `src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`, `src/typed/evaluate.ts`, `src/typed/ir.ts`, and `src/typed/model.ts`, none changed here. `node --test` hides the census diagnostic with this environment's reporter; executing the test directly displays it.

### What I learned

The existing synchronous runner gives the desired three outcomes without additional framework machinery.

### What was tricky

The ineligible plan must differ from the original and the rogue candidate must differ from both original and plan to exercise the conformance gate rather than the identity shortcut.

### What warrants a second pair of eyes

Review the generic argument order and preservation of the tensor obligation ID.

### Code review instructions

Compare the old wrapper against `decision.ts` and the three call sites, then run the focused test files.

## Step 4: Measure and run acceptance checks

The moved constructor adds one exported name and 23 TypeScript source lines. The required build, type check, site build, and focused tests pass; the full suite and baseline oracle are running.

### Prompt Context

The acceptance measurements and checks are specified in the original request, summarized in step 1.

### What I did

Measured the same source trees before and after with `find ... | xargs -0 wc -l`; ran the census directly to show its diagnostic, `npm run check`, `node tools/build-site.mjs`, and the focused tests. Started the non-GPU suite and baseline oracle after building.

### Why

The move must preserve corpus outputs and existing pass behavior, not merely compile.

### What worked

Exports: 384 to 385; source lines: 42,220 to 42,243. Type check, site build, and all five focused files passed. No existing test was modified.

### What didn't work

The repository-wide format check identifies the six pre-existing files listed in step 3. No changed source file required formatting. The long-running suite and baseline were started in command sessions rather than tmux, contrary to the requested process convention; they are being awaited to completion.

### What I learned

The census test diagnostic is visible when executed directly even though this runner's file-level reporter suppresses it under `node --test`.

### What was tricky

Full acceptance includes every non-GPU test, and the concurrent corpus checks take substantially longer than the targeted checks.

### What warrants a second pair of eyes

The increase in source lines is expected for a generic exported signature and three explicit parameter sets, despite removing the domain wrapper.

### Code review instructions

Check the report for final baseline and suite results, then inspect the one added test and unmodified tensor tests.

## Step 5: Complete the oracle and diagnose sandbox failures

The baseline oracle reports no differences. The complete non-GPU run's four failing files passed when rerun with the sandbox restriction lifted.

### Prompt Context

The acceptance request requires the baseline and all listed non-GPU suites, with escalation for subprocess EPERM.

### What I did

Ran `node ttmp/2026/11/27/IRWB-039--framework-v7-honest-evidence-atomic-publication-one-runner-and-a-standard-library/scripts/02-baselines.mjs check` after build. Ran all 117 requested files; inspected the four failures individually, then reran those files with escalated `node --test`.

### Why

The file-level test reporter suppressed diagnostics, so direct runs were necessary to identify the sandbox cause and verify the failures.

### What worked

The oracle printed `no differences`. Initial suite: 113 files passed, 4 failed. Escalated rerun: 15 tests passed, 0 failed, 1 existing optional test skipped; all four files passed. All 117 files therefore passed across the two runs. The code commit is `030ae0c`.

### What didn't work

`node tests/typed/format.test.mjs`, `node tests/workbench/candela.test.mjs`, and `node tests/workbench/site.test.mjs` failed with `Error: spawnSync /home/manuel/.nvm/versions/node/v24.18.0/bin/node EPERM`. `node tests/typed/reference-check.test.mjs` failed with `SyntaxError: Unexpected end of JSON input` after its subprocess produced no output. The escalated four-file rerun passed.

### What I learned

The sandbox prevents these tests' child Node processes, even though their parent tests run; escalation removes the restriction.

### What was tricky

The initial suite counts are file-level; the rerun provides individual test counts and includes one pre-existing optional skip.

### What warrants a second pair of eyes

The complete pass result combines the initial run and the targeted escalated rerun, rather than a second full suite run.

### Code review instructions

Read the report for commands, measurements, and test scope; inspect the constructor and compare the three callers to their original wrapper.
