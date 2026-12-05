#!/usr/bin/env python3
# IRWB-113: phase 5, wave 2: 5E-2 the five paired contracts deleted (coverage dropped); 5B-2 the drivers as aliases.
# Base p5w2-base, tagged after these briefs are committed.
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

e2 = brief('domain migration lane', 'five hours', """## Your task: lane 5E-2, the five paired v6 contracts deleted (guide section 7.3, with the changes below)
Wave 1 merged 5E-1 (IRWB-116-A; read its report in `ttmp/2026/11/28/IRWB-116-A--*/reference/02-report.md`): `differentialCheck(invariant, bind, { claim })` with `.invariant` and the named type `DifferentialCheck`, `differentialSteps`' `onUnavailable: 'unknown'` (a case already decided as a disagreement still answers `fails`), `coverage(req)`, `tallyOf(evidence)`, and `Ensures` admitting a `Check<Application>`. Replace the five `defineTransformation` blocks that only wrap a differential, `typed.optimization` (`typed/passes.ts`), its version 2 (`typed/cases-strong.ts`), `typed.lower-rv32` (`typed/backend/run.ts`), `rv32.select` (`typed/backend/steps.ts`) and `tensor.lower-cuda` (`tensor/cuda-contract.ts`), with `differentialCheck`s whose claim is the paired contract's id (decision 5E-4), each factory keeping its name. Move the eight readers of guide 7.3's table, including: one framework `tallyOf` instead of the two domain copies; Tix's `byCause` reading the outcome's status (`undecided` → `cudaUndecided`, `rejected` → the first counterexample from `tallyOf`), with no `instanceof ContractError`; the backend's rejection naming from `tallyOf(evidence)?.invariant`; the spanning check on `differentialCheck(imageAgrees(...))`; `machAgrees` and `symbolicSelection` reaching the spec through `.invariant`.
**The coverage requirement is dropped, not ported** (the coordinator's decision, after 5E-1's finding and the blind review: every correspondence the framework builds goes through `makeCorrespondence` and is complete by construction, so `covers`/`nonempty` and `kernels`/`partial` can never refuse one; confirmed on four projects with a producer returning `correspondence: []`). What it still checked with substance is that each IR type's entities appear in its adapter's projection: add one domain test asserting that for BlocksIR→ImageIR, BlocksIR→Mach and Tix→CUDA. The Tix lowering test that compared the coverage record with `kernelCorrespondence` (`tests/tensor/lowering.test.mjs:135-150`) rebuilds the record from the outcome's correspondence instead.
**Type note** (the reviewer's probe): `app => ({ origin: app.origin, candidate: app.candidate })` does not type-check (`app.origin` is `Artifact<unknown>`): annotate `bind`.
**Also port** the blind review's one test from the other 5E-1 cell: a check replays an invariant's memo (`checkInvariant` first, then the check; `differentialStats().replayed === total`), into `tests/framework/c5-obligations.test.mjs`.
**Tests:** the tests of guide 7.4 that read the manager's records for these five read the outcome instead (`obligations`, `evidence`, `tallyOf`), keeping what they assert; the `40/40` and `160/160` strings, `tests/tensor/evidence.test.mjs:148-169`, `cuda-outcome.test.mjs:38-40`, `mutate.test.mjs:37-43`, `meaning-memo` and `parallel` must not change. Also fix `tools/candela-o2.mjs:55`, which reads `result.contract` and would silently report nothing (finding 20), and `passes.test.mjs:26`, which asserts nothing (finding 19).
""", '- **Your tests:** as above; the GPU files you touch are left for the coordinator.\n' + NUM,
 'This lane must not change them: the census is decided by `typed.optimization` on every pipeline step, and a `differentialCheck` runs the same spec on the same ports, so the decisions must be equal.',
 '`src/typed/passes.ts`, `typed/cases-strong.ts`, `typed/backend/run.ts`, `steps.ts`, `chain.ts`, `compile.ts` (the ensures line), `typed/strategies.ts` (`:120`, the check passed as `contract`), `src/tensor/cuda-contract.ts`, `src/workbench/checked.ts` (`tallyOf`), `tools/candela-o2.mjs`, `src/framework/index.ts` (names only), `tests/framework/c5-obligations.test.mjs` (the ported test); the tests named above. Not `src/framework/` otherwise, `passes/transformation.ts`, `strategy/chain.ts`.')

b2 = brief('framework refactor lane', 'three hours', """## Your task: lane 5B-2, the drivers as aliases of a one-step chain (guide section 6.3)
Wave 1 merged 5B-1 (IRWB-115): a bare `step` returns its own outcome plus the certificate, and `runSteps(term, input, ctx)` is exported from `src/framework/strategy/chain.ts`. Now make one runner loop:
- `applyOutcome`, `applyOutcomeSync`, `applyTransformation`, `applyTransformationSync` become thin aliases in `strategy/chain.ts` over `runSteps(step(t, { params, also: o.ensures, outputId }), before, { manager, store, origin, inputs, pending, auditPreservation })`, returning exactly today's `Outcome` (no certificate) or, for the throwing pair, `orThrow` of it; the same-IR and cross-IR overloads keep their signatures;
- `runApplication` and `runTransformation` (`passes/transformation.ts`) are deleted; `passes/index.ts` re-exports the four drivers from `chain.ts`, so `dist/framework/passes/index.js` keeps them (**the baselines script imports `applyTransformationSync` from there: it must keep working unchanged**);
- keep the runner's error text for a pending application given a store (check it in the alias), or update the one test that matches it, saying which;
- `ApplicationCheck` in `transformation.ts` is now identical to `Ensures` (IRWB-116-A's report): fold it into `Ensures`;
- decision 5B-2 (b): `applyTransformation*` stay as the throwing aliases; `applyOutcome*` stay for now as aliases (5B-3 replaces their three callers in wave 3).
The import direction stays one way (`strategy/chain.ts` imports `passes/transformation.ts`, never back).
""", '- **Your tests:** the drivers\' tests pass unchanged (`one-runner`, `transformation-drivers`, `cross-transformation`, `native-pass-sync`, `c1-evidence`, `c2-chain`); a test that the four drivers and `run(step(t))` agree on the nine cases of 5B-1\'s table.\n' + NUM,
 'This lane must not change them: every baselined pass application goes through the drivers. Run the check after the move and at the end.',
 '`src/framework/passes/transformation.ts` (the two runners deleted, the drivers moved, `ApplicationCheck`), `src/framework/strategy/chain.ts` (the aliases), `src/framework/passes/index.ts`, `src/framework/index.ts` (names only); framework tests. Not `check/`, `contracts/`, any domain file.')

lanes = [('e2', e2, [('IRWB-117', 'op', 'claude')]),
         ('b2', b2, [('IRWB-118', 'sm', 'codex')])]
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
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p5w2-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p5-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p5-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p5-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p5w2-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
