---
Title: Diary
Ticket: IRWB-083
Status: active
Topics:
    - compiler
    - ir
    - verification
    - typescript
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T17:53:48.505199192-05:00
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

## Step 1: the phase 1 ticket; an intern guide before the briefs

After phase 0 the user approved going on: "go ahead  as you suggest". What I had suggested: take the design's D1–D9 recommendations as the working defaults and start phase 1, where the merged prototype becomes the framework's evidence types and then Typed, Tix and the consumers adopt them. The standing per-milestone instruction applies too: a docmgr ticket, an intern guide uploaded to reMarkable, implementation by subagents that each keep a diary, commits at intervals, and a vault report at the end.

### Prompt Context
> "go ahead  as you suggest"

The earlier standing request this round follows:

> "docmgr ticket + Create a detailed analysis / design / implementation guide that is for a new intern, explaining all the parts of the system needed to understand what it is, with prose paragraphs and bullet point sand pseudocode and diagrams and api references and file references. It should be very clear and technical. Store in the ticket and the nupload to remarkable. Then implement, commit at appropriate intervals and keep a detailed diary as you work (using the diary format from the skill) (each subagent needs to keep their own diary)"

### What I did
- **The ticket:** created IRWB-083 with an intern guide document and this diary.
- **The guide:** an Opus agent is writing it before any brief, as in round 6, where the guide's seven findings changed three lanes' scope. Its brief asks it to:
  - verify every claim against the code;
  - give each lane its own file set, and say where file sets would collide;
  - report every finding that should change a lane.
- **The plan, in three waves** (design §7.2):
  - **Wave 1:** 1A, evidence in the framework (Opus, the spike's winner). Beside it, the library lanes that the design marks as runnable alongside any phase:
    - 4A′, a rewrite driver in `stdlib/term` (J1 already did the normal forms);
    - 4B, SCC and one call graph;
    - 4C, the error bound with a format parameter (D4);
    - 4D, solver statuses.
  - **Wave 2:** 1B, Typed adopts; 1C, Tix adopts (with D5); 3A, the runtime additions and renames (D8).
  - **Wave 3:** 1D, the consumers.

### Why
- **No 3A in wave 1:** the design's phase diagram puts phase 3 after phase 1, although 3A's own row says it depends only on phase 0. I'm following the diagram, because 3A renames types that 1A's runner code touches.
- **One cell for 1A:** the design gives 1A to the spike's winner; the prototype it builds on is merged, so a second architecture would have nothing to build from. The library lanes get two cheap cells each (GLM 5.3 high and DeepSeek Flash xhigh, chosen by review, as in v7 phase 2), except 4D, which is small enough for one Terra low cell.

## Step 2: the guide and its 17 findings; wave 1 briefs; 4D deferred

The Opus guide agent wrote the intern guide: 9,057 words with code, tables and mermaid, about 7,900 of prose. It verified its claims against the code with two probes, `scripts/01-call-graphs.mjs` (5,940 function graphs, 0 differences between the four set-valued walks) and `02-split-k-after-contract.mjs`. It reported 17 findings, two of them blocking. I applied them as follows.

### Decisions, by finding
- **Barrel collision (1, blocking):** all four library lanes would edit `src/stdlib/index.ts`. I adopted the guide's merge rule: each lane edits its own directory's block, new tests import module paths directly, and I resolve the barrel at merge. The rule is in every brief's diary paragraph.
- **1A's scope (2–6):**
  - It gains `contracts/types.ts` (`CheckResult`) and `define-pass.ts` (`publishAccepted`).
  - `runTransformation` keeps throwing, because `strategy/chain.ts` catches `PassError('illegal')`. The `Outcome` comes from a new generator, with the drivers going through `orThrow`.
  - Nothing in `check/` is renamed, and `check/` stays out of the `contracts/` and `strategy/` barrels.
  - 1A must test correction 2's `fails` row and report any change to property-fact ids.
- **4A′ and `split-k` after `contract` (7, blocking):** `split-k`'s private signature lacks `:fused`, so it splits fused sums and drops their mark (matmul 1→0, mlp 2→0, attention 2→0). The shared signature would stop matching them. 4A′ keeps today's behaviour with a pinned test and a separate matching signature. The semantic choice goes to 2C (BACKLOG F49).
- **4A′'s remaining scope (8):** the driver, exporting `exprSig`, and exporting `poly.ts` from the barrel. J1 already did the normal forms.
- **4B (9, 10):** five walks, not four, including inline's call-site counter. The call graph needs a store variant with function ids mapped to names, for the two tools. The proof compares callee sets **and** call-site counts.
- **4C (11):** the format gains `round`; the 2^-26 widening of `U` stays in the binary32 format value. D4 counts as accepted ("go ahead as you suggest").
- **4D (12): deferred.** The guide showed its premise is weak: SCCP's budget is `Infinity` (`sccp.ts:152`), so `exhausted` never occurs there, and no test exercises `noFixpoint`. The lane would change one throw that nothing measures, across six files. Recorded in BACKLOG F51.
- **Later waves (13–16):** 1D's string-match sites are spread across 1B's, 1C's and 2A's files and two tools; 1C's pinned test is `tolerance.test.mjs:132-142`, not `passes.test.mjs`; 1B starts after 4B, and 1C after 4A′. 3A's one-evaluation-in-flight already exists (`runtime.ts:595-615`), and renaming `Compiler` touches `analysis-manager.ts:3`. These go into the wave 2 briefs.

### What I did
- **Briefs:** `IRWB-039/scripts/21-write-briefs-c1.py`, with the cells:

  | Lane | Ticket | Cells |
  |---|---|---|
  | 1A | IRWB-084 | Opus |
  | 4A′ | IRWB-085-A/B | GLM 5.3 high, DeepSeek Flash xhigh |
  | 4B | IRWB-086-A/B | GLM 5.3 high, DeepSeek Flash xhigh |
  | 4C | IRWB-087-A/B | GLM 5.3 high, DeepSeek Flash xhigh |

- **Launcher:** `22-launch-c1.sh`, `BASE=c1-base`, Pi and Codex.

## Step 3: wave 1 scored, compared and merged (1A Opus, 4A′ GLM, 4B DeepSeek, 4C DeepSeek)

All seven wave 1 cells finished and scored clean on their last commits against `c1-base`:

| Check | Result for every cell |
|---|---|
| Build, `tsc` | clean |
| New format issues | none |
| Baselines | 0 differences |
| Suites | all passing |
| Oracle files touched | none |
| Uncommitted files | none |

The 1A Opus cell paused several times on its own background suite runs and reported after 45 minutes. It left nothing running.

### Choices
| Lane | Merged | Why |
|---|---|---|
| 1A | Opus (one cell) | Every part built. `runTransformation` is now a one-line wrapper (`orThrow(yield* runApplication(...))`), so nothing is duplicated. Thrown errors are identical to the base on 16 cases; fact ids are unchanged; cost is inside noise (1.949 against 1.956 ms per application). It changed three shape assertions in `cross-transformation.test.mjs` by **adding** the new fields. Every old field is still asserted, so this is an extension, not a weakening. |
| 4A′ | GLM | The same design as DeepSeek's (`rewriteBottomUp` = Stratego's `bottomup(try(s))`, four loops ported, `split-k` after `contract` pinned, `splitSig` with a comment naming 2C). Smaller: +132/−59 in `src/` against +149/−60. |
| 4B | DeepSeek | Both proved the same graphs with 0 differences in sets and multiplicities on every corpus project at r0, O2 and `speed`. DeepSeek **measured** the cost: the value form of the call graph is slower on a cold frozen value (0.84 ms on chess-search just for `Object.values`). So its passes read the store form, which is never slower than the old walk, while GLM's `dfe` uses the value form. It also moved `frequency.ts`'s postorder onto the library's `depthFirst`. It is larger: +204/−159 against +172/−157. |
| 4C | DeepSeek | Both built the same `FloatFormat` module, with binary16 as the second format. DeepSeek has more tests (8 against 5) and probes the validity check against four mutant formats. Its net change is smaller: +83 against +99. |

### Merge and validation
- **Merge:** cherry-picked in the order 1A (6 commits), 4A′ GLM, 4C DeepSeek, 4B DeepSeek. No conflicts: the shared barrel `src/stdlib/index.ts` took each lane's lines in its own block, as the merge rule intended.
- **Validation on the merged branch:**

  | Check | Result |
  |---|---|
  | Build, `tsc` | clean |
  | typed | 250 |
  | framework | 239, plus 1 todo |
  | workbench | 31 |
  | tensor | 95 |
  | stdlib | 93 |
  | labs | 67 |
  | Baselines | `no differences` |
  | Site | builds |
  | Surface | **459** exported names in `src/framework` (448 → 459, all from 1A; the library lanes add to `src/stdlib`, which this count excludes) |

### What warrants a second pair of eyes
- **1A's scratchpad overwrite:** its first base build went into an existing scratchpad directory, `base/`, which held another agent's files from 2026-11-27, and overwrote that directory's `src/`. The directory is scratch space, and nothing depends on it.
- **1A's new record fields:** contract executions now carry an `invocationId`, numbered per manager, so the runner can tell `rejected` from `undecided`. 1A suggests that `verifyTransformationSteps` return the rejected execution instead, which is 3B's change.
- **The surface number** still moves the wrong way (+11). Phase 1 is "add, then adopt"; the deletions come in phase 5.

### Wave 2
Briefs from `IRWB-039/scripts/23-write-briefs-c1w2.py`, launcher `24-launch-c1w2.sh`, base `c1w2-base`:

| Lane | Ticket | Cells |
|---|---|---|
| 1B, Typed adopts | IRWB-089 | Opus; Sol medium |
| 1C, Tix adopts, with D5 | IRWB-090 | GLM high; DeepSeek xhigh |
| 3A, runtime additions and renames, with S4's phase split | IRWB-091 | Astra medium |

The briefs carry the guide's wave 2 findings: 1C's pinned test is `tolerance.test.mjs:132-142`; 3A's one-evaluation-in-flight already exists; renaming `Compiler` touches `analysis-manager.ts:3`; the merged `Application` carries `facts`, so 1B can drop the `selectedWith` `WeakMap`.

## Step 4: wave 2 scored, compared and merged (1B Opus, 1C GLM, 3A Astra); wave 3 briefed

All five wave 2 cells finished and scored clean against `c1w2-base`:

| Check | Result for every cell |
|---|---|
| Build, `tsc` | clean |
| Baselines | 0 differences |
| Suites | all passing |
| Oracle files touched | none |
| Uncommitted files | none |

No process was left running.

### Choices
| Lane | Merged | Why |
|---|---|---|
| 1B | Opus (+633/−341 in `src/`, 10 files) over Sol medium (+547/−370, 6 files) | Both did the same work, and both kept `selectedWith`: `EnsuresContext` has no `facts`, which Opus reported as a framework gap. Opus proved parity against a saved base build: 100 of 100 selection results on 50 projects, and 286 of 286 `Program.check` and `compareOn` results, identical in every old field. It names its two intended behaviour changes, which no corpus program reaches, and has 10 tests against Sol's 6. For a lane whose risk is silent drift, the parity evidence decided it. |
| 1C | GLM (+193/−29) over DeepSeek (+248/−56) | The same verdicts, the same four test files changed, and D5 implemented. The "no case decides → `unknown`" case DeepSeek listed as new comes from 1A's tally for both cells. GLM is smaller. |
| 3A | Astra medium (one cell) | `executeSteps` went from 446 to 45 lines, as named phase functions; steps-bodied queries work under both drivers; one evaluation in flight per key is verified; renames complete. |

**Reviewing 1B's test changes.** 1B changed three existing rule tests (`rules`, `eqsat`, `guards`). I read the diff:
- **Renames:** the changes are almost all one-for-one vocabulary renames (`pass` → `holds`, `n/a` → `unknown`, `unsound` → `fails`, `proof` → `proved`, `counterexample` → `witness`).
- **Stronger:** the re-run comparisons now also check the deciding method and premises.
- **One relaxation, justified:** in `eqsat`, the list of methods that passed drops the decision procedures when the verifier itself proved the rule. That follows from `verifyAlgebraRule` now being a `firstDecided`, and it explains the 5 of 40 algebra records that no longer list `symbolic-polynomial`.

### Merge and validation
- **Merge:** cherry-picked 1B, 1C, then 3A, with no conflicts.
- **Validation on the merged branch:**

  | Check | Result |
  |---|---|
  | Build, `tsc` | clean |
  | typed | 260 |
  | framework | 246, plus 1 todo |
  | workbench | 31 |
  | tensor | 100 |
  | stdlib | 93 |
  | labs | 67 |
  | Baselines | `no differences` |
  | Site | builds |
  | Surface | 459 |

- **The renames:** a `grep` finds no remaining use of the runtime's `Compiler` or `Pass`. The hits are the product name "Compiler Workbench", plus `typed/passes.ts:212`'s `Pass<…>`, which is the transformation `Pass`, a different type that stays.

### Framework gaps the wave 2 cells reported (for later lanes)
- **Premises are dropped:** `fromCheckResult` takes the strength from the method string and sets `premises: []`, so a check's premises never reach the runner's record (1B).
- **`EnsuresContext` has no `facts`,** so the `selectedWith` `WeakMap` stays (1B).
- **The differential** has no early stop, cannot see both outcomes of a case, and does not export `tally`, so `compareOn` keeps its own loop (1B).

### Wave 3
`IRWB-039/scripts/25-write-briefs-c1w3.py`, launcher `26-launch-c1w3.sh`, base `c1w3-base`. The lane is 1D, consumers read `Outcome` (IRWB-092-A Terra low, -B GLM high). Its sites were re-found on the merged branch:
- 12 string matches of error codes in 9 files, two of them tools;
- 2 places that dig verdicts out of records;
- `strategy/chain.ts:203` is out of scope (lane 2A's).

## Step 5: wave 3 (1D) merged; phase 1 complete; a missed notification

Both 1D cells finished about 12 hours before I looked. I had started wave 3's launcher with a shell `&` inside a command instead of as a tracked background task, so no notification came when it ended. The user's question "how far are we?" made me look. Lesson: launchers always go through the tool's background mode, never `&`.

### Results
| Cell | Score | Work done |
|---|---|---|
| Terra low (IRWB-092-A) | clean | 1 of the 9 files (+23/−19); it stopped after two commits |
| GLM high (IRWB-092-B) | clean | all 9 files (+298/−192 in `src/` and `tools/`): consumer tests for every non-accepted outcome, and identical tool output; typed 263, workbench 34, tensor 101 |

- **Merged:** GLM. After it, a `grep` finds no `'contractRejected'` or `'preserveViolated'` string match outside `src/framework/`; the one hit left is a doc comment in `typed/backend/compile.ts:607`. No verdict is dug out of records any more.
- **Phase 1 is complete:** 1A, 1B, 1C, 1D, 3A, 4A′, 4B and 4C are merged, and 4D is deferred. The surface is 459 exported names.

### What came next
The user asked whether the framework can be shrunk before phases 2–4. I re-ran the census on the merged branch (IRWB-093's `scripts/01-census.mjs`): of 457 framework symbols, 91 have no user at all, 151 are used inside the framework only, 65 by labs or tests only, 28 by tests only, and 122 by a domain. The user then said "ok, then cleanup now". That cleanup is ticket IRWB-093.
