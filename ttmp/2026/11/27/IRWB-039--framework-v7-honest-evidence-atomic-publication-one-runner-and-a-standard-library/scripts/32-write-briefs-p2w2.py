#!/usr/bin/env python3
# IRWB-099: phase 2, wave 2 (2B Typed backend on the chain; 2C-2 optimizeTix on the chain; 2D Typed pipelines on the chain).
# Base: the wave 2 base tag (wave 1 merged: 2A Sol + the IRWB-104 port, 2E, 2C-1), taken after this file's briefs are committed.
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
TKT = 'ttmp/2026/11/29/IRWB-099--consolidation-phase-2-relations-and-composition-2a-relation-seq-modes-certificate-2b-typed-backend-on-seq-2c-tix-chain-2d-typed-pipelines-2e-decision'
GUIDE = TKT + '/design-doc/01-phase-2-intern-guide-relations-seq-and-the-certificate-and-the-four-adoptions.md'
DESIGN = 'ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], GUIDE)
               .replace('explains the system and this round, including your lane', 'is phase 2\'s intern guide: read sections 1-3, section 9 (file ownership), section 10 (findings) and your lane\'s section in full; its probes are in `' + TKT + '/scripts/`; the round\'s design is `' + DESIGN + '` (sections 4 and 13.1)')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
               '**Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-099 ticket (the guide and its probes; you may run the probes).')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']

API = ('**The chain API as merged** (wave 1: IRWB-100-B, the Sol cell, plus the port IRWB-104; read `src/framework/strategy/chain.ts` and their reports in `ttmp/2026/11/28/IRWB-100-B--chain-on-the-runner/` and `ttmp/2026/11/29/IRWB-104--*/`). It differs from the guide\'s proposal in places; the code is authoritative: '
       '`step(t, { relation, obligations, also, params, external })`; `seq(...)`; `attemptStep(step, { tolerate, refusedBy })` with default `tolerate: [\'ineligible\']` (fused mode tolerates only `ineligible`); `spanning(term, ...checks)`; `run`/`runSync(term, input, RunContext)` with `RunContext { origin, manager, store, mode, owed, pending, params, inputs }` (a `pending` run given a store throws); the result is the runner\'s `Outcome` plus `certificate`, the artifact at `result.artifact`; `Outcome.refused: { phase: \'eligible\' | \'requires\' | \'ensures\' | \'preserves\', id }`; `Certificate { origin, input, result, relation, evidence, correspondence, chain, steps }`; `StepReport { id, status, evidence, outcome, correspondence }`; `composeCertificate(a, b)` (defined when `b.input` is `a.result ?? a.input`, and a `within` b is anchored at `a.origin`). '
       '`EnsuresContext` has `origin`, `facts`, `correspondence` and `claimed`; an `ensures` may answer `Evidence` and keeps its premises. **There is no `onStep`** in `RunContext` (lane 2D adds it).')
NUM = ('- **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it), and lines of `src/framework` + `src/typed` + `src/tensor` before and after. Every changed test listed with what changed and why. Phase 2 must end with both numbers lower than at `p2-base` (384 names, 42,220 lines) or the round stops for review (design section 8): **this lane is a deletion lane as much as an adoption,** so delete every hand composition, loop and helper the chain replaces.')

b2 = brief('domain adoption lane', 'five hours', f"""## Your task: lane 2B, Typed's backend on the chain (guide section 5)
{API}

Make `lowerImageStepped` and `lowerImageValidated` (`src/typed/backend/steps.ts`) two modes of one term, `backendTerm(options)`, as guide 5.1 sketches, keeping both functions' signatures and their errors:
- stepwise for `lowerImageStepped`, with `validate: false` as `pending`; fused for `lowerImageValidated` (selection by elimination, the end-to-end check as a `spanning` check);
- coalescing as `attemptStep(step(coalesce))` with the default tolerance, so the planted coalescing bug is **rejected in both modes**;
- `StepRejected` built from the outcome and certificate: the refused step's id, the check from `refused.id`, the problems from that obligation's evidence, traces through `certificate.chain` (a sampled selection rejection still re-runs `locateRejectedSelection`);
- `rv32.select-symbolic` reads `facts` from its context: delete `selectedWith` and `factsFor`; the validators return their `Evidence` so their premises reach the certificate;
- `traceBack` and `correspondencePairs` move to `src/framework/ir/correspondence.ts`, re-exported from the backend barrel;
- `typed/backend/chain.ts` merges into the term's module (or `steps.ts` is split by step, with the term in its own module; your choice, stated in the design note);
- delete the two hand compositions and their helpers.
In `tests/typed/backend-chain.test.mjs`, the comparisons of stepwise with `lowerImageStepped` and fused with `lowerImageValidated` become comparisons of a thing with itself: compare against `lowerToImage`'s image and pairs instead.

**Your tests first** (as `todo` in a commit before the implementation, then passing): the coalescing plant rejected in both modes (it is skipped today, `backend-chain.test.mjs:161`); `StepRejected` from both modes names the same step and traces to the same statements; `lowerImageValidated`'s certificate lists the range-fact premises (J1).
""", '- **Your tests** above, passing; `tests/typed/backend-steps.test.mjs`, `select-symbolic.test.mjs`, `backend-chain.test.mjs`, `c1-typed-evidence.test.mjs` and the Typed law test in `tests/framework/c0-laws.test.mjs` pass with only call shapes changed.\n- **Cost:** with the guide\'s probe 01 pairing (copy it), stepwise against today\'s `lowerImageStepped` and fused against today\'s `lowerImageValidated` (build the base in a fresh directory of your own for the "today" side), each at or under 1.05× by geometric mean over at least 5 interleaved rounds.\n' + NUM,
 'This lane should not change them (`typed.lower-rv32`, the baselined lowering, is not touched); run the check anyway.',
 '`src/typed/backend/steps.ts`, `typed/backend/chain.ts`, `typed/backend/index.ts` (and new modules under `src/typed/backend/` if you split `steps.ts`); `src/framework/ir/correspondence.ts` (the two additions only); the tests named above. Not `compile.ts`, `run.ts`, `src/framework/strategy/`, `passes/`, `check/`, or other Typed files.')

c22 = brief('domain adoption lane', 'four hours', f"""## Your task: lane 2C-2, `optimizeTix` on the chain and a certificate on `CudaRun` (guide section 6.2)
{API}

1. **`optimizeTix` as a chain** (still synchronous, `runSync`): its steps built per tolerance rule (finding 12), `attemptStep` with `tolerate: ['rejected', 'undecided']` (today's plan tolerates both); `TixProgram.certificate` (how `current` was reached from `origin`), composed with `composeCertificate` when `optimizeTix` runs on a program that already has one; `TixStep` rebuilt from the step reports exactly as today's records (`accepted`, `changed`, the reason from the refusing check's first counterexample).
2. **Relations with their bound:** `inline` and `split-max` exact at the input; `split-sum`, `split-k` and `contract` `within` the rule's bound (named `tix.fixed/binary32` or `tix.running/binary32`); a pass declared alone keeps the spelling `'tolerance'`. `tensor/chain.ts`'s constants move to `passes.ts` or `index.ts`.
3. **Origin as a field:** `tixMeaning` reads `ctx.origin`, with `inputs.origin` as a fallback for one phase so `tixAlgorithm` (public API pinned by `tests/tensor/r3-tix-in-plans.test.mjs:27-33`) keeps working.
4. **`CudaRun.certificate`:** `runCudaUnit` checks the lowering as a one-step chain from `program.current` with `origin`, and `CudaRun.certificate` is the optimization certificate composed with the lowering's. `CudaRun.lowering` stays as it is (`run-checked-gpu.test.mjs` deep-equals it).
5. **Delete** the plan in `optimizeTix` and whatever the chain replaces.

**Your tests first** (as `todo`, then passing): `optimizeTix(...).certificate` names the origin and `within` at the origin for a program with `split-sum`; `optimizeTix` applied twice composes certificates equal to one run over both pass lists (relation, evidence core, pairs); a CPU test of the composed certificate on a `CudaRun`-shaped result (the GPU file `run-checked-gpu.test.mjs` gets the field check too; do not run it, the coordinator does).
""", '- **Your tests** above, passing; `tests/tensor/passes.test.mjs`, `tolerance.test.mjs`, `corpus.test.mjs`, `chain.test.mjs`, `evidence.test.mjs`, `r3-defects.test.mjs`, `r3-tix-in-plans.test.mjs` and `tests/framework/one-runner.test.mjs` pass with only call shapes changed.\n' + NUM,
 'This lane must not change them: `optimizeTix`\'s two revisions per program are baselined, so the chain must reach exactly today\'s artifacts. Run the check after item 1 and at the end.',
 '`src/tensor/index.ts`, `passes.ts`, `chain.ts`, `contract.ts` (`tixMeaning`\'s origin read only), `cuda-contract.ts` (`runCudaUnit`\'s certificate only); the tests named above, and `tests/tensor/run-checked-gpu.test.mjs` (the new field only). Not `src/framework/`, `tensor/schedule.ts`, `strategy.ts`, `fusion.ts`, `split-k.ts`, `cuda-source.ts`.')

d2 = brief('domain adoption lane with the phase\'s largest baseline exposure, with two cells', 'five hours', f"""## Your task: lane 2D, Typed's pipelines on the chain (guide section 7)
{API}

Four loops run Typed's passes, each with its own refusal test and step record: `runPipeline` (`typed/project.ts`), `Program.pipeline` (`typed/program.ts`), `runPasses` (`typed/sccp.ts`), and the workbench's `pipeline` method (`src/workbench/programs.ts:694-748`). Replace them with one term builder and one runner, as guide 7.1 sketches:
- `pipelineTerm(names, {{ contract, resolve }})`: `seq` of `attemptStep(step(pass, {{ also: [contract] }}), {{ tolerate: ['rejected', 'undecided'], refusedBy: ['ensures'] }})`, so a rejected or undecided meaning check skips the pass as today, while `ineligible` and a false preservation claim still throw as today;
- **`RunContext.onStep(report)`** (decision 2D-2): add it to `src/framework/strategy/chain.ts` (called once per step, in order, with the step report and the step's time), the one framework addition of this lane; `Program.pipeline` records its revisions from it exactly as `applyWithOutcome` does (`ms`, `report.edits`, `report.fns`, `correspondence`, `derivation`, `assumptions`);
- `program.ts:335-340` reads the meaning check's count from the step's evidence (`counts`), not the contract's execution record; the four `lyingAboutPreservation` copies go (use `Outcome.refused`);
- **decision 2D-1:** delete `typed/strategy.ts` (no caller in `src/`) and the test of it in `tests/typed/passes.test.mjs:104-118`; the workbench's plan form is tested in `tests/typed/strategies.test.mjs`;
- decision 2D-3: a `Program` timeline certificate may wait; do not add it unless it is free.
The chain must call the analysis manager exactly as each loop does: order matters (a fact cached on the input is checked for preservation; a transferred fact changes what later passes find cached). **Move the loops in this order and run the baselines check after each one:** `runPipeline`, `Program.pipeline`, `runPasses`, the workbench's. Commit after each with the check's output in the message.
""", '- **Your tests:** one test per loop that its refusal behaviour (meaning rejected, meaning undecided, ineligible, false preservation claim) is unchanged, through the chain; `onStep` is called once per step in order.\n- `tests/typed/outcome-consumers.test.mjs`, `passes.test.mjs`, `ssa.test.mjs`, `program.test.mjs`, `tests/workbench/outcome-consumers.test.mjs` and every test that calls `runPipeline` pass with only call shapes changed; the tools that call `runPipeline` (`candela-o2.mjs`, `audit-preservation.mjs`, `parity.mjs`) keep its signature.\n' + NUM,
 'This lane must not change them, and it is the lane most able to: the census is read from `p.revisions`, and the images are of the artifact the pipeline ends at. Any difference means the chain called the manager differently from the loop: find it, do not re-record.',
 '`src/typed/project.ts`, `program.ts`, `sccp.ts`, `strategy.ts` (deleted), `src/workbench/programs.ts` (the `pipeline` method only); `src/framework/strategy/chain.ts` (`RunContext.onStep` only); the tests named above. Not `src/typed/backend/`, `src/tensor/`, other `src/framework/` files.')

lanes = [('b', b2, [('IRWB-105', 'op', 'claude')]),
         ('c2', c22, [('IRWB-106', 'sm', 'codex')]),
         ('d', d2, [('IRWB-107-A', 'am', 'codex'), ('IRWB-107-B', 'g-h', 'pi')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'g-h': ('lunaroute/glm-5.3', 'high')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-099')
    os.makedirs(f'{P}/p2-{name}/claude', exist_ok=True)
    open(f'{P}/p2-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/p2-{name}/{item}.md', 'w').write('')
        rnd = f'p2-{name}-{cfg}'
        key[item] = dict(task=f'p2-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p2w2-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p2-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p2-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p2-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p2w2-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
