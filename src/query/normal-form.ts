/**
 * IRWB-130 (Q1 lane Q-B): a translation validator by normalization (guide IRWB-123 section 3.5). A maximal sub-plan of
 * scans, selections and inner joins (an SPJ block) equals, as a bag, `σ_C(S_1 × … × S_n)`: its leaves' product
 * filtered by the conjunction of every predicate and join condition in it (rules R1, R3 and R10, with product
 * associative and commutative over named columns). So two plans whose blocks have the same leaves and the same set of
 * conjuncts, and which agree elsewhere, observe the same result. `skeleton` renders a query that way; the checks
 * answer `holds/proved` when the skeletons are equal and `unknown` otherwise, never `fails`: two different skeletons
 * may still be equal plans, and the differential decides those.
 *
 * Three conditions keep it sound (design note, "Checks"):
 *   - a block whose conjuncts contain arithmetic is rendered as its tree: arithmetic can raise `overflow`, and a split
 *     of a conjunction evaluates its outer conjunct on fewer rows;
 *   - a `distinct` renders the columns its input produces: it reads all of them, and scan column lists are otherwise
 *     left out (so that pruning, rule R8, is proved);
 *   - a block whose row order can reach the observation is rendered as its tree: an ordered query's order comes from
 *     a stable sort, which keeps the input order of rows that tie on every key, unless its keys name every output
 *     column (then tied rows are indistinguishable). A `limit` always depends on its input's order.
 * The input domain: plans the IR's validator accepts, whose column ids are unique (a computed column has a new id).
 */
import { byParts, canonical, type Artifact, type Check, type Evidence } from '../framework/index.js';
import { LogicalIR } from './ir.js';
import type { Expr, LogicalModule, LogicalNode, Query } from './model.js';

/** The application a query check reads: structurally the framework's `Application` (not yet in the barrel). */
export interface QueryApplication {
  readonly before: Artifact<unknown>;
  readonly candidate: Artifact<unknown>;
  readonly origin: Artifact<unknown>;
  readonly relation: { readonly kind: string };
}

const sortedUnique = (xs: readonly string[]) => [...new Set(xs)].sort();

/** Flatten nested `kind` (AND or OR), dropping the operator's unit (TRUE for AND, FALSE for OR). */
function flatten(e: Expr, kind: 'and' | 'or'): Expr[] {
  if (e.kind === kind) return e.args.flatMap(a => flatten(a, kind));
  return e.kind === 'lit' && e.value === (kind === 'and') ? [] : [e];
}

/**
 * Canonical text of an expression: AND and OR flattened, their arguments sorted and deduplicated (Kleene's AND and
 * OR are commutative and idempotent, and every argument is evaluated); `>`, `>=` mirrored to `<`, `<=`; the
 * arguments of `=`, `<>`, `+` and `*` ordered.
 */
export function exprText(e: Expr): string {
  switch (e.kind) {
    case 'col':
      return `col(${JSON.stringify(e.id)})`;
    case 'lit':
      return `lit(${JSON.stringify(e.value)})`;
    case 'not':
      return `not(${exprText(e.arg)})`;
    case 'isnull':
      return `isnull(${e.negated ? 'not ' : ''}${exprText(e.arg)})`;
    case 'and':
    case 'or': {
      const args = sortedUnique(flatten(e, e.kind).map(exprText));
      return args.length === 0
        ? `lit(${e.kind === 'and'})`
        : args.length === 1
          ? args[0]
          : `${e.kind}(${args})`;
    }
    case 'cmp': {
      const mirror = e.op === '>' || e.op === '>=';
      const op = mirror ? (e.op === '>' ? '<' : '<=') : e.op;
      let [a, b] = e.args.map(exprText);
      if (mirror) [a, b] = [b, a];
      if ((op === '=' || op === '<>') && b < a) [a, b] = [b, a];
      return `cmp(${op},${a},${b})`;
    }
    case 'arith': {
      let [a, b] = e.args.map(exprText);
      if (e.op !== '-' && b < a) [a, b] = [b, a];
      return `arith(${e.op},${a},${b})`;
    }
  }
}

function hasArith(e: Expr): boolean {
  return e.kind === 'arith'
    ? true
    : e.kind === 'col' || e.kind === 'lit'
      ? false
      : e.kind === 'not' || e.kind === 'isnull'
        ? hasArith(e.arg)
        : e.args.some(hasArith);
}

/** Whether a logical operator's input row order can reach the observation through it. */
export function orderReaches(q: Query<LogicalNode>, n: LogicalNode, ordered: boolean): boolean {
  if (n.op === 'limit') return true;
  if (n.op !== 'sort') return ordered;
  return ordered && !q.output.every(c => n.keys.some(k => k.expr.kind === 'col' && k.expr.id === c.id));
}

/** The query with each maximal SPJ block replaced by its sorted leaves and conjuncts, as canonical text. */
export function skeleton(q: Query<LogicalNode>): string {
  const produced = (id: string): string[] => {
    const n = q.nodes[id];
    switch (n.op) {
      case 'scan':
        return n.columns.map(c => `${n.alias}.${c}`);
      case 'project':
        return n.exprs.map(x => x.id);
      case 'aggregate':
        return [...n.group, ...n.aggs.map(a => a.id)];
      case 'join':
        return [...produced(n.left), ...produced(n.right)];
      default:
        return produced(n.input);
    }
  };
  const spj = (n: LogicalNode) => n.op === 'scan' || n.op === 'select' || n.op === 'join';

  /** `ordered`: whether the order of this node's rows can reach the observation. */
  function skel(id: string, ordered: boolean): string {
    const n = q.nodes[id];
    if (spj(n)) return block(id, ordered);
    const { input: _i, ...attrs } = n as LogicalNode & { input: string };
    const input = skel(n.input, orderReaches(q, n, ordered));
    return n.op === 'distinct'
      ? `distinct${canonical({ columns: sortedUnique(produced(n.input)) })}(${input})`
      : `${n.op}${canonical(attrs)}(${input})`;
  }

  /** A maximal SPJ block: its normal form, or its tree when the normal form would not be sound. */
  function block(id: string, ordered: boolean): string {
    const leaves: string[] = [],
      conjuncts: Expr[] = [];
    (function visit(id: string) {
      const n = q.nodes[id];
      if (n.op === 'scan') leaves.push(`scan ${n.table} AS ${n.alias}`);
      else if (n.op === 'select') (conjuncts.push(n.pred), visit(n.input));
      else if (n.op === 'join') (conjuncts.push(n.cond), visit(n.left), visit(n.right));
      else leaves.push(skel(id, false));
    })(id);
    if (!ordered && !conjuncts.some(hasArith))
      return `block(${JSON.stringify({
        leaves: leaves.sort(),
        conjuncts: sortedUnique(conjuncts.flatMap(c => flatten(c, 'and')).map(exprText)),
      })})`;
    return (function tree(id: string): string {
      const n = q.nodes[id];
      if (n.op === 'scan') return `scan ${n.table} AS ${n.alias}`;
      if (n.op === 'select') return `select(${exprText(n.pred)})(${tree(n.input)})`;
      if (n.op === 'join') return `join(${exprText(n.cond)})(${tree(n.left)},${tree(n.right)})`;
      return skel(id, ordered);
    })(id);
  }

  return `query ${JSON.stringify(q.name)} ${canonical({ output: q.output, ordered: q.ordered })} ${skel(q.root, q.ordered)}`;
}

const PREMISE = 'SPJ normal form under bag semantics';
const nf = (claim: string, holds: boolean, reason?: string): Evidence => ({
  claim,
  verdict: holds ? 'holds' : 'unknown',
  strength: 'proved',
  method: 'normal-form',
  premises: holds ? [PREMISE] : [],
  ...(reason ? { reason } : {}),
});
const tables = (m: LogicalModule) =>
  canonical(
    Object.values(m.catalog.tables).map(t => ({ name: t.name, columns: t.columns, key: t.key ?? [] })),
  );

/** Whether one query's skeleton is unchanged by the step (`before` against `candidate`): holds/proved or unknown. */
export function spjNormalFormOf(query: string): Check<QueryApplication> {
  const claim = `query.result/${query}`;
  return {
    id: claim,
    version: '1',
    run(app) {
      if (app.before.kind !== LogicalIR.id || app.candidate.kind !== LogicalIR.id)
        return nf(claim, false, 'not two logical plans');
      const a = app.before.value as LogicalModule,
        b = app.candidate.value as LogicalModule;
      if (tables(a) !== tables(b)) return nf(claim, false, 'the tables differ');
      const qa = a.queries.find(q => q.name === query),
        qb = b.queries.find(q => q.name === query);
      if (!qa || !qb) return nf(claim, false, `query ${query} is missing on one side`);
      return skeleton(qa) === skeleton(qb) ? nf(claim, true) : nf(claim, false, 'skeletons differ');
    },
  };
}

/** The names of the queries of both sides of a step. */
export const queryNames = (app: QueryApplication): string[] =>
  sortedUnique(
    [app.before, app.candidate].flatMap(a => (a.value as LogicalModule).queries?.map(q => q.name) ?? []),
  );

/** Every query's skeleton unchanged: holds/proved; otherwise unknown, with the share of queries in unit `query`. */
export const spjNormalForm: Check<QueryApplication> = byParts(
  'query.result',
  queryNames,
  { id: 'query.result.normal-form', version: '1', run: ([app, q]) => spjNormalFormOf(q).run(app) },
  'query',
);
