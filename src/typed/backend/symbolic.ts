/**
 * IRWB-075-A: symbolic terms for the selection validator (select-check.ts), their normal forms and their concrete
 * meaning.
 *
 * **Raw terms** are what the two symbolic evaluators build: the evaluator's side from `typed.blocks` statements, the
 * machine side from `MInsn`s read through a definitional table. Both use one operator vocabulary with one meaning
 * (`evaluate`'s `binop`, `f32Op`, and the few operators the target adds: `divm`/`remm` for RISC-V's total division,
 * `mulh`, the sign injections `fsgnj`/`fsgnjn`/`fsgnjx`, `ite` for a merge of two paths, `load32`/`load16u` over a
 * memory, `st32`/`st16` making a memory). Symbols (`in`) name the entry state: locals `L<i>`, the memory `M0`, the
 * frame-array base `FP`, arguments `A<i>`, and a call's results `R<k>.<j>` and memory `CM<k>`. Raw terms are
 * hash-consed in a `Terms` table, so equal raw terms are one object.
 *
 * **Normal forms** (`Normalizer`): wrapping `add`, `sub`, `mul` and `shl` by a constant are polynomials over Z/2^32
 * (`src/stdlib/term/poly.ts`) in atoms; 0/1 atoms (`lt`, `ltu`, `eqz`, `feq`, `flt`, `fle`) are idempotent, so
 * conditions are polynomials too (the Boolean ring); comparisons are brought to `lt`, `ltu`, `eqz` with constants
 * on the right; shift amounts are taken modulo 32; the two division-by-constant sequences of the selector are
 * recognized (a power of two with its rounding bias; divmagic, proved per site by the inequality in the design
 * note, section 5). Each rule is an identity over 32-bit integers, so equal normal forms denote equal values for
 * every valuation of the symbols. With facts, two more rules hold under a recorded premise: `divm(x, 2^k)` is
 * `x >> k` when `x ≥ 0`.
 *
 * **Concrete meaning** (`evaluateRaw`): every raw operator on 32-bit values, symbols and memories given by a
 * valuation; the validator rejects only when a valuation makes the two sides differ.
 */
import {
  polyConstant,
  polyConstantValue,
  polyEqual,
  polyModulo,
  polyMonomials,
  polyPlus,
  polySymbol,
  polyTimes,
  type Poly,
} from '../../stdlib/term/poly.js';
import { binop } from '../evaluate.js';
import { f32Op } from '../f32.js';

export interface Sym {
  readonly id: number;
  readonly op: string;
  readonly args: readonly Sym[];
  readonly imm?: number | string;
}

export const MIN = -0x80000000,
  MAX = 0x7fffffff;

/** A hash-consing table of terms: `make` returns the one term with that operator, immediate and children. */
export class Terms {
  private readonly table = new Map<string, Sym>();
  private readonly all: Sym[] = [];
  make(op: string, args: readonly Sym[] = [], imm?: number | string): Sym {
    const key = `${op}|${imm ?? ''}|${args.map(a => a.id).join(',')}`;
    let t = this.table.get(key);
    if (!t) {
      t = imm === undefined ? { id: this.all.length, op, args } : { id: this.all.length, op, args, imm };
      this.all.push(t);
      this.table.set(key, t);
    }
    return t;
  }
  c(v: number): Sym {
    return this.make('c', [], v | 0);
  }
  sym(name: string): Sym {
    return this.make('in', [], name);
  }
  byId(id: number): Sym {
    return this.all[id];
  }
  get size(): number {
    return this.all.length;
  }
}

/** A readable text of a term (for messages), cut at `depth`. */
export function showSym(t: Sym, depth = 6): string {
  if (t.op === 'c') return String(t.imm);
  if (t.op === 'in') return String(t.imm);
  if (depth <= 0) return '…';
  if (t.op === '+') {
    // a sum: its monomials `c*id*id`, the ids those of its atoms
    const atoms = new Map(t.args.map(a => [String(a.id), showSym(a, depth - 1)]));
    return String(t.imm)
      .split(';')
      .map(m => {
        const [c, ...ids] = m.split('*').filter(x => x !== '');
        const factors = ids.map(id => atoms.get(id) ?? `#${id}`);
        return factors.length ? (c === '1' ? factors.join('·') : `${c}·${factors.join('·')}`) : c;
      })
      .join(' + ');
  }
  const imm = t.imm !== undefined ? `:${t.imm}` : '';
  return `${t.op}${imm}(${t.args.map(a => showSym(a, depth - 1)).join(', ')})`;
}

const BOOL = new Set(['lt', 'ltu', 'eqz', 'feq', 'flt', 'fle']);
const COMMUTATIVE = new Set(['and', 'or', 'xor', 'mulh']);

/** A range fact about a raw term, and the premise it is (which analysis, which value, which statement). */
export interface RangeFact {
  readonly term: Sym;
  readonly lo: number;
  readonly hi: number;
  readonly premise: string;
}

/**
 * Normal forms of raw terms, memoized; normal terms live in a table of their own (`n`). With `facts`, the
 * normalizer also applies the rules that hold under a range fact, and records each fact it relied on in `used`.
 */
export class Normalizer {
  readonly n = new Terms();
  private readonly memo = new Map<number, Sym>();
  private readonly polys = new Map<number, Poly>();
  readonly used = new Set<string>();
  private factIndex: Map<number, RangeFact> | null = null;
  private indexing = false;
  constructor(private readonly facts: readonly RangeFact[] | null = null) {}

  private readonly idem = (name: string): boolean => BOOL.has(this.n.byId(+name).op);
  private readonly one = polyConstant(1);

  /** The polynomial of a normal term: its own for a sum, a constant, or the term as one atom. */
  poly(t: Sym): Poly {
    if (t.op === 'c') return polyConstant(t.imm as number);
    if (t.op === '+') return this.polys.get(t.id)!;
    return polySymbol(String(t.id));
  }
  /** The normal term of a polynomial: a constant, a lone atom with coefficient 1, or a sum. */
  fromPoly(p: Poly): Sym {
    const c = polyConstantValue(p);
    if (c !== undefined) return this.n.c(c);
    const ms = polyMonomials(p);
    if (ms.length === 1 && ms[0][1] === 1 && !ms[0][0].includes('·')) return this.n.byId(+ms[0][0]);
    const atoms = [...new Set(ms.flatMap(([m]) => (m ? m.split('·') : [])))]
      .map(Number)
      .sort((a, b) => a - b);
    const t = this.n.make(
      '+',
      atoms.map(a => this.n.byId(a)),
      ms.map(([m, c]) => `${c}*${m.replace(/·/g, '*')}`).join(';'),
    );
    this.polys.set(t.id, p);
    return t;
  }
  private plus(a: Sym, b: Sym, sign: 1 | -1 = 1): Poly {
    return polyPlus(this.poly(a), this.poly(b), sign);
  }
  private times(a: Poly, b: Poly): Poly {
    return polyTimes(a, b, this.idem);
  }
  /** Whether a normal term only takes the values 0 and 1: a 0/1 constant or atom, or p with p·p = p over 0/1 atoms. */
  isBool(t: Sym): boolean {
    if (t.op === 'c') return t.imm === 0 || t.imm === 1;
    if (BOOL.has(t.op)) return true;
    if (t.op !== '+') return false;
    if (!t.args.every(a => BOOL.has(a.op))) return false;
    const p = this.poly(t);
    return polyEqual(this.times(p, p), p);
  }
  private not(t: Sym): Sym {
    return this.fromPoly(polyPlus(this.one, this.poly(t), -1));
  }
  private constOf(t: Sym): number | undefined {
    return t.op === 'c' ? (t.imm as number) : undefined;
  }
  private fact(t: Sym): RangeFact | undefined {
    if (!this.facts || this.indexing) return undefined;
    if (!this.factIndex) {
      this.indexing = true;
      this.factIndex = new Map();
      for (const f of this.facts) {
        const k = this.norm(f.term).id,
          old = this.factIndex.get(k);
        // two facts about one value both hold: keep the narrower (the first, when neither is)
        if (!old || f.hi - f.lo < old.hi - old.lo) this.factIndex.set(k, f);
      }
      this.indexing = false;
    }
    return this.factIndex.get(t.id);
  }

  norm(t: Sym): Sym {
    let r = this.memo.get(t.id);
    if (!r) {
      r = this.compute(t);
      this.memo.set(t.id, r);
    }
    return r;
  }

  private compute(t: Sym): Sym {
    const n = this.n;
    if (t.op === 'c') return n.c(t.imm as number);
    if (t.op === 'in') return n.sym(t.imm as string);
    const a = t.args.map(x => this.norm(x));
    switch (t.op) {
      case 'add':
      case 'sub':
        return this.division(this.fromPoly(this.plus(a[0], a[1], t.op === 'add' ? 1 : -1)));
      case 'mul':
        return this.fromPoly(this.times(this.poly(a[0]), this.poly(a[1])));
      case 'shl': {
        const k = this.constOf(a[1]);
        if (k !== undefined) return this.fromPoly(this.times(this.poly(a[0]), polyConstant(1 << (k & 31))));
        return n.make('shl', [a[0], this.amount(a[1])]);
      }
      case 'shr':
      case 'shru':
        return this.shift(t.op, a[0], a[1]);
      case 'and':
      case 'or':
      case 'xor':
        return this.bitwise(t.op, a[0], a[1]);
      case 'eq':
        return this.eqz(this.plus(a[0], a[1], -1));
      case 'ne':
        return this.not(this.eqz(this.plus(a[0], a[1], -1)));
      case 'eqz':
        return this.eqz(this.poly(a[0]));
      case 'lt':
      case 'ltu':
        return this.less(t.op, a[0], a[1]);
      case 'gt':
        return this.less('lt', a[1], a[0]);
      case 'gtu':
        return this.less('ltu', a[1], a[0]);
      case 'le':
        return this.not(this.less('lt', a[1], a[0]));
      case 'leu':
        return this.not(this.less('ltu', a[1], a[0]));
      case 'ge':
        return this.not(this.less('lt', a[0], a[1]));
      case 'geu':
        return this.not(this.less('ltu', a[0], a[1]));
      case 'divm':
        return this.divm(a[0], a[1]);
      case 'remm': {
        const x = this.constOf(a[0]),
          y = this.constOf(a[1]);
        if (x !== undefined && y !== undefined) return n.c(riscvRem(x, y));
        if (y === 1 || y === -1) return n.c(0);
        return n.make('remm', a);
      }
      case 'mulh': {
        const x = this.constOf(a[0]),
          y = this.constOf(a[1]);
        if (x !== undefined && y !== undefined) return n.c(mulh(x, y));
        return n.make(
          'mulh',
          [...a].sort((p, q) => p.id - q.id),
        );
      }
      case 'ite': {
        const c = this.constOf(a[0]);
        if (c !== undefined) return c ? a[1] : a[2];
        if (a[1] === a[2]) return a[1];
        // ite(c, x, y) = y + c·(x − y) for a 0/1 condition: exact modulo 2^32 at c = 0 and at c = 1
        if (this.isBool(a[0]))
          return this.fromPoly(
            polyPlus(this.poly(a[2]), this.times(this.poly(a[0]), this.plus(a[1], a[2], -1))),
          );
        return n.make('ite', a);
      }
      // f32: comparisons in three directions, reinterpretations as the identity, sign injections by name
      case 'fne':
        return this.not(n.make('feq', a));
      case 'fgt':
        return n.make('flt', [a[1], a[0]]);
      case 'fge':
        return n.make('fle', [a[1], a[0]]);
      case 'f2bits':
      case 'bits2f':
        return a[0];
      case 'fsgnj':
      case 'fcopysign':
        return a[0] === a[1] ? a[0] : n.make('fcopysign', a);
      case 'fsgnjn':
        return a[0] === a[1] ? n.make('fneg', [a[0]]) : n.make('fsgnjn', a);
      case 'fsgnjx':
        return a[0] === a[1] ? n.make('fabs', [a[0]]) : n.make('fsgnjx', a);
    }
    return n.make(t.op, COMMUTATIVE.has(t.op) ? [...a].sort((p, q) => p.id - q.id) : a, t.imm);
  }

  /** A shift amount read modulo 32: its polynomial with every coefficient reduced modulo 32 (32 divides 2^32). */
  private amount(t: Sym): Sym {
    return this.fromPoly(polyModulo(this.poly(t), 32));
  }

  private shift(op: 'shr' | 'shru', x: Sym, k: Sym): Sym {
    const n = this.n;
    const c = this.constOf(k);
    if (c === undefined) return n.make(op, [x, this.amount(k)]);
    const s = c & 31,
      v = this.constOf(x);
    if (s === 0) return x;
    if (v !== undefined) return n.c(op === 'shr' ? v >> s : v >>> s);
    if (op === 'shr') {
      // the rounding bias of a signed division by 2^s: sra(y + srl(sra(y, 31), 32 − s), s) is divm(y, 2^s)
      const p = this.poly(x);
      for (const [m, coef] of p) {
        if (coef !== 1 || !m || m.includes('·')) continue;
        const b = n.byId(+m);
        if (b.op !== 'shru' || this.constOf(b.args[1]) !== 32 - s) continue;
        const inner = b.args[0];
        if (inner.op !== 'shr' || this.constOf(inner.args[1]) !== 31) continue;
        const y = inner.args[0];
        if (polyEqual(polyPlus(p, polySymbol(m), -1), this.poly(y))) return this.divm(y, n.c(1 << s));
      }
    }
    return n.make(op, [x, n.c(s)]);
  }

  private bitwise(op: 'and' | 'or' | 'xor', x: Sym, y: Sym): Sym {
    const n = this.n;
    const a = this.constOf(x),
      b = this.constOf(y);
    if (a !== undefined && b !== undefined) return n.c(op === 'and' ? a & b : op === 'or' ? a | b : a ^ b);
    if (a !== undefined) return this.bitwise(op, y, x);
    if (x === y) return op === 'xor' ? n.c(0) : x;
    if (b === 0) return op === 'and' ? n.c(0) : x;
    if (b === -1 && op !== 'xor') return op === 'and' ? x : n.c(-1);
    const bx = this.isBool(x);
    if (bx && b === 1) return op === 'xor' ? this.not(x) : op === 'and' ? x : n.c(1);
    if (bx && this.isBool(y)) {
      const px = this.poly(x),
        py = this.poly(y),
        xy = this.times(px, py);
      if (op === 'and') return this.fromPoly(xy);
      const sum = polyPlus(px, py);
      return this.fromPoly(polyPlus(sum, op === 'or' ? xy : this.times(xy, polyConstant(2)), -1));
    }
    return n.make(
      op,
      [x, y].sort((p, q) => p.id - q.id),
    );
  }

  /** eqz of a polynomial: a constant, the negation of a 0/1 term, eqz(x − y) for eqz(x ^ y), the sign canonical. */
  private eqz(p: Poly): Sym {
    const n = this.n;
    const c = polyConstantValue(p);
    if (c !== undefined) return n.c(+(c === 0));
    const t = this.fromPoly(p);
    if (this.isBool(t)) return this.not(t);
    if (p.size === 1) {
      const [[m, coef]] = [...p];
      if ((coef === 1 || coef === -1) && m && !m.includes('·')) {
        const x = n.byId(+m);
        if (x.op === 'xor') return this.eqz(this.plus(x.args[0], x.args[1], -1));
      }
    }
    const neg = this.fromPoly(polyPlus(new Map(), p, -1));
    const key = (s: Sym) => (s.op === '+' ? String(s.imm) : `1*${s.id}`);
    return n.make('eqz', [key(neg) < key(t) ? neg : t]);
  }

  /** lt and ltu with a constant on the right: c < y is ¬(y < c + 1) unless c is the maximum (then it is false). */
  private less(op: 'lt' | 'ltu', x: Sym, y: Sym): Sym {
    const n = this.n;
    const a = this.constOf(x),
      b = this.constOf(y);
    const lt = (p: number, q: number) => (op === 'lt' ? p < q : p >>> 0 < q >>> 0);
    if (a !== undefined && b !== undefined) return n.c(+lt(a, b));
    if (x === y) return n.c(0);
    if (a !== undefined) {
      if (a === (op === 'lt' ? MAX : -1)) return n.c(0);
      return this.not(this.less(op, y, n.c(a + 1)));
    }
    if (b === (op === 'lt' ? MIN : 0)) return n.c(0);
    if (op === 'ltu' && b === 1) return this.eqz(this.poly(x));
    return n.make(op, [x, y]);
  }

  /** RISC-V's total signed division, with the divisor's sign moved out and the facts' rule for a power of two. */
  private divm(x: Sym, y: Sym): Sym {
    const n = this.n;
    const a = this.constOf(x),
      d = this.constOf(y);
    if (d === undefined) return n.make('divm', [x, y]);
    if (a !== undefined) return n.c(riscvDiv(a, d));
    if (d === 1) return x;
    if (d === -1) return this.fromPoly(polyPlus(new Map(), this.poly(x), -1));
    if (d < 0 && d !== MIN) return this.fromPoly(polyPlus(new Map(), this.poly(this.divm(x, n.c(-d))), -1));
    if (d > 0 && (d & (d - 1)) === 0) {
      const f = this.fact(x);
      if (f && f.lo >= 0) {
        this.used.add(f.premise);
        return n.make('shr', [x, n.c(31 - Math.clz32(d))]);
      }
    }
    return n.make('divm', [x, y]);
  }

  /**
   * The divmagic sequence of a sum: `sra(mulh(x, m) [+ x], s) + srl(x, 31)` (or without the `sra` when s = 0) is
   * `divm(x, d)` for the d the inequality of the design note proves (0 < e, e·2^31 ≤ 2^(32+s), e = m·d − 2^(32+s),
   * m read unsigned; the `+ x` is there exactly when the encoded m is negative).
   */
  private division(t: Sym): Sym {
    if (t.op !== '+') return t;
    const n = this.n,
      p = this.poly(t);
    for (const [m, coef] of p) {
      if (coef !== 1 || !m || m.includes('·')) continue;
      const sgn = n.byId(+m);
      if (sgn.op !== 'shru' || this.constOf(sgn.args[1]) !== 31) continue;
      const x = sgn.args[0];
      const rest = polyPlus(p, polySymbol(m), -1);
      let q = this.fromPoly(rest),
        s = 0;
      if (q.op === 'shr' && this.constOf(q.args[1]) !== undefined) {
        s = this.constOf(q.args[1])!;
        q = q.args[0];
      }
      // q is mulh(x, m), or mulh(x, m) + x
      let mulhTerm: Sym | undefined,
        plusX = false;
      if (q.op === 'mulh') mulhTerm = q;
      else if (q.op === '+') {
        const qp = this.poly(q);
        const withoutX = polyPlus(qp, this.poly(x), -1);
        const h = this.fromPoly(withoutX);
        if (h.op === 'mulh') {
          mulhTerm = h;
          plusX = true;
        }
      }
      if (!mulhTerm) continue;
      const [u, v] = mulhTerm.args;
      const other = u === x ? v : v === x ? u : undefined;
      const mc = other && this.constOf(other);
      if (mc === undefined || mc < 0 !== plusX) continue;
      const d = magicDivisor(mc, s);
      if (d !== undefined) return this.divm(x, n.c(d));
    }
    return t;
  }
}

/** The divisor d for which `(mulh(x, m) [+ x]) >> s` plus the sign bit is trunc(x / d) for every x, or undefined. */
export function magicDivisor(m: number, s: number): number | undefined {
  const mu = BigInt(m >>> 0),
    p = 1n << BigInt(32 + s);
  if (mu === 0n) return undefined;
  const d = p / mu + 1n;
  if (d < 2n || d >= 1n << 31n) return undefined;
  const e = mu * d - p;
  return e > 0n && e * (1n << 31n) <= p ? Number(d) : undefined;
}

export const riscvDiv = (a: number, b: number): number =>
  b === 0 ? -1 : a === MIN && b === -1 ? MIN : (a / b) | 0;
export const riscvRem = (a: number, b: number): number =>
  b === 0 ? a : a === MIN && b === -1 ? 0 : a % b | 0;
const mulh = (a: number, b: number): number => Number((BigInt(a) * BigInt(b)) >> 32n) | 0;

// ------------------------------------------------------------------------------------------ the concrete meaning
/** A memory: a pseudo-random base (a function of its name and the address) under the bytes stores wrote. */
interface Mem {
  readonly base: string;
  readonly bytes: Map<number, number>;
}
/** A valuation: the value of each symbol, and of each base memory's words. */
export interface Valuation {
  symbol(name: string): number;
  word(base: string, address: number): number;
}

const EDGES = [0, 1, -1, 2, MIN, MAX, MIN + 1, 31, 32, 65535];
function mix(text: string, n: number): number {
  let h = (2166136261 ^ n) >>> 0;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}
/** Valuation `trial`: each value is an edge value (0, ±1, 2, MIN, MAX, …) with probability 1/2, else uniform. */
export function valuation(trial: number): Valuation {
  const pick = (h: number, g: number) => (h & 1 ? EDGES[(h >>> 1) % EDGES.length] : g | 0);
  return {
    symbol: name => pick(mix(name, trial), mix(name, trial + 7919)),
    word: (base, address) => pick(mix(`${base}@${address}`, trial), mix(`${base}@${address}`, trial + 7919)),
  };
}

/** The value of a raw term under a valuation (a number, or a memory for a memory term); memoized in `memo`. */
export function evaluateRaw(t: Sym, v: Valuation, memo = new Map<number, number | Mem>()): number | Mem {
  const known = memo.get(t.id);
  if (known !== undefined) return known;
  const r = compute(t, v, memo);
  memo.set(t.id, r);
  return r;
}
function readByte(m: Mem, at: number, v: Valuation): number {
  const b = m.bytes.get(at);
  if (b !== undefined) return b;
  const w = at & ~3;
  return (v.word(m.base, w) >>> (8 * (at - w))) & 255;
}
function compute(t: Sym, v: Valuation, memo: Map<number, number | Mem>): number | Mem {
  if (t.op === 'c') return t.imm as number;
  if (t.op === 'in') return v.symbol(t.imm as string);
  if (t.op === 'mem') return { base: t.imm as string, bytes: new Map() };
  const arg = (i: number) => evaluateRaw(t.args[i], v, memo) as number;
  switch (t.op) {
    case 'st32':
    case 'st16': {
      const m = evaluateRaw(t.args[0], v, memo) as Mem,
        at = arg(1),
        x = arg(2);
      const bytes = new Map(m.bytes);
      for (let i = 0; i < (t.op === 'st32' ? 4 : 2); i++) bytes.set((at + i) | 0, (x >>> (8 * i)) & 255);
      return { base: m.base, bytes };
    }
    case 'load32':
    case 'load16u': {
      const m = evaluateRaw(t.args[0], v, memo) as Mem,
        at = arg(1);
      let x = 0;
      for (let i = 0; i < (t.op === 'load32' ? 4 : 2); i++) x |= readByte(m, (at + i) | 0, v) << (8 * i);
      return t.op === 'load32' ? x | 0 : x & 0xffff;
    }
    case 'eqz':
      return +(arg(0) === 0);
    case 'gtu':
      return +(arg(0) >>> 0 > arg(1) >>> 0);
    case 'leu':
      return +(arg(0) >>> 0 <= arg(1) >>> 0);
    case 'divm':
      return riscvDiv(arg(0), arg(1));
    case 'remm':
      return riscvRem(arg(0), arg(1));
    case 'mulh':
      return mulh(arg(0), arg(1));
    case 'ite':
      return arg(0) ? arg(1) : arg(2);
    case 'fsgnj':
      return (arg(0) & 0x7fffffff) | (arg(1) & MIN);
    case 'fsgnjn':
      return (arg(0) & 0x7fffffff) | (~arg(1) & MIN);
    case 'fsgnjx':
      return arg(0) ^ (arg(1) & MIN);
    case 'f2bits':
    case 'bits2f':
      return arg(0);
  }
  if (t.args.length === 2 && BINOP.has(t.op)) return binop(t.op, arg(0), arg(1));
  const r = t.args.length === 1 ? f32Op(t.op, arg(0)) : f32Op(t.op, arg(0), arg(1));
  if (r === undefined) throw new Error(`symbolic: no meaning for ${t.op}`);
  return r;
}
const BINOP = new Set([
  'add',
  'sub',
  'mul',
  'and',
  'or',
  'xor',
  'shl',
  'shr',
  'shru',
  'eq',
  'ne',
  'lt',
  'gt',
  'le',
  'ge',
  'ltu',
  'geu',
]);
