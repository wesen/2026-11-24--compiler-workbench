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
