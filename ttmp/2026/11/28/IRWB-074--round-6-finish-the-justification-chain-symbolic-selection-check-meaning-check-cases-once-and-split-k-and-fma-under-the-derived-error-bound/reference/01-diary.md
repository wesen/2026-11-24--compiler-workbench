---
Title: Diary
Ticket: IRWB-074
Status: active
Topics:
    - verification
    - tensor
    - gpu
    - research
DocType: reference
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-11-28T13:39:16.249530977-05:00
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

## Step 1: round 6 opened: ticket, guide delegated, briefs, launcher; one incident of my own

Round 6 covers the user's items 1 and 2: finishing the justification chain, then split-K and FMA under the derived bound. I created the ticket, delegated the guide to a fork, and wrote the briefs and a launcher for the Codex cells. Writing the brief generator, I let the shell execute four backtick-quoted words as commands, two of them `pkill -f` and `killall`. Neither had an argument, and both did nothing.

### Prompt Context
**User prompts (verbatim):**
- "ok, do 1, 2, then : - the tensor stages (split-K, FMA, autotuning, tensor cores), all now unblocked by the error bound; - specializing Candela (B2)."
- Earlier: "cut down on fable, you can use sol / astra if needed".

**Assistant interpretation:** Round 6 is 1 (symbolic selection check; meaning-check cost, F45 and F46) and 2 (T10 split-K, T11 FMA). Round 7 is T7 autotuning, T12 tensor cores and B2. Cells are Opus plus Codex Sol or Astra at low effort, with no Fable.

### What I did
- `docmgr ticket create-ticket --ticket IRWB-074 …`, with the guide and diary documents and 8 tasks. A fork writes the guide; another fork writes the round 5 vault report.
- `scripts/17-write-briefs-r6.py` writes the briefs, config keys `r6-<lane>-config-key.json`, and wrappers for the Opus cells, listed in `r6-claude-cells.tsv`. Every brief now says to write the design note before code and never to kill processes by name or pattern.

  | Lane | Ticket | Cells |
  |---|---|---|
  | J1 symbolic selection check | IRWB-075 | Opus (A), Sol low (B) |
  | J2 meaning-check cost, F45 and F46 | IRWB-076 | Astra low |
  | T10 split-K and parallel reductions | IRWB-077 | Opus (A), Sol low (B) |
  | T11 checked FMA contraction | IRWB-078 | Opus (A), Astra low (B) |

- `scripts/18-launch-r6-codex.sh` copies the earlier launcher with `BASE=r6-base`, and gives the GPU lanes' Codex cells network access (`CODEX_EXTRA="-c sandbox_workspace_write.network_access=true"`), because ssh to bling needs it in the sandbox.
- **The GPU is shared by T10 and T11:** `tools/cuda-remote.mjs --timed` already takes an exclusive `flock` (`~/irwb-cuda/.gpu.lock`) on the GPU machine, so timing runs serialize and correctness runs may overlap. Both briefs say to time only under `--timed`.

### What didn't work
- I wrote `17-write-briefs-r6.py` through an **unquoted** heredoc, so that `$G` would expand to the guide path. Two strings in it held plain backticks, and the shell executed their contents as command substitutions. The output:
  ```text
  pkill: no matching criteria specified
  Usage: killall [OPTION]... [--] NAME...
  (eval):1: permission denied: tools/cuda-remote.mjs
  (eval):1: command not found: --timed
  ```
  - `pkill` with no pattern and `killall` with no name kill nothing; both only printed their errors. No process was affected.
  - Effect on the file: the strings `(\`pkill -f\`, \`killall\`)`, `` `tools/cuda-remote.mjs` `` and `` `--timed` `` became empty.
  - Fix: I repaired the three strings through a quoted heredoc and regenerated the briefs. I checked that no `(, )`, `` `` `` or emptied phrases remain, and that every brief names `pkill -f`, `--timed` and `tools/cuda-remote.mjs`.

### What I learned
- Any heredoc that writes a program must be quoted (`<<'EOF'`), with values passed by argument or environment. I used `\`` escapes for most backticks and missed two strings. The same unquoted-heredoc mistake caused the IRWB-064 anchor failure in step 2 of that ticket. From now on, generator scripts are written with quoted heredocs only.

## Step 2: the intern guide; seven findings; a per-extent split width before launch

A fork wrote the round 6 intern guide (about 9,000 words: one section per lane with the theory, today's code by line, a proposed design, acceptance and decision points). Before writing, it read the code each lane touches, and it reported seven findings. Three changed T10's and T11's scope. I checked the two line references against the code, then applied all seven: one coordinator commit to the tensor model, the rest in the briefs.

### Findings and what I did
1. **T10 couldn't express split-K.** The split width was a global `width = 4` in `model.ts`, read by `evaluate.ts`, `cuda-source.ts` and `passes.ts`, and those files belong to T11. **Done on `r6-base`:**
   - An optional `width` on `blocks`/`tail` extents, read through `extentWidth`.
   - `ir.ts` checks that it is a positive integer and that a tail's width equals its block's.
   - An absent field leaves the JSON unchanged, so the baselines don't move.
   - Covered by `tests/tensor/split-width.test.mjs` (3 tests).

   T10 writes its `split-k` pass in its own module. Today's guard admits only whole `dim` axes, so the brief now explains how splits fail to nest and how `contractionForm` refuses split programs.
2. **T11's GEMM speed-up needs a fused accumulation.** In `sum(k) a*b` the addition is implicit in `reduce`. T11's scope now includes the accumulation line of `cuda-contraction.ts` (about line 264, `acc = __fadd_rn(acc, __fmul_rn(a, b))`) and the `sum` fold in `cuda-source.ts`. T10's brief says to leave that line alone.
3. **T11 may not need a new rule to check against the origin.** The guide (section 8.3) and IRWB-073-B's report (section 6) disagree. The brief has the cell settle it by a test first. An FMA rule is still needed to bound programs that contain `fma`.
4. **J2: the reuse-key re-check is the cost.** Verdict replay per call closure already exists (since IRWB-004). What grows is `prepare` regenerating and digesting the cases on every reuse, to check the reuse key (`differential.ts` around 233–236). The brief now orders the work: item 1, then a measurement, then item 3 only if needed.
5. **J1 needs normal forms over terms.** `polynomial` in `decide.ts` reads rule patterns only, so the cell needs a term-generic version.
6. **J1 is exact only relative to range facts.** The brief asks for those facts to be recorded as the check's premises.
7. **Stale ticket ID:** every brief's header said "this round is ticket IRWB-059". The generator now replaces it (and asserts the old text is present).

### Validation
| Check | Result |
|---|---|
| Build, `tsc`, prettier | clean |
| Tensor CPU | 75/75 (72 + 3) |
| Typed | 233/233 |
| Baselines | `no differences` |

### What didn't work
- My first Python edit to `17-write-briefs-r6.py` aborted on one anchor: the original line is `4. Behind the new pass:` with no bold. The script asserts before writing, so the file was untouched. The generator ran once on the old text, and I regenerated after the corrected edit.
- The tensor suite printed nothing the first time: zsh does not word-split `$fs`. I reran it under `bash -c`.

### Unverified claims in the guide (it says so)
- Its FMA-bound argument (8.3).
- The `fmaF32` sketch.
- The Granlund–Montgomery inequality for J1.
- "48 SMs", inferred from a comment.

## Step 3: launch; a framework-consistency review; guidance to the Opus cells; a consolidation round planned

All seven cells were launched from `r6-base` (`0a6f5d6`): the three Opus cells via the Agent tool, the four Codex cells via `18-launch-r6-codex.sh 10800 r6-j1 r6-j2 r6-t10 r6-t11`. The guide was uploaded to `/ai/2026/11/28/IRWB-074` (`OK: uploaded IRWB-074 Round 6 Intern Guide.pdf`).

The user asked: "are all of these consistent with framework use, or are they starting to diverge and need a consolidation pass or are there patterns that warrant adjustments in the framework itself?" A short survey (greps over `src/`) found the lanes plug in through the one runner, with three kinds of drift:
- **General machinery inside domains:** the e-graph, the normal forms in `decide.ts`, the error bound.
- **Framework gaps patched per lane:** verdict strength and fallback, relation composition, caches outside the runtime.
- **Duplicates:** solver result types, five entry points.

I proposed steering the Opus cells now and restarting J2 on the core runtime. The user answered "ok".

### What I did
- **Messages to the Opus cells,** placement only, with no change to the task or acceptance:
  - **J1:** term normal forms in `stdlib/term`; range facts as derivation premises; decided share through `Coverage`, with a named outcome per block.
  - **T10:** `split-k` as a term rule; state the end-to-end relation of each chain.
  - **T11:** the exact f32 `fma` in `stdlib/num`; `contract` as a term rule; state the chain's relation.
- **J2 was not restarted,** although I had proposed it. By the time I looked, the Astra cell had three commits (a design note, cases reused and digested by part, an edit-locality test) and was writing its report from a final E1 run. Killing it would have discarded nearly finished work whose keying and digest work carries over. Moving its cache onto the runtime is now consolidation item F50.
- **BACKLOG:** added F47–F51 (the consolidation items).
- **IRWB-079:** created as the consolidation ticket, with a design doc and a diary.
- **The design pass:** the user asked to "spend a bit more time on the refactor / tightening and create a design doc so that we can address it after round 6 is done", then "maybe use fablel to do a proper pass on consolidation around a core composable elegant framework". Fable writes IRWB-079's design doc: an inventory, a minimal core with its laws, the standard-library dividing rule, a phased migration with lanes, and what round 7 needs. Its brief gives my survey as leads to verify and challenge, and requires each core concept to be justified by at least two uses.

## Step 4: scores, comparison, merge (J1 Opus, J2 Astra, T10 Opus, T11 Opus); validation; a consolidation design

All seven cells finished, and every one scored clean on its last commit against `r6-base`: build, `tsc`, no new format issues, baselines 0 differences, every suite passing, no oracle files touched, nothing uncommitted. The four Codex cells (low effort) finished in under two hours. The Opus cells took 54–71 minutes of agent time each.

### Comparison
| Lane | Cell A (Opus) | Cell B (Codex) | Merged |
|---|---|---|---|
| J1 | 99.85% of r0 blocks decided (1,977/1,980), 8/8 plants rejected and blamed on the planted instruction (today's sampled check accepts two: `lw` +4, `slt` as `sltu`); 2.11× `compileImage`, 0.196× the sampled check; normal forms in `stdlib/term/poly.ts` | Sol low: 83.2% decided (frame arrays block 16.6%), 5/5 plants; 0.99× `compileImage` | **A** |
| J2 | (none) | Astra low: E1 on Candela 45,834 → 1,258 ms per edit (36×), chess 2.6–3.5×; +35 source lines; the gated Candela check passes | **B** |
| T10 | attention-out 0.0475 → 0.0300 ms, row sum 0.114 → 0.022, layernorm −14%, softmax −1%; exact against the split program 24/24 | Sol low: attention-out −20%, row sum 0.0118 (faster than A), but softmax and layernorm regress (fused groups replaced) | **A** |
| T11 | 4096³ 8.75 → 11.59 TFLOP/s; `fmaF32` in `stdlib/num`, 50,788 adversarial cases agree with a BigInt oracle and `__fmaf_rn`; fused accumulation | Astra low: 4096³ 8.80 → 10.84; exact fma against an integer oracle; same finding on the bound | **A** |

Both T11 cells settled the open question: the current bound admits contracted evaluations against the origin. The guide's 8.3 was right; IRWB-073-B's section 6 was wrong. Both T10 cells found that splitting a full grid loses time, so the width is a per-statement choice (T7).

### Merge
- **Method:** cherry-picked onto `research/r5` in the order J2 (5 commits), J1 (A), T11 (A), T10 (A).
- **One conflict:** `src/tensor/cuda-source.ts`, the reduction fold. T11 added a fused-sum branch and T10 wrapped the body step in `depth++`/`depth--`. Resolved by union, with the depth counter around both branches.
- **Head:** `88b3dee`, pushed. The private-string scan found 0 hits.

### Validation on the merged branch
| Check | Result |
|---|---|
| Build, `tsc` | clean |
| typed | 243/243 |
| framework | 222/222 |
| workbench | 31/31 |
| tensor CPU | 91/91 |
| stdlib | 70/70 |
| labs | 67/67 |
| Baselines | `no differences` |
| GPU | 29/29 over 8 files (cuda 11, fma 2, fusion 5, gate-choice 1, run-checked 1, schedule 3, split-k 3, terms 3) |

### What didn't work, and what I did about it
- **An orphan process:** J1's Opus cell left an early run of its `02-decided.mjs` probe going, 35 minutes at 82% CPU after the cell finished. Its committed results were all older than the run. I stopped exactly its two PIDs (3165587 and the parent shell 3165311) so it would not skew the scoring.
- **A template left in:** T10's Sol report keeps the empty docmgr template sections at the top. Not merged, so no effect.

### Consolidation design (IRWB-079)
- **Delivered:** Fable delivered the design (`bde8332`), uploaded to `/ai/2026/11/28/IRWB-079`.
- **Spot checks:** I checked four of its claims against the code, and all hold:
  - Tix's tolerance gate counts an inconclusive element as agreeing (`contract.ts`).
  - "CUDA evidence unavailable" is returned as `accepted: false` (`cuda-contract.ts`).
  - Five type names are each declared in two framework files.
  - `'contractRejected'` is matched as a string 36 times in `src/` and `tests/`.
- **Addendum §7.5:** what round 6 delivered against §7.3, and seven new findings from the cells: a rewrite driver missing from `stdlib/term`, `exprSig` private, checks needing declared inputs, a fallback that bypasses the differential contract, staging policy in the wrong file, a −0 case-stream gap, and per-statement split width.

### BACKLOG
- **Done:** T10, T11, F45.
- **New:** T16 (nested splits through a non-affine extent) and T17 (the GEMM memory pipeline, the remaining 1.66× to cuBLAS).
- **F46: done.** The gated Candela check (`IRWB_CANDELA=1 node --test tests/typed/candela.test.mjs`) passes 3/3 on `88b3dee`, where it failed at the base.

## Step 5: the round 6 vault report; a signed-zero bug in the merged fused GEMM, reproduced and fixed

An Opus agent wrote the round 6 vault report (report 16, 15,054 words), tracing every number to the cells' own reports. While writing it, it found a likely defect in the merged T11 code, which I reproduced on the GB10 and fixed. It also listed five places where my records disagree with the cells' reports.

### The bug
- **Cause:** the merged tiled GEMM's fused accumulation, `acc = __fmaf_rn(a, b, acc)` (`cuda-contraction.ts`), ran on tile-padded steps.
  - An unfused sum starting at +0 never becomes −0.
  - A fused one can, when a tiny negative product is rounded on +0: `fmaF32(-2^-80, 2^-80, +0)` gives −0.
  - A padded step `fma(+0, +0, −0)` then gives +0.
- **Whose reasoning failed:** the Opus design note had carried the unfused padding argument over to fused sums. The unmerged Astra cell guarded exactly this case.
- **Reproduced** with probe `scripts/01-fused-negative-zero.mjs` on the GB10, before the fix: at 300×200×77 the meaning is −0 and **all 60,000 GPU outputs were +0**. `tensor.cuda-meaning` still accepted the unit, because no generated case makes products underflow. 257×129×1 and 200×130×300 passed, since their reductions don't pad the tile.
- **Fix:** in a fused sum, pad the A tile with −0 instead of +0. Each padded step is then `fma(−0, +0, acc) = acc + (−0)`, which is `acc` exactly, including either zero. Rows of A past the edge are never stored.
  - The inner loop stays branch-free, so T11's timings stay valid. The Astra cell's guard would have added a branch to every step.
  - Unfused kernels' source is unchanged.
- **Test:** `tests/tensor/fma-gpu.test.mjs` gains "a fused GEMM keeps a −0 result at reduction lengths that pad the tile" (three shapes). It failed before the fix.
- **After the fix:**

  | Check | Result |
  |---|---|
  | Probe | 0 of 60,000 differ; all three shapes keep −0 |
  | Tensor CPU | 91/91 |
  | Baselines | `no differences` |
  | GPU fma | 3/3 |
  | GPU schedule | 3/3 |
  | GPU split-k | 3/3 |
  | GPU fusion | 5/5 |
  | GPU cuda | 11/11 |

### Corrections to step 4 and the BACKLOG (from the report writer)
1. **attention-out:** "0.0475 → 0.0300" paired two runs. The IRWB-077-A report gives 0.0475 → 0.0301 at width 256 and 0.0473 → 0.0300 at width 128. BACKLOG now gives the width-256 run.
2. **The guide's length:** it is 9,977 words, not "about 9,000" (step 2).
3. **Template sections:** in IRWB-077-B, the design note keeps the empty docmgr template sections as well as the report.
4. **Testing first in T11:** both T11 cells reach the same bound conclusion, but the Astra cell wrote its new rules before running the corpus test, so it did not test first as the brief asked.
5. **Nested splits:** "can't be written" holds for nested *contiguous* splits. The unmerged Sol T10 cell wrote a tree another way (32 strided leaf sums joined by explicit additions, bound to warp shuffles), and it was the round's fastest row sum at 0.0118 ms. Updated in BACKLOG T10 and T16, and in IRWB-079 §7.5.

### The consolidation design
§7.5's case-stream finding now covers both −0 escapes (T10's and this one). It proposes that phase 0's law tests include a check of which value classes each case stream reaches.
