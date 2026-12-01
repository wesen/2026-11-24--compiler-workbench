#!/usr/bin/env python3
# Round 7, wave 6: Q-G, Q1's completion (Opus Agent): the lowering as a plain bind, a strategy per query, the work
# cost's provenance, and a measured-time cost. Base r7w6-base, tagged after this brief is committed. Derived from 60-.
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




NOGPU = 'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: this lane is CPU only. '
def nogpu(t):
    assert "GPU_RULE" in t
    return t.replace("GPU_RULE", NOGPU)
CENSUS = 'ttmp/2026/12/01/IRWB-122--round-7-t7-autotuning-tix-schedules-by-measured-gpu-cost-choose-and-bind-on-the-chain-evidence-for-a-measured-comparison/various/07-census.md'
W6 = ('**Q1 is merged end to end at your base:** `src/query/` (parser, binder, logical and physical IRs, reference semantics, rules and passes, cost model, DPccp planner, `joinOrder` decision, `query.lower`, the pipeline `src/query/index.ts` with `optimizeQuery`, `runQuery`, `explain`), `tools/query.mjs`, the corpus `corpus/query/{shop,uni,graph,star}`, the plan view (`src/workbench/plan.ts`). The framework has `choose`, both forms of `bind`, `Decider.needs`, `exactCost`, `sampledCost`, `replayChoice`, `identityCertificate`. **Read first:** the Q1 coordinator diary steps 7–10 (`ttmp/2026/12/01/IRWB-123--*/reference/01-diary.md`), the reports of IRWB-138 (Q-F), IRWB-140 (C1, its W3 section and "Left out, and Later") and IRWB-141 (C2), and the census `' + CENSUS + '` (item D6). '
      '**Nothing else runs in this wave.** ')

qg = nogpu(qbrief('domain lane with framework touches', 'six hours', """## Your task: lane Q-G, Q1's completion (four items; a design note first, committed before code)
""" + W6 + """
1. **The lowering as a plain `bind`.** Today `optimizeQuery` lowers the reordered module with the dependent form `bind(costPlanner, (choice, input) => lowerStep(...))`, because `query.lower`'s relation (`exact`, or `within` when a hash aggregate sums FLOATs in arrival order) is fixed when `lower(mode)` is constructed, and its `eligible` refuses a choice of the other mode. Make the lowering take the decided `PhysicalChoice` as its parameter and claim the relation that choice requires, so the step is `bind(costPlanner, lowering)`. If the framework cannot express a relation that depends on the step's parameter, decide in the design note between (a) a framework addition from standard theory (a transformation's claimed relation as a function of its parameters, checked by the same obligations) and (b) keeping the dependent form, and say why; (a) needs a framework test and must leave Typed's and Tix's behaviour unchanged.
2. **A strategy per query (census D6).** `choose('query.strategy', …)` picks one strategy for the whole module: on `star` under counted work it picked `syntactic` for every query although several queries had cheaper `optimizer` plans (IRWB-138's report, the per-query table). Queries in a module are independent, so choose per query. Design it in the note: e.g. optimize each query as its own single-query module and assemble the physical module and the certificates, or a framework combinator that runs a term over the independent parts of an artifact and composes the parts' certificates (the term-level counterpart of `byParts` for checks). Prefer the framework combinator if it is standard and small; either way, the result must still carry, per query, the relation, the evidence and a `ChoiceRecord`, and `explain`, `tools/query.mjs` and the plan view (`src/workbench/plan.ts`, `workbench.ts`, `site-src/views.js`) must show them. Report the per-query choices and the module totals under both costs on all four schemas against today's module-level choice.
3. **Provenance for the work cost.** `exactCost('query.work', …)` records nothing about its sample database; give it `provenance` (generator, seed, row counts per table, scale) so a `ChoiceRecord` says what the work was counted on.
4. **A measured-time cost.** Add `cost: 'time'`: a `sampledCost` that times `execute` of each candidate physical plan on the sample database (interleaved rounds, the framework's sessions and looks, as `gpuTime` does for Tix), so the same `choose` and statistics serve both clients. A sampled `choose` runs under `run`, not `runSync` (or under `runSync` only with `pending`), so add an async entry (`optimizeQueryAsync` or an option) without changing the synchronous one. Report on the corpus where time, work and the estimate agree and where they do not, with the comparisons' verdicts (expect `unknown` on small plans: guide 3.6's probe 05 found wall-clock noise below about 64×64 rows), and keep the generated sample database at the size the work cost uses.
**Tests:** each item has tests in `tests/query/` (and `tests/framework/` for any framework addition, `tests/workbench/query.test.mjs` for the view's per-query data): the plain-`bind` lowering keeps every corpus certificate's relation and evidence strengths (compare with the base, as C1's W3 test does); per-query choice is never worse per query than the module-level choice under an exact cost, deterministic, and replayable with `replayChoice`; the time cost's records replay; the CLI's `--cost time` runs.
""", '- **Your tests:** as above.\n' + NUM,
 'A new domain must not change them: run the check before and after any framework change, and at the end.',
 '`src/query/` (any file), `tools/query.mjs`, `tests/query/`, `src/workbench/plan.ts`, `src/workbench/workbench.ts`, `site-src/views.js` (per-query data only), `tests/workbench/query.test.mjs`, `src/framework/strategy/chain.ts` and `src/framework/passes/` (only for items 1 and 2, with the design note\'s reasons and a framework test), `src/framework/index.ts`, `tests/framework/` (new tests only). Not `src/tensor/`, not `src/typed/`.'))

lanes = [('r7-qg', qg, [('IRWB-142', 'op', 'claude')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
BASE = sys.argv[1] if len(sys.argv) > 1 else 'r7w6-base'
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
open(f'{T}/various/results/r7w6-claude-cells.tsv', 'w').write('\n'.join(cells) + '\n')
print('ok', len(cells), 'claude cells')
