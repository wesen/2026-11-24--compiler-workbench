#!/usr/bin/env python3
# Round 7, wave 5: the census's cleanup. C1 framework follow-ups to `choose` (Opus Agent); C2 Q1 and stdlib cleanup (Sol).
# Base r7w5-base, tagged after the census and these briefs are committed. Derived from 54-.
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK = ns['T'], ns['P'], ns['TK']
QT = 'ttmp/2026/12/01/IRWB-123--round-7-q1-a-relational-query-language-on-the-framework-bag-equality-as-a-relation-cost-based-plan-choice-through-choose'
QG = QT + '/design-doc/01-q1-intern-guide-a-relational-query-language.md'
ns['DIARY'] = (ns['DIARY'].replace('under `ttmp/2026/11/28/`', 'under `ttmp/2026/12/01/`').replace(ns['GUIDE'], QG)
               .replace('explains the system and this round, including your lane', 'is Q1\'s intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator\'s diary, `' + QT + '/reference/01-diary.md` step 2); its probes are in `' + QT + '/scripts/` (run them, do not edit them)')
               + ' **Write your design note before you change code** and commit it first. **Temporary programs, probes and analysis scripts go in your ticket\'s `scripts/`,** numbered (`01-...`). '
               '**Never kill processes by name or pattern** (`pkill -f`, `killall`): other agents share this machine; kill only the exact PIDs you started, and leave no background process running when you finish. Never `git stash`. '
               'GPU_RULE'
               '**Read-only for you:** the IRWB-039 baselines script and `various/baselines/`, and the IRWB-122 and IRWB-123 tickets (their guides and probes). **A new domain must not change Typed\'s or Tix\'s behaviour:** the baselines must print `no differences`.')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']
SUITES_OLD = '- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.'
SUITES_NEW = '- **The suites:** `tests/typed/*.test.mjs`, `tests/framework/*.test.mjs`, `tests/workbench/*.test.mjs`, `tests/stdlib/*.test.mjs`, `tests/labs/*.test.mjs`, `tests/query/*.test.mjs` (once it exists), and `tests/tensor/*.test.mjs` except the `*-gpu.test.mjs` files, all pass.'
def qbrief(*a):
    t = brief(*a)
    assert SUITES_OLD in t
    return t.replace(SUITES_OLD, SUITES_NEW).replace('this round is ticket IRWB-059', 'this round is ticket IRWB-123 (Q1)')

NUM = ('- **Your numbers:** framework declarations and the public barrel\'s size (`node --test tests/framework/c0-laws.test.mjs` prints both) and lines of `src/query` (and of any framework file you touch), before and after. Every test you add listed with what it checks.')


Q_DIARY = ns['DIARY']
AT = 'ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison'
AG = AT + '/design-doc/01-t7-intern-guide-autotuning-by-measured-cost.md'
T_DIARY = (Q_DIARY.replace(QG, AG)
           .replace("is Q1's intern guide (a relational query language, `src/query/`): read sections 1–2, section 3 for the parts your lane builds, section 4 (lanes, file ownership, waves) and section 5 (findings) in full; the decisions D1–D10 of its section 7 are taken as recommended there, with D6 (b): a plan view in the workbench in wave 3 (the coordinator's diary, `" + QT + "/reference/01-diary.md` step 2); its probes are in `" + QT + "/scripts/` (run them, do not edit them)",
                    "is T7's intern guide (autotuning Tix schedules by measured GPU cost; `choose`, `bind` and measured evidence in the framework): read sections 1–3, section 6 for the design your lane builds, section 7 (lanes, ownership, waves) and section 8 (findings) in full; the decisions T7-1–T7-10 of its section 7.10 are taken as recommended there, with T7-4 (a): no per-kernel timing this round, and the interface reconciled with IRWB-123 (the coordinator's diary, `" + AT + "/reference/01-diary.md` step 2); its probes are in `" + AT + "/scripts/` (run the CPU ones if useful; do not edit them)"))
assert T_DIARY != Q_DIARY and AG in T_DIARY
def tbrief(*a):
    brief.__globals__['DIARY'] = T_DIARY
    try: return qbrief(*a).replace('this round is ticket IRWB-123 (Q1)', 'this round is ticket IRWB-122 (T7)')
    finally: brief.__globals__['DIARY'] = Q_DIARY




NOGPU = 'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
def nogpu(t):
    assert "GPU_RULE" in t
    return t.replace("GPU_RULE", NOGPU)
CENSUS = 'ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/various/07-census.md'
W5 = ('**Round 7 is merged at your base:** T7 (`choose`, `bind`, `ChoiceRecord`, `sampledCost`, `exactCost`, observation stores; Tix\'s schedule as a chain term; the autotuner `src/tensor/autotune.ts`) and Q1 (`src/query/`, end to end, with `choose` among strategies in `src/query/index.ts` and a plan view in the workbench). **Your lane implements decisions of the round\'s census, `' + CENSUS + '`: read it first, then the reports it cites.** '
      '**Wave 5 runs two lanes:** C1 (framework follow-ups to `choose`) and C2 (Q1 and stdlib cleanup), with the file ownership stated in each brief; `src/framework/index.ts` and `src/stdlib/index.ts` may conflict by one line, which the coordinator resolves. ')

c1 = nogpu(tbrief('framework refactor lane', 'five hours', """## Your task: lane C1, framework follow-ups to `choose` (the census's decision C1: items F1, F3, F4, F5, F6, F11/S2, D3, W3, then F2)
""" + W5 + """Each item from standard theory, domain-independent, and adopted by its callers in the same lane:
- **F1** `Decider.needs`: a decider may declare analyses (as a transformation's `needs`) and the chain computes them through the run's analysis manager before `decide(input, analyses)` (a decider is an analysis of its input). Adopt it in `joinPlanner` (`src/query/planner.ts`): `cardinality` through `needs` (D3), so `joinStep()` no longer takes a `manager` option or computes `estimateModule` itself.
- **W3**: Q-F's singleton proposer `query.lower-ordered` in `src/query/index.ts` exists only because the lowering's step is built from the module; replace it by a `bind` whose decider reads the reordered module (the planner choice), so no one-alternative `ChoiceRecord` remains. The certificates of the corpus must keep their relation and evidence strengths (assert it).
- **F3** `replayChoice(record)` in `src/framework/strategy/choose.ts`: recompute every comparison and the winner from a `ChoiceRecord`'s observations and options; `tests/tensor/autotune*.test.mjs` and `ttmp/2026/12/01/IRWB-137--*/scripts/03-acceptance.mjs` call it instead of their own replay (that script is yours to edit for this). If `decide` is then imported nowhere outside the framework, it leaves the barrel (the barrel-exactness test).
- **F4** `composeCertificate` carries `choices` (the concatenation, in order); `autotune.ts` stops copying property descriptors to attach earlier stages' records.
- **F5** `Cost.provenance?: Readonly<Record<string, string>>` copied into each `ChoiceRecord`; `gpuTime` sets device, workload (shapes) and protocol (cases per call, rounds).
- **F6** the differential's verdict reuse (`contracts/differential.ts:188`, `REUSE_MAX = 4`) takes its bound from an option with today's default; the autotuner passes a bound that covers its alternatives, and a test shows a second `autotuneTix` on the same store re-runs no check (CPU, through `createCudaLowering`'s injectable engine).
- **F11/S2** one `median` in `src/stdlib/num/` used by `check/compare.ts` and `strategy/choose.ts` (the framework may import the stdlib only if it already does; otherwise put it in the framework's `core` and say why).
- **F2, last:** `decision()` reports a `conforms` that returns a `CheckResult` as `proved` (method `conforms`) instead of `sampled`. Run the baselines after it: if they differ, revert F2, and report the differences exactly (which records, which fields); do not re-record anything.
Tests: each item has a test in `tests/framework/` (F1, F3, F4, F5, F6, F11) or in the domain's suite (D3, W3), and `tests/framework/c7-choose.test.mjs` still passes unchanged.
""", '- **Your tests:** as above.\n' + NUM,
 'F1–F11 must not change them; F2 may (see above). Run the check before F2 and after it.',
 '`src/framework/strategy/{chain,choose}.ts`, `src/framework/measure/`, `src/framework/contracts/differential.ts` (the reuse bound only), `src/framework/check/compare.ts` (`median`), `src/framework/passes/decision.ts` and `check/application.ts` (F2 only), `src/stdlib/num/` (`median`), `src/framework/index.ts`, `src/stdlib/index.ts`, `src/tensor/autotune.ts`, `src/query/planner.ts` (`joinPlanner` only), `src/query/reorder.ts` (`joinStep`\'s options only), `src/query/index.ts`, `tests/framework/`, `tests/tensor/autotune*.test.mjs`, `tests/query/` (only what F1 and W3 change), IRWB-137\'s `scripts/03-acceptance.mjs`. Not `src/query/{ir,evaluate,physical,normal-form,lower,rules,rules-verify}.ts`, not `src/workbench/` or `site-src/` (lane C2 owns them).'))

c2 = nogpu(qbrief('cleanup lane', 'four hours', """## Your task: lane C2, Q1 and stdlib cleanup (the census's decision C2: items D1, D2, D4, S1, F8, W1, W2, W4)
""" + W5 + """Each a behaviour-preserving move, with its test:
- **D4** one expression typing: `exprType` in `src/query/ir.ts`, used by the validator in `ir.ts`, `evaluate.ts` (`typeOf`) and `physical.ts` (`exprType`), which keep no copy; the three agree today on every corpus expression (add a test that asserts it over the corpus before you merge them, then keep it).
- **D1** `orderReaches` (`reorder.ts`) and the normal form's "row order reaches the observation" condition become one exported function in `normal-form.ts`.
- **D2** the import cycles planner ↔ lower and planner ↔ reorder: move `splitJoin`, `floatSum`, `observesRunning` (and whatever else the cycle needs) into one module that `lower.ts` and `planner.ts` import; a test (or a script in your `scripts/`, run in the report) shows `src/query` has no import cycle.
- **S1** `csgCmpPairs` (DPccp's enumeration, Moerkotte and Neumann 2006) to `src/stdlib/graph/`, with its enumeration test (the chain, star, clique and cycle counts) moved to `tests/stdlib/`; `planner.ts` imports it.
- **F8** `campaign` (`src/query/rules-verify.ts:107`) runs a `CaseSemantics` over its finite domain as a differential: move it next to `CaseSemantics` in `src/stdlib/term/verify.ts`; `rules-verify.ts` imports it; `rules-evidence.json`'s fingerprints must not change (if they do, report why, do not re-record).
- **W1, W2, W4** in the workbench's plan view (`src/workbench/plan.ts`, `site-src/views.js`): estimates to three significant digits; a comparison claim names its alternatives ("`syntactic` faster than `optimizer`") instead of `faster:<hash>:<hash>` (map each observation key to its alternative's name in `plan.ts`); claim cells wrap and the certificate table scrolls inside its panel in the default layout. Tests in `tests/workbench/query.test.mjs` for W1 and W2.
""", '- **Your tests:** as above, and every existing query, stdlib and workbench test unchanged (except the moved enumeration test).\n' + NUM,
 'Moves must not change them: run the check at the end.',
 '`src/query/{ir,evaluate,physical,normal-form,reorder,lower,rules-verify}.ts` and one new module for D2, `src/query/planner.ts` (imports and the moved functions only; lane C1 changes `joinPlanner`), `src/stdlib/graph/` (new), `src/stdlib/term/verify.ts`, `src/stdlib/index.ts`, `src/workbench/plan.ts`, `site-src/views.js`, `tests/query/`, `tests/stdlib/`, `tests/workbench/query.test.mjs`, `src/framework/index.ts` (only names you import). Not `src/query/index.ts` or `joinStep`\'s options (lane C1), not `src/framework/` beyond the barrel, not `src/tensor/`.'))

lanes = [('r7-c1', c1, [('IRWB-140', 'op', 'claude')]),
         ('r7-c2', c2, [('IRWB-141', 'sm', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
BASE = sys.argv[1] if len(sys.argv) > 1 else 'r7w5-base'
cells = []
for name, text, items in lanes:
    os.makedirs(f'{P}/{name}/claude', exist_ok=True)
    open(f'{P}/{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/{name}/{item}.md', 'w').write('')
        rnd = f'{name}-{cfg}'
        key[item] = dict(task=name, config=cfg, model=model, effort=effort, round=rnd,
                         harness={'claude': 'claude-code-subagent'}.get(harness, harness))
        if harness == 'pi': key[item]['tools'] = 'read,bash,edit,write'
        if harness == 'claude':
            branch = f'{rnd}/{item.lower()}'; wt = f'{WT}/{rnd}-{item.lower()}'
            key[item].update(branch=branch, worktree=wt)
            wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}, from tag {BASE}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                    f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
            open(f'{P}/{name}/claude/{item}.md', 'w').write(wrap)
            cells.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/r7w5-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
