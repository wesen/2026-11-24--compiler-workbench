import type { Signature } from './terms.js';

/** A sparse polynomial over Z/2^32. Atom keys must not contain the monomial separator. */
export type WordPolynomial = ReadonlyMap<string, number>;

export const wordConstant = (c: number): WordPolynomial => new Map(c | 0 ? [['', c | 0]] : []);
export const wordAtom = (name: string): WordPolynomial => new Map([[name, 1]]);

function accumulate(out: Map<string, number>, m: string, c: number): void {
  const n = ((out.get(m) ?? 0) + c) | 0;
  if (n) out.set(m, n);
  else out.delete(m);
}

export function wordAdd(a: WordPolynomial, b: WordPolynomial, sign: 1 | -1): WordPolynomial {
  const out = new Map(a);
  for (const [m, c] of b) accumulate(out, m, sign * c);
  return out;
}

export function wordMultiply(a: WordPolynomial, b: WordPolynomial): WordPolynomial {
  const out = new Map<string, number>();
  for (const [ma, ca] of a)
    for (const [mb, cb] of b) {
      const m = ma && mb ? [...ma.split('·'), ...mb.split('·')].sort().join('·') : ma || mb;
      accumulate(out, m, Math.imul(ca, cb));
    }
  return out;
}

/** One node of polynomial normalization. The caller supplies forms of the children and domain leaves. */
export function wordPolynomial<T>(
  sig: Signature<T>,
  term: T,
  children: (child: T) => WordPolynomial | null,
  leaf: (term: T) => WordPolynomial | null,
): WordPolynomial | null {
  const c = sig.constant?.(term);
  if (c !== undefined) return wordConstant(c);
  const op = sig.op(term);
  const [a, b] = sig.args(term);
  if (op !== 'add' && op !== 'sub' && op !== 'mul' && op !== 'shl') return leaf(term);
  const left = children(a);
  const shift = op === 'shl' ? sig.constant?.(b) : undefined;
  const right = op === 'shl' ? (shift === undefined ? null : wordConstant(1 << shift)) : children(b);
  if (!left || !right) return null;
  return op === 'mul' || op === 'shl'
    ? wordMultiply(left, right)
    : wordAdd(left, right, op === 'add' ? 1 : -1);
}

/** Compare coefficients modulo a power of two dividing 2^32. */
export function wordCongruent(a: WordPolynomial, b: WordPolynomial, mask: number): boolean {
  return [...wordAdd(a, b, -1).values()].every(c => (c & mask) === 0);
}
