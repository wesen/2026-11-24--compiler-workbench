# Review 7B: `choose` and `bind` on the chain, X against Y

**Recommendation: merge Y, and port six named parts of X into it** (section 5).

Y keeps two framework properties that X gives up, and the two clients depend on both:

1. The winner's checked records are transferred, not re-run. In X, re-running the winner to publish it fails as a fault when the winner contains a sampled `choose`. It also commits the losing alternatives' held records.
2. A fused chain still publishes once.

X is simpler and makes several better choices on the edges: pending, the fused prefix, names, an exact margin and the incumbent's name. Those choices are small and can be ported. Y's publication and replay machinery is the hard part, and it cannot be ported into X without rewriting X's runner.

Everything below was run on 2026-12-01 against each worktree's `dist/`, built with `npm run build`:

- X: `review-7b-x` at f215a59.
- Y: `review-7b-y` at d3fd994.
- Today's code: tag `r7w2-base`, built in `base-build/` from `git archive` (removed after the run).

Probe and test outputs are the `*.out.txt` files in this directory.

## 1. Decisive evidence

| # | Probe (`02-probes.mjs` unless named) | X | Y |
|---|---|---|---|
| D1 | `nested`: a winning alternative contains a sampled `choose` whose cost is `fresh: true`, run with an `IRStore` | **throws** `[badResult] choose outer: alternative inner gave another outcome when run again to publish it` (both modes) | accepted, `inner=e2`, one session |
| D2 | `fusedAtomicity`: `seq(P, choose([a, c]), REJ)` in fused mode with a store | status `rejected`, but revisions `["x","p","c+p"]` and head `c+p`: **the refused chain left the prefix and the winner published**. Without a `choose`, fused publishes nothing (`["x"]`) | `rejected`, revisions `["x"]`, head `x` |
| D3 | `heldRecords`: two alternatives whose obligation holds a record | `["check a","commit a","check c","commit c"]` (no store). With a store: `…,"check c","commit c"`. **The loser's record is committed, and the winner is checked twice** | `["check a","check c","rollback a","rollback a","commit c"]` |
| D4 | `L8` (fresh cost): recompute every recorded comparison from the record alone | look 2 is `NOT reproducible from the record` | all three reproduced, from `earlierLooks` |
| D5 | `pendingInelIncumbent`: `seq(P, choose([inel, a, c]), Q)` under `pending` (the real run chooses `c`) | `undecided`, continues with `a`, reason `pending` | **`ineligible`** (`[illegal] Pass p.inel: not here`). Only the incumbent is prepared |
| D6 | `L7`, fused refused prefix `seq(REJ, choose([a, c], sampled))` | `rejected`, **0 samples**, no record | `rejected` after **10 samples**, with a choice record on the refused chain |

- D1–D4 are defects of X's core design: re-running the winner, and publishing at a `choose` in fused mode. They matter to 7T:
  - the guide's final stage is `choose(final, [stage W's result, stage S's result])`;
  - `fresh: true` is how a caller asks for new evidence;
  - the guide's acceptance asks for a choice that is reproducible from its record.
- D5–D6 are Y's two real behavioural defects. Both are local to `runChoice` and the fused loop, and both are ported from X below.

## 2. Tests: own and cross-run

**Own tests:**

- X: `node --test tests/framework/c7-choose.test.mjs` passes 15/15.
- Y: the same command passes 20/20.

**Cross-run.** `05-adapt-cross-tests.mjs` rewrites each file's imports to the other worktree's `dist/` and makes only these adaptations, which it prints:

- the premise string: X writes `cost model <id>@<v>`, Y writes `cost <id>@<v>`;
- the error text: the sync refusal and `step()`'s message;
- `decided`: Y adds a `params` fingerprint, so it is compared on `by` and `value` only;
- `decide`'s shape: X's generator `decide(cost, candidates, options)` and Y's one-look `decide(cost, observations)` plus `rank`.

| Run | Result | Output |
|---|---|---|
| X's tests on Y, first copy before any adaptation (all names) | 5/15 | `03-x-tests-on-y.raw.txt` |
| X's tests on Y, adapted | 9/15 | `03-x-tests-on-y.out.txt` |
| Y's tests on X, adapted | 8/20 | `04-y-tests-on-x.out.txt` |
| both again with the open-choice assertions neutralized (`08-neutralize-choices.mjs`) | 12/15 and 12/20 | `*-neutral.out.txt` |

**X's tests that fail on Y:**

| X test | On Y | Kind |
|---|---|---|
| L3 | Y records a self-comparison (`fails`) for `[a, a]`; X skips copies of the incumbent | open choice. Y follows the guide's L3 wording. Both satisfy L3, and both choose `c` for `[a, a, c]` (probe `L3`) |
| L7 (tail) | Y measures before the fused prefix is discharged (`Error: observed`) | **Y defect D6** |
| refusals | `record.incumbent` is `inel` on Y and `a` on X; Y has no `refused` field | open choice, though Y's name misleads (Y5) |
| pending | Y returns `ineligible` | **Y defect D5** |
| drivers (tail) | Y accepts duplicate names | input outside the spec, but see Y4 |
| store | Y fused publishes once, so the intermediate winner revision is not in the store | open choice. Y is the one that keeps fused semantics (D2) |

**Y's tests that fail on X:**

| Y test | On X | Kind |
|---|---|---|
| L1, pending | X's standalone `choose` of one step returns `all('chain', step)` as outcome evidence; the step alone returns the step's evidence (`09-unchanged-winner.*`) | X minor (X9): X ≡ `seq(a)`, not `a` |
| L3 | as above | open choice |
| L6 | the test passes `{ margin: 100 }` on an exact cost and relies on Y ignoring it | **Y defect** (Y3); X is right |
| L7 | stepwise: X publishes the winner's intermediate step (`intermediate`), as a written `seq` would. Fused: X publishes per segment | stepwise is an open choice; fused is X defect D2 |
| refusals | refusing evidence: Y gives the obligation's own check, X gives the step outcome that contains it. Y also records the attempted relation of refused alternatives | both meet point 1 |
| runSync sampled | `driveSync(runSteps(sampled choose))` samples synchronously on X | X minor (X8) |
| speculation commits | `committed 2` (the loser) and `checked 1` twice | **X defect D3** |
| chosen sequence keeps spanning | `outcome.obligations` lacks `span` | **X defect** (X7) |
| ABA during costing | no `Stale edit` | X re-reads the head at re-run time. This is linearizable ("as if the other writer went first"); not a defect (also `07-cross-lineage.*`) |
| fresh replacement | no `earlierLooks` | **X defect D4** |
| cross-lineage | X publishes the alternative's `1` on the input lineage in stepwise mode (as written) and lets a concurrent destination write be followed by the winner | open choice, same as ABA |

## 3. Probes of what the specification fixes

| Probe | X | Y |
|---|---|---|
| L1, refused single alternative (ineligible, rejected, undecided, `seq(P, rejected)`), both modes | status, error, `refused`, obligations and certificate (without `choices`) equal. Outcome evidence differs for a single step (`chain` wrapper) | everything equal, including the outcome evidence |
| L3 `[a,a]` (sampled) | `a`, 5 samples, no comparison | `a`, 5 samples, one `fails` |
| L3 `[a,a,c]`, `[a,c,a]` | `c`, 10 samples, `holds` | same |
| point 1: refusing evidence | every refusal carries evidence (outcome evidence with the failing part), `refusal` and `refused` | every refusal carries evidence (the failing obligation's own check) and `refusal`; no `refused` phase |
| point 2: certificate relation | the winner's (`within` when `within` wins, `exact` when `exact` wins); each relation recorded for alternatives with a result | same; also records the attempted relation of refused alternatives |
| point 3: exact under `runSync` | runs, 2 cost calls | runs, 2 cost calls |
| point 3: sampled under `runSync` | refused before any alternative | refused before any alternative |
| point 3: sampled under `driveSync(runSteps(…))` | **samples synchronously** | refused |
| point 4: `bind` report | `{by, value}` | `{by, params: fingerprint, value}`, as guide 6.6 |
| point 4: decider calls, `bind` in the winning alternative, with a store | **2** (re-run) | 1 |
| point 5: `step()` relation | refuses `bag`, `{}` and `null` (as `transformation()` does), and also the strings `'exact'` and `'tolerance'` (`transformation()` accepts those) | identical |
| fused vs stepwise with a store: `seq(P, choose([a, b, seq(Q, C)]), Z)` | stepwise `x,p,p+q,c+p+q,c+p+q+z` (4 publishes, = written). Fused `x,p,c+p+q,c+p+q+z` (**3 publishes**; written fused: 1) | stepwise `x,p,c+p+q,c+p+q+z` (3: the alternative publishes as one unit). Fused `x,c+p+q+z` (**1 publish**, = written) |
| `pending` with an ineligible incumbent | continues with `a` (D5) | `ineligible` (D5) |
| sync pending run of a term with a sampled `choose` (a `cudaSource`-like printer) | **throws** (sampled refused under `runSync`), 0 samples | **throws**, 0 samples |
| L8 replay from a store | 0 new samples, same record (both modes) | same |
| L8 replay from the record alone | 3/3 comparisons reproduced; fresh cost 2/3 (D4) | 3/3; fresh cost 3/3 |
| `choose` nested in an alternative, exact, with a store | correct winner; **6** cost calls (re-run) | correct winner; 4 cost calls |
| `choose` nested, sampled `fresh`, with a store | **fault** (D1) | accepted |
| certificate with no `choose` (`06-no-choose-certificates.mjs`) | 91 cases identical to `r7w2-base`: step, seq, `within`, attempt, refusals, spanning; plain, store, pending, origin and async; both modes; `composeCertificate` | 91/91 identical |
| spanning check inside the winning alternative | evidence keeps `span`; **`outcome.obligations` drops it** | both keep it |
| explicit margin 0.5 on an exact cost, prices 100 vs 80 | keeps `a` (`fails`, margin 0.5) | **chooses `c`, records margin 0** |
| duplicate names `[a: A, a: C]` | refused at construction | **runs; record says `chosen: a`, the result is C's** |
| L7, stepwise ≡ fused (exact and sampled) | same revision, record and certificate | same |
| Proposer recorded | `p.prop@2` | `p.prop@2` |

## 4. Defects

Each defect has a reproduction: `node 02-probes.mjs <worktree>` unless another script is named.

### X

| ID | Defect | Reproduction |
|---|---|---|
| X1 | **Fused atomicity broken.** A `choose` publishes the discharged prefix in fused mode, and the winner is re-run with the store. A later refusal leaves both published (D2), and a fused chain publishes once per segment (3 instead of 1). The guide's 6.2 says the prefix keeps its deferred discharge; X documented the deviation. | `fusedAtomicity`, `publish` |
| X2 | **Publishing by re-running the winner is unsound for nondeterministic producers.** A nested `fresh` sampled `choose` makes the re-run choose differently, and the run faults (D1). Any decider, proposer or cost inside the winner runs twice (decider 2 calls, exact cost 6 vs 4). | `nested`, `point4` |
| X3 | **Losers' held records are committed.** The nested runs have no store, so `phase.publish()` and `lastPrepared.publish(held)` commit them, and the winner's records are checked and committed twice with a store. "`choose` publishes exactly one alternative" fails for held records. No domain obligation holds a manager record today (IRWB-113 step 7), so the current client impact is nil. | `heldRecords`; Y's test "speculation commits only winning contract records" |
| X4 | **A record from a fresh cost cannot be replayed.** Only the last look's observations are recorded. | `L8` (fresh); Y's test "replay retains earlier evidence inputs" |
| X5 | **The record omits the decision options.** Margin, alpha and looks are missing, so a replay with non-default options needs them from outside the record. | read `ChoiceRecord` in X's `chain.ts` |
| X6 | **A winner's nested `spanning` obligations are missing from `outcome.obligations`.** The certificate evidence keeps them. | `spanningInAlternative` |
| X7 | **A public generator can sample synchronously.** `driveSync(runSteps(...))` with a sampled cost samples synchronously; only `runSync` sets the flag. | `point3` |
| X8 | **A standalone `choose` of a single step is `seq(step)`, not the step.** The outcome evidence is wrapped in `all('chain')`, and an `unchanged` winner gives `holds/proved` instead of `holds/declared`. This is cosmetic, and the same as base `seq(step)`. | `09-unchanged-winner.mjs` |
| X9 | **A design-note claim does not hold.** The note says the guide's challenger rule "fails on `[a, a, c]`". It does not: with strict less-than, a copy is the challenger only when no faster alternative exists. Y, using the guide's rule, chooses `c`. Harmless. | `L3` |

### Y

| ID | Defect | Reproduction |
|---|---|---|
| Y1 | **Pending with a refused incumbent refuses.** Only the incumbent is prepared, so a pending run refuses where the real run accepts (D5). A printer of an autotuned term would fail where the measured run succeeds. | `pendingInelIncumbent` |
| Y2 | **Fused mode measures before the prefix is discharged.** A refused prefix is found only after every alternative was measured, and the rejected chain carries a choice record (D6). On the GPU that is minutes of timing on an input the chain then refuses. | `L7` `fusedRefusedPrefix`; X's L7 |
| Y3 | **An explicit `margin` on an exact cost is silently ignored**, and the record says margin 0. Y's own L6 test relies on this. | `exactMargin` |
| Y4 | **Duplicate names are accepted, and the record is then ambiguous**: `chosen: a` names C's artifact. | `names` |
| Y5 | **`ChoiceRecord.incumbent` names the first proposed alternative even when it was refused** (`inel`), while the comparisons are against the first accepted one (`a`). | `point1` |
| Y6 | **`bind(decider, t, options: StepOptions)` accepts `params`**, which the decider's value silently replaces. | read `bind` in Y's `chain.ts` |
| Y7 | **A losing branch's held record is rolled back twice**: by `Branch.rollback` and by `phase.close`. `discardEvidence` makes the second call cheap, but an external `Held` sees two calls. | `heldRecords` |
| Y8 | **`chain.ts` grows to 944 lines.** `Branch`, `publishChoice`, `heads`, `crossedInto`, `directChoice` and the deferred `selected` closures are dense, and the design note is 33 lines. It is correct in every probe here, but it is the part a later reader will find hardest. This is a size and readability note, not a behaviour defect. | — |

### Both

- **A sampled `choose` is refused under `runSync` even under `pending`, where nothing is measured** (probe `syncPendingSampled`). The brief's point 3 says this literally, but a synchronous printer of a term with a sampled `choose` (`cudaSource` is `applyTransformationSync` with `pending`) cannot run it. X's report §8 flags this; Y's test asserts the refusal. **This is for the coordinator to decide.** Exempting `ctx.pending` from the check is a one-line change in either lane.
- Neither lane exports `choose`, `bind` or the record types from the public barrel. Both say the brief told them to leave the barrel to 7T and Q-F. X exports `decide` from `strategy/index.ts`; Y exports nothing from `choose.ts`.

## 5. What to port from X into Y

| # | What | From (X) | Into (Y) | Test to bring |
|---|---|---|---|---|
| 1 | Discharge the deferred fused prefix when a `choose` is reached, and stop on a refusal before any alternative runs. **Keep the records held and do not publish**: drop X's `lastPrepared.publish(held)` and new `Publication` at the `choose`, so Y's single fused publication stays. | `chain.ts`: `discharge()` and its call in the `term.kind === 'choose'` branch of `runChain` | `chain.ts` `runChain`, before `runChoice` when `fused`. The prefix items in `deferred` are checked; `held` keeps their records as today | X's L7 tail (a refused prefix: 0 samples, no record) plus an assertion that the store is unchanged |
| 2 | Pending: run every alternative (prepare only), record each status, and continue from the first alternative with a result. Treat the choice as owed if `ctx.pending` is set or any alternative is owed. | `chain.ts` `runChoose`: `usable`, `owed`, the `pending` branch | `runChoice`: remove the `break` under `ctx.pending`; `index` becomes the first alternative with a result | X's "pending" test (`[inel, a, c]` → `a`, both modes) |
| 3 | Distinct, nonempty names, checked at construction and on a proposer's output. | `chain.ts` `namesOf` and its uses in `choose` and `runChoose` | `choose()` and `runChoice` | X's "drivers" tail |
| 4 | Honour an explicit `margin` on an exact cost (default 0), and record it. | `choose.ts` `decide`, the exact branch (`options.margin ?? 0`) | `choose.ts` `decide`: pass `margin` to `compareExact` | probe `exactMargin`; change Y's L6 to margin 0 |
| 5 | `ChoiceRecord.incumbent` = the first accepted alternative (the comparison baseline), or the first alternative when none is accepted. Keep `refused` (phase and id) on each refused entry. | `runChoose`'s record: `incumbent`, `refused` | `runChoice`'s record | X's "refusals" test, the three orders |
| 6 | `bind` options without `params`; export `decide` and `rank` from `strategy/index.ts`, for 7T's replay. | `bind` signature; `strategy/index.ts` export line | `bind`; `strategy/index.ts` | — |

**Keep from Y, and do not take X's version:**

- publication by held-record transfer (`Branch`, `publish`, `publishAccepted`) instead of re-running the winner;
- one fused publication;
- `earlierLooks` and the recorded `options`;
- `decided.params`;
- nested spanning obligations carried into `outcome.obligations`;
- the `wait` that stops a synchronous `runSteps` driver before sampling;
- a standalone `choose` returning the winner's own outcome.

**Also port X's tests into Y's file:**

- L5 with both cost kinds;
- L7 with records equal as JSON for a sampled cost;
- the certificate test with an input-dependent `Proposer`;
- `bind` inside an alternative;
- the store test's head and loser assertions.

All of them pass on Y today (`03-x-tests-on-y-neutral.out.txt`).

## 6. Open choices compared

| Choice | X | Y | Right one | Matters to |
|---|---|---|---|---|
| Publication of the winner | re-run with the store | transfer held records | **Y**: re-running repeats untrusted producers (D1, D3) | 7T (nested and fresh choices, GPU checks run twice); Q-F (decider and proposer called twice with a store) |
| Fused mode at a `choose` | discharge and publish the prefix (new segment) | defer everything; one publication | **Y's publication with X's discharge** (port 1) | 7T: GPU time on a refused prefix; atomic publication for both |
| Stepwise publication of a multi-step winner | every step, as written | the winner's result only | open. X's is closer to "as if written"; nothing depends on it | the workbench history |
| Pending | every alternative prepared; first with a result | incumbent only | **X** (port 2) | printers (7T) |
| Incumbent named in the record | first accepted | first proposed | **X** (port 5) | readers of the record (both) |
| Copy of the incumbent (sampled) | skipped, no comparison | compared, `fails` | either. Y matches the guide's L3 text, and X's stated reason for skipping does not hold (X9) | — |
| Exact ranking | each challenger against the incumbent | each against the running minimum; duplicates evaluated once | either at margin 0. X's honours a margin (port 4); Y's saves cost evaluations | Q-F (counted work is cheap either way) |
| Replay data | last look only | last look, plus earlier looks when a fresh cost replaced them, plus options | **Y** | 7T acceptance ("reproducible choice") |
| Refusing evidence | the step outcome (with the failing part) | the failing obligation's own check | both meet point 1. Y's is more precise; X's keeps context | Q-F's diagnostics |
| Sampled under `pending` + `runSync` | refused | refused | the coordinator should exempt `pending` | 7T printers |

## 7. Housekeeping

- The `node_modules` links were added to both worktrees and removed at the end.
- `base-build/` (r7w2-base built for probe 06) was removed after the run. To recreate it, run `git archive r7w2-base src tsconfig.json tools package.json | tar -x -C base-build`, link `node_modules`, then run `npx tsc -p tsconfig.json`.
- No tracked file in either worktree was edited. Nothing was committed.
