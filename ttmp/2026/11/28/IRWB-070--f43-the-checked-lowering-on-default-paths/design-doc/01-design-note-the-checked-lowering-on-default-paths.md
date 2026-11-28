---
Title: 'Design note: the checked lowering on default paths'
Ticket: IRWB-070
Status: active
Topics:
    - framework
    - verification
DocType: design-doc
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: "Which default paths run the checked lowering (rv32.image-agrees, tensor.cuda-meaning), how each reports its verdict, and which stay pending and why."
LastUpdated: 2026-11-28T09:49:22.893629127-05:00
WhatFor: ""
WhenToUse: ""
---

# Design note: the checked lowering on default paths

## Supported domain

The Typed paths that lower a `typed.blocks` revision to an RV32 image that a person or a tool then uses: the workbench's images (`WbProgram.compile`), Candela's own image engine (`imageEngine`), `tools/reference-check.mjs --o2` and `tools/candela-render.mjs --engine image`; and the Tix path that runs a unit on the GPU (`runTixCuda`). The check is the one the lowering already declares: `rv32.image-agrees` with its default parameters (40 cases per function, seed 7, limits 2e4 statements and 2e5 instructions) and the program's own check inputs; `tensor.cuda-meaning` on the GB10. Nothing about the checks themselves changes.

## Decisions

**1. One checking path: `checkedImage` (`src/workbench/checked.ts`).** It calls `lowerImageChecked` with a fresh `AnalysisManager` and turns the runner's outcome into a verdict: `accepted` with the sampled evidence (cases total, agree, disagree, inconclusive, assurance) and the image, or `rejected` with the check's counterexamples and no image. Other errors (bad options) are thrown as `lowerImageChecked` throws them. Every switched Typed path calls it. *Simplest alternative:* each caller calls `lowerImageChecked` and digs the evidence out of the manager itself; that is four copies of the same twenty lines of record reading. *Why not `applyTransformationSync(imageLowering(check, 'needs'))`*, which would let the synchronous workbench check synchronously: it bypasses `lowerImageChecked`, which is the contract with R-A (who may rebuild it from checked steps).

**2. The workbench checks every image it makes, once, one host turn later.** `WbProgram.compile` is synchronous (the site, `exec`, `check` and `asmDiff` use its result at once) and `lowerImageChecked` is not, so the image the workbench shows is still the pending lowering, and its check (`verdictFor`) starts after a `yieldToHost()`: the view paints first. The verdict lives on the cached image (one check per cached image, shared by every handle), is exposed on the image handle (`verdict`, `checked()`), in `images()` and `_describe()`, and is announced once by an `imageCheck` event. `verdictFor` accepts only if the checked lowering accepts *and* produces the very image the workbench holds (the same revision), because `lowerImageChecked` takes no supplied image and lowers again. *Simplest alternative:* make `compile` async; it would change every caller's API, including the site's and the corpus scripts'. *Cost:* the background work is a whole checked lowering, since the image is lowered again: a median of 7 to 9 ms over the corpus, 1.4 to 6.2 s for the largest project (chess-search, 50 functions), run after the image is shown (see the report's table).

**3. The Candela project and Candela's image engine stay pending, and say why.** The checked lowering of Candela's 332 functions takes 69 s (the lowering alone 8 s), and the page runs it on the thread that renders. The project declares `"imageCheck": { "pending": <reason> }` in its project.json, the workbench reads it into `WbProgram`'s `imageCheck` option, and its images carry `{ status: 'pending', reason }` as their verdict; `imageEngine` returns the same record in its engine info. *Simplest alternative:* a size threshold in `compile`; the reason belongs to the project, and a threshold would need its own justification.

**4. `tools/reference-check.mjs --o2` is `checkedImage` with `count: 100`.** Its totals are now the check's evidence. It checks every function of the image (135 at O2 over the corpus), where `Program.check` checked only a project's entries (83); the totals are consistent with identical outcomes on those 83 (see the report). The tool's body is an exported `referenceCheck` so a test can plant a wrong image.

**5. `tools/candela-render.mjs --engine image` checks before rendering** (a command-line tool; the minute is paid once per render) and refuses to render a rejected image; `--unchecked` renders the pending image and the output says so.

**6. `runTixCuda` checks the unit it runs** (`runCudaUnit`): the unit is the pending lowering, then `checkCudaLowering(program.current, fn, unit)` (the existing supplied-candidate route) runs `tensor.cuda-meaning` on the GPU, and only an accepted unit runs. A rejection throws with the counterexample. `pending: { reason }` skips the check by name and the result says so (`lowering: { status: 'pending', reason }`), as the runner's own `pending` option does. One lowering, one check, one run: two GPU requests where there was one. *Simplest alternative:* put the caller's inputs into the check's request; that changes `cuda-contract.ts`'s `decide`, which is outside this step.

**7. Left pending:** `cudaSource` (the baselines and the CPU tests read its text; no GPU there) and the research tools `attribute.ts`, `missed.ts`, `strategies.ts` (they lower many revisions to count instructions, and other lanes own nearby files). Their reason is in the report, not in the files, which this lane may not change.

## Planting

A path is shown to catch a wrong image by giving it a planted lowering with `lowerImageChecked`'s signature (the `CheckedLowering` type): `imageLowering(check, 'needs')` with one instruction of `prepare`'s output turned into a nop, as IRWB-061's test does. The workbench takes it as a `WbProgram` option (`lower`), the tools as a parameter of their exported function. For Tix, `runCudaUnit` takes the unit, so the planted kernel is simply a mutant unit.

## Infrastructure proposed, not built (src/typed/backend/ is R-A's)

- `lowerImageChecked` could take a supplied image, as `checkCudaLowering` takes a supplied unit, so a caller holding the pending image checks it instead of lowering a second time (the workbench's double lowering goes away).
- `lowerToImage` could take the caller's pending reason, so a path that stays pending says why in the transformation record itself, not only in its own result.

## Left out

- The site's views do not show the verdict yet: `site-src/` is not in this step's scope; the handle, `images()` and the `imageCheck` event carry it.
- A corpus-wide checked-lowering test at O2 and `speed` (the guide's last bullet): the cost table's run (`scripts/01-checked-lowering-cost.mjs`) is that check, once, and found every image accepted; as a test it would cost about 20 s of CPU per run of the workbench suite.
