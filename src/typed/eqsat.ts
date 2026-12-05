/**
 * `eqsat`: equality saturation over Typed's value trees, with the verified rule tables, extracted by a cost model
 * of the RV32 lowering (IRWB-072-B, BACKLOG A1). The e-graph is `egraph.ts`; this module is what is Typed's own.
 *
 * Regions. An e-graph assumes that equal terms may replace each other, so it is built over the **pure region** of
 * a statement's tree: the operators that are functions of their operands. A value that calls, reads memory or may
 * trap (`IMPURE` in analyses.ts: call, load, load16u, div, rem, caddr, result) and a `tuple` are **opaque leaves**:
 * one e-node each, named by the value's id, never matched by an operator pattern, never equal to another leaf.
 * Their own operands are regions of their own, optimized first. A read of a local is a pure leaf: within one
 * tree no statement runs, so two reads of one local are the same value.
 *
 * Effects. Rules still see opaque leaves through variables (`call() + 0 → call()`), and the rule tables' `pure`
 * guards decide what may happen to them: every rule passes the verifier's structural check, so an application
 * never drops, duplicates or reorders a variable that is not guarded pure. By induction every term of an e-class
 * has the same opaque leaves, each once, in the same order, hence the same effects as the original — whichever
 * term extraction picks. The class analysis `pure` (no opaque leaf below) is what the guard reads; a merge of a
 * pure class with an impure one would break the invariant and throws.
 *
 * Cost. `rv32Cost` states the instructions `backend/select.ts` emits for one value in the context its consumer
 * gives it, with the default backend options: `v` in a register (constant 0 is x0, a 12-bit constant one `addi`,
 * another `lui`+`addi`), `i` as an I-type immediate of its parent (free; only a constant qualifies), `c` as the
 * condition of a `br_if` (a comparison fuses into the branch, `eqz` flips it), `a<offset>` as the address of a
 * load or store (a 12-bit `+ constant` folds into the offset). It does not model registers: a tree that needs one
 * more temporary may spill, and the estimate does not see it (the report measures how well it predicts).
 *
 * Records. A region whose extracted term has fewer predicted instructions is rebuilt through the
 * transaction: unchanged subtrees keep their values, new nodes are made from the region's root, and one derivation
 * step per rule of the explanation (`EGraph.explainExtraction`) cites the rule and the guards it checked; the
 * `replace` edit of the statement cites those steps.
 */
import { COMPARE } from './listing.js';
import { IMPURE } from './analyses.js';
import {
  EGraph,
  type Analysis,
  type CostModel,
  type EMatch,
  type ENode,
  type Extracted,
  type Id,
} from './egraph.js';
import type { TermRule } from '../stdlib/term/types.js';
import { typeClass, type StmtRec, type Store, type ValueOp, type ValueRec } from './model.js';
import type { TypedPassSpec } from './passes.js';
import { ALGEBRA_RULES } from './rules/algebra.js';
import { isPow2, numOf } from './rules/compile.js';
import { FOLD_RULES } from './rules/fold.js';
import type { Guard, Num, Rule, RuleSet } from './rules/form.js';
import { IDENTITY_RULES } from './rules/identities.js';
import { SIMPLIFY_RULES } from './rules/simplify.js';
import type { Tx } from './tx.js';

/** The tables `eqsat` saturates with, in this order. */
export const EQSAT_TABLES: readonly RuleSet[] = [SIMPLIFY_RULES, FOLD_RULES, IDENTITY_RULES, ALGEBRA_RULES];
const TABLE_OF = new Map<string, string>(
  EQSAT_TABLES.flatMap(t => t.rules.map(r => [r.name, t.name] as const)),
);
const RULES: readonly Rule[] = EQSAT_TABLES.flatMap(t => t.rules);

// ---------- the e-graph's view of Typed values ----------
interface ClassData {
  /** No opaque leaf below: the value is a function of locals and constants. */
  readonly pure: boolean;
  /** The class holds a comparison, so its value is 0 or 1. */
  readonly bool: boolean;
}
const analysis: Analysis<ClassData> = {
  make: (n, child) => ({
    pure: n.op !== OPAQUE && n.args.every((_, i) => child(i).pure),
    bool: COMPARE.has(n.op),
  }),
  join: (a, b) => {
    if (a.pure !== b.pure) throw new Error('eqsat: a pure and an impure value were proved equal');
    return a.bool === b.bool ? a : { pure: a.pure, bool: true };
  },
};

/** A rule application as the explanation returns it. */
export interface Application {
  readonly rule: string;
  readonly table: string;
  readonly premises: readonly string[];
}
type Graph = EGraph<ClassData, Application>;

const OPAQUE = 'opaque';
const MIN = -2147483648,
  MAX = 2147483647;
const constAttr = (value: number, type?: string) => `${type === 'f32' ? 'f32' : ''}:${value | 0}`;
/** Whether a value is outside the e-graph: impure, a tuple, or an operator with data of its own. */
const isOpaque = (v: ValueRec): boolean =>
  IMPURE.has(v.op) || v.op === 'tuple' || (v.args.length > 0 && v.imm !== undefined);

function holds(g: Guard, m: EMatch, graph: Graph): boolean {
  const at = (name: string) => m.bindings.get(name)!;
  if ('pure' in g) return graph.data(at(g.pure)).pure;
  if ('pow2' in g) return isPow2(graph.constantOf(at(g.pow2))!);
  if ('boolean' in g) return graph.data(at(g.boolean)).bool;
  const x = graph.constantOf(at(g.noTrap[0]))!,
    y = graph.constantOf(at(g.noTrap[1]))!;
  return !(y === 0 || (x === MIN && y === -1));
}
const guardText = (g: Guard): string =>
  'pure' in g
    ? `guard:pure(${g.pure})`
    : 'pow2' in g
      ? `guard:pow2(${g.pow2})`
      : 'boolean' in g
        ? `guard:boolean(${g.boolean})`
        : `guard:noTrap(${g.noTrap.join(', ')})`;

const ruleContext = {
  holds,
  value: (c: Num, constant: (name: string) => number) => numOf(c, constant),
  constantAttr: constAttr,
  constantOp: 'const',
  justify: (rule: TermRule<Guard, Num>): Application => ({
    rule: rule.name,
    table: TABLE_OF.get(rule.name)!,
    premises: (rule.where ?? []).map(guardText),
  }),
};

// ---------- the cost model ----------
/** How a value is consumed: `v` register, `i` immediate, `c` branch condition, `a<offset>` address. */
export type Ctx = string;
const fits12 = (n: number): boolean => n >= -2048 && n <= 2047;
const FUSED = new Set(['lt', 'ge', 'gt', 'le', 'ltu', 'geu', 'eq', 'ne']);
const IMMEDIATE = new Set(['add', 'and', 'or', 'xor']);
const SHIFT = new Set(['shl', 'shr', 'shru']);
const ROUND = new Set(['ffloor', 'fceil', 'ftrunc']);
/** `li`: nothing for 0 (x0), `addi` for 12 bits, `lui` and, unless the low bits are 0, `addi`. */
const li = (c: number): number => (c === 0 ? 0 : fits12(c) ? 1 : (c << 20) >> 20 === 0 ? 1 : 2);

/** RV32 instructions for one value node in a context, from `backend/select.ts` with the default options. */
export const rv32Cost: CostModel<Ctx> = (n, ctx, constantOf) => {
  const k = (own: number, ...kids: Ctx[]) => ({ own, kids });
  const { op } = n;
  if (op === 'const') {
    if (ctx === 'i') return k(0);
    const value = n.constant!;
    // an f32 constant: its bits into an x register, then fmv.w.x
    return k(n.attr.startsWith('f32') ? li(value) + 1 : li(value));
  }
  if (ctx === 'i') return k(Infinity, ...n.args.map(() => 'v'));
  if (op === 'get' || op === OPAQUE) return k(0);
  if (ctx.startsWith('a')) {
    const extra = +ctx.slice(1);
    // base + offset folding: the frame array is sp-relative, a 12-bit `+ constant` joins the offset
    if (op === 'aaddr') return k(0);
    if (op === 'add') {
      const [a, b] = [constantOf(0), constantOf(1)];
      if (b !== undefined && fits12(b + extra)) return k(0, 'v', 'i');
      if (a !== undefined && fits12(a + extra)) return k(0, 'i', 'v');
    }
  }
  if (op === 'aaddr') return k(1);
  if (ctx === 'c') {
    if (op === 'eqz') return k(0, 'c');
    if (FUSED.has(op)) return k(0, 'v', 'v');
  }
  if (n.args.length === 1) return k(ROUND.has(op) ? 7 : 1, 'v');
  const b = constantOf(1),
    a = constantOf(0);
  if (COMPARE.has(op)) {
    if (b !== undefined) {
      if ((op === 'lt' || op === 'ltu') && fits12(b)) return k(1, 'v', 'i');
      if ((op === 'ge' || op === 'geu') && fits12(b)) return k(2, 'v', 'i');
      if (op === 'le' && fits12(b + 1) && b !== MAX) return k(1, 'v', 'i');
      if (op === 'gt' && fits12(b + 1) && b !== MAX) return k(2, 'v', 'i');
      if ((op === 'eq' || op === 'ne') && fits12(b)) return k(b ? 2 : 1, 'v', 'i');
    }
    return k(
      op === 'lt' || op === 'ltu' || op === 'gt' || (op.startsWith('f') && op !== 'fne') ? 1 : 2,
      'v',
      'v',
    );
  }
  if (b !== undefined) {
    if (IMMEDIATE.has(op) && fits12(b)) return k(1, 'v', 'i');
    if (op === 'sub' && fits12(-b)) return k(1, 'v', 'i');
    if (SHIFT.has(op)) return k(1, 'v', 'i');
    if (op === 'mul' && isPow2(b)) return k(1, 'v', 'i');
  }
  if (a !== undefined) {
    if (IMMEDIATE.has(op) && fits12(a)) return k(1, 'i', 'v');
    if (op === 'mul' && isPow2(a)) return k(1, 'i', 'v');
  }
  return k(1, 'v', 'v');
};

// ---------- the pass ----------
export interface EqsatLimits {
  readonly maxNodes: number;
  readonly maxIterations: number;
}
/**
 * The budget of one region, from a measurement (the ticket's scripts/04-budget.sh, on the projects where the pass
 * rewrites something or stops at a budget). Nodes: the executed instructions of `O2+egraph` are the same at 100,
 * 300, 1000 and 3000 nodes and worse at 50; those of `speed+egraph` are the same from 300 and 40 worse at 100.
 * Iterations: 8 gives the counts 16 gives, on both; 4 is worse on both. A region that stops at a budget is still
 * extracted: every class holds proved equalities at any moment.
 */
export const EQSAT_LIMITS: EqsatLimits = { maxNodes: 300, maxIterations: 8 };

/** What the pass did since the observer was set, for measurements. */
export interface EqsatStats {
  regions: number;
  rewritten: number;
  saturated: number;
  hitNodes: number;
  hitIterations: number;
  nodes: number;
  /** Milliseconds inside the pass body (saturation, extraction, rebuilding), without the runner's checks. */
  ms: number;
  /** Per rewritten region: the instructions the model predicts before and after. */
  predicted: { stmt: string; before: number; after: number }[];
  /** With the parameter `replay`: rewritten regions whose cited rules were replayed, and those they did not prove. */
  replayed: number;
  replayFailed: string[];
}
/** Set `stats` to collect what the pass does (measurement scripts and tests); null otherwise. */
export const eqsatObserver: { stats: EqsatStats | null } = { stats: null };
export const newStats = (): EqsatStats => ({
  regions: 0,
  rewritten: 0,
  saturated: 0,
  hitNodes: 0,
  hitIterations: 0,
  nodes: 0,
  ms: 0,
  predicted: [],
  replayed: 0,
  replayFailed: [],
});

/**
 * The pass body. Parameters, all for measurement and tests: `maxNodes` and `maxIterations` (the budget), `rules`
 * (the rules to saturate with, instead of the four tables), and `ties: true` (also rewrite a region whose extracted
 * term has the same predicted instructions and fewer nodes; measured to change no instruction count on the corpus),
 * and `replay: true` (check each rewrite's explanation by saturating a fresh graph with only the rules it cites;
 * the observer counts the regions replayed and lists those the cited rules did not prove).
 */
export function eqsatBody(ctx: { st: Store; tx: Tx; params: Readonly<Record<string, unknown>> }): void {
  const { st, tx } = ctx;
  const limits: EqsatLimits = {
    maxNodes: (ctx.params.maxNodes as number | undefined) ?? EQSAT_LIMITS.maxNodes,
    maxIterations: (ctx.params.maxIterations as number | undefined) ?? EQSAT_LIMITS.maxIterations,
  };
  const stats = eqsatObserver.stats,
    started = performance.now();
  const rules = (ctx.params.rules as readonly Rule[] | undefined) ?? RULES;
  const value = (id: string) => st.get(id) as ValueRec;
  const rebuilt = (v: ValueRec, args: readonly string[]): string =>
    tx.make(v.op, ...args, {
      from: v.id,
      note: 'rebuilt around a changed argument',
      type: typeClass(v.type),
      ...(v.imm === undefined ? {} : { imm: v.imm }),
    });

  /** The statement being walked. */
  let current = '';
  /** The value to use in place of `vid`, consumed in `c`. */
  const optimize = (vid: string, c: Ctx): string => {
    const v = value(vid);
    if (isOpaque(v)) {
      const args = v.args.map((a, i) =>
        optimize(a, (v.op === 'load' || v.op === 'load16u') && i === 0 ? `a${(v.imm as number) || 0}` : 'v'),
      );
      return args.some((a, i) => a !== v.args[i]) ? rebuilt(v, args) : vid;
    }
    if (!v.args.length) return vid;

    // the region: opaque leaves are optimized first and stand in the graph under their original ids
    const leaf = new Map<string, string>(),
      nodeOf = new Map<string, Id>(),
      graph: Graph = new EGraph(analysis);
    /** Add the region under `id` to `g`; for the pass's own graph, remember each value's node. */
    const add = (g: Graph, id: string): Id => {
      const x = value(id);
      let n: Id;
      if (isOpaque(x)) {
        if (!leaf.has(id)) leaf.set(id, optimize(id, 'v'));
        n = g.add(OPAQUE, id, []);
      } else if (x.op === 'const')
        n = g.add('const', constAttr(x.imm as number, x.type), [], (x.imm as number) | 0);
      else if (!x.args.length) n = g.add(x.op, String(x.imm ?? ''), []);
      else {
        const args = x.args.map(a => add(g, a));
        n = g.add(x.op, '', args);
      }
      if (g === graph) nodeOf.set(id, n);
      return n;
    };
    const root = add(graph, vid);
    /** The original tree with its optimized leaves: what the region becomes when extraction changes nothing. */
    const original = (id: string): string => {
      const x = value(id);
      if (leaf.has(id)) return leaf.get(id)!;
      const args = x.args.map(original);
      return args.some((a, i) => a !== x.args[i]) ? rebuilt(x, args) : id;
    };

    const run = graph.saturate(rules as readonly TermRule<Guard, Num>[], ruleContext, limits);
    if (stats) {
      stats.regions++;
      stats.nodes += graph.size;
      if (run.stop === 'saturated') stats.saturated++;
      else if (run.stop === 'nodes') stats.hitNodes++;
      else stats.hitIterations++;
    }
    const before = graph.termCost(root, c, rv32Cost),
      best = graph.extract(root, c, rv32Cost);
    const smaller = ctx.params.ties === true && best?.cost === before.cost && best.size < before.size;
    if (!best || !(best.cost < before.cost || smaller)) return original(vid);
    if (stats) {
      stats.rewritten++;
      stats.predicted.push({ stmt: current, before: before.cost, after: best.cost });
    }

    // unchanged subtrees keep their values: an original subtree is reused once for an equal extracted one
    const text = (n: ENode, kids: readonly string[]) => `${n.op} ${n.attr}(${kids.join(',')})`;
    const spare = new Map<string, string[]>();
    const index = (id: string): { key: string; clean: boolean } => {
      const x = value(id),
        n = graph.node(nodeOf.get(id)!);
      const kids = leaf.has(id) ? [] : x.args.map(index);
      const key = text(
          n,
          kids.map(kid => kid.key),
        ),
        clean = leaf.has(id) ? leaf.get(id) === id : kids.every(kid => kid.clean);
      if (clean) spare.set(key, [...(spare.get(key) ?? []), id]);
      return { key, clean };
    };
    index(vid);
    const taken = new Set<string>();
    const isFree = (id: string): boolean => !taken.has(id) && (leaf.has(id) || value(id).args.every(isFree));
    const take = (id: string): void => {
      taken.add(id);
      if (!leaf.has(id)) value(id).args.forEach(take);
    };
    const build = (e: Extracted<Ctx>): { id: string; key: string } => {
      const n = e.node;
      if (n.op === OPAQUE) return { id: leaf.get(n.attr)!, key: text(n, []) };
      // look for a spare original subtree before making the children: reuse is whole subtrees only
      const keyOf = (x: Extracted<Ctx>): string => text(x.node, x.kids.map(keyOf));
      const key = keyOf(e);
      const free = (spare.get(key) ?? []).find(isFree);
      if (free !== undefined) {
        take(free);
        return { id: free, key };
      }
      const args = e.kids.map(kid => build(kid).id);
      const [type, imm] = n.attr.split(':');
      const id =
        n.op === 'const'
          ? tx.const(+imm, { from: vid, ...(type === 'f32' ? { type: 'f32' as const } : {}) })
          : !args.length
            ? tx.make(n.op as ValueOp, { from: vid, ...(n.attr === '' ? {} : { imm: +n.attr }) })
            : tx.make(n.op as ValueOp, ...args, { from: vid });
      return { id, key };
    };
    const made = build(best).id;
    // one step per rule of the proof that the original tree equals the extracted one
    const cited = new Map<string, Application>();
    for (const a of graph.explainExtraction(root, best))
      cited.set(`${a.table}/${a.rule}`, {
        ...a,
        premises: [...new Set([...(cited.get(`${a.table}/${a.rule}`)?.premises ?? []), ...a.premises])],
      });
    if (ctx.params.replay === true && stats) {
      // check the explanation: the cited rules alone, in a fresh graph, prove the two terms equal
      const names = new Set(cited.keys());
      const fresh: Graph = new EGraph(analysis);
      const term = (e: Extracted<Ctx>): Id =>
        fresh.add(e.node.op, e.node.attr, e.kids.map(term), e.node.constant);
      const [a, b] = [add(fresh, vid), term(best)];
      const only = rules.filter(r => names.has(`${TABLE_OF.get(r.name)}/${r.name}`));
      fresh.saturate(only as readonly TermRule<Guard, Num>[], ruleContext, limits);
      stats.replayed++;
      if (fresh.find(a) !== fresh.find(b)) stats.replayFailed.push(current);
    }
    const site: string[] = [];
    const walk = (id: string): void => {
      site.push(id);
      if (!leaf.has(id)) value(id).args.forEach(walk);
    };
    walk(vid);
    for (const a of [...cited.values()].sort((x, y) => (x.rule < y.rule ? -1 : 1)))
      tx.inPlace({ by: { rule: a.rule, table: a.table }, premises: a.premises, site }, site, made);
    return made;
  };

  for (const b of ctx.tx.fn.blocks)
    for (const sid of b.stmts.slice()) {
      const s = st.get(sid) as StmtRec;
      current = sid;
      for (const k of ['value', 'cond', 'addr'] as const) {
        if (!s[k]) continue;
        const c: Ctx = k === 'cond' && s.op === 'br_if' ? 'c' : k === 'addr' ? `a${s.offset ?? 0}` : 'v';
        const n = optimize(s[k]!, c);
        if (n !== s[k]) tx.setField(sid, k, n);
      }
    }
  if (stats) stats.ms += performance.now() - started;
}

export const eqsatSpec: TypedPassSpec = {
  name: 'eqsat',
  about:
    'equality saturation: an e-graph per value tree, the verified rule tables, extraction by an RV32 cost model',
  writes: ['values'],
  preserves: ['cfg', 'dominators', 'loops'],
  body: eqsatBody,
};
