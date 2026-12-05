#!/usr/bin/env python3
# Round 7, wave 4b: Q-W, a generic plan view in the workbench and a `query` project kind (decision D6 (b)).
# Base r7w4b-base, tagged after 7C-2, Q-F and 7T merged, the GPU validation passed and this brief is committed. Derived from 56-.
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




NOGPU = 'Do not run `tools/cuda-remote.mjs` or any `*-gpu.test.mjs` file: this lane needs no GPU. '
def qb(*a):
    t = qbrief(*a)
    assert "GPU_RULE" in t
    return t.replace("GPU_RULE", NOGPU)

W5 = ('**What is merged at your base** (read these reports first): Q1 end to end (guide IRWB-123; lanes Q0, Q-A, Q-B, Q-D, Q-E1, Q-E2 and Q-F): `src/query/index.ts` (Q-F, IRWB-138) gives `compileQuery(source)`, `optimizeQuery(origin, options?)`, `runQuery(physical, query, db)` and `explain(result)`; `tools/query.mjs` is the CLI; the corpus is `corpus/query/{shop,uni,graph,star}/main.sql`. The logical and physical IRs have adapters (`logicalAdapter`, `physicalAdapter`); a certificate has steps (verdict, strength, method, counts), a composed relation, a correspondence and `choices` (`ChoiceRecord`s from `choose`). Read IRWB-138\'s report and guide sections 3.9 and 5 (finding 13: the workbench has no language abstraction). '
      '**Nothing else runs in this wave.** ')

qw = qb('workbench lane', 'five hours', """## Your task: lane Q-W, a generic plan view and a `query` project kind in the workbench (Q1 guide sections 3.9 option (b), 4.1 "Q-W"; decision D6 (b); finding 13)
""" + W5 + """**The view is generic, not a query view.** Add `V.plan` to `site-src/views.js`: it renders any IR artifact through its adapter, with no knowledge of `src/query`: the artifact's entities as a tree built from the adapter's ordered `dependency` relations (roots first; a node reached twice is shown once and referenced), each node labelled by the adapter's `describe` with its attributes (and an estimate column when the artifact supplies one, as a plain attribute); beside it a certificate panel listing each step (pass id, status, verdict, strength, method, counts), the composed relation, and each `ChoiceRecord` (alternatives with their costs, the winner, the comparison's evidence); selecting a node highlights the nodes the correspondence maps it to in the other revision. A view gets its data from a plain function in `src/workbench/` (testable in Node), not from `src/query` imports in `site-src`. Tix's artifacts must be renderable by the same function (a test shows it on one Tix program's schedule artifact), though Tix gets no project kind here.
**The `query` project kind.** `src/workbench/projects.ts`: `kindOf` gives `.sql` the kind `query`; `src/workbench/workbench.ts`: a project with `.sql` files compiles them with Q-F's `compileQuery` and `optimizeQuery` on the main thread (Q1 is synchronous and small; read how `.typed` projects compile and follow the same events), exposing the origin, each revision and the certificate to the view; a sample result (the first rows of `runQuery` on a generated database) is shown under the plan. Ship the four corpus schemas as built-in projects: `tools/build-site.mjs` includes `corpus/query/<schema>/` (add a minimal `project.json` per schema if the project model needs one; `main.sql` unchanged). Typed's and Candela's views and behaviour are unchanged.
**Tests:** `tests/workbench/query.test.mjs` (new): the plan-data function on a corpus query's origin and optimized revisions (every entity appears once, children in dependency order, labels from `describe`); the certificate panel's data (steps, relation, choices) equals the certificate's; the correspondence lookup maps a logical join to the physical node implementing it; a Tix schedule artifact renders through the same function; a `.sql` project compiles through the workbench and emits the same events as a `.typed` one. Report the site bundle size (`app.js`) before and after. **The coordinator checks the view in a browser after the merge:** in your report, give the steps to open a query project and the plan view in the built site (`node tools/serve-site.mjs`), and what each panel should show for `star.coast_formats`.
""", '- **Your tests:** as above, and the workbench suite (35 tests at your base) still passes.\n' + NUM,
 'A view must not change them: run the check once at the end.',
 '`site-src/views.js`, `site-src/main.js` and `site-src/dsl.js` (only to register the view and the project kind), `src/workbench/projects.ts`, `src/workbench/workbench.ts`, a new `src/workbench/plan.ts` (the view\'s data function), `src/workbench/index.ts` (exports), `tools/build-site.mjs` (the query corpus as built-in projects), `corpus/query/<schema>/project.json` (new, if needed), `tests/workbench/query.test.mjs` (new), `src/framework/index.ts` (only names you import). Not `src/query/` (report a needed change), not `src/framework/` beyond the barrel, not `src/tensor/`.')

lanes = [('r7-qw', qw, [('IRWB-139', 'am', 'codex')])]
MODEL = {'op': ('opus', 'default'), 'sm': ('gpt-6.2-sol', 'medium'), 'am': ('gpt-6.2-astra', 'medium'),
         'tl': ('gpt-6.1-terra', 'low'), 'ds-x': ('lunaroute/deepseek-4.1-flash', 'xhigh')}
for name, text, items in lanes:
    os.makedirs(f'{P}/{name}', exist_ok=True)
    open(f'{P}/{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg, harness in items:
        model, effort = MODEL[cfg]
        open(f'{P}/{name}/{item}.md', 'w').write('')
        key[item] = dict(task=name, config=cfg, model=model, effort=effort, round=f'{name}-{cfg}', harness=harness)
    json.dump(key, open(f'{T}/various/results/{name}-config-key.json', 'w'), indent=1)
print('ok')
