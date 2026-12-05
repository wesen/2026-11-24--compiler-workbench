---
Title: 'Diary: review fixes and README'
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
Summary: "A subagent's diary: the three Codex review comments on PR #3 (dce keeps an expression's root, the stale-analysis guard on extracted methods, adopt into a snapshot), a README for toolkit/, and a user guide under toolkit/docs/."
LastUpdated: 2026-12-04T22:20:02.447665864-05:00
WhatFor: "The record of the review fixes and the toolkit's README and guide, with the commands and their outputs."
WhenToUse: "When reviewing PR #3's last commits, or when changing dce, guard(), adopt(), the README or the guide."
---

# Diary: review fixes and README

A subagent's diary (the main agent's is `01-diary.md`). Steps are in chronological order.

## Step 1: The request, and where things stand

A subagent was launched to work on PR #3 (`irwb-143/toolkit` into `research/r5`) of the compiler workbench, in the
existing worktree `.claude/worktrees/irwb-143-toolkit`. It has three jobs: fix the three Codex review comments, each
with a regression test written first; replace `toolkit/README.md` with a real README; and (added by the coordinator
while this step was being written) write a user guide at `toolkit/docs/guide.md`. This step records the request, what
was read, and the baseline before any change.

### Prompt Context
**User prompt (verbatim):** "launch subagent to address code review comments https://github.com/wesen/2026-11-24--compiler-workbench/pull/3"
and "also make a proper README.md for toolkit/ (as part of #3)". Later, relayed by the coordinator: "and make a proper
doc / user guide in the toolkit dir, leveraging the design doc".

**Assistant interpretation:**
- The three review comments (on commit a4b663c, re-located in the current code at 8eefd0a): for each, a failing test,
  then a minimal fix, then the test passing, in both check modes and under QuickJS. Reply once per comment thread with
  the commit hash; do not resolve, merge or post anything else.
- A README for someone who has never seen the toolkit, whose code examples all run.
- A guide at `toolkit/docs/guide.md`, organised by task and concept, with runnable examples and a reference section
  derived from the source; committed separately.

**Inferred user intent:** Get PR #3 to a reviewable state: the bugs the review found fixed and guarded by tests, and
documentation a newcomer can start from.

**Commit (code):** N/A (no change yet)

### What I did
- Read every file under `toolkit/src/` and `toolkit/test/`, the design doc, and Step 6 of `01-diary.md` (checks are
  a mode). The workbench repo has no `AGENTS.md` or `CLAUDE.md`.
- Fetched the comments: `gh api repos/wesen/2026-11-24--compiler-workbench/pulls/3/comments`. Three, ids 4808520129
  (`toolkit/src/std/passes.js`, dce), 4808520133 (`toolkit/src/ir.js`, `guard()`), 4808520139 (`toolkit/src/ir.js`,
  `adopt()`).
- Re-located them in 8eefd0a: dce is `std/passes.js` lines 18-27; `guard()` is `ir.js` lines 1037-1047 (the bound
  method is line 1044); `Module.adopt` is `ir.js` lines 892-899.
- Baseline, from `toolkit/`: `npm test` exit 0, both runs `ℹ tests 20`, `ℹ pass 20`, `ℹ fail 0`.
- Baseline QuickJS, from the worktree root:
  `QJS_STACK=57344 QJS=/home/manuel/code/wesen/2026-12-04--gb-riscv32/.claude/worktrees/agent-a82d0f832c2bb2eb4/build/qjs/qjs-run node ttmp/2026/12/04/IRWB-143--*/scripts/01-quickjs-check.mjs`:
  exit 0; `passed 13, failed 0` (examples, off and on), `passed 7, failed 0` (more, off and on).
- Created this diary: `docmgr doc add --ticket IRWB-143 --doc-type log --title "Diary: review fixes and README"`.

### Why
- The comments were made 8 commits ago; the line numbers have moved, and the fixes must go into the current code.

### What worked
- The baseline is green in every mode.

### What didn't work
- A first `npm test 2>&1 | grep -E '^# (tests|pass|fail)'; echo "npm exit: ${PIPESTATUS[0]}"` printed nothing for
  either: node 24's default reporter prints `ℹ pass 20`, not TAP's `# pass 20`, and the shell is zsh, which has no
  `PIPESTATUS` (it is `pipestatus`). Re-ran with the output in a file and `$?` taken from `npm test` itself.

### What I learned
- `guard()` wraps a result only with checks on. With checks off, an analysis result is the raw object, so the
  stale-analysis bug (comment 2) exists only in the checks mode, and its test only makes sense there.

### What was tricky to build
- N/A

### What warrants a second pair of eyes
- N/A

### What should be done in the future
- N/A

### Code review instructions
- N/A (no change)

### Technical details
- The three comments, in short:
  1. dce run through `Value.apply` erases the expression root (it has no users), then its operands.
  2. `const { dominates } = f.get(tk.std.dominators)` returns a bound function that never checks freshness again.
  3. `tk.choose` on a snapshot reaches `target.adopt(best.m)`, which has no read-only check.

## Step 2: The three review fixes, each test first

Each comment got a regression test in `toolkit/test/more.test.mjs` (a new section, "fixes from the review of PR #3"),
run against the unchanged code to see it fail, then a small fix, then the full suite in both check modes and under
QuickJS. dce now treats an expression graph's root as live; an analysis result's methods check freshness when called,
not only when read; and a module refuses `adopt()` when it is a read-only snapshot, so `tk.choose` on a snapshot throws
the same error as any other mutation of it.

### Prompt Context
**User prompt (verbatim):** see Step 1.
**Assistant interpretation:** One failing test per comment, then the minimal fix, in the toolkit's style.
**Inferred user intent:** The three bugs fixed, and kept fixed by tests that run in both modes.
**Commit (code):** see the end of this step.

### What I did
- A scratch reproduction (`/tmp/claude-1000/s/143966256292/scratchpad/repro/bugs.mjs`, outside the repo), run with
  checks off and on. Before the fixes:
  - `1: add(const 1, const 2) erased: true values: []`, then `1: replace throws: %2 (add) was erased: it cannot be replaced`
  - checks on: `2: extracted after change: true` while `2: property throws: dominators of sum is from revision 8, and sum is now at revision 9: call sum.get(dominators) again`
  - `3: choose on snapshot did not throw; changed: false choices 1 log 1 fn module readOnly true` (dce and fold had
    nothing to do on `sum`, so the text stayed; the adoption itself happened)
- Three tests, added before any fix:
  - "dce keeps an expression graph's root": `tk.seq(tk.std.dce, tk.std.fold)` on `add(const 1, const 2)` gives
    `const 3`, not erased; a second dce removes the two operands fold left and keeps the root.
  - "an analysis method taken out of its result checks freshness when called": `const { dominates } =
    f.get(tk.std.dominators)`, then `f.addBlock('extra')`; with checks on, `dominates(…)` throws the stale message.
    Also an analysis whose result is itself a function (`fn => () => fn.size`), called after a `moveTo`. With checks
    off the test returns after the first assertion, as the existing check tests do.
  - "a snapshot cannot adopt": `snap.apply(tk.choose([licm, O1], m => m.size))` throws
    `snapshot r20 is read-only: .clone() gives an editable copy`; the snapshot's text, `choices` and `log` are
    unchanged, `mod.diff(snap)` still reads against it, and the editable module still adopts.
- Red, before the fixes (`TK_CHECKS=0|1 node --test test/more.test.mjs`): checks off `ℹ pass 8`, `ℹ fail 2` (dce:
  `actual: true, expected: false`; snapshot: `Missing expected exception.`); checks on `ℹ pass 7`, `ℹ fail 3` (the
  stale method too: `Missing expected exception.`).
- The fixes:
  - `toolkit/src/std/passes.js`, dce: `v !== fn.root` added to the condition. `fn.root` is null in a function of a
    module, so only expression graphs are affected.
  - `toolkit/src/ir.js`, `guard()`: a function member is returned as `(...a) => { check(); return Reflect.apply(v, t, a); }`
    instead of `v.bind(t)`, and the proxy has an `apply` trap, so a result that is itself a function checks when
    called.
  - `toolkit/src/ir.js`, `Module._writable()`: the read-only check, with the snapshot message, now in one place.
    `adopt()` and `remove()` call it; `Fn._writable()` delegates to it (`this.module?._writable()`).
- Formatted with the repo's Prettier (`../../../../node_modules/.bin/prettier --write …` from `toolkit/`; the binary
  is in the main checkout, four levels up). `prettier --check src test` on the untouched tree said
  `All matched files use Prettier code style!`.

### Why
- dce: `Value.apply` sets `fn.root` and returns it after the pass; a pass that erases it leaves the caller holding an
  erased value. The root is the expression's result, so it is live by definition.
- `guard()`: the bound function was made once, at the property read, and checked nothing after. Destructuring a
  result at the top of a pass is common, and that is exactly the case the guard exists for.
- `adopt()`: every other mutation reaches `Fn._writable()` or the check in `remove()`; `adopt` swaps the module's
  functions wholesale and had no check. Putting the check in `adopt` (not in `choose`) covers any caller.

### What worked
- Green, after the fixes: `npm test` exit 0, both runs `ℹ tests 23`, `ℹ pass 23`, `ℹ fail 0`.
- QuickJS (the command in Step 1): exit 0; `passed 13, failed 0` (examples, off and on), `passed 10, failed 0` (more,
  off and on). The Proxy `apply` trap works under QuickJS.
- The scratch reproduction after the fixes: `1: const 3 erased: false values: [ 'const 1', 'const 2', 'const 3' ]`,
  `1: replace ok`; checks on, `2: extracted throws: dominators of sum is from revision 8, …`;
  `3: throws: snapshot r21 is read-only: .clone() gives an editable copy`.

### What didn't work
- The second half of the stale-method test first expected `revision 22, … revision 23` (a guess). The run said
  `actual: TkError: size of sum is from revision 21, and sum is now at revision 22: call sum.get(size) again`; the
  literal now says 21 and 22. The fix itself was right on the first run.

### What I learned
- `snap.label` is `r` plus the module's revision when the snapshot was taken (20 for a module holding `sum`).
- An analysis name comes from `analysis.analysisName ?? analysis.name`: a plain function such as `tk.std.dominators`
  is named by its JavaScript name, a `tk.analysis` by its first argument.

### What was tricky to build
- Choosing an alternative set for the snapshot test that would visibly change the snapshot if adopted: `dce` and
  `fold` leave `sum` as it is, so the first reproduction showed no text change. `licm` moves `const 1` into the entry
  block, and with a tie on `m.size` the first alternative (licm) wins.

### What warrants a second pair of eyes
- **Only the result's own members are guarded.** A nested object taken out of a result (`const { idom } =
  f.get(tk.std.dominators)`, a Map) is not wrapped and keeps answering after a change. Wrapping nested values deeply
  would cost more and change identities (`idom` would no longer be the Map); I left it, as the review asked only for
  callable members.
- **dce on an expression graph erases every unused pure value of the builder's graph, not only those below the
  root.** A builder's values share one graph; two expressions built with one builder are two roots, and applying dce
  to one erases the other. This was so before; the fix only keeps the root that `apply` was called on.
- **`phi.incoming(block, value)` (tk.frag.ssa) does not call `_writable()`**, so it can change a snapshot. Not part of
  the review; not changed.

### What should be done in the future
- Decide whether `incoming` should check `_writable()` like the other mutations (one line in `src/frag.js`).

### Code review instructions
- `toolkit/src/std/passes.js` (dce's condition), `toolkit/src/ir.js` (`guard`, `Module._writable`, `remove`, `adopt`,
  `Fn._writable`), `toolkit/test/more.test.mjs` (the section "fixes from the review of PR #3").
- From `toolkit/`: `npm test`. From the worktree root: the QuickJS command in Step 1.
- To see each test fail: `git checkout 8eefd0a -- toolkit/src`, run `TK_CHECKS=1 node --test test/more.test.mjs`
  from `toolkit/`, then `git checkout HEAD -- toolkit/src`.

### Technical details
- The stale message has the form `<analysis> of <fn> is from revision <at>, and <fn> is now at revision <now>: call
  <fn>.get(<analysis>) again`; for `on: 'cfg'` analyses the numbers are `cfgRevision`s.
