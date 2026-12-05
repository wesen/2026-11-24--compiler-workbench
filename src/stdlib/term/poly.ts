/**
 * Polynomial normal forms over the ring Z/2^w, w ≤ 32 (IRWB-075-A; w = 32 unless a caller names another width), read from any term through a `Signature`: the
 * domain-independent part of round 5's `symbolic-polynomial` decision procedure (`src/typed/rules/decide.ts`),
 * which is now one client of this module; the RV32 selection validator (`src/typed/backend/symbolic.ts`) is the
 * other.
 *
 * A polynomial is a map from monomials to coefficients modulo 2^32 (kept as signed 32-bit integers). A monomial is
 * the sorted list of its atoms' names joined by `·`; the empty monomial is the constant term. Machine integers of
 * width 32 form this commutative ring under wrapping `add`, `sub` and `mul`, and a left shift by a constant `k` is a
 * multiplication by `2^(k mod 32)`, so two terms of these operators with one normal form denote one function. The
 * converse fails (2^31·x·(x − 1) is the zero function), so a difference of normal forms decides nothing: the
 * procedure is sound and incomplete.
 *
 * **Idempotent atoms.** A caller may declare atoms that only take the values 0 and 1 (comparisons): for them
 * `x·x = x`, which holds at 0 and at 1. The polynomials in such atoms then contain the Boolean ring (`x ∧ y` is
 * `x·y`, `¬x` is `1 − x`, `x ∨ y` is `x + y − x·y`), and multilinear normal forms of 0/1 functions are unique when
 * the atoms are independent; conditions and values normalize in one ring.
 */
import type { Signature } from './terms.js';

/**
 * A polynomial over Z/2^w: monomial (sorted atom names joined by `·`, '' for the constant term) → coefficient, kept
 * as the signed w-bit integer it is congruent to.
 */
export type Poly = ReadonlyMap<string, number>;

/** `c` modulo 2^bits, as a signed bits-bit integer (bits from 1 to 32; 2^bits divides 2^32, so wrapping first is exact). */
export const wrapWord = (c: number, bits = 32): number =>
  bits >= 32 ? c | 0 : (c << (32 - bits)) >> (32 - bits);

export const polyConstant = (c: number, bits = 32): Poly =>
  wrapWord(c, bits) ? new Map([['', wrapWord(c, bits)]]) : new Map();
export const polySymbol = (name: string): Poly => new Map([[name, 1]]);

/** `a + sign · b`. */
export function polyPlus(a: Poly, b: Poly, sign: 1 | -1 = 1, bits = 32): Poly {
  const out = new Map(a);
  for (const [m, c] of b) {
    const n = wrapWord((out.get(m) ?? 0) + sign * c, bits);
    if (n) out.set(m, n);
    else out.delete(m);
  }
  return out;
}

/** `a · b`; an atom `idempotent` accepts appears at most once in a monomial (`x·x = x`). */
export function polyTimes(a: Poly, b: Poly, idempotent?: (atom: string) => boolean, bits = 32): Poly {
  const out = new Map<string, number>();
  for (const [ma, ca] of a)
    for (const [mb, cb] of b) {
      let atoms = [...(ma ? ma.split('·') : []), ...(mb ? mb.split('·') : [])].sort();
      if (idempotent) atoms = atoms.filter((x, i) => i === 0 || x !== atoms[i - 1] || !idempotent(x));
      const m = atoms.join('·');
      const n = wrapWord((out.get(m) ?? 0) + Math.imul(ca, cb), bits);
      if (n) out.set(m, n);
      else out.delete(m);
    }
  return out;
}

/**
 * Shift-amount congruence: `p` with every coefficient reduced modulo `k`, for a `k` that divides 2^w (a shift of a
 * w-bit word reads its amount modulo w, a power of two). Two amounts whose difference reduces to the zero
 * polynomial are congruent modulo k for every input, since the congruence survives the wrapping modulo 2^w.
 */
export function polyModulo(p: Poly, k: number): Poly {
  const out = new Map<string, number>();
  for (const [m, c] of p) if (((c % k) + k) % k) out.set(m, ((c % k) + k) % k);
  return out;
}

/** The constant a polynomial is, or undefined when it has a non-constant monomial. */
export function polyConstantValue(p: Poly): number | undefined {
  if (p.size === 0) return 0;
  if (p.size === 1 && p.has('')) return p.get('')!;
  return undefined;
}

/** The monomials of `p` in a canonical order (by monomial text), for comparison and hashing. */
export const polyMonomials = (p: Poly): [string, number][] =>
  [...p].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));

/** Whether two polynomials are one normal form. */
export function polyEqual(a: Poly, b: Poly): boolean {
  if (a.size !== b.size) return false;
  for (const [m, c] of a) if (b.get(m) !== c) return false;
  return true;
}

/** A readable text: `c·monomial` terms in the polynomial's own order, `0` for the zero polynomial. */
export const polyText = (p: Poly): string =>
  p.size ? [...p].map(([m, c]) => (m ? `${c}·${m}` : String(c))).join(' + ') : '0';

/** Which operators of a domain are the ring's, by name; any operator left out is not read as one. */
export interface RingReading {
  readonly add?: string;
  readonly sub?: string;
  readonly mul?: string;
  /** A left shift: by a constant (the signature's `constant` of its second child) it is `· 2^(k mod 32)`. */
  readonly shl?: string;
}

export interface PolynomialOptions<T> {
  readonly ring: RingReading;
  /**
   * Every other term: its polynomial (usually `polySymbol` of a name), or null when the term is outside what the
   * caller reads, which makes the whole term not a polynomial.
   */
  atom(t: T): Poly | null;
  /** A shift amount that is not a constant: the factor it multiplies by, or null (the default) for none. */
  shiftFactor?(amount: T): Poly | null;
  /** Atoms that only take the values 0 and 1. */
  idempotent?(atom: string): boolean;
  /** The word width w of the ring Z/2^w (default 32). */
  readonly bits?: number;
}

/**
 * The polynomial normal form of `t`, or null when `t` (or a part the ring reads) is not a polynomial the options
 * read. A constant is read through the signature's `constant`.
 */
export function polynomialOf<T>(sig: Signature<T>, t: T, o: PolynomialOptions<T>): Poly | null {
  const c = sig.constant?.(t),
    w = o.bits ?? 32;
  if (c !== undefined) return polyConstant(c, w);
  const op = sig.op(t),
    r = o.ring;
  if (op === r.shl) {
    const [x, k] = sig.args(t);
    const a = polynomialOf(sig, x, o);
    if (!a) return null;
    const amount = sig.constant?.(k);
    if (amount !== undefined)
      return polyTimes(a, polyConstant(2 ** (((amount % w) + w) % w), w), o.idempotent, w);
    const f = o.shiftFactor?.(k) ?? null;
    return f ? polyTimes(a, f, o.idempotent, w) : null;
  }
  if (op === r.add || op === r.sub || op === r.mul) {
    const [a, b] = sig.args(t).map(x => polynomialOf(sig, x, o));
    if (!a || !b) return null;
    return op === r.mul ? polyTimes(a, b, o.idempotent, w) : polyPlus(a, b, op === r.add ? 1 : -1, w);
  }
  return o.atom(t);
}
