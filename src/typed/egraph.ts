/**
 * An e-graph with equality saturation, extraction and explanations (IRWB-072-B, BACKLOG A1), in its standard
 * terms: Tate, Stepp, Tatlock and Lerner, "Equality saturation" (POPL 2009); Willsey et al., "egg" (POPL 2021);
 * explanations after Nieuwenhuis and Oliveras, "Proof-producing congruence closure" (RTA 2005).
 *
 * This module is domain-independent: it imports only the standard library's rule shapes (`stdlib/term`), reads a
 * domain's terms through a `Signature<T>`, and never interprets a guard, a computed constant or a cost. It lives
 * under `src/typed/` because Typed is its only client so far (the library's admission rule asks for two); it can
 * move to `src/stdlib/egraph/` unchanged when a second client exists.
 *
 *   e-node      an operator, its own data (`attr`) and child ids. Every e-node has an id of its own, and an id
 *               denotes one concrete term: `term(n) = op(term(args[0]), …)` over the ids it was added with.
 *   e-class     the ids a union-find has merged: terms proved equal.
 *   hashcons    canonical e-node (operator, own data, the children's classes) → id; `rebuild` restores it, and
 *               with it congruence (equal children give equal parents), after unions.
 *   saturation  match every rule's pattern against every class (e-matching, with backtracking over the nodes of a
 *               class), add each right-hand side, union it with the match; repeat until nothing changes or a
 *               budget is reached. Stopping early is sound: the classes hold proved equalities at every moment.
 *   extraction  the cheapest term of a class under a supplied additive cost, as a least fixpoint over
 *               (class, context) pairs: a context is the domain's name for how a parent consumes a child (in a
 *               register, as an immediate, as a branch condition), so a cost may depend on the consumer.
 *   explanation every union records its justification (a rule application, or congruence) as an edge of a proof
 *               forest, with the equalities it relied on as premises; `explain(a, b)` returns the justifications
 *               on the path between two ids and, recursively, of their premises. A premise held when its edge was
 *               added and forest paths are unique and never removed, so its path is made of older edges and the
 *               recursion ends.
 *
 * Supported: first-order rules with template right-hand sides (`TermRule` whose `rhs` is a `Template`); a rule
 * whose right-hand side is a function (Tix's binder rules) is rejected by `saturate` with an ordinary error.
 * A class's `data` (an e-class analysis in egg's sense) is the join of its nodes' data at insertion; a join that
 * changes a class's data is not propagated to the classes above it (see "Later" in the ticket's design note).
 */
import type { Signature } from '../stdlib/term/terms.js';
import type { OpPattern, Pattern, Template, TermRule } from '../stdlib/term/types.js';

export type Id = number;

export interface ENode {
  readonly id: Id;
  readonly op: string;
  /** The node's own data beyond operator and children, as comparable text (`Signature.attr`). */
  readonly attr: string;
  readonly args: readonly Id[];
  /** The node's constant value, if it is a constant (`Signature.constant`). */
  readonly constant?: number;
}

/** An e-class analysis: a value per class, made per node and joined when classes merge. */
export interface Analysis<D> {
  make(node: ENode, child: (i: number) => D): D;
  /** The data of a merged class; throws if the two cannot both hold (an unsound merge). */
  join(a: D, b: D): D;
}

interface Edge<J> {
  readonly to: Id;
  /** The rule application that proved the two ids equal; null for congruence. */
  readonly just: J | null;
  /** Equalities the justification relied on (pairs of ids equal when the edge was added). */
  readonly premises: readonly (readonly [Id, Id])[];
}

interface EClass<D> {
  nodes: Id[];
  data: D;
  /** The id of a constant node of the class, if it has one. */
  constNode?: Id;
}

/** One match of a pattern: variable → the id it bound, the node at the root, and the equalities it used. */
export interface EMatch {
  readonly root: Id;
  readonly bindings: ReadonlyMap<string, Id>;
  readonly premises: readonly (readonly [Id, Id])[];
}

/** How a domain supplies what a rule application needs beyond shape. */
export interface RuleContext<G, C, D, J> {
  /** Whether guard `g` holds for the match; it reads classes through the graph (`data`, `constantOf`). */
  holds(g: G, m: EMatch, graph: EGraph<D, J>): boolean;
  /** The value of a template's computed constant; `constant(name)` is the value bound to a constant variable. */
  value(c: C, constant: (name: string) => number): number;
  /** The own data (`attr`) of a constant leaf of this value and declared type. */
  constantAttr(value: number, type?: string): string;
  /** The operator of a constant leaf (Typed: 'const'). */
  readonly constantOp: string;
  /** The justification recorded for an application of `rule` at match `m`. */
  justify(rule: TermRule<G, C>, m: EMatch): J;
}

export interface SaturationLimits {
  /** Stop adding once the graph has this many e-nodes. */
  readonly maxNodes: number;
  /** Stop after this many rounds of match-and-apply. */
  readonly maxIterations: number;
}
export interface SaturationResult {
  readonly iterations: number;
  readonly stop: 'saturated' | 'nodes' | 'iterations';
  /** Rule applications that merged two classes, by rule name. */
  readonly applied: ReadonlyMap<string, number>;
}

/** What one e-node costs in a context, and the context each child is consumed in. */
export type CostModel<Ctx extends string> = (
  node: ENode,
  ctx: Ctx,
  /** The constant value of child `i`, if it is one. */
  constantOf: (i: number) => number | undefined,
) => { readonly own: number; readonly kids: readonly Ctx[] };

/** An extracted term: one e-node per position, with the context it was chosen for. */
export interface Extracted<Ctx extends string> {
  readonly node: ENode;
  readonly ctx: Ctx;
  readonly kids: readonly Extracted<Ctx>[];
  /** The additive cost of the term, and its size in nodes (the tie-break). */
  readonly cost: number;
  readonly size: number;
}

export class EGraph<D, J> {
  private readonly parent: Id[] = [];
  private readonly all: ENode[] = [];
  private readonly classes = new Map<Id, EClass<D>>();
  private memo = new Map<string, Id>();
  private readonly proof: (Edge<J> | null)[] = [];
  private dirty = false;

  constructor(private readonly analysis: Analysis<D>) {}

  get size(): number {
    return this.all.length;
  }
  node(id: Id): ENode {
    return this.all[id];
  }
  find(id: Id): Id {
    let r = id;
    while (this.parent[r] !== r) r = this.parent[r];
    while (this.parent[id] !== r) [id, this.parent[id]] = [this.parent[id], r];
    return r;
  }
  data(id: Id): D {
    return this.classes.get(this.find(id))!.data;
  }
  /** The node ids of the class of `id`. */
  nodesOf(id: Id): readonly Id[] {
    return this.classes.get(this.find(id))!.nodes;
  }
  /** The constant value of the class of `id`, if it holds a constant node. */
  constantOf(id: Id): number | undefined {
    const c = this.classes.get(this.find(id))!.constNode;
    return c === undefined ? undefined : this.all[c].constant;
  }
  constNodeOf(id: Id): Id | undefined {
    return this.classes.get(this.find(id))!.constNode;
  }

  private key(op: string, attr: string, args: readonly Id[]): string {
    return `${op}\u0001${attr}\u0001${args.map(a => this.find(a)).join(',')}`;
  }

  /** Add an e-node; an equal one (same operator, own data and child classes) is returned instead if it exists. */
  add(op: string, attr: string, args: readonly Id[], constant?: number): Id {
    const k = this.key(op, attr, args);
    const hit = this.memo.get(k);
    if (hit !== undefined) return hit;
    const id = this.all.length;
    const node: ENode = { id, op, attr, args: [...args], ...(constant === undefined ? {} : { constant }) };
    this.all.push(node);
    this.parent.push(id);
    this.proof.push(null);
    this.memo.set(k, id);
    this.classes.set(id, {
      nodes: [id],
      data: this.analysis.make(node, i => this.data(args[i])),
      ...(constant === undefined ? {} : { constNode: id }),
    });
    return id;
  }

  /** Add a domain term, children first; `seen` receives the id of every subterm. */
  addTerm<T>(sig: Signature<T>, t: T, seen?: (t: T, id: Id) => void): Id {
    const id = this.add(
      sig.op(t),
      sig.attr?.(t) ?? '',
      sig.args(t).map(a => this.addTerm(sig, a, seen)),
      sig.constant?.(t),
    );
    seen?.(t, id);
    return id;
  }

  /** Merge the classes of `a` and `b`, recording why; false if they were one class already. */
  union(a: Id, b: Id, just: J | null, premises: readonly (readonly [Id, Id])[] = []): boolean {
    const ra = this.find(a),
      rb = this.find(b);
    if (ra === rb) return false;
    // proof forest: make `a` the root of its tree, then hang it under `b`
    let cur = a,
      edge = this.proof[a];
    this.proof[a] = { to: b, just, premises };
    while (edge) {
      const next = edge.to,
        nextEdge = this.proof[next];
      this.proof[next] = { to: cur, just: edge.just, premises: edge.premises };
      cur = next;
      edge = nextEdge;
    }
    const ca = this.classes.get(ra)!,
      cb = this.classes.get(rb)!;
    const [keep, gone, root, other] =
      ca.nodes.length >= cb.nodes.length ? [ca, cb, ra, rb] : [cb, ca, rb, ra];
    if (keep.constNode !== undefined && gone.constNode !== undefined) {
      const x = this.all[keep.constNode],
        y = this.all[gone.constNode];
      if (x.constant !== y.constant || x.attr !== y.attr)
        throw new Error(`egraph: two different constants proved equal (${x.attr} and ${y.attr})`);
    }
    keep.data = this.analysis.join(keep.data, gone.data);
    keep.nodes.push(...gone.nodes);
    keep.constNode ??= gone.constNode;
    this.parent[other] = root;
    this.classes.delete(other);
    this.dirty = true;
    return true;
  }

  /** Restore the hashcons and congruence after unions: nodes that became equal are merged, to a fixpoint. */
  rebuild(): void {
    while (this.dirty) {
      this.dirty = false;
      this.memo = new Map();
      for (const n of this.all) {
        const k = this.key(n.op, n.attr, n.args);
        const hit = this.memo.get(k);
        if (hit === undefined) this.memo.set(k, n.id);
        else if (this.find(hit) !== this.find(n.id)) {
          const other = this.all[hit];
          this.union(
            hit,
            n.id,
            null,
            n.args.map((a, i) => [a, other.args[i]] as const).filter(([x, y]) => x !== y),
          );
        }
      }
    }
  }

  // ---------- e-matching ----------
  /** Every match of `p` rooted at node `n`. */
  matchAt(p: OpPattern, n: ENode): EMatch[] {
    const out: EMatch[] = [];
    this.matchNode(p, n, new Map(), [], (b, pr) => out.push({ root: n.id, bindings: b, premises: pr }));
    return out;
  }
  private matchNode(
    p: OpPattern,
    n: ENode,
    b: Map<string, Id>,
    premises: (readonly [Id, Id])[],
    done: (b: Map<string, Id>, premises: (readonly [Id, Id])[]) => void,
  ): void {
    if (n.op !== p.op || n.args.length !== p.args.length) return;
    const step = (i: number, bi: Map<string, Id>, pi: (readonly [Id, Id])[]): void => {
      if (i === p.args.length) return done(bi, pi);
      this.matchClass(p.args[i], n.args[i], bi, pi, (bn, pn) => step(i + 1, bn, pn));
    };
    step(0, b, premises);
  }
  /** Match `p` against the class of `id`, where `id` is the concrete child the parent node holds. */
  private matchClass(
    p: Pattern,
    id: Id,
    b: Map<string, Id>,
    premises: (readonly [Id, Id])[],
    done: (b: Map<string, Id>, premises: (readonly [Id, Id])[]) => void,
  ): void {
    if ('op' in p) {
      for (const m of this.nodesOf(id)) {
        const n = this.all[m];
        // the rule reads term(m) where the parent holds term(id): equal, and a premise unless the same node
        this.matchNode(p, n, b, m === id ? premises : [...premises, [id, m]], done);
      }
      return;
    }
    if ('var' in p) return done(new Map(b).set(p.var, id), premises);
    if ('constVar' in p || 'const' in p) {
      const c = this.constNodeOf(id);
      if (c === undefined) return;
      if ('const' in p && this.all[c].constant !== p.const) return;
      const pr = c === id ? premises : [...premises, [id, c] as const];
      return done('constVar' in p ? new Map(b).set(p.constVar, c) : b, pr);
    }
    const bound = b.get(p.same)!;
    if (this.find(bound) !== this.find(id)) return;
    done(b, bound === id ? premises : [...premises, [id, bound]]);
  }

  /** Add the term a template stands for under `m`; hashcons hits add the congruences they rely on to `premises`. */
  private instantiate<G, C>(
    tpl: Template<C>,
    m: EMatch,
    ctx: RuleContext<G, C, D, J>,
    premises: (readonly [Id, Id])[],
  ): Id {
    if ('var' in tpl) return m.bindings.get(tpl.var)!;
    if ('const' in tpl) {
      const value = ctx.value(tpl.const, name => this.all[m.bindings.get(name)!].constant!);
      return this.add(ctx.constantOp, ctx.constantAttr(value, tpl.type), [], value);
    }
    const args = tpl.args.map(a => this.instantiate(a, m, ctx, premises));
    const id = this.add(tpl.op, '', args);
    this.all[id].args.forEach((a, i) => a !== args[i] && premises.push([a, args[i]]));
    return id;
  }

  /**
   * Equality saturation: rounds of matching every rule everywhere, then applying every match, then rebuilding.
   * The graph is left rebuilt, whatever stopped the run.
   */
  saturate<G, C>(
    rules: readonly TermRule<G, C>[],
    ctx: RuleContext<G, C, D, J>,
    limits: SaturationLimits,
  ): SaturationResult {
    const byOp = new Map<string, TermRule<G, C>[]>();
    for (const r of rules) {
      if (typeof r.rhs === 'function')
        throw new Error(
          `egraph: rule ${r.name} has a function right-hand side; only templates are supported`,
        );
      const list = byOp.get(r.lhs.op);
      if (list) list.push(r);
      else byOp.set(r.lhs.op, [r]);
    }
    const applied = new Map<string, number>();
    this.rebuild();
    let iterations = 0;
    for (;;) {
      if (iterations >= limits.maxIterations) return { iterations, stop: 'iterations', applied };
      iterations++;
      const found: { rule: TermRule<G, C>; m: EMatch }[] = [];
      for (const n of this.all) {
        const list = byOp.get(n.op);
        if (!list) continue;
        for (const rule of list)
          for (const m of this.matchAt(rule.lhs, n))
            if (!rule.where || rule.where.every(g => ctx.holds(g, m, this))) found.push({ rule, m });
      }
      const before = this.all.length;
      let merged = false,
        full = false;
      for (const { rule, m } of found) {
        if (this.all.length >= limits.maxNodes) {
          full = true;
          break;
        }
        const premises = [...m.premises];
        const rhs = this.instantiate(rule.rhs as Template<C>, m, ctx, premises);
        if (this.union(m.root, rhs, ctx.justify(rule, m), premises)) {
          merged = true;
          applied.set(rule.name, (applied.get(rule.name) ?? 0) + 1);
        }
      }
      this.rebuild();
      if (full) return { iterations, stop: 'nodes', applied };
      if (!merged && this.all.length === before) return { iterations, stop: 'saturated', applied };
    }
  }

  // ---------- extraction ----------
  /**
   * The cheapest term of the class of `root` consumed in context `ctx`: least cost, then fewest nodes. A class
   * that holds a constant is extracted as that constant wherever the context accepts one (finite cost), so a
   * parent's cost may rely on `constantOf`. Undefined if no term of the class has a finite cost in `ctx`.
   */
  extract<Ctx extends string>(root: Id, ctx: Ctx, cost: CostModel<Ctx>): Extracted<Ctx> | undefined {
    interface Best {
      cost: number;
      size: number;
      node: Id;
      kids: readonly Ctx[];
    }
    const best = new Map<string, Best>(),
      demand: (readonly [Id, Ctx])[] = [],
      asked = new Set<string>();
    const k = (cls: Id, c: Ctx) => `${cls}|${c}`;
    const ask = (id: Id, c: Ctx): Best | undefined => {
      const cls = this.find(id),
        key = k(cls, c);
      if (!asked.has(key)) {
        asked.add(key);
        demand.push([cls, c]);
      }
      return best.get(key);
    };
    ask(root, ctx);
    for (let changed = true; changed; ) {
      changed = false;
      for (let d = 0; d < demand.length; d++) {
        const [cls, c] = demand[d];
        const forced = this.classes.get(cls)!.constNode;
        const candidates =
          forced !== undefined && Number.isFinite(cost(this.all[forced], c, () => undefined).own)
            ? [forced]
            : this.classes.get(cls)!.nodes;
        for (const m of candidates) {
          const n = this.all[m];
          const { own, kids } = cost(n, c, i => this.constantOf(n.args[i]));
          if (!Number.isFinite(own)) continue;
          let total = own,
            size = 1;
          const before = demand.length;
          for (let i = 0; i < n.args.length && Number.isFinite(total); i++) {
            const b = ask(n.args[i], kids[i]);
            total = b ? total + b.cost : Infinity;
            size += b?.size ?? 0;
          }
          if (demand.length !== before) changed = true;
          if (!Number.isFinite(total)) continue;
          const cur = best.get(k(cls, c));
          if (!cur || total < cur.cost || (total === cur.cost && size < cur.size)) {
            best.set(k(cls, c), { cost: total, size, node: m, kids });
            changed = true;
          }
        }
      }
    }
    const build = (id: Id, c: Ctx): Extracted<Ctx> | undefined => {
      const b = best.get(k(this.find(id), c));
      if (!b) return undefined;
      const node = this.all[b.node];
      const kids = node.args.map((a, i) => build(a, b.kids[i])!);
      return { node, ctx: c, kids, cost: b.cost, size: b.size };
    };
    return build(root, ctx);
  }

  /** The cost and size of the concrete term `term(id)` in `ctx`, under the same model (no choice is made). */
  termCost<Ctx extends string>(id: Id, ctx: Ctx, cost: CostModel<Ctx>): { cost: number; size: number } {
    const n = this.all[id];
    const { own, kids } = cost(n, ctx, i => this.all[n.args[i]].constant);
    let total = own,
      size = 1;
    n.args.forEach((a, i) => {
      const r = this.termCost(a, kids[i], cost);
      total += r.cost;
      size += r.size;
    });
    return { cost: total, size };
  }

  // ---------- explanations ----------
  /** The rule applications that prove `term(a) = term(b)`: those on the forest path, and those of every premise. */
  explain(a: Id, b: Id, out: Set<J> = new Set(), seen: Set<Edge<J>> = new Set()): Set<J> {
    if (a === b) return out;
    if (this.find(a) !== this.find(b)) throw new Error(`egraph: ${a} and ${b} are not proved equal`);
    const up = (x: Id): Id[] => {
      const path = [x];
      for (let e = this.proof[x]; e; e = this.proof[e.to]) path.push(e.to);
      return path;
    };
    const pa = up(a),
      pb = up(b),
      inB = new Set(pb);
    const meet = pa.find(x => inB.has(x))!;
    for (const path of [pa, pb])
      for (const x of path) {
        if (x === meet) break;
        const e = this.proof[x]!;
        if (seen.has(e)) continue;
        seen.add(e);
        if (e.just !== null) out.add(e.just);
        for (const [p, q] of e.premises) this.explain(p, q, out, seen);
      }
    return out;
  }
  /** The rule applications that prove `term(from)` equal to the extracted term. */
  explainExtraction<Ctx extends string>(from: Id, to: Extracted<Ctx>, out: Set<J> = new Set()): Set<J> {
    this.explain(from, to.node.id, out);
    to.kids.forEach((kid, i) => this.explainExtraction(to.node.args[i], kid, out));
    return out;
  }
}
