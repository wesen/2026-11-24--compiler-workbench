---
Title: Diary
Ticket: IRWB-115
Status: active
Topics:
    - framework
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-30T17:01:23.340367496-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1 — Read the design and establish the checkout

The guide identifies three observable outcome differences and a fourth difference in the application's input bag. The existing step report already contains the outcome that the bare-step path should expose.

### Prompt Context

> Your task: lane 5B-1, a one-step chain is its step (guide section 6.2)
>
> The unit law of composition (`seq(s) = s`, design section 4.6) fails on three record fields (guide probe 03: the evidence claim `chain`, the result of an unchanged application, the synchronous driver's error label). In `src/framework/strategy/chain.ts`:
> 1. When the term is a bare `step` (not `attemptStep`, not `seq`, no spanning checks), the outcome is the step's own outcome plus the certificate (decision 5B-1 (a)). `seq(attemptStep(t))` keeps today's behaviour.
> 2. Export `runSteps(term, input, ctx)` (the generator `run` and `runSync` drive), so the bridge and the driver aliases can delegate to it in later lanes; the synchronous driver's error label is the step's (`Pass <id>`) for a bare step.
> 3. `runChain` stops adding `origin` to the application's `inputs` (`originInInputs: true`), but **keeps reading** the old channel (`ctx.origin ?? ctx.inputs?.origin`), because about a dozen callers still pass the origin only as `inputs: { origin }` (finding 21: removing the fallback now would make the meaning check compare a candidate with the head instead of r0).
>
> **Your test first** (as `todo` in a commit before the change, then passing): probe 03's nine cases as a table in `tests/framework/c2-chain.test.mjs`: for each, `run(step(t), a, ctx)` and `applyOutcome(t, a, options)` agree on `status`, every key of `result` (correspondence by pairs), `evidence`, `obligations` (ids, phases, `check`), `refused`, and the error's code and message; under the synchronous driver too, including the error when a step answers with a promise.

- **What I did.** Read guide sections 1–2, 5.3, 6, 9–10, the round design and the archived probe output. Inspected the chain and application generators. Created the dated ticket using docmgr.
- **Why.** The chain already owns certificates and the publication phases. Reusing its report avoids a second application path.
- **What worked.** Node reports v24.18.0. Docmgr used the requested date in its path template. Escalated `npm ci` installed the pinned dependencies.
- **What didn't work.** The initial `npm ci` failed with `Error: spawnSync /home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees/p5-b1-sm-irwb-115/node_modules/esbuild/bin/esbuild EPERM` during esbuild's postinstall. A probe lookup with `cat "$(rg --files ttmp/2026/11/30 | rg 'IRWB-113.*/scripts/03-')"` failed with `No such file or directory` because it passed both paths as one filename. Selecting the script and archive by extension fixed that lookup. The sandboxed `git add "$ticket"` also hit `fatal: Unable to create '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.git/worktrees/p5-b1-sm-irwb-115/index.lock': Read-only file system` and required escalation.
- **What I learned.** The compatibility fallback and the synthetic insertion of origin are separate operations. Tix's meaning gate already reads the named origin first.
- **What was tricky.** The certificate and the step outcome have independent evidence. Existing certificate composition depends on the certificate summary.
- **What warrants a second pair of eyes.** Check where `finish` is called to confirm every bare-step return has a report.
- **Code review instructions.** Compare the design to guide §6.2. Follow `runChain` through an unchanged result, a refusal and fused publication.
