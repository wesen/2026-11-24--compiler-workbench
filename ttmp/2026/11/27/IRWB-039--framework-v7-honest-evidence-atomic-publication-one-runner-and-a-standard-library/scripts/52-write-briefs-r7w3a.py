#!/usr/bin/env python3
# Round 7, wave 3a: 7B-P the port of named parts of the other 7B cell into the merged one (blind review); Q-E2 the
# query cost model and planners. Base r7w3a-base, tagged after wave 2 merged and these briefs are committed. Derived from 46-write-briefs-q1w0.py; T7 lanes
# get the T7 guide in their diary paragraph (DIARY is swapped per brief).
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
               'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: the coordinator runs the GPU suites at merge. '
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



RV = 'ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/scripts/review-7b'
W2 = ('**Wave 2 has merged:** lane 7B from cell IRWB-131-B (`choose`, `bind`, `ChoiceRecord`, `Certificate.choices`, `strategy/choose.ts`; its ticket `ttmp/2026/12/01/IRWB-131-B--*`), chosen by a blind review over IRWB-131-A (`' + RV + '/90-review.md`); Q-E1 (IRWB-133: `src/query/physical.ts`, `execute.ts`, `lower.ts` with the planners `naive` and `rule`); Q-D (IRWB-132: `src/query/rules.ts`, `passes.ts`, `rules-verify.ts`). Read the reports of the lanes your work touches. '
      '**Wave 3a runs two lanes** (7B-P, Q-E2), which share no file except `src/framework/index.ts`. ')

bp = tbrief('framework port lane', 'three hours', """## Your task: lane 7B-P, port the reviewed parts of IRWB-131-A into the merged `choose` (IRWB-131-B)
""" + W2 + """The review (`""" + RV + """/90-review.md`; its probes `02-probes.mjs` and the cross-run tests `03-*`, `04-*` in the same directory) recommends six ports from IRWB-131-A's branch (`r7-7b-op/irwb-131-a`, commit f215a59; read it with `git show f215a59:<path>`; its ticket is on that branch) into the merged code. Do exactly these, each with the review's test brought along:
1. **Fused prefix discharge** (review defect Y2, probe D6): port `discharge()` and its call in `runChain`'s `choose` branch, so the prefix is checked and a refusal stops the run before any alternative runs or is measured. Keep the records held and do not publish at the `choose` (do **not** port `lastPrepared.publish(held)` or its `Publication`: that is IRWB-131-A's defect X1, which breaks fused atomicity). Bring IRWB-131-A's L7 tail.
2. **Pending with a refused incumbent** (Y1, D5): port the `usable`/`owed`/`pending` logic of IRWB-131-A's `runChoose` into `runChoice`: run every alternative and continue from the first that has a result. Bring the pending test.
3. **Names** (Y4): `namesOf` (distinct, nonempty) in `choose()` and `runChoice`. Bring the drivers tail.
4. **Exact margin** (Y3): the margin handling of IRWB-131-A's exact branch in `decide`, passing `margin` to `compareExact`; the L6 test with margin 0.
5. **The record** (Y5): `ChoiceRecord.incumbent` is the first *accepted* alternative; each refused entry keeps `refused` (phase and id). Bring the refusals test with its three orders.
6. **API** (Y6): `bind` takes `Omit<StepOptions, 'params'>`; `strategy/index.ts` exports `decide` and `rank`.
Also bring IRWB-131-A's tests the review lists as already passing (L5 both cost kinds, sampled L7 record equality, the input-dependent `Proposer`, `bind` inside an alternative, the store head and loser assertions). **And one coordinator decision:** a sampled `choose` is allowed under `runSync` when `ctx.pending` is set (nothing is measured; a printer like Tix's `cudaSource` runs such a term); add a test. Fix Y7 (losers' records rolled back twice) if the port does not already. Rerun the review's `02-probes.mjs` against your `dist/` and report each probe's result.
""", '- **Your tests:** `tests/framework/c7-choose.test.mjs` with the ported tests; every other test unchanged.\n' + NUM,
 'No existing term contains a `choose`: the baselines cannot move. Run the check at the end.',
 '`src/framework/strategy/chain.ts`, `src/framework/strategy/choose.ts`, `src/framework/strategy/index.ts`, `tests/framework/c7-choose.test.mjs`. Not any other file.')

qe2 = qbrief('new-domain planner lane', 'five hours', """## Your task: lane Q-E2, statistics, the cost model and the planners (Q1 guide section 3.6 and section 4.1 "Q-E2"; decision D7)
""" + W2 + """Create `src/query/cost.ts` (the cardinality estimate of 3.6 as a framework analysis via `defineAnalysis`, cached by revision; the cost table of 3.6 in rows touched, predicting the number `execute(...).work` reports), `src/query/planner.ts` (DPccp over connected subsets for blocks of up to 10 tables, bushy trees, cross products only for a disconnected join graph; the greedy fallback above 10; per-node operator choice by the cost table), `src/query/reorder.ts` (`joinOrder` as a framework `decision` as 3.6 sketches: `eligible` checks every tree covers its block, `prepare` rebuilds the blocks with conjuncts at the lowest covering join, `conforms`; `joinStep`), and add the `'cost'` planner to `src/query/lower.ts` beside `naive` and `rule` (you own `lower.ts` this wave; read Q-E1's report first: the planner's choice is recorded in the step's result report, and the native derivation supports one correspondence label).
**From wave 2's reports:** the binder's sort keys name every output column (Q-D checked it), so a reordering under a sort is provable by the normal form; Q-D added side conditions to the guide's rules under strict errors (R4 as the guide states it is unsound for an empty grouping): a reordering must not move an expression that can raise onto rows it was not evaluated on, and must say how it meets that.
Tests `tests/query/planner.test.mjs` (on blocks of up to 5 tables the dynamic program's estimated cost equals the minimum over every join tree enumerated by brute force; no cross product on connected blocks; the greedy fallback valid), `reorder.test.mjs` (every corpus query's reordering accepted and proved by the normal form; an ineligible plan refused), and a report, not an assertion: estimated cost against counted work per corpus query (a script in your ticket's `scripts/`).
""", '- **Your tests:** as above.\n' + NUM,
 'A new domain cannot change them; run the check once at the end.',
 '`src/query/cost.ts`, `planner.ts`, `reorder.ts`, the two new test files (all new), `src/query/lower.ts` (the `cost` planner only), `src/framework/index.ts` (only names you import). Not `rules.ts`, `passes.ts`, `contract.ts`, `observe.ts`, `execute.ts` (report a needed change).')

lanes = [('r7-7bp', bp, [('IRWB-134', 'sm', 'codex')]),
         ('r7-qe2', qe2, [('IRWB-135', 'op', 'claude')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
BASE = sys.argv[1] if len(sys.argv) > 1 else 'r7w3a-base'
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
open(f'{T}/various/results/r7w3a-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
