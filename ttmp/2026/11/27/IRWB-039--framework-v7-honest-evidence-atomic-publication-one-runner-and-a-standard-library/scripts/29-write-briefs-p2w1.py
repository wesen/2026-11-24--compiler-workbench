#!/usr/bin/env python3
# IRWB-099: phase 2, wave 1 (2A the chain on the runner; 2E decision; 2C-1 the lowering parameter and fusion policy).
# The user, 2026-11-29: "phase 2". Guide: IRWB-099 design-doc/01 (24 findings). Base p2-base.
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

NUM = ('- **Your numbers:** exported names in `src/framework` before and after (`node --test tests/framework/c0-laws.test.mjs` prints it; 384 at `p2-base`), and lines of `src/framework` + `src/typed` + `src/tensor` before and after (42,220 at `p2-base`). Every changed test listed with what changed and why.')

a2 = brief('runner refactor and framework design lane, with two cells', 'five hours', """## Your task: lane 2A, the chain on the runner (guide section 4)
The chain in `src/framework/strategy/chain.ts` is a second runner: it calls the runner in owed mode and re-implements ensures, publication and a faked record, so it never runs `preserves` claims or an application's added obligations, and on a Typed pass it records `holds/declared` where the runner records `sampled` and `proved` (guide probe 02). Make it a loop over the real runner's phases, as guide section 4.2 (a)-(h) proposes. The coordinator's decisions on the guide's decision points (4.7):
- **2A-1:** the chain stays in `strategy/chain.ts`, on phases of the runner split out of `runApplication` (`passes/transformation.ts`); `runApplication` stays their composition and every existing caller is unchanged. Do not touch the plan interpreter or `strategy/builders.ts`.
- **2A-2:** the chain's outcome is the runner's `Outcome` plus `certificate`; callers read `result.artifact` (rename the call sites; no compatibility getter).
- **2A-3:** keep the name `attemptStep`; it takes `tolerate`, and its default is `['ineligible']`, so a tolerated rejection happens only when the caller asks (this keeps the mode law: probe 05's planted coalescing bug must be rejected in both modes by default).
- **2A-4:** fused mode makes an intermediate stage's artifact and completes a step's correspondence lazily, on first read; no check changes its signature.
- **2A-5, the cost gate:** with guide probe 01's pairing (copy it into your ticket and run at least 5 rounds, interleaved), fused against `lowerImageValidated` and stepwise against `lowerImageStepped`, each at or under **1.05× by geometric mean** over the 50 projects. Report every project; flag any over 1.5×. Profile chess-search's end-to-end check first (guide 4.2 (f)).

Also in scope: relations accepted as objects with the string spelling kept (4.2 (e)), `origin`, `facts`, `correspondence` and `claimed` in `EnsuresContext` (finding 18), `RunContext.pending` (finding 11), `composeCertificate` and `Certificate.chain` (4.2 (g)), and an `ensures` that answers `Evidence` keeping its premises (4.2 (h), finding 17).

**Delete (finding 23, an acceptance item):** the chain's `make`, `checkAll`, `publish` and faked record; its own `Outcome`, `Status` and `RevisionRef`; `functionCheck`, `differentialCheck` and `fromEnsures` in `check/application.ts`. Without these deletions the exported-name count rises, and the design's stop rule fails.

**Your tests first:** write the guide's nine statements (section 4.5, items 1-9) as tests in a new `tests/framework/c2-chain.test.mjs`, marked `todo` and failing for the stated reason, in a commit before the implementation; then make them pass and remove the `todo`. Item 3 uses probe 05's plant.
""", '- **Your tests:** `tests/framework/c2-chain.test.mjs`, the nine items, passing; the tests the guide lists in 4.5 as pinning today\'s behaviour still pass unchanged except call shapes (`result.artifact`).\n- **The cost gate** (2A-5), with the table in your report.\n- **The name count** at or below 384, with the deletions above.\n' + NUM,
 'The runner split changes `runApplication`, which every baselined pass application goes through: run the check after the split and again after the lazy stages.',
 '`src/framework/strategy/chain.ts`, `strategy/index.ts`, `passes/transformation.ts`, `passes/define-pass.ts` (the prepare and publish helpers), `passes/outcome.ts`, `check/application.ts`, `relation.ts`; the import lines of `src/typed/backend/chain.ts` and `src/tensor/chain.ts`; tests: the new `c2-chain.test.mjs`, and call shapes in `c0-laws.test.mjs`, `tests/typed/backend-chain.test.mjs`, `tests/tensor/chain.test.mjs`. Not `strategy/builders.ts`, `strategy/interpreter.ts`, `ir/correspondence.ts`, `passes/index.ts`, `contracts/`, or other files in `src/typed` and `src/tensor`.')

e2 = brief('move lane', 'two hours', """## Your task: lane 2E, `decision` in the framework (guide section 8)
`planPass` (`src/tensor/schedule.ts:365-392`) has nothing tensor-specific but its parameters. Move it into a new `src/framework/passes/decision.ts` as `decision(spec)` with the signature in guide 8.1, export it from `src/framework/passes/index.ts` (one line), and rebuild `fusePass`, `loopsPass` and `warpPass` on it with **the same ids, the same ensures id (`tensor.schedule.conforms`) and the same `eligible(ctx)` and `prepare(ctx)` shapes** (tests call them directly). Delete `planPass`. Typed's `variants.ts` is **not** in scope (finding 20). `tensor/strategy.ts` keeps its local helper named `decision`; do not import the framework's there.
""", '- **Your test:** a new `tests/framework/decision.test.mjs` on a toy IR: an ineligible plan refuses, a rogue `prepare` that does not conform is rejected, a conforming one is accepted.\n- `tests/tensor/schedule.test.mjs`, `plans.test.mjs`, `split-k.test.mjs` and `staged-choice.test.mjs` pass unchanged (leave `split-k.test.mjs:191` as it is).\n' + NUM,
 'This lane must not change them: the three passes keep their behaviour, so the CUDA source hashes stay.',
 '`src/framework/passes/decision.ts` (new), `src/framework/passes/index.ts` (one export line), `src/tensor/schedule.ts`; the new test. Not `passes/transformation.ts`, `strategy/`, `check/`, or any other `src/tensor` file.')

c21 = brief('domain lane with two semantic choices', 'three hours', """## Your task: lane 2C-1, the split lowering as a parameter, the fusion policy, and `split-k` on fused sums (guide section 6.1)
1. **The split lowering as a parameter:** `CudaLoweringParams` gains `split?: boolean` (`cuda-contract.ts:109-112`); `lowerTix` calls `scheduleSplitFunction` when it is set; `lowerSplitCuda` (`split-lowering.ts`) becomes a call of the lowering with `split: true`, and the unit's correspondence comes from the composed schedule chain, not the manifest. `LoweringOptions` in `tensor/index.ts` gains the field. **Decision 2C-1a (the coordinator's):** add a `split` port to the lowering contract and change its version, since its inputs change.
2. **The fused-sum staging refusal into `fusion.ts`:** one more `refuse(...)` in `fusionPlan`'s term staging for `r.fused`, with the reason the comment in `cuda-source.ts:533-536` states; delete the filter in `emitGroup`.
3. **`split-k` on a fused sum. Decision 2C-1b (the coordinator's):** `split-k` leaves fused sums alone (use the shared `exprSig`, delete `splitSig` in `split-k.ts:39-50`), keeping `contract`'s one-rounding-per-term claim. This **changes the pinned test** `tests/tensor/split-k.test.mjs:200-226` ("today's behaviour", decision 4A-1 of phase 1): update its expectations and say in your report exactly what changed and why.
Run the baselines after each of the three items.
""", '- **Your tests:** the split lowering through the parameter gives the same CUDA source as `lowerSplitCuda` did on every program that test uses; a fused sum is refused for staging with its reason recorded in the plan; `split-k` leaves a fused sum unchanged.\n- `tests/tensor/lowering.test.mjs`, `fusion.test.mjs`, `split-width.test.mjs` pass; `split-k.test.mjs` passes with the one changed test.\n' + NUM,
 'This lane must not change them: with `split` absent the CUDA source is unchanged, and no baselined program has a fused sum before `contract`.',
 '`src/tensor/cuda-contract.ts`, `split-lowering.ts`, `split-k.ts`, `fusion.ts`, `cuda-source.ts`; `src/tensor/index.ts` (`LoweringOptions` and `lowerTixCuda` only); their tests. Not `tensor/schedule.ts`, `tensor/passes.ts`, `tensor/chain.ts`, `src/framework/`.')

lanes = [('a', a2, [('IRWB-100-A', 'op', 'claude'), ('IRWB-100-B', 'sm', 'codex')]),
         ('e', e2, [('IRWB-101', 'tl', 'codex')]),
         ('c1', c21, [('IRWB-102', 'am', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low')}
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
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p2-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p2-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p2-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p2-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p2w1-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
