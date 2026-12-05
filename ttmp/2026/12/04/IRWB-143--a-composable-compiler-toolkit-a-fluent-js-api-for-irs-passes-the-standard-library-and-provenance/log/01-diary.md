---
Title: Diary
Ticket: IRWB-143
Status: active
Topics:
    - compiler
    - ir
    - framework
    - stdlib
    - research
DocType: log
Intent: long-term
Owners: []
RelatedFiles: []
ExternalSources: []
Summary: ""
LastUpdated: 2026-12-04T20:21:04.288849337-05:00
WhatFor: ""
WhenToUse: ""
---

# Diary

## Step 1: The request, and where the toolkit lives

The user asked for a compact, composable compiler toolkit with an elegant fluent JS API: defining and manipulating
IRs, passes, composable standard-library algorithms, data management and provenance. It replaces the workbench's
checked-step protocol as the way compilers are written. This step records the request and the decisions made before
any code.

### Prompt Context
**User prompt (verbatim):** "if you look back at @../2026-11-24--compiler-workbench/ , let's say we want to avoid
overengineering say, the whole pass check blablbala and focus on a nice composable compiler toolkit, taking the best
of all the work we did and revising it and seeing what a really eegant JS API (see guidelines for design) would be,
what do you think?"

The guideline pasted with it:
"Create a JS API based on a fluent builder pattern around a core grammar of composable components that can be
customized with lambdas (that can be run at build time, but also at runtime depending on the component / grammar),
with an IR / DAG pattern, or a more direct one (say, mutations) if used for runtime stuff like an agent interacting
with the environment. You don't need to build your own parser or interpreter, JS even if not sandboxed is fine. The
JS can define parameters (sliders, etc...). Implementation can use proxy objects to return better diagnostics when
the API is used improperly. You can use "fragments" to extend individual components methods / attributes. Output
only examples, from simple to complex, on how to manage this."

The correction that followed: "actually forget about the disassembler part that was a mistake of mine. ... what I want
is to basically have an API for our COMPILER FRAMEWORK. forget the slider and agent stuff. thi sis about defining and
manipulating IRs, compiler passes, stdlib algorithms that can be composed, managing data and tracing provenance. But
the compiller-workbench I feel got a bit too detailed and non composable and worried about testing and checks vs
buiding elegant compilers"

The go-ahead, after 14 examples were proposed in chat: "yes" (to "write this up as a ticket with a design doc, and
prototype that core").

**Assistant interpretation:**
- A design doc whose examples, ordered simple to complex, are the specification.
- A prototype of the core: IR definition, the proxy builder, rules, passes, analysis caching, provenance and stage
  graphs, plus the first standard-library algorithms.

**Inferred user intent:** A toolkit to build elegant compilers with, instead of the workbench's protocol of
relations, obligations and certificates.
**Commit (code):** see later steps

### What I did
- Read the workbench README, the API showcase (`IRWB-122 reference/02`), the grammar in the Tix walkthrough
  (`reference/03` §1), the framework's size (`src/framework/`: 14,096 lines) and the stdlib (`src/stdlib/`: 2,486
  lines): `flow/solve.ts`, `graph/dominators.ts`, `graph/loops.ts`.
- Created the worktree `.claude/worktrees/irwb-143-toolkit` on a new branch `irwb-143/toolkit` from `research/r5`
  (1a40417), and this ticket.

### Why
- **The workbench repo, but a separate directory.** It is the compiler-framework project with its own ticket
  numbering. The prototype lives in `toolkit/` and imports nothing from `src/framework/`, so the old protocol cannot
  creep back in, and the directory can move to its own repo later.
- **Plain ES-module JavaScript, not TypeScript.** The API is dynamic: builder methods are the IR's op names, served
  through proxies. It must also run under QuickJS (the gb-riscv32 compiler runs on the ESP32-P4). Types can be added
  later as `.d.ts`.
- **The examples are tests.** Every example in the design doc runs as a `node:test` case, and the outputs shown in
  the doc are the outputs of those runs.

### What worked
- N/A (no code yet)

### What didn't work
- N/A

### What I learned
- The workbench's dominators (Cooper-Harvey-Kennedy), natural loops (grouped per header, preheader rule) and worklist
  solver are generic over `{ nodes, entry, succ }`. They port without change in substance.

### What was tricky to build
- N/A

### What warrants a second pair of eyes
- Where the toolkit should finally live: in this repo or its own.

### What should be done in the future
- N/A

### Code review instructions
- N/A

### Technical details
- The main checkout stays on `research/r5`; its untracked files under IRWB-019 and IRWB-039 are not ours and were not
  touched.

## Step 2: The prototype core, its examples as tests, and a QuickJS run

The core is written: `toolkit/src/` (15 files, about 2,200 lines after formatting). It has IRs and the proxy
builder, values with use lists and five recorded mutations, fragments, rewrite rules, passes and combinators,
lowering, the stage graph, side tables, and the standard library (graph algorithms, the dataflow solver, `fold`,
`dce`, `verifySSA`, the assembly printer). Thirteen of the design doc's fourteen examples are `node:test` cases in
`toolkit/test/examples.test.mjs` (example 12, equality saturation, is planned, not built). `toolkit/test/more.test.mjs`
adds the errors a pass author meets and 300 random programs that must compute the same before and after optimizing and
lowering. All 18 tests pass under node 24 and under the host QuickJS with the P4's 56 KB stack.

### Prompt Context
**User prompt (verbatim):** see Step 1
**Assistant interpretation:** Build the core the examples describe, and make the examples executable.
**Inferred user intent:** An API judged on code that runs, not on a sketch.
**Commit (code):** b71eb96 — "IRWB-143: a composable compiler toolkit (prototype) and its design doc in examples"

### What I did
- Wrote `toolkit/src/`:
  - `diag.js`: `TkError`, "did you mean", the `strict` proxy.
  - `context.js`: the current actor (who is mutating), a stack.
  - `ir.js`: `IR`, `Op`, `Value`, `Block`, `Fn`, `Module`, `Builder`, `makeBuilder`, the analysis cache with its
    staleness guard, `trace`.
  - `frag.js`: `cfg`, `ssa`, `machine`.
  - `rules.js`: the pattern parser, matching, `RuleSet`, the greedy driver.
  - `pass.js`: `Pass`, `Analysis`, `seq`, `fixpoint`, `when`, `choose`.
  - `lower.js`, `stages.js` (`tk.graph`), `data.js` (`tk.attr`), `index.js` (`tk`).
  - `std/graph.js`: `depthFirst`, `dominators`, `loops`, `scc`, ported from the workbench's `src/stdlib/graph/`.
  - `std/dataflow.js`, ported from `src/stdlib/flow/solve.ts` without the round-robin schedule.
  - `std/lattice.js`, `std/passes.js`, `std/asm.js`.
- Wrote the tests (`npm test` in `toolkit/`), and `scripts/01-quickjs-check.mjs`. The host runner evaluates global
  scripts only, so the script bundles each test with the modules (one function scope per module) and replaces
  `node:test` and `node:assert/strict` with small shims.
- Formatted `toolkit/` with the repo's Prettier config (width 110).

### Why
- **Expected outputs were written before the code ran,** so each mismatch is either a bug or a wrong prediction.
  Each was judged on which output reads better. Where the code was right, the expectation was changed; where it read
  worse, the code was changed (the bugs and design fixes below).
- **The random-program test** is the cheapest evidence that `fold`, the peephole rules, `licm`, `dce` and lowering
  keep meaning. Each program is a loop of six iterations over a random expression of `i`, `a`, `b` and constants
  (`add`, `mul`, `shl`, `lt`). It runs 300 seeds × 5 inputs through the `mini` interpreter, after `O2`, and after
  lowering to rv32 (whose ops have their own `eval`).

### What worked
- `node --test test/*.test.mjs`: `pass 18, fail 0`.
- `QJS_STACK=57344 QJS=…/build/qjs/qjs-run node scripts/01-quickjs-check.mjs`:
  `passed 13, failed 0` and `passed 5, failed 0`.
  The runner used is gb-riscv32's (GBRV-004 `scripts/10-qjs-runner.c`), from the worktree
  `.claude/worktrees/agent-a82d0f832c2bb2eb4/build/qjs/qjs-run`.
- The ported graph algorithms needed no change in substance. The workbench's view `{ nodes, entry, succ }` is the
  toolkit's `fn.graph`.

### What didn't work
- `node --test toolkit/test/` failed with "Error: Cannot find module '…/toolkit/test'": node 24 takes a directory
  argument as a file. Fixed by listing the files (`test/*.test.mjs`, the `npm test` script).
- First run: 5 of 13 passed. Every function with parameters failed in `Builder._make` (`ir.js:675`) with
  "%0 … belongs to another …". **Cause:** the `IR` constructor defined the built-in `param` op on the raw object,
  before `return strict(this, …)`, so parameter values pointed at the raw IR while the other ops pointed at the proxy,
  and `v.ir !== this.ir`. Fixed by defining `param` through the proxy.
- `x.vlaue` gave no suggestion. Levenshtein counts a swap of two letters as 2 edits, over the limit for a 5-letter
  word. Fixed: neighbour swaps count 1 (optimal string alignment).
- `int32` gave no suggestion: it is 2 edits from both `i32` and `int`. Fixed: up to 2 edits for words longer than 3
  letters.
- `no binding 'y': did you mean 'x'?`: a suggestion that replaces the whole word is noise. Fixed: the edit count must
  be smaller than both words' lengths.
- "cannot erase %6 (add): 1 use remain": a plural bug. Fixed.
- The provenance trace showed the assembly `addi %10, %i, 1` where the source said `i`: the const-right rule built a
  new `add`, and the name `i1` stayed with the replaced value. **Design change:** `replaceWith` hands the old
  value's name to an unnamed replacement (a name belongs to what is computed, not to one object).
- The trace printed "peephole: const-right: replaced by %13" on the row below the row that is `%13`. Being replaced
  or erased is now left out of trace rows; moves and argument changes stay.
- An op with arguments and one attribute printed as `addi %i, imm=1`; it now prints `addi %i, 1`.
- Wrong predictions, fixed in the tests:
  - Value ids: terminators take ids too.
  - The `sum` loop has 11 values, not 13: parameters are not in blocks.
  - Revisions count the building too ("from revision 20, … now at revision 21"; "snapshot r27").
  - `mod.diff` groups one actor's events on one line.
  - The broken `sum` in `more.test.mjs` has 2 problems: the moved `%i1` also uses the `const 1` left in the loop.
- Example 9's `tk.choose([O1, O2], m => m.size)` gave equal costs (licm moves values, it does not remove them). The
  example now uses a cost where a value inside a loop counts 10: 83 for `O1`, 74 for `O2`, and `choose` keeps `O2`.

### What I learned
- A constructor that returns a proxy must not hand out `this` before the proxy exists. Identity checks compare
  proxies, and the raw object is a different identity.
- Most of the "API polish" happened when expected output met real output. Names following replacement and trace rows
  that skip "replaced by" came from reading traces, not from the design.

### What was tricky to build
- **Analysis invalidation without a protocol.** A function has two counters: `revision`, which every mutation
  bumps, and `cfgRevision`, which only block and terminator changes bump. An analysis says which one it depends on
  (`on: 'cfg'`), its result is cached per revision, and it is wrapped in a proxy that throws on any read once the
  counter has moved. Loops and dominators therefore survive `licm`, and a liveness result read after a change fails
  with a message instead of answering wrongly.
- **Lowering with phis.** Blocks are lowered in reverse postorder so arguments are lowered before their uses, except
  for phis, which can read values from later blocks. Phis are created empty first and filled once every block is done.

### What warrants a second pair of eyes
- `Fn.get` binds `Map`/`Set` methods to the target inside the staleness proxy. Without that, `Map.prototype.get`
  throws on a proxy receiver. This is a likely source of surprise for other built-ins (typed arrays, Dates).
- `rewriteGreedy` restarts from the start of the function after every round and caps firings at 10,000. That is fine
  for these sizes and quadratic in general; a worklist driver is the obvious next version.
- The bundler in `scripts/01-quickjs-check.mjs` handles only the import/export forms the toolkit uses. It is a check,
  not a build tool.

### What should be done in the future
- The design doc with the verified outputs (Step 3).
- Not built, from the plan: equality saturation (`tk.std.saturate`), `sccp`, `gvn`, `inline`, linear scan, out-of-SSA,
  SSA construction from variables (Braun et al.), and an ESTree frontend.

### Code review instructions
- Start at `toolkit/src/index.js` (the whole surface on one page), then `ir.js` (`Value.replaceWith`, `Fn.get`,
  `makeBuilder`), then `rules.js` and `pass.js`.
- Validate: `cd toolkit && npm test`, and
  `QJS=<gb-riscv32>/…/build/qjs/qjs-run node ttmp/2026/12/04/IRWB-143--*/scripts/01-quickjs-check.mjs`.

### Technical details
- Line counts (after Prettier):
  - `ir.js`: 951.
  - `rules.js`: 236; `std/graph.js`: 197; `pass.js`: 166.
  - Everything else is under 100 lines each.
- Nothing under `toolkit/` imports from `src/`; `grep -rn "from '\.\./\.\./src" toolkit` is empty.

## Step 3: The design doc, with outputs from the running code

The design doc `design-doc/01-the-toolkit-api-in-examples.md` is written. It has eight sections:

1. a summary;
2. why a new API (what is kept from the workbench, and what is dropped);
3. the grammar on one page;
4. the fourteen examples;
5. the design decisions;
6. status and next steps;
7. open questions;
8. references.

Every output in it is asserted by a test, or printed by `scripts/02-doc-outputs.mjs` (example 14's two listings).
Three claims the doc makes were not asserted yet. I checked them and added them to the tests, which now number 19.

### Prompt Context
**User prompt (verbatim):** see Step 1
**Assistant interpretation:** The design doc whose examples are the specification, simple to complex.
**Inferred user intent:** A document to judge the API by, which cannot drift from the code.
**Commit (code):** b71eb96 — "IRWB-143: a composable compiler toolkit (prototype) and its design doc in examples"

### What I did
- Wrote the doc. Its examples share `Mini`, `sum`, `peep`, `peephole`, `dce` and `licm`, as the tests do, written in
  compact form. The tests hold the same calls, formatted by Prettier.
- Renamed example 14's frontend parameter from `limit` to `step` (it is the loop's step) in the test.
- Checked, with a scratch script, three claims the tests did not cover:
  - `loops` is the same cached object after `licm`: `true` (revision 21, cfgRevision 8);
  - the greedy driver on a commutativity rule stops with "greedy: the rules fired 10000 times in sum (the last was
    add-comm): they may not terminate", not through `tk.fixpoint` as I had first written;
  - the full unknown-type message, which lists all eleven types.
- Added the first two as assertions (`examples.test.mjs` test 8, `more.test.mjs`), so the doc quotes only asserted
  output.
- Wrote `scripts/02-doc-outputs.mjs` (example 14's optimized function, its assembly, and one more trace), a short
  `toolkit/README.md`, `toolkit/package.json` (`npm test`), the ticket's index overview, tasks and changelog.
- `docmgr doctor --ticket IRWB-143` warned about the topic `design-doc`, which is not in this repo's vocabulary. I
  replaced it with the existing `research` topic in the three docs instead of adding a repo-wide term. The doctor now
  reports "All checks passed".

### Why
- A doc whose outputs are asserted cannot silently drift from the code. The two listings in example 14 that are not
  asserted line by line come from a script anyone can rerun.

### What worked
- `npm test`: `tests 19, pass 19, fail 0`.
- QuickJS, 56 KB stack: `passed 13, failed 0` and `passed 6, failed 0`.

### What didn't work
- My draft of example 12 said that `tk.fixpoint` would report a non-terminating rule. The greedy driver's own firing
  cap reports it first. Corrected in the doc before writing it.

### What I learned
- Writing the doc found one more test gap (the cached `loops`) and one wrong sentence. Both came from checking
  each claim against a run instead of against my memory of the code.

### What was tricky to build
- Keeping the examples short without losing their meaning. The doc states its convention once (each example starts
  from a fresh module with `sum`) instead of repeating setup code in every example.

### What warrants a second pair of eyes
- Section 2's line counts compare a prototype with a mature framework. The doc says they are not like-for-like, and
  they should not be quoted without that.

### What should be done in the future
- The doc's section 6, in order: SSA construction from variables, an ESTree frontend, out-of-SSA and linear scan,
  `sccp` / `gvn` / `inline`, `saturate`, a worklist rule driver.

### Code review instructions
- Read the doc's section 3 (the grammar), then examples 7, 10 and 14.
- `node ttmp/2026/12/04/IRWB-143--*/scripts/02-doc-outputs.mjs` reproduces example 14's listings.

### Technical details
- N/A

## Step 4: Commit

The prototype, its tests, the design doc and the ticket are committed on `irwb-143/toolkit` as b71eb96 (27 files).
Steps 2 and 3 now name that commit.

### Evidence and commits
- b71eb96 "IRWB-143: a composable compiler toolkit (prototype) and its design doc in examples".
- Before the commit: `npm test` gave `pass 19, fail 0`; QuickJS (56 KB stack) gave `passed 13, failed 0` and
  `passed 6, failed 0`; `docmgr doctor --ticket IRWB-143` gave "All checks passed".

### Noteworthy decisions or failures
- Not pushed, and not merged into `research/r5`: the user has not asked for either.

### Remaining requirements and next action
- The user's review of the API (design doc section 4) decides what comes next. Section 6 lists the build order:
  SSA construction from variables first.

## Step 5: The PR, and extensions for a first real user (the gb-riscv32 compiler)

The user asked for a PR, then whether the Game Boy compiler in gb-riscv32 (GBRV) could be rewritten on the toolkit
with exactly the same results. The PR is #3 (base `research/r5`). The port is tracked in gb-riscv32 (GBRV-011). It
needs the toolkit to represent the book's Host IR losslessly, which takes four extensions, made here.

### Prompt Context
**User prompt (verbatim):** "make a PR. Now, can we rewrite our GB compiler to use that framework and reach the exact same results?"
**Assistant interpretation:** Open a PR for the toolkit; then port gb-riscv32's compiler onto it with byte-identical
output, starting with what the toolkit lacks.
**Inferred user intent:** Prove the toolkit on a real compiler, without changing what that compiler produces.
**Commit (code):** see "Evidence" below

### What I did
- PR: https://github.com/wesen/2026-11-24--compiler-workbench/pull/3 (`irwb-143/toolkit` into `research/r5`).
- `ir.js`:
  - A value takes an id only if its op has a result. `spec.result` is a boolean or a function of the attributes;
    the default is "not a terminator".
  - `nextId` is public, and `b.id(n)` gives the next value a chosen id.
  - Optional attribute types are written `'type?'`.
  - `fn.meta` and `module.meta` hold frontend data; `mod.fn(name, params, body, { entry, ids })`.
  - `block.params` and `block.to(...args)` (an edge).
  - The interpreter takes an edge index from `control` and binds the target block's parameters.
  - Ops may print themselves (`spec.format`).
  - `arg` values are not `pure`, so `dce` never removes a block parameter on its own.
- `frag.js`: `tk.frag.edges`, which provides:
  - the ops `arg`, `jump`, `br` (optional `hint`), `switch` (`cases`), `ret` (0 or 1 values) and `trap`;
  - the builder methods `params(block, n, { ids })`, `jump`, `br`, `switch`, `ret` and `trap`;
  - the value members `own`, `edges` and `setEdge(k, edge)`.
- A test of all of it in `more.test.mjs`, and the design doc updated (example 4's note, section 6, the ids).

### Why
- The book's Host IR has block parameters, and terminators, stores and void calls take no value number. An importer
  must reproduce its numbering exactly, because passes create values with `f.next++` and the allocator sees the numbers.

### What worked
- `npm test`: `pass 20, fail 0`. QuickJS (56 KB stack): `passed 13, failed 0` and `passed 7, failed 0`.

### What didn't work
- Seven tests failed after the id change. Every difference was an id shift (terminators no longer take ids), and the
  expectations were updated. Example: example 4's `%5 = lt %i, %n` is now `%4 = lt %i, %n`.
- Under QuickJS, tests 9, 13, 14 and the random-program test failed. The new clone code called `structuredClone`,
  which this QuickJS does not have. Replaced with a copy of plain data.

### What I learned
- `structuredClone` is a host API, not part of the language. QuickJS lacks it, so the toolkit must not use it.

### What was tricky to build
- Keeping edge arguments in the terminator's `args`, after its own operands, with `edgeArgc` per edge. Everything that
  walks uses (`replaceWith`, `dce`, `verifySSA`) works unchanged; only edge-aware code reads `edges`.

### What warrants a second pair of eyes
- `setEdge` changes `targets`, so it must bump `cfgRevision`. It does, because `_log` bumps it for any change to a
  terminator.

### What should be done in the future
- Block removal and reordering (`cfg`, `thread`) when the passes that need them are ported (GBRV-011).

### Code review instructions
- `toolkit/src/frag.js` (`edges`), `toolkit/src/ir.js` (`_create`'s ids, `Module.run`'s edges), and the test
  "blocks with parameters" in `more.test.mjs`.

### Technical details
- N/A

## Step 6: Checks are a mode, off by default

Porting gb-riscv32's compiler showed the ported passes running 4 to 11 times slower than the originals. Measured there
(GBRV-011, Step 4), the strict proxies were about three quarters of that time. The user asked for a mode: checks and
proxies on when wanted, off by default for speed. `tk.checks()` and `TK_CHECKS` now decide whether `strict()` wraps,
whether analysis results are guarded, and whether a pass's analyses object is a proxy. A builder's op methods became real
methods on a prototype layer, so a builder needs no proxy unless checks are on.

### Prompt Context
**User prompt (verbatim):** "ok, make a mode to enable checks / proxies (off by dfault for speed)", then "then continue. Don't forget to keep a diary"
**Assistant interpretation:** A switch for the toolkit's runtime checks, off by default; then go on porting the compiler.
**Inferred user intent:** Keep the toolkit's diagnostics for development without paying for them when compiling.
**Commit (code):** see "Evidence" at the end of this step

### What I did
- `src/diag.js`:
  - `checks(on)`. The flag starts from `globalThis.TK_CHECKS`, else `process.env.TK_CHECKS` (`1`, `true` or any value
    but `0`, `false` or empty).
  - `strict()` returns its target when the flag is off.
- `src/ir.js`:
  - `IR` has `opsProto` (one method per op, `function (...a) { return this._make(op, a) }`) under `builderProto` (the
    fragments' methods), above `Builder.prototype`.
  - `makeBuilder` returns the plain object when checks are off; on, its proxy only reports unknown names.
  - `guard` returns the result unwrapped when checks are off.
- `src/pass.js`: without checks, `analysesFor` returns an object with lazy getters, one per declared analysis.
- `src/index.js`: `tk.checks`.
- Tests:
  - The assertions about check errors depend on `tk.checks()`. Off, they assert plain JavaScript: `b.ad` throws a
    `TypeError`, `x.vlaue` is `undefined`, and an analysis not asked for is `undefined`.
  - `npm test` runs the suite with checks off, then with `TK_CHECKS=1`.
- `scripts/01-quickjs-check.mjs` runs every file with checks off and on (`globalThis.TK_CHECKS = true;` before the
  bundle). Output files are named by basename, so files from outside `toolkit/test/` can be run.
- `scripts/02-checks-cost.bench.mjs`: builds 20 functions of 500 values, then times a CSE pass and a dce on three
  clones. It runs under node and, through 01, under QuickJS.
- The design doc (§3, example 3, the design notes) and the README describe the mode.

### Why
- The checks never change a result; they only make a mistake throw early. A run that compiles for real does not need
  them, and they cost a factor of several.

### What worked
- `node --test`: `pass 20, fail 0` with checks off and on.
- QuickJS (01-quickjs-check), both modes: `passed 13, failed 0` and `passed 7, failed 0`.
- `02-checks-cost.bench.mjs` under node, two runs each:
  - `checks off: build 28 ms, cse 21 ms, dce 22 ms (3 clones); 13360 values, 9220 after cse+dce; f3(3) = 1055853440`
  - `checks on : build 84 ms, cse 74 ms, dce 197 ms (3 clones); 13360 values, 9220 after cse+dce; f3(3) = 1055853440`
  - `checks off: build 27 ms, cse 23 ms, dce 26 ms ...`
  - `checks on : build 87 ms, cse 75 ms, dce 173 ms ...`
- The same under QuickJS (host build of the P4's engine):
  - `checks off: build 121 ms, cse 70 ms, dce 120 ms (3 clones); 13360 values, 9220 after cse+dce; f3(3) = 1055853440`
  - `checks on : build 232 ms, cse 189 ms, dce 575 ms ...`
  - `checks off: build 134 ms, cse 78 ms, dce 142 ms ...`
  - `checks on : build 245 ms, cse 205 ms, dce 561 ms ...`

### What didn't work
- With checks off, three tests failed: 3 (misuse messages), 8 (the stale-analysis error) and "a pass reads only the
  analyses it asked for". Each asserted a check's error, so they now depend on the mode.
- The first benchmark run failed: `Cannot find module '.../irwb-143-toolkit/ttmp/toolkit/src/index.js'`. The script is
  six directories below the root, not five.
- Under QuickJS it then failed with `TypeError: not a function` at `test(...)`. It imported `test` as a default; the
  shim, like the tests, uses `import { test } from 'node:test'`.

### What I learned
- Under QuickJS the checks cost less than under node (CSE 2.6 times against 3.4; dce 4.3 times against 7), but still
  enough to matter on the P4. QuickJS on the host runs these passes only 3 to 5 times slower than node.

### What was tricky to build
- **The order of the builder's layers.** A fragment's `jump(edge)` must hide the op `jump`, and no op may hide `at`,
  `id` or `loc`. Ops go on the lower layer, and only if `Builder.prototype` lacks the name. Fragments' methods go on the
  upper layer.

### What warrants a second pair of eyes
- **An object keeps the mode it was made in.** `tk`, `tk.std` and `tk.frag` are made when the toolkit loads, so only
  `TK_CHECKS` (environment or global) covers them; `tk.checks(true)` later does not.

### What should be done in the future
- N/A

### Code review instructions
- `toolkit/src/diag.js` (`checks`, `strict`), `toolkit/src/ir.js` (`opsProto`, `makeBuilder`, `guard`),
  `toolkit/src/pass.js` (`analysesFor`). Run `npm test`, and
  `QJS=... node ttmp/.../scripts/01-quickjs-check.mjs ttmp/.../scripts/02-checks-cost.bench.mjs`.

### Technical details
- N/A

## Step 7: Building into existing code, removing and placing blocks (for the gb-riscv32 port)

The gb-riscv32 port (its ticket GBRV-011) moved on to passes that rewrite control flow: fold, cfg, licm, splitbr, cases
and devirt. Those need four things the toolkit lacked:
- a builder positioned inside an existing function;
- a way to remove blocks;
- a way to put a new block at a chosen place;
- a `block.params` that does not scan the whole block.

The review subagent owned `irwb-143/toolkit` while PR #3 was open, so I made these on a separate branch,
`irwb-143/blocks`. After the user merged #2 and #3, I rebased it onto main (496f57d).

### Prompt Context
**User prompt (verbatim):** "then continue. Don't forget to keep a diary" (gb-riscv32 session; the port is GBRV-011);
then "merged compiler-workbench #2 and #3 btw"
**Assistant interpretation:** Keep porting; land the toolkit changes the port needs as a follow-up to the merged PR.
**Inferred user intent:** The toolkit grows with a real user, through reviewed PRs.
**Commit (code):** 48d05cf, d940e4b, 601ff5f (rebased from b712439, d194e5d, 404985b)

### What I did
- `fn.builder(at)`: a builder at the end of a block, or just before a value.
- `fn.removeBlocks(blocks)` and `block.remove()`. They refuse:
  - the entry;
  - a block that a block not being removed still branches to;
  - a value used outside the blocks removed.
- `block.params` and `block.phis` read the block's leading values only (`Block._leading(kind)`).
- `fn.addBlock(name, { before | after })`. A block put before the entry becomes the entry. `b.block(name, at)` passes
  the place on.
- Tests: `toolkit/test/blocks.test.mjs`.

### Why
- **The builder.** fold replaces a branch on a constant with a jump in the same block; promote and cases insert loads
  and copies at a block's top.
- **Removal.** cfg removes emptied blocks; every pass that removes unreachable code needs it.
- **Placement.** licm puts a loop's preheader before its header, which can be the entry; splitbr, devirt and inline
  put new blocks right after the one they split. The port must reproduce the book's block order exactly, because block
  order reaches the machine code through layout.
- **params.** It filtered every value of the block. That made fold 3.1 times the book's time; with `_leading` it is 1.5.

### What worked
- After the rebase onto 496f57d: `npm test`, `tests 25, pass 25, fail 0` in both modes. QuickJS: every file
  `failed 0`, `exit=0`.
- GBRV-011 uses all of this. Nine of the twelve passes ported so far match the book's on every run checked.

### What didn't work
- My first blocks test expected 12; the function returns 11 (`1 + 0 + 10`). The expectation was wrong, not the code.

### What I learned
- A pass that splits a block can append the moved values with `moveTo`. While the block has no terminator, `moveTo`
  appends, so moving the old terminator last makes it the new block's terminator. No "split block" primitive is
  needed.

### What was tricky to build
- **What `removeBlocks` refuses.** It checks the whole set at once, not block by block. Blocks that only branch among
  themselves, such as an unreachable loop, can then be removed together.

### What warrants a second pair of eyes
- **`_leading` assumes a block never mixes `arg` and `phi` values.** No IR here does.

### What should be done in the future
- N/A

### Code review instructions
- `toolkit/src/ir.js`:
  - `Fn.builder`, `Fn.removeBlocks`, `Fn.addBlock`;
  - `Block.remove`, `Block._leading`.
- `toolkit/test/blocks.test.mjs`. Run `npm test`.

### Technical details
- N/A

## Step 8: setAttr and orderBlocks (for the gb-riscv32 backend port)

The gb-riscv32 port (GBRV-011) reached its backend. Its machine IR keeps registers, branch targets and conditions as
attributes, because a virtual register there may be written more than once. The book's clean-ups change those in
place:
- thread retargets branches and inverts conditions;
- reuse renames registers;
- layout reorders the blocks.

The allocator's rewrite renames every operand. The toolkit had no checked way to change an attribute or reorder
blocks. It has both now, on branch `irwb-143/mir` (c50c9e9), not pushed yet.

### Prompt Context
**User prompt (verbatim):** (in the gb-riscv32 session) next phase "Port the backend too"
**Assistant interpretation:** Give the toolkit what a machine IR's passes need, without making them reach into
`v.attrs` or `fn.blocks` directly.
**Inferred user intent:** The backend runs on the toolkit, as the front half does.
**Commit (code):** c50c9e9 — "IRWB-143: value.setAttr(name, v) and fn.orderBlocks(blocks)"

### What I did
- `value.setAttr(name, v)`:
  - checks the name against the op's attrs, with a did-you-mean, and the value against the attr's type;
  - `undefined` removes an optional attribute;
  - records "attr NAME set" in the value's history and logs `set-attr`.
- `fn.orderBlocks(blocks)`: the same blocks, each once, the entry first, or a TkError; logs `order`.
- A test in `test/blocks.test.mjs`. `npm test`: 27 pass, 0 fail, in both modes. QuickJS: `passed 4, 13, 10`, 0 failed.

### Why
- The gb-riscv32 machine IR (hir/tk/mir.js there) has no SSA values for registers. A pass that changes an instruction
  changes its attributes, and the history should say which pass did it.

### What worked
- All four ported clean-ups and the allocator's rewrite (in gb-riscv32) decide exactly as the book's on 1,728 regions,
  using only these two additions.

### What didn't work
- My first test called `k.history.map(...)`; `history` is a method (`k.history()`).

### What I learned
- N/A

### What was tricky to build
- N/A

### What warrants a second pair of eyes
- `setAttr` does not revalidate anything beyond the one attribute (no op-level invariants exist to revalidate).

### What should be done in the future
- A PR for `irwb-143/mir` when the user asks.

### Code review instructions
- `toolkit/src/ir.js` (`setAttr`, `orderBlocks`), `toolkit/test/blocks.test.mjs` (last test).

### Technical details
- N/A

## Step 9: PR #6

The user agreed to a PR for Step 8's additions. `irwb-143/mir` is pushed and open as
https://github.com/wesen/2026-11-24--compiler-workbench/pull/6 against main.

### Evidence and commits
- **User prompt (verbatim):** "yes PR"
- Branch `irwb-143/mir`: c50c9e9 (`setAttr`, `orderBlocks`), 26ae565 (diary Step 8), and this entry.

### Noteworthy decisions or failures
- N/A

### Remaining requirements and next action
- The user reviews and merges PR #6. gb-riscv32 then syncs its vendored toolkit from main again.
