#!/usr/bin/env python3
# IRWB-113: phase 5 (one spelling per concept; design section 14), wave 1: 5P-1 the public barrel; 5B-1 the unit law; 5E-1 two Checks.
# Base p5-base, tagged after these briefs are committed.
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

NUM = ('- **Your numbers:** the framework declarations by the counting rule of guide section 5.3 (5P-1 adds it to `c0-laws.test.mjs`; before 5P-1 merges, report the old count too), the public barrel\'s size where it exists, and lines of `src/framework` + `src/typed` + `src/tensor` before and after. Every changed test listed with what changed and why.')

p1 = brief('small generated-file lane', 'two hours', """## Your task: lane 5P-1, the public barrel and its tests (guide section 5, 5.2 part 1 and 5.3)
1. **`src/framework/index.ts`**, generated from the guide's inventory (its probe 04's draft is `various/06-barrel-draft.ts` in the IRWB-113 ticket; regenerate it with probes 02 and 04 on your base rather than trusting the file): exactly the names that `src/typed`, `src/tensor`, `src/workbench`, `src/labs`, `src/conformance`, `tools/` and `site-src/engine-worker.js` import from the framework, values with `export {}` and types with `export type {}` (`verbatimModuleSyntax`, finding 7), sections by defining module, sorted, one name per line. Resolve the two collisions by name (finding 6): `strategy/editing`'s `diff` as `diffPlans`; `contracts/definitions`' `Check` under the name guide section 8 gives it. **No domain file changes in this lane** (5P-2 rewrites the imports in wave 4).
2. **The counting rule** in `tests/framework/c0-laws.test.mjs` (section 5.3): framework declarations (declared with `export` in a file under `src/framework`, counted once; re-exports and `index.ts` files not counted) and, separately, the barrel's size; both printed as diagnostics. Delete the 269 `todo` test (design section 14.2 dropped the target).
3. **`tests/framework/public-api.test.mjs`** as section 5.2 sketches: every value the barrel names exists; no framework module imports the barrel; the two tests that need the rewrite (only the barrel is imported from outside, and the barrel equals what is imported) as `todo` with the reason `5P-2`.
Decisions taken by the coordinator: the guide's 5P-1 (b), 5P-2 rule R2, 5P-3 (b), 5P-4 (a).
""", '- **Your tests:** `public-api.test.mjs` (two passing, two `todo`); `c0-laws.test.mjs` with the new rule; `layering.test.mjs` passes.\n' + NUM,
 'This lane must not change them (one new file and two test files; no domain module changes).',
 '`src/framework/index.ts` (new), `tests/framework/c0-laws.test.mjs` (the counting rule, the 269 `todo`), `tests/framework/public-api.test.mjs` (new). Nothing else.')

b1 = brief('framework law lane', 'two hours', """## Your task: lane 5B-1, a one-step chain is its step (guide section 6.2)
The unit law of composition (`seq(s) = s`, design section 4.6) fails on three record fields (guide probe 03: the evidence claim `chain`, the result of an unchanged application, the synchronous driver's error label). In `src/framework/strategy/chain.ts`:
1. When the term is a bare `step` (not `attemptStep`, not `seq`, no spanning checks), the outcome is the step's own outcome plus the certificate (decision 5B-1 (a)). `seq(attemptStep(t))` keeps today's behaviour.
2. Export `runSteps(term, input, ctx)` (the generator `run` and `runSync` drive), so the bridge and the driver aliases can delegate to it in later lanes; the synchronous driver's error label is the step's (`Pass <id>`) for a bare step.
3. `runChain` stops adding `origin` to the application's `inputs` (`originInInputs: true`), but **keeps reading** the old channel (`ctx.origin ?? ctx.inputs?.origin`), because about a dozen callers still pass the origin only as `inputs: { origin }` (finding 21: removing the fallback now would make the meaning check compare a candidate with the head instead of r0).
**Your test first** (as `todo` in a commit before the change, then passing): probe 03's nine cases as a table in `tests/framework/c2-chain.test.mjs`: for each, `run(step(t), a, ctx)` and `applyOutcome(t, a, options)` agree on `status`, every key of `result` (correspondence by pairs), `evidence`, `obligations` (ids, phases, `check`), `refused`, and the error's code and message; under the synchronous driver too, including the error when a step answers with a promise.
""", '- **Your tests:** the unit-law table in `c2-chain.test.mjs`; every existing chain, backend-chain, Tix chain and pipeline test passes unchanged (if one changes, it pinned a broken law: say which and why).\n' + NUM,
 'This lane should not change them; run the check.',
 '`src/framework/strategy/chain.ts`; `tests/framework/c2-chain.test.mjs` (additions). Not `passes/`, `check/`, `contracts/`, any domain file.')

e1 = brief('framework design lane with two cells, chosen by blind review', 'four hours', """## Your task: lane 5E-1, two `Check`s in the framework (guide section 7.2)
Phase 5 deletes the five paired v6 contracts that only wrap a differential (5E-2, wave 2). This lane adds what replaces them, beside the old forms, changing no domain file:
1. **`differentialCheck(invariant, bind, { claim })`** in `src/framework/contracts/differential.ts`: a `Check<Application>` that runs the invariant's differential steps on the bound ports (the same cases, reuse keys, verdict memo and `decide` hook), answers the differential's `Evidence`, and keeps the invariant reachable (`.invariant`, for `machAgrees` and the worker pool). Its claim defaults to the invariant's id; 5E-2 will pass the paired contract's id (decision 5E-4).
2. **`onUnavailable: 'unknown'`** in `differentialSteps`: when `decide`'s promise rejects (an executor that could not run), the cases it held are undecided, nothing is memoized, and the verdict is `unknown` with the error as reason (decision 5E-5 (a); design section 4.3). A fault in `cases`, `run` or `compare` still throws. The invariant path keeps today's behaviour unless the option is set.
3. **`coverage(req)`** in `src/framework/check/application.ts`: a check on the application's correspondence that refuses as the manager's correspondence requirement does today. Move the manager's validation (`analysis-manager.ts:1244-1329`) into `src/framework/ir/correspondence.ts` as `correspondenceFailure(...)`, returning a reason instead of throwing, and call it from both the manager and the check, so they cannot drift.
4. **`tallyOf(evidence)`** in `check/application.ts`: the one place that finds a differential's tally in evidence (its `detail`, else its parts', depth first). Do not port the two domain copies yet (5E-2 does).
5. **`Ensures`** (`passes/transformation.ts:128`) widens to admit a `Check<Application>`, which `dischargeChecks` already accepts (finding 22). This one line is your only edit in `transformation.ts`.
Do not rename `fromCheckResult` (5D's, wave 3). Decide 5E-7 (port validation) with a test: show whether a malformed candidate is refused elsewhere (`createIRArtifact` runs the adapter's `validate`); if not, say so in your report.
**Your tests first** (as `todo` in a commit before the implementation, then passing), in a new `tests/framework/c5-obligations.test.mjs`: a differential check decides as its invariant on the same ports (same tally), on a Typed meaning check and a toy; a coverage check refuses an empty mapping under `nonempty` and accepts it under `partial`, and its record equals what the manager records for the same requirement; an executor that rejects makes the check `unknown`, an application `undecided`, and memoizes nothing; `tallyOf` finds a tally at depth.
""", '- **Your tests** above, passing; `tests/framework/contracts.test.mjs`, `differential*` tests, `tests/typed/meaning-memo.test.mjs`, `parallel.test.mjs` and the lowering tests pass unchanged (the manager\'s correspondence validation is moved, not changed).\n' + NUM,
 'This lane must not change them: the new forms are unused by the domains until 5E-2.',
 '`src/framework/contracts/differential.ts`, `src/framework/check/application.ts` (`coverage`, `tallyOf`), `src/framework/ir/correspondence.ts` (`correspondenceFailure`), `src/framework/contracts/analysis-manager.ts` (`:1244-1329`, calling the moved function), `src/framework/passes/transformation.ts` (the `Ensures` type at `:128` only); `tests/framework/c5-obligations.test.mjs` (new). Not `strategy/`, `passes/` otherwise, any domain file.')

lanes = [('p1', p1, [('IRWB-114', 'tl', 'codex')]),
         ('b1', b1, [('IRWB-115', 'sm', 'codex')]),
         ('e1', e1, [('IRWB-116-A', 'op', 'claude'), ('IRWB-116-B', 'am', 'codex')])]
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
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag p5-base). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/p5-{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/p5-{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/p5-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/p5w1-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
