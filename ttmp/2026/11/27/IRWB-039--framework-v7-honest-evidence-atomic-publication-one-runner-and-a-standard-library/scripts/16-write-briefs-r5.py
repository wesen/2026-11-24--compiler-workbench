#!/usr/bin/env python3
# IRWB-068: briefs for F44, F43 and research round 5 (R-A checked backend steps, R-B e-graph, R-C tolerance
# calibration), all Claude cells (Opus, Fable), plus per-cell wrapper prompts naming each cell's worktree.
import json, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, '12-write-briefs-p4b.py')).read()
src = src[: src.index("terms = brief(")]
ns = {'__file__': os.path.join(here, '12-write-briefs-p4b.py')}
exec(compile(src, '12-write-briefs-p4b.py', 'exec'), ns)
T, P, TK, SYN = ns['T'], ns['P'], ns['TK'], ns['SYN']
GUIDE = 'ttmp/2026/11/28/IRWB-068--after-v7-adopt-the-runtime-for-incremental-checking-f44-checked-lowering-by-default-f43-and-research-round-5-checked-backend-steps-an-e-graph-tolerance-calibration/design-doc/01-intern-guide-incremental-checking-checked-lowering-a-checked-backend-equality-saturation-and-tolerance-calibration.md'
ns['DIARY'] = ns['DIARY'].replace(ns['GUIDE'], GUIDE).replace('this round, including your lane', 'this round (after v7: F44, F43 and research round 5), including your lane; the earlier guides and the v7 report it points to explain the rest')
brief = ns['brief']
brief.__globals__['DIARY'] = ns['DIARY']
RESEARCH = ('This is a research lane with two cells (Opus and Fable) working independently on the same brief; the coordinator compares them. '
            'Keep **existing pipelines, options and baselines unchanged**: new behaviour goes into a new pipeline or option. '
            'Your report states the question, the design, the measurements (with the commands that produced them), what held and what did not, and what you would do next.')

f44 = brief('framework change measured by a benchmark', 'five hours', """## Your task: F44, adopt the core runtime for incremental checking
The user approved it after IRWB-066's E1 benchmark (ticket `ttmp/2026/11/28/IRWB-066--*`): with the runtime's queries keyed by function part, checking one edit took 138, 201 and 223 ms on chess at 29, 40 and 50 functions, against 390, 493 and 817 ms today, and 684 against 18,454 ms on full Candela. IRWB-066 had moved the runtime (`runtime.ts`, `query.ts`, `records.ts`) into `src/labs/`, reading R3's gate as absolute cost; the relative reading (the advantage grows with size) is the one adopted.

1. **Back into the core:** move the runtime from `src/labs/` to `src/framework/core/` (with its tests), keeping the labs and conformance code working.
2. **On the real checking path:** the analysis manager (`src/framework/contracts/analysis-manager.ts`) answers per-function analyses through queries keyed by function part (content-addressed), with early cutoff, so an edit to one function re-checks only what depends on it. Typed's per-function analyses (`src/typed/analyses.ts`) are the first client.
3. **Measure:** re-run E1 on the real path (copy IRWB-066's benchmark into your ticket and point it at the default path), cost per edit against program size, before and after; and the corpus compile time under O2 and `speed` before and after (it must not get slower by more than the run-to-run spread).
""", '- **Your evidence:** E1 on the real path, before and after; corpus compile times; tests that an edit to one function does not recompute another function\'s analyses, and that a change that does affect another function does.',
 'This step must not change them.',
 '`src/framework/core/`, `src/framework/contracts/analysis-manager.ts`, `src/labs/` (the runtime files and their imports), `src/typed/analyses.ts`, the runtime\'s tests, and your benchmark. Not `src/typed/backend/`, `src/typed/program.ts`, `project.ts`, `src/typed/passes.ts`, `src/typed/rules/`, `src/stdlib/`, `src/workbench/` or `src/tensor/`: other lanes change those now.')

f43 = brief('framework use, measured', 'three hours', """## Your task: F43, the checked lowering on default paths
Since IRWB-061 both lowerings are cross-IR transformations on the runner, but their default entry points are *pending* applications: `lowerToImage` (`src/typed/backend/compile.ts`) records `rv32.image-agrees` as owed and `cudaSource()` (`src/tensor/index.ts`) records `tensor.cuda-meaning` as owed. `lowerImageChecked` exists and is tested, but nothing in `src/` calls it. The user approved running the check by default.

1. **Measure the cost** of `lowerImageChecked` against `lowerToImage` per corpus project at r0, O2 and `speed`.
2. **Choose the default paths** where the check runs, from the measurement. The callers of `lowerToImage` are `src/workbench/programs.ts` (around line 453), `src/workbench/candela.ts` (around 157), `tools/reference-check.mjs` (around 17; its `--o2` mode already checks with 100 cases by another route: unify it) and `tools/candela-render.mjs` (around 57); `src/typed/program.ts` and `project.ts` do not lower to images. The research tools `src/typed/attribute.ts`, `missed.ts` and `strategies.ts` also call it; leave them pending and say why in their record (other lanes own nearby files). `runTixCuda` (`src/tensor/index.ts`) runs on the GPU anyway and can check what it runs. Where the check is too slow for an interactive path, keep it pending there and say so. The guide's probe (`scripts/01-checked-lowering-cost.mjs` in the IRWB-068 ticket) measured, once on a loaded machine, 6.4 → 8.0 ms (first-steps) up to 342 → 737 ms (chess-search) after O2.
3. **Record it:** a checked lowering publishes its evidence; a path that stays pending says why in its record.
""", '- **Your evidence:** the cost table; a planted wrong image (as in IRWB-061\'s test) is caught on each default path you switched; the paths left pending and why.',
 'This step must not change them.',
 '`src/workbench/`, `tools/`, `src/tensor/index.ts`, and tests. Not `src/typed/backend/` (another lane restructures it now; call its exported functions only), `src/typed/attribute.ts`, `missed.ts`, `strategies.ts`, `src/framework/`, `src/typed/analyses.ts`, `passes.ts` or `src/tensor/contract.ts`. **You are the only agent allowed to run the `*-gpu.test.mjs` tests this round** (the GPU is remote, through `tools/cuda-remote.mjs`); run one GPU job at a time.')

ra = brief('research lane', 'five hours', RESEARCH + """

## Your task: R-A, the RV32 backend as checked machine-IR steps
Today `compileImage` (`src/typed/backend/compile.ts`, with `select.ts`, `regalloc.ts`, `coalesce.ts`, `layout.ts`, `encode.ts`) runs instruction selection, register allocation and coalescing inside one function; only the whole image is checked, by `rv32.image-agrees` (sampled, against the evaluator). A bug in allocation shows up as "the program's output differs", far from its cause.

**The question:** can each backend step be a checked transformation of its own, on a machine IR, with a validator that is small and grounded in standard theory, so that a planted bug is caught at the step that caused it and traced back to its source statement?
- A machine IR (virtual registers before allocation, physical after), with its adapter and correspondence.
- Selection: `typed.blocks` to machine code on virtual registers, checked (for example by evaluating both on the same cases, or by a per-statement translation check).
- Register allocation: virtual to physical registers, checked by a translation validator in the style of Rideau and Leroy (CompCert): the allocation is a correct renaming if no live value is overwritten, checked by a dataflow analysis over the allocated code, without trusting the allocator.
- Coalescing: removed moves were redundant.
- The composed correspondence from `typed.blocks` through the steps to the image equals today's `imageCorrespondence`.

Reach liveness and ranges only through declared `needs` (another lane changes the analysis manager's internals now). **Acceptance:** images byte-identical (the baselines); planted bugs (for example a dropped spill reload, two live values in one register, an interfering move coalesced, a wrong selection) each rejected by the validator of the step that caused it, with the failing instruction traced to its source statement; the cost of the validators against today's compile time. **Decision point:** if the validators cost more than the step they check, report it and say which ones are worth keeping.
""", '- **Your evidence:** the planted-bug table (bug, step that rejects it, traced source statement); the cost table; the design note.',
 'This step must not change them: images are byte-identical.',
 '`src/typed/backend/` (keep `lowerToImage`, `lowerImageChecked` and `imageCorrespondence` signatures; another lane calls them), new modules under `src/typed/backend/`, framework additions only if a domain-independent piece is missing (say why), and tests. Not `src/typed/program.ts`, `project.ts`, `src/workbench/`, `src/typed/analyses.ts`, `src/framework/core/` or the analysis manager.')

rb = brief('research lane', 'five hours', RESEARCH + """

## Your task: R-B, an e-graph over value trees with verified rules (BACKLOG A1)
Typed's rewrite rules (`src/typed/rules/`: `simplify`, `fold`, `identities`; their evidence in `verify.ts`; matching through `src/stdlib/term` since IRWB-060) are applied greedily, one rule at a time, so the result depends on the order and a locally worse step that enables a better one is never taken.

**The question:** does equality saturation (an e-graph with congruence closure; egg, Willsey et al.; Tate et al.) over Typed's value trees, with the verified rules, and extraction by an RV32 cost model, beat today's simplify and fold on executed instructions? And what share of the value edits can carry proofs?
- The e-graph and saturation: in the library (`src/stdlib/term/` or a new `src/stdlib/egraph/`) only if it gets a second client (Tix's expression signature `exprSig` could be one), per the library's admission rule; otherwise in `src/typed/egraph.ts`, written domain-independently so it can move later. Effectful or trapping values (`hasEffect`, `isPure` in `src/typed/analyses.ts`) are opaque leaves: an e-graph assumes referential transparency.
- A Typed pass that builds an e-graph per value tree, saturates with the verified rule tables (with a budget), and extracts by a cost model of the RV32 lowering; its edits and derivations recorded as usual (each extracted rewrite cites its rules).
- **A new pipeline** (for example `O2+egraph`, and one on `speed`): existing pipelines unchanged.
- **Proofs without downloaded code:** no z3 or other downloaded solver. The 70 rules' recorded evidence is 16 proof, 6 exhaustive, 8 reduced-width plus argument and 40 by construction (none only sampled; BACKLOG A1 is out of date). Use it, or write a small decision procedure where a new rule needs one; report the share of value edits backed by each kind of evidence.

**Measure:** executed instructions (seed 7/10 and held-out 1103/20, as the corpus measurements do) against O2 and `speed`; compile time; the share of value edits by evidence kind. **Decision point:** if extraction does not beat simplify and fold, report why (which rules, which shapes).
""", '- **Your evidence:** the instruction table against O2 and `speed`; compile time; the evidence-kind table; the meaning checks pass on every corpus project under the new pipeline.',
 'This step must not change them: the new pipeline is not among r0, O2 and `speed`.',
 '`src/stdlib/term/` or a new `src/stdlib/egraph/`, `src/stdlib/index.ts`, a new `src/typed/egraph.ts` (or similar), additions only to the pass registry and the pipeline table (`src/typed/passes.ts`, `src/typed/strategy.ts` or wherever `PIPELINES` lives), `src/typed/rules/` (additions for proofs), and tests. Not `src/typed/backend/`, `src/typed/analyses.ts`, `program.ts`, `project.ts`, `src/framework/` or `src/tensor/`.')

rc = brief('research lane', 'five hours', RESEARCH + """

## Your task: R-C, tolerance calibration with mutants (BACKLOG T4, with F15)
Tix's `split-sum` reassociates a sum, so its meaning gate accepts results within a tolerance (`src/tensor/contract.ts`; the bound is the fixed `|c − r| ≤ 2e-6 + 2e-5·|r|` of BACKLOG F15, checked against the origin's f64 on sampled cases). A tolerance loose enough to accept legal reassociation may also accept real bugs.

**The question:** which bug classes hide inside the tolerance, and how does the miss rate depend on the tolerance and on the number of cases?
1. **Mutants:** mutants of the Tix passes and of the lowered programs by bug class (for example a dropped term, a duplicated term, an off-by-one index or extent, a wrong operator, a sign error, a swapped accumulator), applied to the corpus programs.
2. **Miss rate** per class, against the current bound and the number of cases.
3. **F15:** replace the fixed bound by one derived from the computation (a running first-order error bound in the style of Higham's analysis of summation), or add "inconclusive when the origin itself fails the bound"; treat identical non-finite values as agreeing. Every pass the gate accepts today on the corpus must still be accepted.
4. Measure the miss rate again under the new rule.

CPU only: the gate runs against the interpreter. Do not run the GPU tests.
""", '- **Your evidence:** the mutant table (class, count, miss rate before and after, at each case count); the corpus acceptance unchanged; the derivation of the bound in the design note.',
 'This step must not change them: every accepted revision stays accepted.',
 '`src/tensor/contract.ts`, `src/tensor/evaluate.ts` (to compute a running error bound next to the f64 reference), the tolerance code it uses, `src/tensor/passes.ts` only where the gate is configured, mutant generators under `tests/tensor/` and your ticket\'s `scripts/`, and tests. Not `src/tensor/index.ts`, `cuda-*.ts`, `schedule.ts`, `src/framework/` or `src/typed/`.')

lanes = [('f44', f44, [('IRWB-069', 'fa')]), ('f43', f43, [('IRWB-070', 'op')]),
         ('ra', ra, [('IRWB-071-A', 'op'), ('IRWB-071-B', 'fa')]),
         ('rb', rb, [('IRWB-072-A', 'op'), ('IRWB-072-B', 'fa')]),
         ('rc', rc, [('IRWB-073-A', 'op'), ('IRWB-073-B', 'fa')])]
POLICY = open(f'{P}/developer-instructions-v4.md').read()
WT = '/home/manuel/code/wesen/2026-11-24--compiler-workbench/.claude/worktrees'
out = []
for name, text, items in lanes:
    os.makedirs(f'{P}/{name}/claude', exist_ok=True)
    if name == 'f43':
        text = text.replace('Do not run the full suite (`npm test`) and do not run the `*-gpu.test.mjs` files: other agents share this machine, and the coordinator runs the GPU suite at merge.', 'Do not run the full suite (`npm test`): other agents share this machine. You may run the `*-gpu.test.mjs` files (see Scope).')
        assert 'You may run the `*-gpu.test.mjs` files' in text
    open(f'{P}/{name}/common.md', 'w').write(text)
    key = {}
    for item, cfg in items:
        model = {'op': 'opus', 'fa': 'fable'}[cfg]
        branch = f'r5-{name}-{cfg}/{item.lower()}'
        wt = f'{WT}/r5-{name}-{cfg}-{item.lower()}'
        key[item] = dict(task=name, config=cfg, model=model, effort='default', branch=branch, worktree=wt, harness='claude-code-subagent')
        wrap = (f'You are an implementation agent. Your git worktree is {wt} (branch {branch}). Run every command in it (start every command with `cd {wt} && `), and change files only there. The task follows. Your final message is the one it specifies.\n\n'
                f'## Standing instructions\n{POLICY}\n\n## The task\n' + text.replace('<ID>', item))
        open(f'{P}/{name}/claude/{item}.md', 'w').write(wrap)
        out.append(f'{item}\t{model}\t{branch}\t{wt}\t{P}/{name}/claude/{item}.md')
    json.dump(key, open(f'{T}/various/results/r5-{name}-config-key.json', 'w'), indent=1)
open(f'{T}/various/results/r5-cells.tsv', 'w').write('\n'.join(out) + '\n')
print('\n'.join(out))
