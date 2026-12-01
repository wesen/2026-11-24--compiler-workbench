---
Title: The compiler API, from a rule to a pipeline
Ticket: IRWB-122
DocType: reference
Topics: [framework, compiler, query, tensor]
Summary: How passes, decisions and lowerings are written on the IR framework, and how chain terms compose them into Q1's optimizer and Tix's schedule and autotuner. The code is quoted from the source at r7-done.
---

# The compiler API, from a rule to a pipeline

Every optimization in the workbench is written with the same few framework constructs, and each construct carries
its own correctness claim. A **transformation** maps one revision of an IR to a candidate and declares the
**relation** the candidate must keep (for example "same query result as the origin"). Its **obligations** are the
checks that decide that relation. A **decision** is a transformation whose parameter is proposed by untrusted code
and validated before it is applied. **Terms** (`step`, `seq`, `attemptStep`, `bind`, `choose`) compose these into
a pipeline. `run` or `runSync` executes a term and returns a **certificate**: the steps, the composed relation, the
evidence for each step, the correspondence from output entities back to input entities, and every choice made on
the way.

The code below is quoted from the source at `r7-done`, with lines omitted where marked. It goes bottom-up through Q1
(the relational query language): a rewrite rule, a pass built from a rule table, a decision, a cross-IR lowering,
and the optimizer term. Tix (the tensor language) then uses the same vocabulary for its schedule and its autotuner.

| Construct | What it is | Where it appears below |
|---|---|---|
| `transformation({...})` | a pass: IR, adapter, `writes`, `relation`, `prepare`, `obligations` | Q1 rewrite passes, Tix split-k |
| `transformation({ from, to })` | a cross-IR pass (a lowering) | `query.lower` |
| `decision({...})` | a pass whose parameter is proposed elsewhere: `eligible`, `prepare`, `conforms` | `query.join-order` |
| `Decider` | the untrusted proposer, with declared analysis `needs` | `joinPlanner`, Tix's schedule deciders |
| `step(t, options)` | a transformation in a term, with its relation, observation and parameters | everywhere |
| `seq(...)`, `attemptStep(...)` | sequence; a step whose refusal is tolerated | Q1 rewrites, `optimizeTix` |
| `bind(decider, t)` | a step whose parameter the decider computes from the step's actual input | `joinStep`, `scheduleTerm` |
| `bind(decider, (value, input) => step)` | the dependent form: the decided value chooses the whole step | (available; Q1 no longer needs it) |
| `claims` on a transformation | the relation one application claims, from its input and parameters; must refine the declared relation | `query.lower` |
| `eachPart(parts, term)` | run a term on each independent part; product relation, conjoined evidence | Q1's per-query choice |
| `choose(id, alternatives, cost)` | checked alternatives, compared by an exact or a measured cost | Q1 strategies, the Tix autotuner |
| `run` / `runSync` | execute a term; returns an outcome with a certificate | both pipelines |

## 1. A rewrite rule (Q1, `src/query/rules.ts`)

A rule is data: a pattern (`lhs`), side conditions (`where`), the kind of edit it makes (`relation`) and a
`rewrite` function. This is R2, selection pushdown through a join, written once for both sides:

```ts
const pushJoin = (
  side: 'left' | 'right',
  where: readonly Guard[] = [{ colsOf: side }, { safe: 'pred' }, { safe: 'cond' }],
): QueryRule => ({
  name: `push-selection-join-${side}`,
  version: '1',
  lhs: select({ op: 'join', args: [v('E'), v('F')] }),
  where,
  relation: 'modified',
  rewrite(b, m) {
    const j = m.inputs[0];
    const [E, F] = [b.get('E')!, b.get('F')!];
    const pushed = term(m.id, m.node, [side === 'left' ? E : F]);
    return term(j.id, j.node, side === 'left' ? [pushed, F] : [E, pushed]);
  },
});
/** R2: σ_p(E ⋈_c F) → σ_p(E) ⋈_c F when p reads only E's columns; p and c safe. */
export const PUSH_SELECTION_JOIN_LEFT = pushJoin('left');
/** R2, mirrored: σ_p(E ⋈_c F) → E ⋈_c σ_p(F) when p reads only F's columns; p and c safe. */
export const PUSH_SELECTION_JOIN_RIGHT = pushJoin('right');
```

Because a rule is a value, a mutant is a one-line spread that drops a side condition. The rule verification uses
these mutants to show that its checks catch a broken rule:

```ts
/** Guide 3.7's mutant: R2 without its side condition (a selection pushed left whatever it reads). */
export const PUSH_SELECTION_JOIN_UNGUARDED: QueryRule = {
  ...pushJoin('left', [{ safe: 'pred' }, { safe: 'cond' }]),
  name: 'push-selection-join-left/mutant-unguarded',
};
```

Removing a node is a rule whose `rewrite` returns its input term:

```ts
/** R7: σ_TRUE(E) → E. */
export const DROP_TRUE_SELECTION: QueryRule = {
  name: 'drop-true-selection',
  version: '1',
  lhs: select(v('E')),
  where: [{ trueSelection: true }],
  relation: 'removed',
  rewrite: b => b.get('E')!,
};
```

## 2. A pass from a rule table (Q1, `src/query/passes.ts`)

A pass is a framework `transformation`. The rule engine (`rewriteInnermost`, from the stdlib's term library) runs
the table to a fixpoint. Each rule firing becomes one **derivation step** naming the entities it consumed and
produced, and the framework computes the pass's correspondence from those steps. The pass declares one relation for
every query of the module, `exact('query.result', 'origin')`, and one obligation, `resultKept`:

```ts
function queryPass(id, description, rewrite): Transformation<LogicalModule> {
  return transformation<LogicalModule>({
    id,
    version: '1',
    description,
    ir: LogicalIR,
    adapter: logicalAdapter,
    writes: WRITES,
    relation: exact('query.result', 'origin'),
    prepare({ before }) {
      const steps: DerivationStep[] = [];
      const queries = before.value.queries.map(q => {
        const r = rewrite(q, before.value.catalog);
        const entity = (n: string) => `${q.name}/${n}`;
        for (const f of r.firings)
          steps.push({
            by: { rule: f.rule, table: 'query' },
            consumes: f.consumes.map(entity),
            produces: f.produces.map(entity),
            premises: [],
            relation: f.relation,
          });
        return r.query;
      });
      if (!steps.length) return { native: before.value };          // nothing fired: `unchanged`
      return {
        native: { ...before.value, queries },
        derivation: makeDerivation(id, steps),
        edits: steps.length,
      };
    },
    obligations: { ensures: [resultKept] },
  });
}

const ruleTablePass = (id, description, rules, driver) =>
  queryPass(id, description, (q, catalog) => rewriteQuery(q, catalog, rules, driver));

export const normalizePass = ruleTablePass(
  'query.normalize', 'fold predicates and split conjunctions (R7, R1)', NORMALIZE_RULES, 'innermost');
export const pushSelectionsPass = ruleTablePass(
  'query.push-selections', 'push selections below joins, aggregates, projections and sorts (R2–R6)', PUSH_RULES, 'innermost');
// … pruneColumnsPass (R8), removeDistinctPass (R9)

export const REWRITE_PASSES = [normalizePass, pushSelectionsPass, pruneColumnsPass, removeDistinctPass];
```

The obligation is where the correctness claim is decided. `resultKept` checks each query separately. It first asks
the SPJ normal form, which **proves** that two plans are equal when they have the same scans and conjuncts. When the
normal form cannot decide, it falls back to a differential test on generated databases, which is **sampled**
evidence:

```ts
export const resultKept: Check<QueryApplication> = byParts('query.result', queryNames, {
  id: 'query.result.kept',
  version: '1',
  run: ([app, q]) => firstDecided(`query.result/${q}`, spjNormalFormOf(q), agrees(q, modeOf(app))).run(app),
}, 'query');
```

## 3. A decision and its decider (Q1, `src/query/reorder.ts`, `planner.ts`)

Join ordering searches a large space with a dynamic program, DPccp. The framework does not trust that search. The
planner only *proposes* a join tree per block, and the `decision` validates the proposal (`eligible`), applies it
(`prepare`) and confirms the result realizes it (`conforms`):

```ts
export const joinOrder = decision<LogicalModule, JoinOrders>({
  id: 'query.join-order',
  version: '1',
  description: 'reorder the joins of each SPJ block, every conjunct at the lowest join covering it',
  ir: LogicalIR,
  adapter: logicalAdapter,
  writes: { entities: ['join', 'select'], relations: ['contains', 'input'] },
  eligible: validPlan,                       // every block's leaves exactly once, block reorderable
  prepare(m, plan) {
    const { module, steps } = rebuild(m, plan);
    if (!steps.length) return { native: m };
    return { native: module, derivation: makeDerivation('query.join-order', steps), edits: steps.length };
  },
  conforms: realizes,                        // the candidate's block trees are the plan's
});
```

The proposer is a `Decider`. It declares the analysis it reads (`needs`). The chain computes that analysis through
the run's analysis manager, so the estimates are cached by revision:

```ts
export function joinPlanner(options = {}): Decider<LogicalModule, JoinOrders, { cardinality: typeof cardinality }> {
  return {
    id: 'query.join-order.dpccp',
    version: '1',
    needs: { cardinality },
    decide: (a, { cardinality }) => planJoins(a.value, cardinality, options),
  };
}
```

`bind` puts the two together. The decider runs on the step's actual input, which is the plan *after* the
rewrites. Its proposal is recorded in the step's report. The step claims `exact('query.result', 'origin')`:

```ts
export function joinStep(options: JoinStepOptions = {}) {
  return bind(options.decider ?? joinPlanner(), joinOrder, {
    relation: exact('query.result', 'origin'),
    also: [resultKept],
  });
}
```

## 4. A lowering across IRs (Q1, `src/query/lower.ts`)

A lowering is a transformation with a `from` IR and a `to` IR. Its relation is stated on the observation both IRs
share, `query.result`. Which relation one application keeps depends on its parameter, the physical operator choice:
the result is `exact` unless a hash aggregate sums FLOATs in arrival order, in which case it is only `within` the
running-sum bound. The transformation declares the weaker relation and states, per application, the one it claims
(`claims`). The framework requires the claim to refine the declared relation, and the obligation checks the claim:

```ts
export const lower = transformation<LogicalModule, PhysicalModule, {}, PhysicalChoice>({
  id: 'query.lower',
  version: '2',
  description: 'Choose physical operators and enforce their input orders',
  from: { ir: LogicalIR, adapter: logicalAdapter },
  to: { ir: PhysicalIR, adapter: physicalAdapter },
  relation: RUNNING,                                         // within('query.result', 'query.sum-running/binary64')
  claims: ({ before, params }) =>
    invalid(before.value, params) || modeFor(before.value, params) === 'within'
      ? RUNNING
      : exact('query.result', 'origin'),
  eligible: ({ before, params }) => {
    const reason = invalid(before.value, params);
    return reason ? { ok: false, reason } : { ok: true };
  },
  prepare: ({ before, params }) => materialize(before.value, params, `${before.id}.physical`),
  obligations: { ensures: [lowerAgrees] },
});

/** The lowering whose parameter the planner decides on the step's input. */
export const lowerStep = (planner: Decider<LogicalModule, PhysicalChoice, any>) => bind(planner, lower);
```

The planners (`physicalPlanners.naive`, `.rule`, `.cost`) are deciders like the join planner. The cost planner
declares `needs: { cardinality }`. So every lowering is the same `bind(planner, lower)`, and the certificate records
which planner decided it and what it decided.

## 5. The pipeline (Q1, `src/query/index.ts`)

The optimizer is one term:
- the four rewrite passes, each attempted (a pass that fires nothing is `unchanged`);
- a `choose` among three complete strategies, run **per query**.

Queries in a module are independent, so `eachPart` splits the module into one-query modules, runs the `choose` on
each and reassembles the physical module. It composes the parts' certificates: the relation is the product of the
parts', and the evidence is their conjunction. Each alternative is checked before it is costed:

```ts
export const queryParts: Parts<LogicalModule, PhysicalModule> = {
  id: 'query.per-query',
  version: '1',
  adapter: logicalAdapter,
  split: ({ id, value }) =>
    value.queries.map(query => ({
      name: query.name,
      artifact: createIRArtifact(logicalAdapter, `${id}/${query.name}`, { ...value, queries: [query] }),
    })),
  assemble: (input, results) =>
    createIRArtifact(physicalAdapter, `${input.id}.physical`, {
      ...input.value,
      queries: results.map(({ artifact }) => (artifact.value as PhysicalModule).queries[0]),
    }),
};

function optimizer(cost: Cost<PhysicalModule>, choice: 'query' | 'module' = 'query') {
  const strategy = choose(
    'query.strategy',
    [
      { name: 'optimizer', term: seq(joinStep(), lowerStep(physicalPlanners.cost)) },
      { name: 'syntactic', term: lowerStep(physicalPlanners.cost) },
      { name: 'naive',     term: lowerStep(physicalPlanners.naive) },
    ],
    cost,
  );
  return seq(
    ...REWRITE_PASSES.map(pass => attemptStep(pass)),
    choice === 'module' ? strategy : eachPart(queryParts, strategy),
  );
}

export function optimizeQuery(origin, options = {}) {            // estimate or counted work: exact costs, runSync
  const cost = options.cost === 'work' ? workCost(origin) : estimate;
  const outcome = runSync(optimizer(cost, options.choice), origin, { manager: new AnalysisManager() });
  return { origin, physical: orThrow(outcome).artifact, certificate: outcome.certificate };
}

export async function optimizeQueryAsync(origin, options = {}) { // adds measured time: a sampled cost, run
  const cost = options.cost === 'time' ? timeCost(origin, options.device ?? 'cpu (this process)')
             : options.cost === 'work' ? workCost(origin) : estimate;
  const outcome = await run(optimizer(cost, options.choice), origin, { manager: new AnalysisManager() });
  return { origin, physical: orThrow(outcome).artifact, certificate: outcome.certificate };
}
```

There are three costs:
- **`estimate`** is the cost model's estimated work.
- **`workCost`** counts the work of executing every query on a seeded sample database at the catalog's statistics.
  Its provenance (generator, seed, row counts, scale) is recorded in each `ChoiceRecord`.
- **`timeCost`** is a `sampledCost`: interleaved timing rounds, looks and a Hodges–Lehmann comparison. These are the
  same statistics the Tix autotuner uses for GPU time.

```mermaid
flowchart LR
  O[bound plan<br/>query.logical] --> N[attempt<br/>query.normalize]
  N --> P[attempt<br/>query.push-selections]
  P --> R[attempt<br/>query.prune-columns]
  R --> D[attempt<br/>query.remove-distinct]
  D --> E[[eachPart<br/>query.per-query]] --> C{choose<br/>query.strategy<br/>by cost, per query}
  C -->|optimizer| J[bind joinPlanner<br/>query.join-order] --> L1[bind cost planner<br/>query.lower]
  C -->|syntactic| L2[bind cost planner<br/>query.lower]
  C -->|naive| L3[bind naive planner<br/>query.lower]
  L1 --> X[physical plan<br/>query.physical<br/>+ certificate]
  L2 --> X
  L3 --> X
```

Each node in this diagram reports into the certificate:
- every step's relation, verdict and strength;
- the join plan the decider proposed;
- the operator choice;
- per query, a `ChoiceRecord` with each strategy's cost and the comparison that picked the winner.

The rewrites and the join order are `proved` by the normal form. The lowering is `sampled` by its differential.
The choice does not change the strength of any of them.

## 6. The same vocabulary in Tix (`src/tensor/`)

**A pass.** Split-k is a `transformation` on the Tix IR. It splits one reduction into blocks of a given width. Its
relation is `tolerance`: the float sum is reassociated, so the words may differ within an error bound. Its
obligation is the Tix meaning gate:

```ts
function splitPassOf(op: 'sum' | 'max'): Transformation<Module, {}, SplitParams> {
  const name = op === 'sum' ? 'split-k' : 'split-max';
  return transformation<Module, {}, SplitParams>({
    id: 'tensor.' + name,
    version: op === 'sum' ? '2' : '1',
    description: `${name}: split each ${op} over one dimension into chunks of the given width`,
    ir: TixIR,
    adapter,
    writes: { entities: ['tensor'], relations: ['reads', 'contains'] },
    relation: op === 'sum' ? 'tolerance' : 'exact',
    prepare: ({ before, params }) => {
      const p = checkParams(params);
      return { native: { functions: before.value.functions.map(fn => split(fn, op, p)) } };
    },
    obligations: { ensures: [tixMeaning] },
  });
}
export const splitKPass = splitPassOf('sum');
```

A Tix step states the observation, `f32` words, and the tolerance rule that fixes the bound. `running` is the error
bound of a running sum in binary32:

```ts
export const TIX_OBSERVATION = 'tix.f32-words';
export function tixStep<P>(pass: Transformation<Module, {}, P>, rule: ToleranceRule, params?: P) {
  return step(pass, { relation: relationOf(pass.relation, TIX_OBSERVATION, `tix.${rule}/binary32`), params });
}
```

**The schedule is a term of decided steps.** Fusion, loop order and warp mapping are each a `bind` of a rule (or a
given plan) to its pass. This replaced the schedule's own plan interpreter in round 7, and the output stayed byte
for byte the same:

```ts
export function scheduleTerm(plan: SchedulePlan = {}): SeqTerm {
  const { fusion = 'rule', loops = 'rule', split = false, warps = split ? 'rule' : 'none' } = plan;
  const fuse = bind({
    id: split ? 'tensor.schedule.decide-fuse-split' : 'tensor.schedule.decide-fuse',
    version: '1',
    decide: ({ value: { fn } }) =>
      fusion === 'rule' ? chooseFusion(fn, { split }) : fusion === 'unfused' ? unfusedChoice(fn) : fusion,
  }, fusePass);
  const terms = [fuse];
  if (loops === 'rule')
    terms.push(bind({ id: '…decide-loops', version: '1', decide: ({ value }) => chooseLoops(value, { split }) }, loopsPass));
  if (warps === 'rule')
    terms.push(bind({ id: 'tensor.schedule.decide-warp', version: '1', decide: ({ value }) => chooseWarps(value) }, warpPass));
  return seq(...terms);
}
```

**The optimizer** attempts each named pass. A pass the meaning gate refuses is skipped, and its evidence is kept:

```ts
export function optimizeTix(program, passes, { rule = 'fixed' } = {}) {
  const terms = passes.map(pass =>
    attemptStep(tixStep(pass === 'inline' ? inlinePass : splitPass, rule), {
      tolerate: ['rejected', 'undecided'],
      refusedBy: ['ensures'],
    }),
  );
  const result = runSync(seq(...terms), program.current, { origin: program.origin, inputs: { toleranceRule: rule } });
  // … the program's certificate composed with this run's
}
```

**The autotuner** is a `choose` whose alternatives are complete compilations ending at the checked CUDA lowering.
The lowering's obligation runs the unit on the GPU against the reference interpreter. Only alternatives that pass it
are timed, under `gpuTime`, a measured (`sampled`) cost:

```ts
const lower = (plan: SchedulePlan | undefined) =>
  step(lowering, {
    observe: TIX_OBSERVATION,
    external: 'gpu',
    params: { fn, fuse: true, ...(plan && { schedule: plan }) },
  });

// stage W, for one reduction statement: no split, or a split of each width, then lower
const w = await stage(`width.${statement.name}`, [
  { name: 'none', term: lower(best.plan) },
  ...splits.map(a => ({ name: a.name, term: seq(...a.steps, lower(splitPlan)) })),   // a.steps: tixStep(splitKPass, 'running', { width, statements })
], best.program);

// where stage(...) is
await run(choose(`tix.autotune.${fn}.${id}`, alternatives, cost, { margin: 0.02, looks: [5, 10, 15], alpha: 0.05 }), input, ctx);
```

The same `choose` that picks among Q1's strategies by counted work picks among CUDA compilations by measured time.
For an exact cost, the least value wins and the comparison is `proved`. For a sampled cost, the comparison is a
sequential Hodges–Lehmann/Moses test with looks after 5, 10 and 15 samples. The incumbent is kept unless a
challenger is faster by more than the 2% margin with `holds`. At full corpus shapes this chose split `mean=8` for
layernorm (0.915 of the default's time) and split `out=256` for attention (0.909), and kept the default fusion
everywhere.

## 7. What the pieces have in common

- **A pass states its claim, it is not just a function.** Every `transformation` declares the IR it reads and
  writes, the relation its output keeps, and the obligations that decide it. The runner, not the pass author,
  decides whether a candidate is published.
- **Untrusted search sits behind a validated decision.** DPccp, the fusion rule and the autotuner's proposals are
  `Decider`s or `choose` alternatives. Their output is checked (`eligible`, `conforms`, the obligations) before it
  takes effect, so a bug in the search can cost performance but not correctness.
- **Composition keeps the evidence.** `seq`, `attemptStep`, `bind` and `choose` all return terms. Running a term
  composes the steps' relations into one, keeps each step's evidence at its own strength, and records each decided
  value and each choice.
- **Two languages, one vocabulary.** Q1's optimizer and Tix's schedule and autotuner use the same
  constructs. The code that differs between them is the IR, the rules and the checks, which are domain knowledge.
