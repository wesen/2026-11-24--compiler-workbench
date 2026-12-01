#!/usr/bin/env python3
# Round 7, wave 4a: Q-F, the query pipeline with `choose`, the CLI and a corpus where joins reorder. Runs beside wave 3b
# (7C-2, 7T: src/tensor only). Base r7w4a-base, tagged after Q-E2 merged and these briefs are committed. Derived from 54-.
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




NOGPU = 'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: another lane has the GPU in this wave. '
def qb(*a):
    t = qbrief(*a)
    assert "GPU_RULE" in t
    return t.replace("GPU_RULE", NOGPU)

W4 = ('**What is merged at your base** (read these reports first): the front end, binder and reference semantics (Q0, Q-A, Q-B), the rules and rewrite passes (Q-D, IRWB-132; `REWRITE_PASSES` in `src/query/passes.ts`), the physical IR, executor and lowering (Q-E1, IRWB-133; `lowerStep(m, planner)` in `lower.ts`, planners `naive`, `rule`, and Q-E2\'s `cost`, now the default), and the statistics, cost table and join planner (Q-E2, IRWB-135; `joinStep()` in `reorder.ts`, built with `bind`, deciding the join order on the step\'s actual input, proved by the normal form). From IRWB-122: `choose(id, alternatives | proposer, cost, options?)` and `bind(decider, t)` (`src/framework/strategy/chain.ts`), `Cost` and `exactCost(id, version, unit, value)` (`src/framework/measure/cost.ts`); an exact cost picks the least value, ties to the earlier alternative, margin 0 unless given, evidence `proved`; `ChoiceRecord`s are in `Certificate.choices`. A `Proposer` (`{ id, version, alternatives(current) }`) builds the alternatives from the current artifact, which you need because `lowerStep` takes the module. Read IRWB-135\'s report, its finding 1 (a `Decider` cannot read the run\'s analysis manager) and its cost-against-work table. '
      '**Wave 4a runs beside wave 3b** (7C-2, 7T), which touch only `src/tensor/`, `tools/cuda-remote.mjs` and `src/framework/index.ts`; a one-line conflict in the barrel is the coordinator\'s. ')

qf = qb('domain lane', 'five hours', """## Your task: lane Q-F, the query pipeline, its certificate, the CLI, `choose` among strategies, and a corpus where joins reorder (Q1 guide sections 3.6, 3.9 option (a), 4.1 "Q-F", 6; decisions D6 (a), D7)
""" + W4 + """**Part 1, the corpus first (commit it before Part 2).** Q-E2 found that only one of the 30 corpus queries (`uni.department_load`) is reordered: four of `uni`'s five tables have no `STATS`, and the other schemas join few tables. Acceptance item 7 of the guide needs at least five. (a) Add `STATS` lines for `students`, `courses`, `departments` and `offerings` in `corpus/query/uni/main.sql`, with values consistent with `enrollment`'s (4,000 students, 60 courses); change no query. (b) Add a schema `corpus/query/star/main.sql`: a fact table and at least five dimension tables (some with a further dimension of their own, a snowflake), `STATS` for every table with skewed sizes, and at least ten queries joining three to six tables, written in a FROM order the planner should change (a large table first, a selective dimension last), with selections on dimensions, grouping, `ORDER BY` with tie-break keys and one `LIMIT`. Every construct must be one the binder accepts today; no arithmetic in join conditions in at least eight of them (Q-E2's `blocksOf` refuses to reorder a block whose conjuncts contain arithmetic). Add `'star'` to the schema lists of `tests/query/parser.test.mjs`, `passes.test.mjs`, `rules.test.mjs`, `planner.test.mjs`, `reorder.test.mjs` (that one-word change only) and to any test that reads every schema; if an existing test then fails or takes more than twice as long, report it and why. Record in your report which queries are reordered (at least five across the corpus), with `scripts/` output.
**Part 2, the pipeline.** Create `src/query/index.ts`: `compileQuery(source)` (parse, bind, the origin artifact), `optimizeQuery(origin, options?)`, `runQuery(physical, query, db)`, `explain(result)` (each revision as an algebra tree with `print.ts`, the certificate's steps, relation and evidence, each `ChoiceRecord`, estimated costs). The optimizer is one chain term run with `runSync`: `seq(` the rewrite passes as attempted steps, then a `choose('query.strategy', proposer, cost)` over the guide's three strategies (3.6, "Where `choose` enters"): `optimizer` = `joinStep()` then `lowerStep(m, 'cost')`; `syntactic` = `lowerStep(m, 'cost')` on the rewritten plan, the binder's join order; `naive` = `lowerStep(m, 'naive')`. The default cost is the estimated cost of the physical plan (`planCost`, Q-E2's `cost.ts`), an `exactCost`; `options.cost` may instead be counted work, `execute(...).work` summed over the module's queries on one database generated at the catalog's statistics (`generate.ts`; a fixed seed, so it is deterministic). The certificate's relation is `exact('query.result', 'origin')` or the `within` relation where a float sum is observed in arrival order, as Q-E1's lowering already gives; the choice must not change the evidence's strength. Export from `src/framework/index.ts` exactly the framework names you import (`choose` and `exactCost` are not there yet).
**Part 3, the CLI.** `tools/query.mjs <file.sql> [--cost estimate|work] [--query name] [--rows n]`: prints every revision, the certificate summary, the `ChoiceRecord`s with each alternative's cost, and the result of each query on a generated sample database (at most `--rows` rows printed). It imports from `dist/`.
**Tests:** `tests/query/corpus.test.mjs`, the guide's section 6 items 5–8 over every schema: every corpus query optimizes under a certificate whose evidence `holds`, origin the bound plan and result the physical plan; the optimized plan agrees with the unoptimized one (`observe.ts`'s outcomes, `exact` or `within` as the relation says) on 100 generated databases per query, and on every exhaustive small database for the queries over at most two tables; the chosen plan's estimated cost is at most the binder's plan's (with the estimated cost this is `choose`'s guarantee: assert it); the choice is deterministic (two runs, identical `ChoiceRecord`s); at least five queries are reordered. The same agreement on 1,000 databases per query goes in a ticket script with its output recorded, not in the suite. And a report table, not an assertion: per query, the strategy chosen under each cost, its estimate and its counted work on a database at the catalog's size, scaled down where needed (state the scale), and the cases where `work` and `estimate` choose differently.
""", '- **Your tests:** as above.\n' + NUM + ' And the query suite\'s run time before and after.',
 'A new domain must not change them: run the check after the change and at the end.',
 '`src/query/index.ts` (new), `tools/query.mjs` (new), `tests/query/corpus.test.mjs` (new), `corpus/query/uni/main.sql` (`STATS` lines only), `corpus/query/star/main.sql` (new), the schema lists of the five query tests named, `src/framework/index.ts` (only names you import). Other `src/query/` files only for a defect you find, each named in the report with the failing case; not `src/framework/` beyond the barrel, not `src/tensor/`, not `site-src/` or `src/workbench/` (lane Q-W follows you).')

lanes = [('r7-qf', qf, [('IRWB-138', 'sm', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
BASE = sys.argv[1] if len(sys.argv) > 1 else 'r7w4a-base'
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
print('ok', len(cells), 'claude cells')
