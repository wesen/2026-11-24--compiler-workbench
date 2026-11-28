/**
 * An e-graph with congruence closure, e-class analyses, equality saturation, extraction and explanations
 * (IRWB-072-A, BACKLOG A1): egg's design (Willsey et al., "egg: Fast and Extensible Equality Saturation", POPL
 * 2021) over the standard library's term shapes, for Typed's `eqsat` pass (src/typed/eqsat.ts).
 *
 * The module is domain-independent: it imports only `stdlib/term`'s types, and everything that carries meaning
 * comes from the caller — an e-node's `attr` is the domain's own data as text, the class analysis (`Analysis`),
 * the guards, the value of a template's computed constant, the attr of a node a template makes, and the cost of
 * an e-node. It lives in `src/typed/` because it has one client; the library's admission rule asks for two
 * (Tix's `exprSig` would be the second), and then it moves to `src/stdlib/egraph/` unchanged.
 *
 *   e-node        { op, attr, kids }: an operator over e-class ids
 *   e-class       a set of e-nodes known equal; a union-find over class ids; a hashcons from canonical e-nodes
 *   analysis      a value per class, `make` per e-node and `merge` at unions (egg §4), kept to a fixpoint
 *   rebuild       restores the congruence invariant (a ≡ b ⇒ f(a) ≡ f(b)) after a batch of unions
 *   saturate      every match of every rule on the current graph, then all of them applied, then rebuild;
 *                 until nothing changes or a budget (iterations, e-nodes) is reached
 *   extract       one e-node per class by a domain cost, bottom-up to a fixpoint; ties to fewer nodes, then to
 *                 the earliest term (the input's own)
 *   explain       egg's proof forest (Flatt, Coward, Willsey, Tatlock, Panchekha, "Small Proofs from Congruence
 *                 Closure", FMCAD 2022): every term added has an id; every union is a forest edge between two
 *                 terms labelled by the rule application (with the equalities its match relied on) or by
 *                 congruence; `explain(a, b)` walks the path and expands congruence edges child by child
 *
 * Rebuilding is egg's batch rebuild done in full each time (the canonical e-nodes of every class re-hashed until
 * no two classes share one) rather than egg's parent worklist: the graphs here are one statement's tree and the
 * full pass is linear in their size. The analysis is re-made the same way, to its fixpoint from the current
 * values (a domain analysis must be monotone for this to terminate).
 */
import type { Pattern, Template, TermRule } from '../stdlib/term/types.js';

export type ClassId = number;
export type TermId = number;

/** An operator over e-classes: what the hashcons keys and the rules match. */
export interface ENode {
  readonly op: string;
  readonly attr: string;
  readonly kids: readonly ClassId[];
}

/** An e-class analysis (egg §4): the domain's value per class. `make` must be monotone in the kids' data. */
export interface Analysis<D> {
  make(op: string, attr: string, kids: readonly D[]): D;
  merge(a: D, b: D): D;
  equal(a: D, b: D): boolean;
  /** The class's constant, for `{const}` and `{constVar}` patterns; undefined if it has none. */
  constant(d: D): number | undefined;
}

/** One rule application, as an explanation reports it: the rule, its table, and the premises its guards gave. */
export interface Application {
  readonly rule: string;
  readonly table?: string;
  readonly premises: readonly string[];
  /** The term the rule's left-hand side matched. */
  readonly at: TermId;
}

type Edge =
  | {
      readonly kind: 'rule';
      readonly app: Application;
      /** The equalities the match relied on: a child term and the e-node or constant it was matched as. */
      readonly relies: readonly (readonly [TermId, TermId])[];
    }
  | { readonly kind: 'congruence' };

interface Term {
  readonly op: string;
  readonly attr: string;
  readonly kids: readonly TermId[];
}

interface Member {
  node: ENode;
  /** The term this e-node was first added as (its explanation handle). */
  readonly term: TermId;
}

/** A rule as the e-graph applies it: a `stdlib/term` rule with a template right-hand side and its table. */
export interface ERule<G, C> extends TermRule<G, C> {
  readonly table?: string;
}

/** A variable's binding in a match: its class, and the term at the matched position. */
export interface Bound {
  readonly cls: ClassId;
  readonly term: TermId;
}
export type EBindings = ReadonlyMap<string, Bound>;

/** What a domain supplies to apply its rules. */
export interface RuleDomain<D, G, C> {
  /** Whether guard `g` holds under the bindings (read the classes' data through `graph.data`). */
  guard(g: G, b: EBindings, graph: EGraph<D>): boolean;
  /** The value of a template's computed constant. */
  value(c: C, b: EBindings, graph: EGraph<D>): number;
  /** The e-node a computed constant is: its op and attr (the template's declared type, if any). */
  constant(value: number, type?: string): { readonly op: string; readonly attr: string };
  /** The attr of a node a template makes, from its operator and its kids' terms. */
  attr(op: string, kids: readonly TermId[], graph: EGraph<D>): string;
  /** The premises a firing records (the facts its guards checked); none if absent. */
  premises?(rule: ERule<G, C>, b: EBindings, graph: EGraph<D>): string[];
}

export interface Budget {
  /** Most iterations of match-apply-rebuild. */
  readonly iterations: number;
  /** Most e-nodes (hashcons entries); saturation stops after the iteration that passes it. */
  readonly nodes: number;
}

export interface SaturationReport {
  readonly iterations: number;
  readonly saturated: boolean;
  /** Which budget stopped it, if one did. */
  readonly stop?: 'iterations' | 'nodes';
  readonly nodes: number;
  readonly classes: number;
  readonly applications: number;
}

/** An extracted tree: the chosen e-node of each class, with the term it stands for. */
export interface Extracted {
  readonly cls: ClassId;
  readonly node: ENode;
  readonly term: TermId;
  readonly kids: readonly Extracted[];
  readonly cost: number;
  readonly size: number;
  /** The sum of the extraction's `tie` over the tree. */
  readonly rank: number;
}

/** A domain's cost of an e-node, given its kids' best costs and data (the kids' costs are the domain's to add). */
export type Cost<D> = (
  node: ENode,
  kids: readonly { readonly cost: number; readonly data: D }[],
  data: D,
  root: boolean,
) => number;

export class EGraph<D> {
  private readonly uf: ClassId[] = [];
  private readonly members = new Map<ClassId, Member[]>();
  private readonly datas = new Map<ClassId, D>();
  private readonly hashcons = new Map<string, { cls: ClassId; term: TermId }>();
  private readonly terms: Term[] = [];
  private readonly termClass: ClassId[] = [];
  private readonly termMemo = new Map<string, TermId>();
  /** The table of the rule whose right-hand side made each term; undefined for a term the caller added. */
  private readonly maker: (string | undefined)[] = [];
  private making: string | undefined;
  // the proof forest: a parent pointer per term and the label of the edge to it
  private readonly fparent: TermId[] = [];
  private readonly fedge: (Edge | undefined)[] = [];
  private changed = false;

  constructor(readonly analysis: Analysis<D>) {}

  // ---------- classes ----------
  find(c: ClassId): ClassId {
    let r = c;
    while (this.uf[r] !== r) r = this.uf[r];
    while (this.uf[c] !== r) {
      const n = this.uf[c];
      this.uf[c] = r;
      c = n;
    }
    return r;
  }
  classOf(t: TermId): ClassId {
    return this.find(this.termClass[t]);
  }
  data(c: ClassId): D {
    return this.datas.get(this.find(c))!;
  }
  /** The table of the rule that made term `t`, or undefined if the caller added it. */
  madeBy(t: TermId): string | undefined {
    return this.maker[t];
  }
  term(t: TermId): Term {
    return this.terms[t];
  }
  /** The canonical classes. */
  classes(): ClassId[] {
    return [...this.members.keys()];
  }
  nodes(c: ClassId): readonly Member[] {
    return this.members.get(this.find(c))!;
  }
  get nodeCount(): number {
    return this.hashcons.size;
  }
  get classCount(): number {
    return this.members.size;
  }
  private key(op: string, attr: string, kids: readonly ClassId[]): string {
    return `${op}\u0001${attr}\u0001${kids.map(k => this.find(k)).join(',')}`;
  }

  // ---------- adding ----------
  /** Add the term op(attr)(kids); returns its term id (the same id for the same op, attr and kid terms). */
  add(op: string, attr: string, kidTerms: readonly TermId[]): TermId {
    const memo = `${op}\u0001${attr}\u0001${kidTerms.join(',')}`;
    const known = this.termMemo.get(memo);
    if (known !== undefined) return known;
    const t = this.terms.length;
    this.terms.push({ op, attr, kids: [...kidTerms] });
    this.termMemo.set(memo, t);
    this.fparent.push(t);
    this.fedge.push(undefined);
    this.maker.push(this.making);
    const kids = kidTerms.map(k => this.classOf(k));
    const k = this.key(op, attr, kids);
    const hit = this.hashcons.get(k);
    if (hit) {
      // a term congruent to one already present: the same class, explained by congruence
      this.termClass.push(this.find(hit.cls));
      this.fparent[t] = hit.term;
      this.fedge[t] = { kind: 'congruence' };
      return t;
    }
    const c = this.uf.length;
    this.uf.push(c);
    this.termClass.push(c);
    const node: ENode = { op, attr, kids };
    this.members.set(c, [{ node, term: t }]);
    this.datas.set(
      c,
      this.analysis.make(
        op,
        attr,
        kids.map(x => this.data(x)),
      ),
    );
    this.hashcons.set(k, { cls: c, term: t });
    this.changed = true;
    return t;
  }

  /** Add a domain term through a reader of its op, attr and children; `seen` maps each sub-term to its term id. */
  addTree<T>(
    read: { op(t: T): string; attr(t: T): string; args(t: T): readonly T[] },
    t: T,
    seen?: (x: T, id: TermId) => void,
  ): TermId {
    const kids = read.args(t).map(a => this.addTree(read, a, seen));
    const id = this.add(read.op(t), read.attr(t), kids);
    seen?.(t, id);
    return id;
  }

  // ---------- union ----------
  /** Merge the classes of `a` and `b`, recording why; false if they were already one class. */
  union(a: TermId, b: TermId, why: Edge): boolean {
    const ca = this.classOf(a),
      cb = this.classOf(b);
    if (ca === cb) return false;
    // the proof forest: re-root a's tree at a, then hang it under b
    this.reroot(a);
    this.fparent[a] = b;
    this.fedge[a] = why;
    const [big, small] = this.members.get(ca)!.length >= this.members.get(cb)!.length ? [ca, cb] : [cb, ca];
    this.uf[small] = big;
    this.members.get(big)!.push(...this.members.get(small)!);
    this.members.delete(small);
    this.datas.set(big, this.analysis.merge(this.datas.get(big)!, this.datas.get(small)!));
    this.datas.delete(small);
    this.changed = true;
    return true;
  }
  private reroot(t: TermId): void {
    let prev = t,
      cur = this.fparent[t],
      label = this.fedge[t];
    this.fparent[t] = t;
    this.fedge[t] = undefined;
    while (cur !== prev) {
      const next = this.fparent[cur],
        nextLabel = this.fedge[cur];
      this.fparent[cur] = prev;
      this.fedge[cur] = label;
      prev = cur;
      cur = next;
      label = nextLabel;
    }
  }

  /** Restore congruence and the analysis: re-hash every class's e-nodes until no two classes share one. */
  rebuild(): void {
    for (;;) {
      // congruent e-nodes in different classes: merge the classes (explained by congruence), and look again
      const seen = new Map<string, { cls: ClassId; term: TermId }>(),
        pending: [TermId, TermId][] = [];
      for (const [c, list] of this.members)
        for (const m of list) {
          const k = this.key(m.node.op, m.node.attr, m.node.kids);
          const hit = seen.get(k);
          if (!hit) seen.set(k, { cls: c, term: m.term });
          else if (hit.cls !== c) pending.push([m.term, hit.term]);
        }
      let merged = false;
      for (const [a, b] of pending) merged = this.union(a, b, { kind: 'congruence' }) || merged;
      if (merged) continue;
      // canonical e-nodes, one per key in each class
      this.hashcons.clear();
      for (const [c, list] of this.members) {
        const kept: Member[] = [];
        for (const m of list) {
          const kids = m.node.kids.map(k => this.find(k));
          const k = this.key(m.node.op, m.node.attr, kids);
          if (this.hashcons.has(k)) continue;
          m.node = { op: m.node.op, attr: m.node.attr, kids };
          kept.push(m);
          this.hashcons.set(k, { cls: c, term: m.term });
        }
        this.members.set(c, kept);
      }
      break;
    }
    // the analysis to its fixpoint from the current values
    for (let round = 0; ; round++) {
      let moved = false;
      for (const [c, list] of this.members) {
        let d: D = this.datas.get(c)!;
        for (const m of list)
          d = this.analysis.merge(
            d,
            this.analysis.make(
              m.node.op,
              m.node.attr,
              m.node.kids.map(k => this.data(k)),
            ),
          );
        if (!this.analysis.equal(d, this.datas.get(c)!)) {
          this.datas.set(c, d);
          moved = true;
        }
      }
      if (!moved) break;
      if (round > this.members.size + 1) throw new Error('egraph: the analysis does not reach a fixpoint');
    }
  }

  // ---------- e-matching ----------
  /** Every match of `p` in class `c`: the bindings and the equalities the match relied on. */
  ematch(p: Pattern, c: ClassId): { bind: Map<string, Bound>; relies: [TermId, TermId][]; root: TermId }[] {
    const out: { bind: Map<string, Bound>; relies: [TermId, TermId][]; root: TermId }[] = [];
    if (!('op' in p)) return out;
    for (const m of this.nodes(c)) {
      if (m.node.op !== p.op || m.node.kids.length !== p.args.length) continue;
      const kidTerms = this.terms[m.term].kids;
      const step = (
        i: number,
        bind: Map<string, Bound>,
        relies: [TermId, TermId][],
        k: (b: Map<string, Bound>, r: [TermId, TermId][]) => void,
      ): void => {
        if (i === p.args.length) return k(bind, relies);
        this.matchAt(p.args[i], m.node.kids[i], kidTerms[i], bind, relies, (b, r) => step(i + 1, b, r, k));
      };
      step(0, new Map(), [], (b, r) => out.push({ bind: b, relies: r, root: m.term }));
    }
    return out;
  }
  private matchAt(
    p: Pattern,
    c: ClassId,
    t: TermId,
    bind: Map<string, Bound>,
    relies: [TermId, TermId][],
    k: (b: Map<string, Bound>, r: [TermId, TermId][]) => void,
  ): void {
    if ('var' in p) {
      const b = new Map(bind);
      b.set(p.var, { cls: this.find(c), term: t });
      return k(b, relies);
    }
    if ('same' in p) {
      const prev = bind.get(p.same)!;
      if (this.find(prev.cls) !== this.find(c)) return;
      return k(bind, [...relies, [t, prev.term]]);
    }
    if ('constVar' in p || 'const' in p) {
      const v = this.analysis.constant(this.data(c));
      if (v === undefined) return;
      if ('const' in p && v !== p.const) return;
      const ct = this.constantTerm(c);
      const r: [TermId, TermId][] = ct === t ? relies : [...relies, [t, ct]];
      if ('const' in p) return k(bind, r);
      const b = new Map(bind);
      b.set(p.constVar, { cls: this.find(c), term: ct });
      return k(b, r);
    }
    for (const m of this.nodes(c)) {
      if (m.node.op !== p.op || m.node.kids.length !== p.args.length) continue;
      const kidTerms = this.terms[m.term].kids;
      const step = (i: number, b: Map<string, Bound>, r: [TermId, TermId][]): void => {
        if (i === p.args.length) return k(b, r);
        this.matchAt(p.args[i], m.node.kids[i], kidTerms[i], b, r, (b2, r2) => step(i + 1, b2, r2));
      };
      step(0, bind, m.term === t ? relies : [...relies, [t, m.term]]);
    }
  }
  /** The term of a class's constant e-node (an e-node with no kids whose own make gives the constant). */
  private constantTerm(c: ClassId): TermId {
    for (const m of this.nodes(c))
      if (
        !m.node.kids.length &&
        this.analysis.constant(this.analysis.make(m.node.op, m.node.attr, [])) !== undefined
      )
        return m.term;
    throw new Error('egraph: a class with a constant has no constant e-node');
  }

  // ---------- saturation ----------
  saturate<G, C>(
    rules: readonly ERule<G, C>[],
    domain: RuleDomain<D, G, C>,
    budget: Budget,
  ): SaturationReport {
    let applications = 0,
      iterations = 0,
      stop: 'iterations' | 'nodes' | undefined,
      saturated = false;
    this.rebuild();
    for (;;) {
      if (iterations >= budget.iterations) {
        stop = 'iterations';
        break;
      }
      iterations++;
      const found: {
        rule: ERule<G, C>;
        bind: Map<string, Bound>;
        relies: [TermId, TermId][];
        root: TermId;
      }[] = [];
      for (const c of this.classes()) {
        for (const r of rules)
          for (const m of this.ematch(r.lhs, c))
            if (!r.where || r.where.every(g => domain.guard(g, m.bind, this))) found.push({ rule: r, ...m });
      }
      this.changed = false;
      for (const f of found) {
        if (typeof f.rule.rhs === 'function')
          throw new Error(`egraph: rule ${f.rule.name} has a function right-hand side`);
        this.making = f.rule.table ?? f.rule.name;
        const rhs = this.instantiate(f.rule.rhs, f.bind, domain);
        this.making = undefined;
        const app: Application = {
          rule: f.rule.name,
          ...(f.rule.table ? { table: f.rule.table } : {}),
          premises: domain.premises?.(f.rule, f.bind, this) ?? [],
          at: f.root,
        };
        if (this.union(f.root, rhs, { kind: 'rule', app, relies: f.relies })) applications++;
      }
      this.rebuild();
      if (!this.changed) {
        saturated = true;
        break;
      }
      if (this.nodeCount > budget.nodes) {
        stop = 'nodes';
        break;
      }
    }
    return {
      iterations,
      saturated,
      ...(stop ? { stop } : {}),
      nodes: this.nodeCount,
      classes: this.classCount,
      applications,
    };
  }
  private instantiate<G, C>(tpl: Template<C>, b: EBindings, domain: RuleDomain<D, G, C>): TermId {
    if ('var' in tpl) return b.get(tpl.var)!.term;
    if ('const' in tpl) {
      const n = domain.constant(domain.value(tpl.const, b, this), tpl.type);
      return this.add(n.op, n.attr, []);
    }
    const kids = tpl.args.map(a => this.instantiate(a, b, domain));
    return this.add(tpl.op, domain.attr(tpl.op, kids, this), kids);
  }

  // ---------- extraction ----------
  /**
   * The cheapest tree of class `root` by `cost`; ties go to fewer nodes, then to the lower sum of `tie` over the
   * tree's terms (the domain's preference among equally cheap terms; 0 for every term if absent), then to the
   * earliest term.
   */
  extract(root: ClassId, cost: Cost<D>, tie: (t: TermId) => number = () => 0): Extracted {
    const best = new Map<ClassId, { cost: number; size: number; rank: number; m: Member }>();
    for (let moved = true; moved; ) {
      moved = false;
      for (const [c, list] of this.members)
        for (const m of list) {
          const kids = m.node.kids.map(k => best.get(this.find(k)));
          if (kids.some(k => !k)) continue;
          const total = cost(
            m.node,
            kids.map((k, i) => ({ cost: k!.cost, data: this.data(m.node.kids[i]) })),
            this.datas.get(c)!,
            this.find(c) === this.find(root),
          );
          const size = 1 + kids.reduce((s, k) => s + k!.size, 0),
            rank = tie(m.term) + kids.reduce((s, k) => s + k!.rank, 0);
          const cur = best.get(c);
          if (
            !cur ||
            total < cur.cost ||
            (total === cur.cost &&
              (size < cur.size ||
                (size === cur.size && (rank < cur.rank || (rank === cur.rank && m.term < cur.m.term)))))
          ) {
            best.set(c, { cost: total, size, rank, m });
            moved = true;
          }
        }
    }
    const build = (c: ClassId, depth: number): Extracted => {
      const b = best.get(this.find(c));
      if (!b || depth > 10000) throw new Error('egraph: no finite term to extract');
      return {
        cls: this.find(c),
        node: b.m.node,
        term: b.m.term,
        kids: b.m.node.kids.map(k => build(k, depth + 1)),
        cost: b.cost,
        size: b.size,
        rank: b.rank,
      };
    };
    return build(root, 0);
  }

  // ---------- explanations ----------
  /** The rule applications that prove term `a` equal to term `b` (same class), each once per forest edge. */
  explain(a: TermId, b: TermId, out: Application[] = [], done = new Set<string>()): Application[] {
    if (a === b) return out;
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (done.has(key)) return out;
    done.add(key);
    if (this.classOf(a) !== this.classOf(b)) throw new Error(`egraph: explain(${a}, ${b}) across classes`);
    const up = (t: TermId): TermId[] => {
      const path = [t];
      while (this.fparent[path.at(-1)!] !== path.at(-1)!) path.push(this.fparent[path.at(-1)!]);
      return path;
    };
    const pa = up(a),
      pb = up(b),
      onB = new Set(pb);
    const lca = pa.find(t => onB.has(t))!;
    const edges: [TermId, TermId, Edge][] = [];
    for (const path of [pa, pb])
      for (let i = 0; path[i] !== lca; i++) edges.push([path[i], path[i + 1], this.fedge[path[i]]!]);
    for (const [x, y, e] of edges) {
      if (e.kind === 'rule') {
        for (const [p, q] of e.relies) this.explain(p, q, out, done);
        out.push(e.app);
      } else {
        const tx = this.terms[x],
          ty = this.terms[y];
        for (let i = 0; i < tx.kids.length; i++) this.explain(tx.kids[i], ty.kids[i], out, done);
      }
    }
    return out;
  }
}
