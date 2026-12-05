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
RelatedFiles:
    - Path: repo://toolkit/README.md
      Note: the README for a newcomer (Step 4)
    - Path: repo://toolkit/docs/guide.md
      Note: the user guide (Step 5)
    - Path: repo://toolkit/src/ir.js
      Note: guard() checks freshness when a method is called; Module._writable() and adopt() (review comments 2 and 3)
    - Path: repo://toolkit/src/std/passes.js
      Note: dce treats an expression graph's root as live (review comment 1)
    - Path: repo://toolkit/test/more.test.mjs
      Note: the regression tests for the three review comments
ExternalSources: []
Summary: 'A subagent''s diary: the three Codex review comments on PR #3 (dce keeps an expression''s root, the stale-analysis guard on extracted methods, adopt into a snapshot), a README for toolkit/, and a user guide under toolkit/docs/.'
LastUpdated: 2026-12-04T22:20:02.447665864-05:00
WhatFor: The record of the review fixes and the toolkit's README and guide, with the commands and their outputs.
WhenToUse: 'When reviewing PR #3''s last commits, or when changing dce, guard(), adopt(), the README or the guide.'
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

## Step 3: Commit, push, and the replies on GitHub

The fixes and Steps 1-2 of this diary were committed as bd668be and pushed to `origin irwb-143/toolkit`. One reply
went to each review thread, naming the change, the commit and the regression test. No thread was resolved.

### Evidence and commits
- bd668be — "IRWB-143: review fixes: dce keeps an expression's root; analysis methods check freshness when called;
  snapshots refuse adopt". `git status -sb` after the push: `## irwb-143/toolkit...origin/irwb-143/toolkit`.
- Replies (`gh api -X POST repos/wesen/2026-11-24--compiler-workbench/pulls/3/comments/<id>/replies -f body=…`):
  - dce: https://github.com/wesen/2026-11-24--compiler-workbench/pull/3#discussion_r4808759257
  - guard: https://github.com/wesen/2026-11-24--compiler-workbench/pull/3#discussion_r4808759345
  - adopt: https://github.com/wesen/2026-11-24--compiler-workbench/pull/3#discussion_r4808759452

### Noteworthy decisions or failures
- None.

### Remaining requirements and next action
- The README (`toolkit/README.md`), then the guide (`toolkit/docs/guide.md`), each with every example run by a scratch
  script outside the repo, each in its own commit.

## Step 4: A README for someone who has never seen the toolkit

`toolkit/README.md` was a short file table and test notes. It is now a README in eight parts: what the toolkit is (one
paragraph), a quick start (an IR, a function built with the builder, rules, a pipeline, running, printing, a trace),
the concepts with one runnable example each, an API overview table, the source layout, testing (node in both check
modes, QuickJS), status, and a pointer to the design doc. Every code example was run by a scratch script that pulls
the examples out of the Markdown, so the outputs shown are the ones the code prints today.

### Prompt Context
**User prompt (verbatim):** see Step 1 ("also make a proper README.md for toolkit/ (as part of #3)").
**Assistant interpretation:** A README with a quick start, the core concepts, an API table, the layout, testing and
status, whose every example runs against the current code in both check modes.
**Inferred user intent:** A newcomer can start from `toolkit/README.md` without reading the design doc first.
**Commit (code):** see the end of this step.

### What I did
- Wrote a checker, `/tmp/claude-1000/s/143966256292/scratchpad/readme/extract.mjs` (scratch, outside the repo):
  - each `## ` section's ```js blocks run in order as one module (with `SETUP_SECTIONS="Quick start"`, the quick
    start's code is prepended to later sections, so the concepts can continue from it without markers in the
    Markdown);
  - a ```text block must equal the stdout of the js block before it;
  - a one-line statement commented `// TypeError: msg` or `// TkError: msg` must throw exactly that;
  - any other commented one-line expression is printed as `CLAIM <line>: <value>    // <comment>`, which I compared
    by eye.
- Wrote the README, then ran
  `TK_CHECKS=0|1 SETUP_SECTIONS="Quick start" node extract.mjs <toolkit>/README.md <toolkit>/src`.
- Kept the Markdown hand-formatted: the repo's Prettier covers `src/**/*.ts` only (`package.json` scripts), and
  `prettier --check` already warns on `README.md`, the design doc and the old toolkit README. Running it would turn
  the chained rule definitions into one call per line.

### Why
- Checking the Markdown itself (not a copy of the examples) is the only way to know the README and the code agree.

### What worked
- Second run, both modes: `ok   text block at line 47`, `206`, `238`, `303`, `376`; the four error claims
  `OK    180: TkError: cannot erase %3 (add): 1 use remains (ret in entry): replaceWith(…) first`,
  `OK    235: TkError: snapshot r47 is read-only: .clone() gives an editable copy`,
  `OK    451: TypeError: checked has no op 'ad': did you mean 'add'? (ops: const, add)`,
  `OK    452: TypeError: checked value %0 (const) has no 'vlaue': did you mean 'value'?`; then
  `all blocks ran; every text block matches`, exit 0. The 22 value claims are identical with checks off and on, and
  each equals its comment.
- `npm test`: exit 0, `ℹ tests 23`, `ℹ pass 23`, `ℹ fail 0` in both runs. QuickJS: exit 0, `passed 13, failed 0`
  twice and `passed 10, failed 0` twice.

### What didn't work
- The first run of the checker: `4 problem(s)`, exit 1. All were my predictions, not the code:
  - the diff also listed `twice  3 -> 2 values` / `dce: erase 1` (the `const 2` that `double` left unused), which the
    README now shows and explains;
  - `k` folds to `%8 = const 20`, not `%7`;
  - the lowered `slli` is `%2` at asm line 3 (`asm       3  slli %2, %x, 3`), not `%6` at line 4, and the trace's
    columns are wider;
  - `BAD   235: got TkError: snapshot r47 is read-only: …` (I had guessed r37).
- Two claims were also off: the edges example's branch prints `'br %5, body(), exit(%2)'` (not `%6`), and the
  live-in set came out in insertion order, `["%5","%n","%1","%s","%i"]`; the README now sorts it, as the design doc
  does.

### What I learned
- Each function numbers its own values, so a trace across IRs shows different ids for one entity; names carry over.
  The README says so next to the trace.
- The liveness transfer in the design doc's example treats phi inputs as uses in the phi's block; the README says so,
  since it explains why `%1` is live in the loop body.

### What was tricky to build
- Making the concept examples one continuous program that a reader can follow in order, while keeping each short:
  the quick start's `Mini` has `ssa` and `lt` so that `sum`, `licm`, liveness and the lowering can follow without a
  second IR.

### What warrants a second pair of eyes
- The QuickJS command in the README names the development machine's runner path, as the request gave it; the text
  says what the runner is and where it comes from, for anyone else.
- `Status` says only what the request allowed about gb-riscv32, plus one sentence on what is not built (from the
  design doc's section 6).

### What should be done in the future
- The README links to the guide once the guide exists (Step 5).

### Code review instructions
- Read `toolkit/README.md` top to bottom; run its examples with the checker above, or paste the quick start into a
  file in `toolkit/` and run it with node.

### Technical details
- The checker instruments a line `expr; // comment` as `__claim(() => (expr), comment, line)` (stderr), and
  `expr; // TkError: msg` as `__throws(…)`; lines starting with `const`, `let`, `for`, `if`, `}` and the like are left
  alone.

## Step 5: A user guide, `toolkit/docs/guide.md`

The coordinator added a third job while Step 1 was being written: a full manual in `toolkit/docs/`, built from the
design doc but organised for someone using the toolkit rather than deciding its design. The guide has 17 sections:
setting up and the running example, then one section per task (IRs and ops; fragments, including `tk.frag.edges`;
building functions; values and the mutations, including `replaceUses`, `eraseAll` and `setEdge`; passes; rewrite
rules; combinators; analyses and the revision cache; lowering to a machine IR; the standard library; modules,
snapshots, diffs and side tables; provenance and traces; the stage graph; the checks mode; QuickJS), and a reference
of every public function and option, written from `src/index.js` and the classes. Every example was run from the
Markdown, in both check modes. The README now links to the guide, and the design doc's references list it; the design
doc is otherwise unchanged.

### Prompt Context
**User prompt (verbatim):** "and make a proper doc / user guide in the toolkit dir, leveraging the design doc"
(relayed by the coordinator, with: put it at `toolkit/docs/guide.md`, the README stays the entry point, organise by
task and concept with runnable examples, then a reference derived from the source, commit separately).
**Assistant interpretation:** One file, a manual by task with runnable examples reused from the design doc where they
fit, and a complete reference.
**Inferred user intent:** A document someone can learn and look things up in, which stays true to the code.
**Commit (code):** see the end of this step.

### What I did
- Extended the scratch checker (`/tmp/claude-1000/s/143966256292/scratchpad/readme/extract.mjs`):
  - a ```js block whose first line is `// used in the rest of this guide` is prepended to every later section, so a
    definition is given once, where it is explained (`Mini` and `sum`, `H` and `hsum`, `licm`, the peephole rules,
    `RV` and `select`, `O2` and the frontend), and each section still runs as its own program;
  - `FILL=1` writes the actual output into ```text blocks that do not match. I wrote the listings as `TODO`, filled
    them from the run, and reviewed each filled listing against the design doc and the tests.
- Probed before writing (`probe.mjs`, scratch): explicit ids do not move the id counter (`%10 = const 5` then
  `%0 = add %7, %10`, `nextId 1`); `dce` applied to one expression erases another unused expression of the same
  builder (`q erased after dce on p: true`); the default block names (`b1`, `start'`).
- Wrote the guide, then corrected it against the source on a second reading (see "What didn't work").
- Linked the guide from `toolkit/README.md` ("Further reading") and from the design doc's section 8.
- Related the files changed in this diary's steps to it with `docmgr doc relate`.

### Why
- The design doc is a proposal and a record of decisions; a user needs the same facts by task, the edge cases (ids,
  shared expression graphs, dead cycles), and a place to look up a signature.

### What worked
- Final run, both modes (`TK_CHECKS=0|1 node extract.mjs <toolkit>/docs/guide.md <toolkit>/src`): exit 0,
  `all blocks ran; every text block matches`; 20 text blocks match, 33 error claims exact, 104 value claims
  identical in both modes and each equal to its comment.
- The README, re-checked after its link was added: exit 0 in both modes, `all blocks ran; every text block matches`.
- `npm test`: exit 0, `ℹ tests 23`, `ℹ pass 23`, `ℹ fail 0` in both runs. QuickJS: exit 0, `passed 13, failed 0`
  twice and `passed 10, failed 0` twice. `docmgr doctor --ticket IRWB-143`: `✅ All checks passed`.

### What didn't work
- First run: section 2 died with
  `TypeError: op input: attr 'name' would hide the value member 'name'`. My `input` op had an attribute `name`. Renamed
  it `key`, and the guide now says which attribute names are refused, and why.
- `BAD   182: got TypeError: const has no attr 'val' (attrs: value)`: no "did you mean" for `val`, because a word of
  three letters gets a suggestion only within one edit. The example now misspells `vlaue`.
- `BAD   783: got TkError: snapshot r21 is read-only: …` (I had written r23).
- A line in section 11 threw `TkError: %0 (num) belongs to another builder`, because I had built its argument with a
  second builder by mistake; removed.
- Section 15 failed with `SyntaxError: Unexpected token 'else'`: the checker wrapped the `else` branch of a one-line
  `if … else` with a trailing comment. Rewrote the example to compute the expected message per mode and print `true`.
- On rereading the prose against the source, seven statements were imprecise and were corrected:
  - `.rules()` replaces a body instead of refusing a second one; only `.each`, `.run` and `.module` throw;
  - `phi.incoming` does not refuse a snapshot, so "every mutation refuses a snapshot" was false; the guide says so;
  - a `follows: 'replace'` entry is copied to the replacement unless it has its own;
  - in a lowering, every value a case builds records the origin, but only the returned value takes the name;
  - `b.before(v)` overrides where phis and block parameters go;
  - terminators define no result unless `result` says so;
  - attribute names may not shadow value members.

### What I learned
- `a in Value.prototype || RESERVED.has(a)` refuses attribute names such as `name`, `loc`, `params` and every value
  method; a real IR with a `name` attribute would have to call it something else.
- `b.id(n)` leaves `f.nextId` alone, so mixing explicit and automatic ids can produce two values with one id.

### What was tricky to build
- Keeping each section runnable on its own while not repeating definitions. The marker comment does double duty: it
  tells a reader the definition is reused, and it tells the checker to prepend it.

### What warrants a second pair of eyes
- The reference section (17) was written from the source by reading, not generated; it was checked by rereading, and
  its examples run, but a table row without an example could still be wrong.
- The guide documents two behaviours that may be worth changing rather than documenting: `phi.incoming` on a snapshot,
  and explicit ids not moving `nextId`.

### What should be done in the future
- Decide whether `phi.incoming` should check `_writable()` and whether `b.id(n)` should move `nextId` past `n`; update
  section 4, section 5 and the reference if so.
- The checker could live in the ticket's `scripts/` so the docs can be re-checked after API changes; it is scratch for
  now, as the request asked.

### Code review instructions
- Read `toolkit/docs/guide.md`; spot-check section 17 against `toolkit/src/index.js` and the classes in
  `toolkit/src/ir.js`, `rules.js`, `pass.js`, `lower.js`, `stages.js`, `data.js`, `std/*.js`.
- To run every example: the checker above, with `TK_CHECKS=0` and `1`.

### Technical details
- Sections run as separate node processes; the marked definitions run first in each. Error claims compare
  `err.name` and `err.message` exactly.

## Step 6: The guide moves to its own branch and PR

PR #3 was merged into main (merge commit 496f57d) with the review fixes and the README, through 894f431, while the
guide was being finished. The coordinator asked for the guide on a new branch from `origin/main`, `irwb-143/guide`,
with its own PR against main, and for no more pushes to `irwb-143/toolkit`. The guide commit had already been pushed
to `irwb-143/toolkit` as 49473cc, after the merge and before the message was read; that branch was left as it is.

### Evidence and commits
- `git fetch`; `git diff --stat 894f431 origin/main -- toolkit ttmp/…/IRWB-143--…` printed nothing (main has no
  other change there); `git switch -c irwb-143/guide origin/main`; `git cherry-pick 49473cc` applied cleanly as
  a579c4e (`4 files changed, 1790 insertions(+), 6 deletions(-)`).
- On the branch: `npm test` exit 0, `ℹ tests 23`, `ℹ pass 23`, `ℹ fail 0` in both runs; QuickJS exit 0,
  `passed 13, failed 0` twice and `passed 10, failed 0` twice; the checker on the guide and on the README, with
  `TK_CHECKS=0` and `1`: exit 0, `all blocks ran; every text block matches`.

### Noteworthy decisions or failures
- 49473cc stays on `irwb-143/toolkit` (already merged; a force-push to remove it would be another push to that
  branch). It is the same change as a579c4e.

### Remaining requirements and next action
- Push `irwb-143/guide`, open the PR "IRWB-143: toolkit user guide" against main, report back.
