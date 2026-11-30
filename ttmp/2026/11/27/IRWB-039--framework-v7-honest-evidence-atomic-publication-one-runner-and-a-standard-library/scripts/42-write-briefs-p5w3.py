#!/usr/bin/env python3
# IRWB-113: phase 5, wave 3: 5B-3 the bridge into strategy/leaves.ts on the chain; 5D evidence is the only result shape.
# Base p5w3-base, tagged after these briefs are committed. Derived from 40-write-briefs-p5w2.py.
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
TKT = 'ttmp/2026/11/30/IRWB-113--consolidation-phase-5-one-spelling-per-concept-5p-public-barrel-5b-one-runner-5d-evidence-only-5e-obligations-as-checks'
GUIDE = TKT + '/design-doc/01-phase-5-intern-guide-one-spelling-per-concept.md'
DESIGN = 'ttmp/2026/11/28/IRWB-079--consolidation-round-a-core-composable-framework-verdict-strength-relation-chains-caches-on-the-runtime-general-machinery-into-the-standard-library/design-doc/01-design-consolidating-around-a-core-composable-framework.md'
ns['DIARY'] = (ns['DIARY'].replace(ns['GUIDE'], GUIDE)
               .replace('explains the system and this round, including your lane', 'is phase 5\'s intern guide: read sections 1-2, section 9 (file ownership and waves), section 10 (findings) and your lane\'s section in full; the round\'s design section 14 says what phase 5 is (one spelling per concept; the exported-name target is dropped); its probes are in `' + TKT + '/scripts/`; the round\'s design is `' + DESIGN + '` (sections 4 and 13.1)')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
               '**Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-113 ticket (the guide and its probes; you may run the probes). **The baselines script imports `applyTransformationSync` from `dist/framework/passes/index.js` and passes an `ensures` answering a `CheckResult`: neither may disappear in this phase**.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']

NUM = ('- **Your numbers:** framework declarations and the public barrel\'s size (`node --test tests/framework/c0-laws.test.mjs` prints both, by the rule wave 1 added), and lines of `src/framework` + `src/typed` + `src/tensor`, before and after. Every changed test listed with what changed and why. **Remove from `src/framework/index.ts` every name your lane makes unused, and add the ones domains now need** (one name per line; the barrel must keep compiling).')


W2 = ('Wave 2 merged 5E-2 (IRWB-117, Opus; report `ttmp/2026/11/28/IRWB-117--*/reference/02-report.md`): the five paired contracts are `differentialCheck`s with the paired contract\'s id as claim, `tallyOf` is the framework\'s, coverage is dropped. It also merged 5B-2 (IRWB-118, Sol; report `ttmp/2026/11/28/IRWB-118--*/analysis/01-5b-2-report.md`): the four drivers are aliases in `strategy/chain.ts` over `runSteps`, `runApplication` and `runTransformation` are deleted, `ApplicationCheck` is folded into `Ensures`, and `passes/bridge.ts` already calls `orThrow(yield* runSteps(t, ...))`. Line numbers in the guide predate wave 2: find code by name.')

b3 = brief('framework refactor lane', 'three hours', """## Your task: lane 5B-3, the bridge into `strategy/leaves.ts`, on the chain (guide section 6.4, with the changes below)
""" + W2 + """
- Create `src/framework/strategy/leaves.ts` with `passAlgorithm` (the name kept) and `analysisAlgorithm`, following guide 6.4's sketch: options `{ manager, store, origin, also, onResult }`; `contract` becomes `also: readonly Ensures[]` (added to the transformation's own ensures, not substituted), `contractInputs` becomes `origin`; the leaf reads the outcome's status instead of `PassError.code`: `rejected` or `undecided` → `ctx.reject('contract-rejected', message, evidence)`, `ineligible` → thrown as today (decision 5B-5 (a): Tix's schedule relies on it). A `preserves` refusal becomes a plan rejection: a deliberate behaviour change; add one test for it.
- Delete `passes/bridge.ts`, `BridgeOptions` and `metricsAlgorithm` (dead); re-export from `strategy/index.ts`; drop the bridge's line from `passes/index.ts`; repoint the barrel's `passAlgorithm` line.
- Callers: `typed/strategies.ts` (the registry's options: `also: [check]` replaces `contract: contract as never`, so the cast goes, which 5E-2's report asked for; `origin` replaces `contractInputs`; `onResult` without `as never` if the types allow), `tensor/strategy.ts`, `tensor/index.ts` (`tixAlgorithm`: `origin`, imports).
- `PassResult` → `TransformationResult` in its four importers (`typed/project.ts`, `typed/strategies.ts`, `tensor/strategy.ts`, `tensor/index.ts`); do **not** delete `PassResult` itself (5D owns `define-pass.ts`; the coordinator deletes it after this wave).
- `applyOutcome`/`applyOutcomeSync` → `run`/`runSync` of the transformation (same outcome plus a certificate) in `typed/program.ts` and `tools/audit-preservation.mjs`. **Do not delete the two aliases and do not edit their test files:** `workbench/checked.ts` is 5D's this wave, and the nine test files that call them are rewritten in wave 4.
- No `origin` in an application's `inputs` unless the caller put it there: move the callers that pass `inputs: { origin }` for the bridge to `origin`, and add guide 6.6's new tests (`todo` first): a plan leaf whose obligation refuses is a rejected candidate, whose input is ineligible is a failed plan, whose preservation claim is false is a rejected candidate.
- The two comments in `passes/outcome.ts` (`:4`, `:16`) still name the deleted runners: correct them (comments only).
""", '- **Your tests:** `ext-e3-e6.test.mjs` (the bridge\'s records and `contract-rejected`), `tests/typed/strategies.test.mjs`, `tests/tensor/plans.test.mjs`, `r3-tix-in-plans.test.mjs` pass unchanged except where a change is named above; the drivers\' tests unchanged.\n' + NUM,
 'This lane must not change them: `scheduleWith`\'s transformation leaves decide every CUDA hash, and Typed\'s presets decide the census. Run the check after the move and at the end.',
 '`src/framework/passes/bridge.ts` (deleted), `src/framework/strategy/leaves.ts` (new), `strategy/index.ts`, `passes/index.ts`, `passes/outcome.ts` (two comments), `src/framework/index.ts` (names only); `typed/strategies.ts`, `typed/project.ts`, `typed/program.ts`, `tensor/strategy.ts`, `tensor/index.ts`, `tools/audit-preservation.mjs`; tests `ext-e3-e6`, `strategies`, `plans`, `r3-tix-in-plans` and new tests. Not `passes/transformation.ts`, `define-pass.ts`, `strategy/chain.ts`, `check/`, `contracts/`, `workbench/`.')

d = brief('framework refactor lane', 'four hours', """## Your task: lane 5D, evidence is the only result shape (guide section 8, option (b), decisions 5D-1 (b), 5D-2 (a), 5D-3 (a), 5D-4 (a) for C2)
""" + W2 + """
Implement guide 8.3: `CheckResult` stays only as the shape a hand-written check function may answer (`{ ok, reason?, evidence? }`, `verdict` removed), converted at one place, `evidenceOf` (today's `fromCheckResult` and `verdictOf` merged and renamed) in `check/application.ts`; nothing the runner, the chain or a record returns holds a `CheckResult`. Delete `toCheckResult`, `verdictOf`, the public `assuranceOf` (the manager keeps a private copy), `ObligationEvidence.evidence`/`.status`, `TransformationResult.contract` (also the line in `strategy/chain.ts` that copies `single.contract`), the three Typed views (`checkEquations`, `checkEncoding`, `checkSelectionSymbolic`) and their exports, and the `Pass` alias (rename its one import, `typed/passes.ts:14`, to `Transformation`; 5E-2 left it). Rename the `ValueType` `Check` in `contracts/definitions.ts` to `CheckResultType`. `tensor/contract.ts` answers `Evidence` for its three-valued cases. `workbench/checked.ts`: `ImageVerdict.assurance` becomes `strength: Strength`, and its `applyOutcome` call becomes `run` of the transformation. Delete `PassResult` (`define-pass.ts`) only if nothing imports it on your branch; otherwise leave it (5B-3 moves its importers in parallel; the coordinator deletes it).
**Notes from wave 2:** `tools/candela-o2.mjs` already reads the `typed.optimization` evidence part (5E-2), so removing `result.contract` must leave its output unchanged: run it before and after on blend's O2 and compare. A refusal's `PassError` has no `ContractError` cause any more (5E-2).
**The oracle:** `02-baselines.mjs` passes an `ensures` answering `{ ok: true }` to `applyTransformationSync`; under (b) that stays valid, and the script must run unchanged.
""", '- **Your tests:** `c1-evidence` (rewritten for `evidenceOf`), `c2-chain` test 7, `tests/tensor/evidence.test.mjs`, `tolerance.test.mjs`, `tests/typed/outcome-consumers.test.mjs`, `checked-lowering`, `backend-steps`, `lowering`, `regex-nfa`; new: every runner callback answering `{ ok }` and answering the equivalent evidence gives the same outcome; no record the runner or the chain returns holds a `CheckResult` (walk an outcome\'s values on the nine cases of guide probe 03). Do not rename `applyOutcome` calls in tests (wave 4 does).\n' + NUM,
 'This lane must not change them: Tix\'s meaning gate must decide the same when it answers `Evidence` (`optimizeTix`\'s revisions), and Typed\'s validators are only re-wrapped.',
 'Guide 8.4\'s list: `framework/contracts/types.ts`, `contracts/definitions.ts` (a name), `contracts/differential.ts`, `contracts/analysis-manager.ts` (the `ValueType` uses, `assuranceOf`), `check/evidence.ts`, `check/application.ts`, `passes/transformation.ts`, `passes/define-pass.ts` (`PassResult`), `passes/decision.ts`, `strategy/chain.ts` (the `contract` copy only), `src/framework/index.ts` (names only); `tensor/contract.ts` (and `schedule.ts`, `fusion.ts`, `passes.ts`, `cuda-contract.ts`, `index.ts` only if a type they name changes), `typed/backend/steps.ts`, `typed/backend/index.ts`, `typed/passes.ts:14` (one import), `workbench/checked.ts`, `tools/candela-o2.mjs`, `src/labs/contracts.ts` (if the rename reaches it); the tests named above. Not `passes/bridge.ts`, `strategy/leaves.ts`, `strategy/index.ts`, `passes/index.ts`, `typed/strategies.ts`, `typed/program.ts`, `tensor/strategy.ts`.')

lanes = [('b3', b3, [('IRWB-119', 'ds-x', 'pi')]),
         ('d', d, [('IRWB-120', 'am', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'g-h': ('lunaroute/glm-5.3', 'high'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
cells = []
for name, text, items in lanes:
    assert 'this round is ticket IRWB-059' in text
    text = text.replace('this round is ticket IRWB-059', 'this round is ticket IRWB-113')
    os.makedirs(f'{P}/p5-{name}/claude', exist_ok=True)
    open(f'{P}/p5-{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/p5-{name}/{item}.md', 'w').write('')
        rnd = f'p5-{name}-{cfg}'
        key[item] = dict(task=f'p5-{name}', config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p5w3-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p5-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p5-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p5-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p5w3-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
