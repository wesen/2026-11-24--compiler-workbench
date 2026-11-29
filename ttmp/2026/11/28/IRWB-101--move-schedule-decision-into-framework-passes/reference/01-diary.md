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
