/**
 * IRWB-132 (Q1 lane Q-D): the verification of the rule table (guide IRWB-123 section 3.5, "Proofs: two levels").
 *
 * Each rule has a `CaseSemantics` (the standard library's interface, `stdlib/term/verify.ts`): its variables are the
 * relations (the tables' contents) and the predicates, groupings, projections or sort keys its pattern binds, each
 * with a finite domain; `holds` is "the rule matches the instantiated left-hand side and its guards hold" (through the
 * library's `firstMatch`, as in the passes); `lhs` and `rhs` observe (Q-B's `observe` of `evaluate`) the
 * instantiated plan and the plan the rule's own right-hand side made from it; `agree` is Q-B's `sameOutcomes`. So
 * the rule's implementation is what is verified.
 *
 * A campaign runs the whole product of the domains as a framework differential (`campaign`): the rule's two sides are
 * its ports, a disagreement is a counterexample (`soundCompare`: the comparison of canonical observations is exact),
 * and for a rule the small-model argument lifts (linear, generic, parametric: the premises) the enumerated domain is
 * declared `exhaustive`, so complete agreement is `holds/proved` with the domain and the premises. The other rules'
 * campaigns are `holds/sampled` over the domain they enumerate.
 */
import {
  defineType,
  differential,
  differentialSpec,
  fingerprint,
  runDifferential,
  type Evidence,
} from '../framework/index.js';
import { firstMatch, indexRules, type Bindings } from '../stdlib/term/terms.js';
import type { CaseSemantics, CaseVar } from '../stdlib/term/verify.js';
import { evaluate, QueryError, type Database } from './evaluate.js';
import { LogicalIR } from './ir.js';
import recorded from './rules-evidence.json' with { type: 'json' };
import type {
  Agg,
  Catalog,
  Expr,
  LogicalModule,
  LogicalNode,
  OutputColumn,
  Query,
  SortKey,
  Value,
} from './model.js';
import { observe, sameOutcomes, type Outcome } from './observe.js';
import {
  DROP_TRUE_SELECTION,
  FOLD_PREDICATES,
  fromTerm,
  holdsIn,
  planSig,
  PRUNE_COLUMNS,
  PUSH_SELECTION_AGGREGATE,
  PUSH_SELECTION_AGGREGATE_EMPTY_GROUP,
  PUSH_SELECTION_JOIN_LEFT,
  PUSH_SELECTION_JOIN_RIGHT,
  PUSH_SELECTION_JOIN_UNGUARDED,
  PUSH_SELECTION_JOIN_UNSAFE,
  PUSH_SELECTION_PROJECT,
  PUSH_SELECTION_SORT,
  REMOVE_DISTINCT,
  REMOVE_DISTINCT_PROJECT,
  RULE_HELPERS,
  ruleContext,
  SELECTION_INTO_JOIN,
  SPLIT_CONJUNCTION,
  SPLIT_CONJUNCTION_UNSAFE,
  termRules,
  toTerm,
  type FoldMutation,
  type PlanTerm,
  type QueryRule,
} from './rules.js';

// ---------- the campaign: a CaseSemantics run over its whole domain as a differential ----------
type Side<V, O> = (env: readonly V[]) => O;
const RULE_SIDE = defineType<Side<unknown, unknown>>({
  id: 'term.rule-side',
  version: '1',
  description: "one side of a rule, as a function of a case's variables",
  validate(v: unknown): asserts v is Side<unknown, unknown> {
    if (typeof v !== 'function') throw new Error('a rule side is a function of the case');
  },
});

export interface CampaignOptions {
  /** The bounded domain the variables' domains enumerate, as a premise. */
  readonly domain: string;
  /** The method's name in the evidence (`exhaustive one-row`, `exhaustive small-bag`). */
  readonly method: string;
  /** Premises under which agreement on the domain proves the rule for every input (absent: `sampled`). */
  readonly proof?: readonly string[];
}

/** Every case of the product of the variables' domains (the last variable varies fastest) on which `holds`. */
function casesOf<V, O>(sem: CaseSemantics<V, O>): V[][] {
  let out: V[][] = [[]];
  for (const x of sem.variables) {
    const d = x.domain(0);
    if (d === null) throw new Error(`campaign: variable ${x.name} has no finite domain`);
    out = out.flatMap(p => d.map(v => [...p, v]));
  }
  return out.filter(env => sem.holds(env, 0));
}

/**
 * Run a rule's semantics over its whole domain as a differential (the rule's left side the baseline, its right side
 * the subject). The evidence is the differential's, with the rule as its claim, `method` named, and the domain (and,
 * when it holds under `proof`, the proof's premises) as premises.
 */
export function campaign<V, O>(claim: string, sem: CaseSemantics<V, O>, options: CampaignOptions): Evidence {
  const cases = casesOf(sem);
  if (!cases.length) throw new Error(`campaign ${claim}: no case satisfies the side conditions`);
  const names = sem.variables.map(x => x.name);
  const invariant = differential({
    id: claim,
    version: '1',
    description: options.domain,
    inputs: { lhs: RULE_SIDE, rhs: RULE_SIDE },
    baseline: 'lhs',
    subject: 'rhs',
    count: cases.length,
    cases: () => cases,
    run: (_side, f, env: readonly V[]) => (f as Side<V, O>)(env),
    compare: (a: O, b: O) =>
      sem.agree(a, b, 0) || { ok: false, reason: `${JSON.stringify(a)} against ${JSON.stringify(b)}` },
    soundCompare: true,
    ...(options.proof ? { exhaustive: { domain: options.domain } } : {}),
    describeCase: (env: readonly V[]) => Object.fromEntries(names.map((n, i) => [n, env[i]])),
    maxCounterexamples: 1,
  });
  const e = runDifferential(differentialSpec(invariant), {
    lhs: ((env: readonly V[]) => sem.lhs(env, 0)) as Side<unknown, unknown>,
    rhs: ((env: readonly V[]) => sem.rhs(env, 0)) as Side<unknown, unknown>,
  });
  const premises =
    e.verdict === 'holds'
      ? options.proof
        ? [...e.premises, ...options.proof]
        : [options.domain]
      : e.premises;
  return {
    claim,
    verdict: e.verdict,
    strength: e.strength,
    method: options.method,
    premises,
    ...(e.counts ? { counts: e.counts } : {}),
    ...(e.witness ? { witness: e.witness } : {}),
    reason:
      e.verdict === 'holds' ? `all ${cases.length} cases of the domain agree` : (e.reason ?? `${e.verdict}`),
  };
}

// ---------- the rules' case semantics ----------
/** A case's value: a table's rows, or a piece of plan (a predicate, a grouping, …) the instantiated pattern takes. */
type CaseValue = unknown;
interface Instance {
  /** The instantiated left-hand side as a one-query module, valid under the IR's validator. */
  readonly lhs: Query<LogicalNode>;
  /** The plan the rule made from it, or the reason it is not a plan. */
  readonly rhs: Query<LogicalNode> | string;
}

const col = (id: string): Expr => ({ kind: 'col', id });
const lit = (value: Value): Expr => ({ kind: 'lit', value });
const cmp = (op: '=' | '<' | '<>', a: Expr, b: Expr): Expr => ({ kind: 'cmp', op, args: [a, b] });
const and = (...args: Expr[]): Expr => ({ kind: 'and', args });
const or = (...args: Expr[]): Expr => ({ kind: 'or', args });
const not = (arg: Expr): Expr => ({ kind: 'not', arg });
const isnull = (arg: Expr): Expr => ({ kind: 'isnull', arg, negated: false });
const ZERO = lit(0);
/** The arithmetic atom: it raises `overflow` when e.a is 2^52. */
const DOUBLED = cmp('<', ZERO, { kind: 'arith', op: '+', args: [col('e.a'), col('e.a')] });

/** Atoms over the columns with the constant 0: `x = 0`, `x < 0`, `x IS NULL`, `x = y`, `x < y`, `y < x`. */
function atoms(columns: readonly string[]): Expr[] {
  const out: Expr[] = [];
  for (const x of columns) out.push(cmp('=', col(x), ZERO), cmp('<', col(x), ZERO), isnull(col(x)));
  for (let i = 0; i < columns.length; i++)
    for (let j = i + 1; j < columns.length; j++) {
      const [x, y] = [col(columns[i]), col(columns[j])];
      out.push(cmp('=', x, y), cmp('<', x, y), cmp('<', y, x));
    }
  return out;
}

/** Every bag (multiset) of at most `max` rows of `width` values from `values`, as row lists. */
function bags(width: number, values: readonly Value[], max: number): (readonly Value[])[][] {
  let rows: Value[][] = [[]];
  for (let i = 0; i < width; i++) rows = rows.flatMap(r => values.map(v => [...r, v]));
  const out: (readonly Value[])[][] = [];
  const grow = (start: number, bag: (readonly Value[])[]) => {
    out.push(bag);
    if (bag.length === max) return;
    for (let i = start; i < rows.length; i++) grow(i, [...bag, rows[i]]);
  };
  grow(0, []);
  return out;
}

/** 2^52: `x + x` overflows the safe integers on it (the evaluator's only error), so the safety conditions are tested. */
const BIG = 2 ** 52;
/** The one-row domain's values: -3..3 realize every order type of three columns and the constant 0; and 2^52. */
const ONE_ROW_VALUES: readonly Value[] = [-3, -2, -1, 0, 1, 2, 3, BIG, null];
const SMALL_VALUES: readonly Value[] = [-1, 0, 1, null];

const stats = { rows: 1, ndv: {}, nulls: {}, range: {} };
const intColumn = (name: string, nullable = true) => ({ name, type: 'int' as const, nullable });
/** The campaigns' catalog: e(a, b) and f(c), nullable INT; g(a, k) with k NOT NULL (R7's self-equality). */
const CATALOG: Catalog = {
  tables: {
    e: { name: 'e', columns: [intColumn('a'), intColumn('b')], stats },
    f: { name: 'f', columns: [intColumn('c')], stats },
    g: { name: 'g', columns: [intColumn('a'), intColumn('k', false)], stats },
  },
};
const scan = (table: 'e' | 'f' | 'g'): LogicalNode => ({
  op: 'scan',
  table,
  alias: table,
  columns: CATALOG.tables[table].columns.map(c => c.name),
});

/** A plan given as nodes from the root, as a query whose output is every column the root produces (or `output`). */
function query(
  nodes: Record<string, LogicalNode>,
  root: string,
  output: readonly string[],
  ordered = false,
  bool: readonly string[] = [],
): Query<LogicalNode> {
  return {
    name: 'q',
    root,
    nodes,
    ordered,
    output: output.map(
      (id): OutputColumn => ({ name: id, id, type: bool.includes(id) ? 'bool' : 'int', nullable: true }),
    ),
  };
}

/** The observation of one query on one database: an error outcome for a `QueryError`. */
function observeOne(q: Query<LogicalNode>, db: Database): Outcome {
  try {
    return observe(q, evaluate(q, CATALOG, db));
  } catch (error) {
    if (error instanceof QueryError) return { kind: 'error', query: q.name, code: error.code };
    throw error;
  }
}

/** Whether a module validates; the validator's message otherwise. */
function invalid(q: Query<LogicalNode>): string | undefined {
  try {
    const validate: (value: unknown) => void = LogicalIR.validate;
    validate({ catalog: CATALOG, queries: [q] } satisfies LogicalModule);
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}

/** The rule applied to the instantiated left-hand side: undefined when that is not a plan or the rule does not match. */
function instantiate(
  rule: QueryRule,
  lhs: Query<LogicalNode>,
  mutation?: FoldMutation,
): Instance | undefined {
  if (invalid(lhs)) return undefined;
  const ctx = ruleContext(CATALOG, lhs, mutation);
  const t = toTerm(lhs);
  const m = firstMatch(indexRules(termRules([rule], ctx)), planSig, t, holdsIn(ctx));
  if (!m) return undefined;
  const rhs = m.rule.rhs as (b: Bindings<PlanTerm>, matched: PlanTerm) => PlanTerm;
  const rewritten = fromTerm(lhs, rhs(m.bindings, t));
  const reason = invalid(rewritten);
  return { lhs, rhs: reason === undefined ? rewritten : `not a plan: ${reason}` };
}

const variable = (name: string, domain: readonly CaseValue[]): CaseVar<CaseValue> => ({
  name,
  domain: () => domain,
  values: () => domain,
  draw: (_w, rng) => domain[(rng.next() >>> 0) % domain.length],
});

/**
 * A rule's case semantics: the first `shape.length` variables build the instantiated plan (cached per combination),
 * the rest are the tables' contents.
 */
function ruleSemantics(
  instance: (shape: readonly CaseValue[]) => Instance | undefined,
  shape: readonly CaseVar<CaseValue>[],
  tables: readonly { readonly table: string; readonly rows: readonly (readonly Value[])[][] }[],
): CaseSemantics<CaseValue, Outcome | string> {
  const cache = new Map<string, Instance | undefined>();
  const at = (env: readonly CaseValue[]) => {
    const key = JSON.stringify(env.slice(0, shape.length));
    if (!cache.has(key)) cache.set(key, instance(env.slice(0, shape.length)));
    return cache.get(key);
  };
  const db = (env: readonly CaseValue[]): Database =>
    Object.fromEntries([
      ...Object.keys(CATALOG.tables).map(t => [t, [] as (readonly Value[])[]]),
      ...tables.map((t, i) => [t.table, env[shape.length + i] as (readonly Value[])[]]),
    ]);
  return {
    variables: [...shape, ...tables.map(t => variable(t.table, t.rows))],
    holds: env => at(env) !== undefined,
    lhs: env => observeOne(at(env)!.lhs, db(env)),
    rhs: env => {
      const r = at(env)!.rhs;
      return typeof r === 'string' ? r : observeOne(r, db(env));
    },
    agree: (a, b) => typeof a !== 'string' && typeof b !== 'string' && sameOutcomes([a], [b]) === true,
  };
}

// The two domains, stated once.
const E_ONE = bags(2, ONE_ROW_VALUES, 1),
  F_ONE = bags(1, ONE_ROW_VALUES, 1);
const E_SMALL = bags(2, SMALL_VALUES, 2),
  F_SMALL = bags(1, SMALL_VALUES, 2),
  G_SMALL = bags(2, SMALL_VALUES, 2).filter(bag => bag.every(r => r[1] !== null));
export const ONE_ROW_DOMAIN =
  'every database with at most one row per table, values in {-3..3, 2^52, NULL}, predicates from the atom set over ' +
  'the columns and the constant 0 (x = 0, x < 0, x IS NULL, x = y, x < y) with NOT, OR, AND and TRUE compounds, ' +
  'and e.a + e.a > 0 (which raises on 2^52)';
export const SMALL_BAG_DOMAIN =
  'every database with at most two rows per table, values in {-1, 0, 1, NULL} (NOT NULL columns without NULL), ' +
  'the rule-specific predicates, groupings, projections and sort keys listed in its variables';

/** The premises of a proved rule (guide 3.5): what lifts agreement on the one-row domain to every database. */
export const PROOF_PREMISES: readonly string[] = [
  'linear: each relation variable occurs once on each side, under selection and inner join only, so the ' +
    "multiplicity of a result row is a polynomial in the inputs' multiplicities, determined by the databases of at " +
    'most one row per relation (Green, Karvounarakis, Tannen, Provenance semirings, PODS 2007); and an error is ' +
    'raised on a database exactly when it is raised on one of its sub-databases of at most one row per relation ' +
    '(expressions are evaluated strictly, once per combination of input rows that reaches them)',
  'generic: the values realize every order type of the compared columns and the constants, and NULL',
  'parametric: the rewrite reads a predicate only for the columns it reads and whether it can raise, and moves it ' +
    'unchanged',
];

const ab = ['e.a', 'e.b'],
  abc = ['e.a', 'e.b', 'f.c'];

/** One rule's verification: its semantics, the campaign's options, and a description for its fingerprint. */
export interface RuleCampaign {
  readonly rule: { readonly name: string; readonly version: string };
  readonly semantics: () => CaseSemantics<CaseValue, Outcome | string>;
  readonly options: CampaignOptions;
  /** The variables and their domain sizes, for the generator to print. */
  readonly description: string;
  /** The source of whatever the rule's meaning depends on beyond `RULE_HELPERS`. */
  readonly source: string;
}

const ONE_ROW = { domain: ONE_ROW_DOMAIN, method: 'exhaustive one-row', proof: PROOF_PREMISES } as const;
const SMALL_BAG = { domain: SMALL_BAG_DOMAIN, method: 'exhaustive small-bag' } as const;

/** R1's campaign: σ_{p AND q}(e). */
function splitCampaign(rule: QueryRule): RuleCampaign {
  const ps = [
    ...atoms(ab),
    not(cmp('<', col('e.a'), col('e.b'))),
    or(cmp('=', col('e.a'), ZERO), isnull(col('e.b'))),
    lit(true),
    DOUBLED,
  ];
  const qs = [...ps, and(cmp('=', col('e.a'), ZERO), cmp('<', col('e.b'), ZERO))];
  const shape = [variable('p', ps), variable('q', qs)];
  return {
    rule,
    semantics: () =>
      ruleSemantics(
        ([p, q]) =>
          instantiate(
            rule,
            query(
              { s: { op: 'select', input: 'e', pred: and(p as Expr, q as Expr) }, e: scan('e') },
              's',
              ab,
            ),
          ),
        shape,
        [{ table: 'e', rows: E_ONE }],
      ),
    options: ONE_ROW,
    description: `p ${ps.length}, q ${qs.length}, e ${E_ONE.length}`,
    source: `${rule.rewrite.toString()} ${rule.captured ?? ''}`,
  };
}

/** R2 and R3's campaign: σ_p(e ⋈_c f). */
function joinCampaign(rule: QueryRule, options: CampaignOptions = ONE_ROW): RuleCampaign {
  const ps = [
    ...atoms(abc),
    not(cmp('=', col('e.a'), col('f.c'))),
    or(cmp('=', col('e.a'), ZERO), isnull(col('f.c'))),
    lit(true),
    DOUBLED,
  ];
  const cs = [
    lit(true),
    cmp('=', col('e.a'), col('f.c')),
    cmp('<', col('e.b'), col('f.c')),
    and(cmp('=', col('e.a'), col('f.c')), isnull(col('e.b'))),
    cmp('=', col('e.a'), ZERO),
  ];
  const shape = [variable('p', ps), variable('c', cs)];
  return {
    rule,
    semantics: () =>
      ruleSemantics(
        ([p, c]) =>
          instantiate(
            rule,
            query(
              {
                s: { op: 'select', input: 'j', pred: p as Expr },
                j: { op: 'join', left: 'e', right: 'f', cond: c as Expr },
                e: scan('e'),
                f: scan('f'),
              },
              's',
              abc,
            ),
          ),
        shape,
        [
          { table: 'e', rows: E_ONE },
          { table: 'f', rows: F_ONE },
        ],
      ),
    options,
    description: `p ${ps.length}, c ${cs.length}, e ${E_ONE.length}, f ${F_ONE.length}`,
    source: `${rule.rewrite.toString()} ${rule.captured ?? ''}`,
  };
}

/** R4's campaign: σ_p(γ_{G;A}(e)). */
function aggregateCampaign(rule: QueryRule): RuleCampaign {
  const groups: readonly string[][] = [[], ['e.a'], ['e.a', 'e.b']];
  const aggs: readonly Agg[][] = [
    [{ id: 'g.n', fn: 'count*' }],
    [
      { id: 'g.n', fn: 'count*' },
      { id: 'g.c', fn: 'count', arg: col('e.b') },
      { id: 'g.lo', fn: 'min', arg: col('e.b') },
      { id: 'g.hi', fn: 'max', arg: col('e.b') },
    ],
  ];
  const ps = [...atoms(ab), lit(false), cmp('=', lit(0), lit(1)), lit(true)];
  const shape = [variable('G', groups), variable('A', aggs), variable('p', ps)];
  return {
    rule,
    semantics: () =>
      ruleSemantics(
        ([G, A, p]) => {
          const g: LogicalNode = { op: 'aggregate', input: 'e', group: G as string[], aggs: A as Agg[] };
          const out = [...(G as string[]), ...(A as Agg[]).map(a => a.id)];
          return instantiate(
            rule,
            query({ s: { op: 'select', input: 'g', pred: p as Expr }, g, e: scan('e') }, 's', out),
          );
        },
        shape,
        [{ table: 'e', rows: E_SMALL }],
      ),
    options: SMALL_BAG,
    description: `G ${groups.length}, A ${aggs.length}, p ${ps.length}, e ${E_SMALL.length}`,
    source: `${rule.rewrite.toString()} ${rule.captured ?? ''}`,
  };
}

/** R5's campaign: σ_p(π_X(e)). */
function projectCampaign(rule: QueryRule): RuleCampaign {
  const xs: readonly { id: string; expr: Expr }[][] = [
    [
      { id: 'p.x', expr: col('e.a') },
      { id: 'p.y', expr: col('e.b') },
    ],
    [
      { id: 'p.x', expr: col('e.b') },
      { id: 'p.y', expr: col('e.a') },
    ],
    [
      { id: 'p.x', expr: col('e.a') },
      { id: 'p.y', expr: isnull(col('e.b')) },
    ],
    [{ id: 'e.a', expr: col('e.a') }],
  ];
  const ps = [...atoms(['p.x', 'p.y']), cmp('=', col('e.a'), ZERO), col('p.y'), not(col('p.y')), lit(true)];
  const shape = [variable('X', xs), variable('p', ps)];
  return {
    rule,
    semantics: () =>
      ruleSemantics(
        ([X, p]) => {
          const exprs = X as { id: string; expr: Expr }[];
          const bool = exprs.filter(x => x.expr.kind === 'isnull').map(x => x.id);
          return instantiate(
            rule,
            query(
              {
                s: { op: 'select', input: 'x', pred: p as Expr },
                x: { op: 'project', input: 'e', exprs },
                e: scan('e'),
              },
              's',
              exprs.map(x => x.id),
              false,
              bool,
            ),
          );
        },
        shape,
        [{ table: 'e', rows: E_SMALL }],
      ),
    options: SMALL_BAG,
    description: `X ${xs.length}, p ${ps.length}, e ${E_SMALL.length}`,
    source: `${rule.rewrite.toString()} ${rule.captured ?? ''}`,
  };
}

/** R6's campaign: σ_p(τ_K(e)), an ordered query. */
function sortCampaign(rule: QueryRule): RuleCampaign {
  const keys: readonly SortKey[][] = [
    [{ expr: col('e.a'), desc: false }],
    [
      { expr: col('e.a'), desc: true },
      { expr: col('e.b'), desc: false },
    ],
    [{ expr: col('e.b'), desc: false }],
  ];
  const ps = atoms(ab);
  const shape = [variable('K', keys), variable('p', ps)];
  return {
    rule,
    semantics: () =>
      ruleSemantics(
        ([K, p]) =>
          instantiate(
            rule,
            query(
              {
                s: { op: 'select', input: 't', pred: p as Expr },
                t: { op: 'sort', input: 'e', keys: K as SortKey[] },
                e: scan('e'),
              },
              's',
              ab,
              true,
            ),
          ),
        shape,
        [{ table: 'e', rows: E_SMALL }],
      ),
    options: SMALL_BAG,
    description: `K ${keys.length}, p ${ps.length}, e ${E_SMALL.length}`,
    source: `${rule.rewrite.toString()} ${rule.captured ?? ''}`,
  };
}

/** R7's predicates over g(a, k) (k NOT NULL): the folds, and the predicates the mutants fold wrongly. */
const FOLD_PREDICATES_DOMAIN: readonly Expr[] = [
  cmp('=', col('g.k'), col('g.k')),
  cmp('=', col('g.a'), col('g.a')),
  cmp('<', lit(0), lit(1)),
  cmp('<', lit(1), lit(0)),
  cmp('=', col('g.a'), lit(null)),
  cmp('=', lit(null), lit(null)),
  and(cmp('=', col('g.a'), ZERO), lit(true)),
  and(cmp('=', col('g.k'), col('g.k')), cmp('<', col('g.a'), ZERO)),
  or(cmp('=', col('g.a'), ZERO), not(cmp('=', col('g.a'), ZERO))),
  not(cmp('=', col('g.k'), col('g.k'))),
  or(isnull(col('g.a')), lit(false)),
  isnull(lit(null)),
  and(lit(true), lit(true)),
  lit(true),
  cmp('<', col('g.a'), col('g.k')),
];

/** R7's campaign: σ_p(g). */
function foldCampaign(rule: QueryRule, mutation?: FoldMutation): RuleCampaign {
  const shape = [variable('p', FOLD_PREDICATES_DOMAIN)];
  return {
    rule,
    semantics: () =>
      ruleSemantics(
        ([p]) =>
          instantiate(
            rule,
            query({ s: { op: 'select', input: 'g', pred: p as Expr }, g: scan('g') }, 's', ['g.a', 'g.k']),
            mutation,
          ),
        shape,
        [{ table: 'g', rows: G_SMALL }],
      ),
    options: SMALL_BAG,
    description: `p ${FOLD_PREDICATES_DOMAIN.length}, g ${G_SMALL.length}${mutation ? ` ${JSON.stringify(mutation)}` : ''}`,
    source: `${rule.rewrite.toString()} ${rule.captured ?? ''}`,
  };
}

/** R8's plans: each operator above the scans once, with columns no one reads. */
const PRUNE_PLANS: readonly Query<LogicalNode>[] = [
  query(
    {
      x: { op: 'project', input: 's', exprs: [{ id: 'x.a', expr: col('e.a') }] },
      s: { op: 'select', input: 'e', pred: cmp('=', col('e.b'), ZERO) },
      e: scan('e'),
    },
    'x',
    ['x.a'],
  ),
  query(
    {
      g: { op: 'aggregate', input: 'j', group: ['e.a'], aggs: [{ id: 'g.n', fn: 'count*' }] },
      j: { op: 'join', left: 'e', right: 'f', cond: cmp('=', col('e.a'), col('f.c')) },
      e: scan('e'),
      f: scan('f'),
    },
    'g',
    ['e.a', 'g.n'],
  ),
  query(
    {
      d: { op: 'distinct', input: 's' },
      s: { op: 'select', input: 'e', pred: isnull(col('e.b')) },
      e: scan('e'),
    },
    'd',
    ['e.a'],
  ),
  query(
    {
      t: { op: 'sort', input: 'j', keys: [{ expr: col('e.a'), desc: false }] },
      j: { op: 'join', left: 'e', right: 'f', cond: lit(true) },
      e: scan('e'),
      f: scan('f'),
    },
    't',
    ['e.a'],
    true,
  ),
  query(
    {
      l: { op: 'limit', input: 't', count: 1 },
      t: {
        op: 'sort',
        input: 'e',
        keys: [
          { expr: col('e.a'), desc: false },
          { expr: col('e.b'), desc: false },
        ],
      },
      e: scan('e'),
    },
    'l',
    ['e.a'],
    true,
  ),
  query(
    { g: { op: 'aggregate', input: 'e', group: [], aggs: [{ id: 'g.n', fn: 'count*' }] }, e: scan('e') },
    'g',
    ['g.n'],
  ),
];

/** R8's campaign: each plan, pruned, on the small databases of e and f. */
function pruneCampaign(): RuleCampaign {
  const shape = [
    variable(
      'plan',
      PRUNE_PLANS.map((_, i) => i),
    ),
  ];
  return {
    rule: PRUNE_COLUMNS,
    semantics: () =>
      ruleSemantics(
        ([i]) => {
          const lhs = PRUNE_PLANS[i as number];
          if (invalid(lhs)) throw new Error(`prune plan ${i as number} is not a plan: ${invalid(lhs)}`);
          const { query: rhs, pruned } = PRUNE_COLUMNS.prune(lhs);
          if (!pruned.length) return undefined;
          const reason = invalid(rhs);
          return { lhs, rhs: reason === undefined ? rhs : `not a plan: ${reason}` };
        },
        shape,
        [
          { table: 'e', rows: E_SMALL },
          { table: 'f', rows: F_SMALL },
        ],
      ),
    options: SMALL_BAG,
    description: `plans ${PRUNE_PLANS.length}, e ${E_SMALL.length}, f ${F_SMALL.length}`,
    source: `${PRUNE_COLUMNS.prune.toString()} ${JSON.stringify(PRUNE_PLANS)}`,
  };
}

/** R9's campaign: δ(γ_{G;A}(e)) and δ(π_X(γ_{G;A}(e))). */
function distinctCampaign(rule: QueryRule): RuleCampaign {
  const groups: readonly string[][] = [[], ['e.a'], ['e.a', 'e.b']];
  const aggs: readonly Agg[][] = [
    [{ id: 'g.n', fn: 'count*' }],
    [{ id: 'g.lo', fn: 'min', arg: col('e.b') }],
  ];
  const projections = ['all', 'groups', 'aggregates'];
  const shape = [variable('G', groups), variable('A', aggs), variable('X', projections)];
  return {
    rule,
    semantics: () =>
      ruleSemantics(
        ([G, A, X]) => {
          const g = G as string[],
            a = A as Agg[];
          const nodes: Record<string, LogicalNode> = {
            g: { op: 'aggregate', input: 'e', group: g, aggs: a },
            e: scan('e'),
          };
          if (rule === REMOVE_DISTINCT) {
            if (X !== 'all') return undefined;
            nodes.d = { op: 'distinct', input: 'g' };
            return instantiate(rule, query(nodes, 'd', [...g, ...a.map(x => x.id)]));
          }
          const ids = X === 'all' ? [...g, ...a.map(x => x.id)] : X === 'groups' ? g : a.map(x => x.id);
          if (!ids.length) return undefined;
          nodes.x = { op: 'project', input: 'g', exprs: ids.map(id => ({ id, expr: col(id) })) };
          nodes.d = { op: 'distinct', input: 'x' };
          return instantiate(rule, query(nodes, 'd', ids));
        },
        shape,
        [{ table: 'e', rows: E_SMALL }],
      ),
    options: SMALL_BAG,
    description: `G ${groups.length}, A ${aggs.length}, X ${projections.length}, e ${E_SMALL.length}`,
    source: `${rule.rewrite.toString()} ${rule.captured ?? ''}`,
  };
}

/** Every rule of the table with its campaign, in the table's order. */
export const RULE_CAMPAIGNS: readonly RuleCampaign[] = [
  splitCampaign(SPLIT_CONJUNCTION),
  joinCampaign(PUSH_SELECTION_JOIN_LEFT),
  joinCampaign(PUSH_SELECTION_JOIN_RIGHT),
  joinCampaign(SELECTION_INTO_JOIN),
  aggregateCampaign(PUSH_SELECTION_AGGREGATE),
  projectCampaign(PUSH_SELECTION_PROJECT),
  sortCampaign(PUSH_SELECTION_SORT),
  foldCampaign(FOLD_PREDICATES),
  foldCampaign(DROP_TRUE_SELECTION),
  pruneCampaign(),
  distinctCampaign(REMOVE_DISTINCT),
  distinctCampaign(REMOVE_DISTINCT_PROJECT),
];

/** The campaigns of guide 3.7's mutants that are rules (and R4 without `G ≠ ∅`): each must be refuted. */
export const MUTANT_CAMPAIGNS: readonly RuleCampaign[] = [
  joinCampaign(PUSH_SELECTION_JOIN_UNGUARDED),
  joinCampaign(PUSH_SELECTION_JOIN_UNSAFE),
  splitCampaign(SPLIT_CONJUNCTION_UNSAFE),
  {
    ...foldCampaign(FOLD_PREDICATES, { nullableSelfEquality: true }),
    rule: { name: 'fold-predicates/mutant-nullable-self-equality', version: '1' },
  },
  {
    ...foldCampaign(FOLD_PREDICATES, { excludedMiddle: true }),
    rule: { name: 'fold-predicates/mutant-excluded-middle', version: '1' },
  },
  aggregateCampaign(PUSH_SELECTION_AGGREGATE_EMPTY_GROUP),
];

/** The fingerprint of a rule's verification: the rule, its code and its helpers, and its campaign's description. */
export function ruleFingerprint(c: RuleCampaign): string {
  const rule = c.rule as Partial<QueryRule>;
  return fingerprint({
    name: c.rule.name,
    version: c.rule.version,
    lhs: rule.lhs ?? null,
    where: rule.where ?? null,
    relation: rule.relation ?? null,
    source: c.source,
    campaign: c.semantics.toString(),
    helpers: RULE_HELPERS.map(f => f.toString()),
    domain: c.options.domain,
    variables: c.semantics().variables.map(x => [x.name, x.domain(0)]),
  });
}

/** A rule's recorded verification (`rules-evidence.json`). */
export interface RuleRecord {
  readonly rule: string;
  readonly version: string;
  readonly fingerprint: string;
  readonly evidence: Evidence;
  readonly ms: number;
}

/** Run one campaign and record it. */
export function verifyRule(c: RuleCampaign): RuleRecord {
  const t = performance.now();
  const evidence = campaign(`rule:${c.rule.name}@${c.rule.version}`, c.semantics(), c.options);
  return {
    rule: c.rule.name,
    version: c.rule.version,
    fingerprint: ruleFingerprint(c),
    evidence,
    ms: Math.round(performance.now() - t),
  };
}

/** The recorded verification of every rule, keyed by rule name (generated by IRWB-132's `scripts/01-rules-evidence.mjs`). */
export const RULE_EVIDENCE: Readonly<Record<string, RuleRecord>> = recorded as unknown as Record<
  string,
  RuleRecord
>;
