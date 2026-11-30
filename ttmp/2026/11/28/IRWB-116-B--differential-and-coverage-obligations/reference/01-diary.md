---
Title: Diary
Ticket: IRWB-116-B
Status: active
Topics:
    - compiler
    - ir
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:01:13.545540545-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary


## Step 1. Scope, measurements and design

The guide identifies two different statements about a candidate. One compares observable behavior on cases. The other checks a finite correspondence exactly. Both already have a place in the runner.

### Prompt Context

User task, quoted from the brief:

> Your task: lane 5E-1, two `Check`s in the framework (guide section 7.2)
>
> Phase 5 deletes the five paired v6 contracts that only wrap a differential (5E-2, wave 2). This lane adds what replaces them, beside the old forms, changing no domain file:

### What I did

Read the guide and round design, traced the generator, manager validation, application projection and evidence conversion, then created this ticket with docmgr. Added the counting probe and the design note.

### Why

The binder needs the invariant’s actual spec and the correspondence check needs the same projection as contractSteps. Both decisions affect adoption in wave 2.

### What worked

Node v24.18.0, docmgr ticket create with a fixed path template and npm run build all worked. At 5e4df2e the probe measured 373 declarations, 378 old names, no barrel and 42,142 lines.

### What didn't work

`ls node_modules` gave `ls: cannot access 'node_modules': No such file or directory`. `npm ci --offline --no-audit --no-fund` hit `spawnSync …/node_modules/esbuild/bin/esbuild EPERM`. The same offline command with escalation installed six packages. Two discovery globs produced `zsh:1: no matches found: src/typed/ir/adapter*.ts` and `zsh:1: no matches found: src/typed/adapter*`. Repeating with `rg` over both domain directories located the actual adapters.

### What I learned

Typed blocks, machine and image adapters reference the same named validators as their IR types.

### What was tricky

A shared executor promise can have a check and an invariant as concurrent consumers. Rejection handling must be local to each waiter.

### What warrants a second pair of eyes

The coverage sketch always filters the record. The manager filters only for cross-IR applications.

### Code review instructions

Inspect contractSteps, differentialSteps and the design note. Reproduce the counts with scripts/01-measures.mjs.

## Step 2. Commit the executable obligations as todos

The seven test bodies are in place before implementation. Two domain adapters already catch the malformed candidates.

### Prompt Context

See step 1, tests first and decision 5E-7.

### What I did

Wrote the new suite against compiled entry points. It exercises real runner, manager and adapter paths, plus synchronous and asynchronous toy checks.

### Why

Testing record equality via the manager exercises its projection independently of the new check.

### What worked

`node --test --test-isolation=none --test-reporter=tap tests/framework/c5-obligations.test.mjs` reported 7 todos. Both adapter assertions already succeeded. Design checkpoint 12f1824.

### What didn't work

Pending bodies reported `C.differentialCheck is not a function`. The default sandbox test invocation summarized one file instead of its seven tests. Per-file runs without test isolation give verifiable counts. `cat tests/framework/differential.test.mjs` gave `No such file or directory` and `ls tests/framework/*diff*` gave `zsh:1: no matches found: tests/framework/*diff*`.

### What I learned

Dropping redundant artifact validation is justified for the exercised Typed and CUDA candidates.

### What was tricky

The empty mapping test filters an adapter metadata entity before comparing records.

### What warrants a second pair of eyes

Check the runner sees the obligation through ensures, including its claim and undecided status.

### Code review instructions

Read tests/framework/c5-obligations.test.mjs. The executor retry must send both original indices again.
