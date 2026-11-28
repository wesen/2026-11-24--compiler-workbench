/**
 * Equality saturation over Typed's value trees (IRWB-072-A, BACKLOG A1): the pass `eqsat`.
 *
 * Per function, per statement field (`value`, `cond`, `addr`), the field's tree is added to a fresh e-graph
 * (src/typed/egraph.ts), saturated with verified rule tables to a budget, and extracted by a cost model of the RV32
 * lowering. If the extracted tree is strictly cheaper (instructions, then nodes) it replaces the field, built
 * through the function's `Tx`; its derivation steps come from the e-graph's explanation, one step per rule
 * application, each `{ rule, table }`, so every value edit cites the rules (and their recorded evidence) it rests on.
 *
 * Effects. An e-graph assumes equal terms can replace each other anywhere, which holds for pure values only. An
 * impure node (`IMPURE` in analyses.ts: call, load, load16u, div, rem, caddr, result) is an opaque occurrence: its
 * e-node's attr carries its value id, so two occurrences are never hashconsed or congruent, and its class is impure
 * (a class is pure iff every e-node in it is). Its operands are ordinary classes, and the rules may match it by
 * operator (`div(x, 1) → x`, `fold-div`), because the verifier admits a rule only if every variable it drops,
 * duplicates or reorders is guarded `pure` (verify.ts, structuralProblem): every application keeps each impure
 * occurrence under a variable once and in order. The pass checks it on each extracted tree (each occurrence at most
 * once, in the input's order) and keeps the input's tree if the check fails (`refused` in the telemetry).
 *
 * The cost model is the instruction count `select.ts` emits for a node in value context: immediates where
 * `select` takes them (`addi`, `andi`, `slli`, `slti`…, a zero constant as x0), and in a `br_if` condition a
 * comparison at the root costs nothing beyond the branch (fused). Extraction uses it per class; the decision to
 * write an edit compares the input and the extracted tree read whole (`treeCost`), which also sees a condition's
 * `eqz` chain as `branch` does. It ignores register moves, address folding into loads and stores, and the
 * backend's constant homes (scripts/04-cost-model.mjs measures it against the image). Ties between equally cheap
 * trees of equal size go to the oriented tables' normal form (see `EqsatOptions.ties`).
 */
import {
  EGraph,
  type Analysis,
  type Cost,
  type EBindings,
  type ERule,
  type Extracted,
  type TermId,
} from './egraph.js';
import { IMPURE } from './analyses.js';
import { F32_RESULT } from './f32.js';
import { COMPARE } from './listing.js';
import type { StmtRec, Store, ValueRec, WorkFn } from './model.js';
import { isPow2, numOf } from './rules/compile.js';
import type { Guard, Num, RuleSet } from './rules/form.js';
import type { TypedPassSpec } from './passes.js';
import type { MakeOptions, Tx } from './tx.js';

const MIN = -2147483648;
const fits12 = (c: number) => c >= -2048 && c <= 2047;

// ---------- the class analysis ----------
/** A class's constant (an immediate; an f32's bits), whether it is pure, whether it is a comparison (0 or 1). */
export interface ValueData {
  readonly c?: number;
  readonly pure: boolean;
  readonly bool: boolean;
}

interface Attr {
  readonly type?: 'f32';
  readonly imm?: number | string;
  /** The value id of an impure occurrence. */
  readonly at?: string;
}
const attrText = (a: Attr): string => JSON.stringify([a.type ?? null, a.imm ?? null, a.at ?? null]);
const attrOf = (text: string): Attr => {
  const [type, imm, at] = JSON.parse(text) as [string | null, number | string | null, string | null];
  return {
    ...(type ? { type: type as 'f32' } : {}),
    ...(imm !== null ? { imm } : {}),
    ...(at ? { at } : {}),
  };
};

export const valueAnalysis: Analysis<ValueData> = {
  make(op, attr, kids) {
    if (op === 'const') return { c: (attrOf(attr).imm as number) | 0, pure: true, bool: false };
    return { pure: !IMPURE.has(op) && kids.every(k => k.pure), bool: COMPARE.has(op) };
  },
  merge(a, b) {
    if (a.c !== undefined && b.c !== undefined && a.c !== b.c)
      throw new Error(`eqsat: two constants ${a.c} and ${b.c} were made equal (an unsound rule)`);
    const c = a.c ?? b.c;
    return { ...(c !== undefined ? { c } : {}), pure: a.pure && b.pure, bool: a.bool || b.bool };
  },
  equal: (a, b) => a.c === b.c && a.pure === b.pure && a.bool === b.bool,
  constant: d => d.c,
};

// ---------- the cost model ----------
const LIST_COST: Readonly<Record<string, number>> = {
  get: 0,
  result: 0,
  tuple: 0,
  aaddr: 1,
  eqz: 1,
  load: 1,
  load16u: 1,
  call: 4,
  caddr: 5,
  div: 3,
  rem: 3,
  ffloor: 6,
  fceil: 6,
  ftrunc: 6,
  fne: 2,
};
const ONE_IMMEDIATE: Readonly<Record<string, number>> = { lt: 1, ltu: 1, le: 1, ge: 2, geu: 2, gt: 2 };
const ONE_REGISTER: Readonly<Record<string, number>> = {
  lt: 1,
  ltu: 1,
  gt: 1,
  ge: 2,
  geu: 2,
  le: 2,
  eq: 2,
  ne: 2,
};

/** The RV32 instructions `select` emits for one e-node, plus its kids' (a constant in an immediate slot is free). */
export function valueCost(cond: boolean): Cost<ValueData> {
  return (node, kids, _data, root) => {
    const op = node.op,
      k = (i: number) => kids[i].cost,
      c = (i: number) => kids[i].data.c;
    const all = kids.reduce((s, x) => s + x.cost, 0);
    if (op === 'const') {
      const a = attrOf(node.attr),
        v = (a.imm as number) | 0;
      if (a.type === 'f32') return v === 0 ? 1 : fits12(v) ? 2 : 3;
      return v === 0 ? 0 : fits12(v) ? 1 : 2;
    }
    // a comparison (or an eqz) that is the condition of a branch is fused into it
    if (cond && root && (op === 'eqz' || ONE_REGISTER[op] !== undefined)) return all;
    switch (op) {
      case 'add':
      case 'and':
      case 'or':
      case 'xor':
        if (c(1) !== undefined && fits12(c(1)!)) return 1 + k(0);
        if (c(0) !== undefined && fits12(c(0)!)) return 1 + k(1);
        return 1 + all;
      case 'sub':
        if (c(1) !== undefined && fits12(-c(1)!)) return 1 + k(0);
        return 1 + all;
      case 'shl':
      case 'shr':
      case 'shru':
        return c(1) !== undefined ? 1 + k(0) : 1 + all;
      case 'mul':
        if (c(1) !== undefined && isPow2(c(1)!)) return 1 + k(0);
        if (c(0) !== undefined && isPow2(c(0)!)) return 1 + k(1);
        return 1 + all;
      case 'eq':
      case 'ne':
        if (c(1) !== undefined && fits12(c(1)!)) return (c(1) === 0 ? 1 : 2) + k(0);
        return 2 + all;
    }
    if (ONE_IMMEDIATE[op] !== undefined) {
      const imm = c(1);
      if (imm !== undefined && fits12(op === 'le' || op === 'gt' ? imm + 1 : imm))
        return ONE_IMMEDIATE[op] + k(0);
      return ONE_REGISTER[op] + all;
    }
    return (LIST_COST[op] ?? 1) + all;
  };
}

/** A tree as `treeCost` reads it. */
interface TreeReader<T> {
  op(t: T): string;
  attr(t: T): string;
  args(t: T): readonly T[];
}
const EXTRACTED: TreeReader<Extracted> = { op: x => x.node.op, attr: x => x.node.attr, args: x => x.kids };

/**
 * One tree's cost under the model, read whole: in a `br_if` condition, `select`'s `branch` strips an `eqz` chain
 * (negating the branch) and fuses the comparison under it, so the chain costs what its innermost operand costs as
 * a condition.
 */
export function treeCost<T>(
  read: TreeReader<T>,
  t: T,
  cond: boolean,
  root = true,
): { cost: number; data: ValueData; size: number } {
  const op = read.op(t),
    attr = read.attr(t);
  if (cond && root && op === 'eqz') {
    const k = treeCost(read, read.args(t)[0], cond, true);
    return { cost: k.cost, data: valueAnalysis.make(op, attr, [k.data]), size: 1 + k.size };
  }
  const kids = read.args(t).map(k => treeCost(read, k, cond, false));
  const data = valueAnalysis.make(
    op,
    attr,
    kids.map(k => k.data),
  );
  return {
    cost: valueCost(cond)({ op, attr, kids: [] }, kids, data, root),
    data,
    size: 1 + kids.reduce((n, k) => n + k.size, 0),
  };
}

// ---------- the rules ----------
/** A table's rules as the e-graph applies them, each naming its table. */
export const eRules = (sets: readonly RuleSet[]): ERule<Guard, Num>[] =>
  sets.flatMap(s =>
    s.rules.map(
      r => ({ name: r.name, lhs: r.lhs, where: r.where, rhs: r.rhs, table: s.name }) as ERule<Guard, Num>,
    ),
  );

function domainFor(vidOf: (t: TermId) => string | undefined) {
  const id = (b: EBindings, x: string) => vidOf(b.get(x)!.term) ?? `term:${b.get(x)!.term}`;
  return {
    guard(g: Guard, b: EBindings, gr: EGraph<ValueData>) {
      if ('pure' in g) return gr.data(b.get(g.pure)!.cls).pure;
      if ('pow2' in g) return isPow2(gr.data(b.get(g.pow2)!.cls).c!);
      if ('boolean' in g) return gr.data(b.get(g.boolean)!.cls).bool;
      const x = gr.data(b.get(g.noTrap[0])!.cls).c!,
        y = gr.data(b.get(g.noTrap[1])!.cls).c!;
      return !(y === 0 || (x === MIN && y === -1));
    },
    value(n: Num, b: EBindings, gr: EGraph<ValueData>) {
      return numOf(n, x => gr.data(b.get(x)!.cls).c!);
    },
    constant(value: number, type?: string) {
      return { op: 'const', attr: attrText({ ...(type === 'f32' ? { type: 'f32' } : {}), imm: value | 0 }) };
    },
    attr(op: string) {
      return attrText(F32_RESULT.has(op) ? { type: 'f32' } : {});
    },
    premises(r: ERule<Guard, Num>, b: EBindings) {
      return (r.where ?? []).map(g =>
        'pure' in g
          ? `guard:pure(${id(b, g.pure)})`
          : 'pow2' in g
            ? `guard:pow2(${id(b, g.pow2)})`
            : 'boolean' in g
              ? `guard:boolean(${id(b, g.boolean)})`
              : `guard:noTrap(${g.noTrap[1]} at ${id(b, g.noTrap[0])})`,
      );
    },
  };
}

// ---------- the pass ----------
export interface EqsatBudget {
  readonly iterations: number;
  readonly nodes: number;
}
/**
 * The budget per tree, from measurement (IRWB-072-A's scripts/02-measure.mjs and 07-budget.mjs). With simplify and
 * fold every corpus tree saturates within 3 iterations and 27 e-nodes, far inside both limits. With the algebra
 * table, associativity and commutativity grow a long sum's graph exponentially: 9 of 5,198 trees under O2-eq pass
 * 400 e-nodes. On the six projects whose trees stop, raising the limit to 1,600 changes no instruction count and
 * makes saturation up to 8 times slower, and lowering it to 100 changes none either (chess-search's gains included);
 * 400 is the limit the corpus run measured, with every other tree saturated. 12 iterations is above the 8 any tree
 * needed at 1,600 e-nodes.
 */
export const BUDGET: EqsatBudget = { iterations: 12, nodes: 400 };

/** What one tree's saturation did, for measurement (the pass reports it to `onTree` when given one). */
export interface TreeRecord {
  readonly fn: string;
  readonly stmt: string;
  readonly field: string;
  readonly size: number;
  readonly iterations: number;
  readonly saturated: boolean;
  readonly stop?: 'iterations' | 'nodes';
  readonly nodes: number;
  readonly before: number;
  readonly after: number;
  readonly changed: boolean;
  readonly refused?: string;
  readonly rules: readonly string[];
  readonly ms: number;
}

export interface EqsatOptions {
  readonly name?: string;
  readonly tables: readonly RuleSet[];
  readonly budget?: EqsatBudget;
  readonly onTree?: (r: TreeRecord) => void;
  /**
   * How extraction breaks a tie between equally cheap trees of equal size: `rules` (the default) prefers terms the
   * oriented tables (simplify, fold, identities) made, then the input's, then any other table's — the normal form
   * greedy rewriting reaches, which later passes match (`identities` matches `shl`, not `mul` by 2^k); `input`
   * keeps the input's terms (the cost-only ablation the report measures).
   */
  readonly ties?: 'rules' | 'input';
}

/** The tables whose rules are oriented toward a normal form (every rule shrinks the tree or keeps its size). */
const ORIENTED = new Set(['simplify', 'fold', 'identities']);

const FIELDS = ['value', 'cond', 'addr'] as const;
const REBUILT = 'rebuilt around a changed argument';

/** The spec of an `eqsat` pass over the given rule tables (registered in PASSES by passes.ts). */
export function eqsatSpec(opts: EqsatOptions): TypedPassSpec {
  const rules = eRules(opts.tables),
    budget = opts.budget ?? BUDGET;
  return {
    name: opts.name ?? 'eqsat',
    about: `equality saturation over each value tree with the ${opts.tables.map(t => t.name).join(', ')} rules, extracted by RV32 cost`,
    writes: ['values'],
    preserves: ['cfg', 'dominators', 'loops'],
    body: ({ st, f, tx }) => {
      for (const b of f.blocks)
        for (const sid of b.stmts.slice()) {
          const s = st.get(sid) as StmtRec;
          for (const field of FIELDS)
            if (s[field]) rewriteField(st, f, tx, s, field, rules, budget, opts.ties ?? 'rules', opts.onTree);
        }
    },
  };
}

interface Original {
  /** The value ids each term stands for in the input tree (a term two equal pure subtrees share has two). */
  readonly vids: Map<TermId, string[]>;
  /** The impure occurrences, in evaluation order (operands first, left to right). */
  readonly impure: string[];
}

function rewriteField(
  st: Store,
  f: WorkFn,
  tx: Tx,
  s: StmtRec,
  field: (typeof FIELDS)[number],
  rules: readonly ERule<Guard, Num>[],
  budget: EqsatBudget,
  ties: 'rules' | 'input',
  onTree?: (r: TreeRecord) => void,
): void {
  const t0 = performance.now();
  const root = s[field]!;
  const val = (v: string) => st.get(v) as ValueRec;
  const g = new EGraph(valueAnalysis);
  const orig: Original = { vids: new Map(), impure: [] };
  const vidOf = (t: TermId) => orig.vids.get(t)?.[0];
  let size = 0;
  const reader = {
    op: (v: string) => val(v).op,
    attr: (v: string) => {
      const r = val(v);
      return attrText({
        ...(r.type === 'f32' ? { type: 'f32' as const } : {}),
        ...(r.imm !== undefined ? { imm: r.op === 'const' ? (r.imm as number) | 0 : r.imm } : {}),
        ...(IMPURE.has(r.op) ? { at: v } : {}),
      });
    },
    args: (v: string) => val(v).args,
  };
  const rootTerm = g.addTree(reader, root, (v, t) => {
    size++;
    const list = orig.vids.get(t);
    if (list) list.push(v);
    else orig.vids.set(t, [v]);
    if (IMPURE.has(val(v).op)) orig.impure.push(v);
  });
  const domain = domainFor(vidOf);
  const report = g.saturate(rules, domain, budget);
  const cond = field === 'cond' && s.op === 'br_if';
  const cost = valueCost(cond);
  // an input term ranks 1; a term an oriented table made 0 under `rules`, 2 under `input`; another table's 2
  const tie = (t: TermId) => {
    const by = g.madeBy(t);
    return by === undefined ? 1 : ties === 'rules' && ORIENTED.has(by) ? 0 : 2;
  };
  const best = g.extract(g.classOf(rootTerm), cost, tie);
  // the input's and the extracted tree's costs, each tree read as a whole (a condition's eqz chain as `branch`
  // reads it, which the per-class extraction cannot see)
  const before = treeCost(reader, root, cond);
  const after = treeCost(EXTRACTED, best, cond);
  const record = (x: Partial<TreeRecord>) =>
    onTree?.({
      fn: f.name,
      stmt: s.id,
      field,
      size,
      iterations: report.iterations,
      saturated: report.saturated,
      ...(report.stop ? { stop: report.stop } : {}),
      nodes: report.nodes,
      before: before.cost,
      after: after.cost,
      changed: false,
      rules: [],
      ms: +(performance.now() - t0).toFixed(3),
      ...x,
    });
  // strictly better than the input by (instructions, nodes, rank); the input's rank is its size
  const better =
    after.cost < before.cost ||
    (after.cost === before.cost &&
      (best.size < before.size || (best.size === before.size && best.rank < before.size)));
  if (!better) return record({});
  // effects: each impure occurrence at most once, in the input's order
  const seen: string[] = [];
  const walk = (x: Extracted) => {
    x.kids.forEach(walk);
    const at = attrOf(x.node.attr).at;
    if (at) seen.push(at);
  };
  walk(best);
  let j = 0;
  for (const at of seen) {
    while (j < orig.impure.length && orig.impure[j] !== at) j++;
    if (j === orig.impure.length)
      return record({ refused: `impure occurrences ${seen.join(',')} out of order` });
    j++;
  }
  const used = new Set<string>(),
    cited: string[] = [];
  const subtree = (v: string): string[] => [v, ...val(v).args.flatMap(subtree)];
  // build the extracted tree: `pos` is the term at this position the input (or the chosen parent) has, and the
  // explanation of pos = the chosen term is this position's rule applications (two positions that share a term
  // each cite their own)
  const build = (x: Extracted, pos: TermId, from: string): string => {
    const apps = g.explain(pos, x.term);
    const here = vidOf(pos) ?? from;
    const kids = x.kids.map((k, i) => build(k, g.term(x.term).kids[i], here));
    const site = subtree(here);
    const a = attrOf(x.node.attr);
    const reuse = (orig.vids.get(x.term) ?? []).find(
      v => !used.has(v) && val(v).args.length === kids.length && val(v).args.every((u, i) => u === kids[i]),
    );
    // a node rebuilt only because a child changed records what `Tx.rewrite` records: the note on its origin too
    const make = (note?: string): string => {
      const o: MakeOptions = { from: here, ...(a.type ? { type: a.type } : {}), ...(note ? { note } : {}) };
      return x.node.op === 'const'
        ? tx.const(a.imm as number, o)
        : tx.make(x.node.op as ValueRec['op'], ...kids, {
            ...o,
            ...(a.imm !== undefined ? { imm: a.imm } : {}),
          });
    };
    let out: string;
    if (reuse) {
      used.add(reuse);
      out = reuse;
      for (const app of apps) tx.inPlace({ by: by(app), premises: app.premises }, site, out);
    } else if (apps.length) {
      out = tx.withRule({ by: by(apps[0]), premises: apps[0].premises, site }, () => make());
      for (const app of apps.slice(1)) tx.inPlace({ by: by(app), premises: app.premises }, site, out);
    } else
      out = tx.withRule(
        {
          by: { decision: 'rebuild' },
          premises: [],
          site: [here],
        },
        () => make(REBUILT),
      );
    cited.push(...apps.map(p => p.rule));
    return out;
  };
  const next = build(best, rootTerm, root);
  if (next === root) return record({});
  tx.setField(s.id, field, next);
  record({ changed: true, rules: cited });
}

const by = (app: { rule: string; table?: string }) => ({
  rule: app.rule,
  ...(app.table ? { table: app.table } : {}),
});
