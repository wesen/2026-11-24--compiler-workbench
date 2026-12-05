---
Title: Report
Ticket: IRWB-124
Status: active
Topics:
    - compiler
    - ir
    - query
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-01T05:56:41.704301993-05:00
WhatFor: ""
WhenToUse: ""
---

# Report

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

## Results

The logical model and adapter are implemented. No framework barrel names were added. Before and after: 369 framework declarations, 192 public barrel names, and 304 lines in `src/framework/index.ts`; `src/query` grew from 0 to 322 lines (98 model, 224 IR).

The three tests added check (1) a valid scan and its entities, relations and resolution, (2) dangling inputs, shared nodes, unproduced columns, aggregate expressions outside aggregate, cycles, unreachable nodes, unsorted limit and non-boolean predicates with node-bearing errors, and (3) a valid aggregate/sort/limit and input relations. Public API lists include the query directories.

`npm run check`, build, query tests and public API tests passed. The CPU suites initially had 123 file passes and four sandbox file failures; those four files passed on escalated retry (15 individual passes, one skipped). The baseline check printed `no differences`. The suites and baseline were run before the final query-only literal typing correction; the build, type check and query tests were repeated after that correction. `npm run format:check` found existing formatting warnings in three untouched files (`src/framework/core/data.ts`, `src/framework/ir/store.ts`, `src/typed/candela-render.ts`).

The five executable guide probes ran. The 16×16 CPU join timing ratios (nested-loop/hash) in five repetitions were 0.83, 0.81, 0.84, 0.79 and 0.82, reinforcing that small workloads do not support a general wall-clock preference.

## Left out and integration risks

`PhysicalModule` is omitted because the specified `PhysicalNode` is owned by the later physical lane; adding an unresolved import would break this lane's build. Q-E1 should add that alias. Parser, evaluator and physical plans belong to later lanes. The model does not retain numeric literal spelling, so an integral float literal and an integer literal have identical `Value`; binder integration should review contextual typing. The validator does not establish every SQL type/nullability rule or fully validate malformed JavaScript objects beyond the typed input domain. No new framework machinery was introduced.
