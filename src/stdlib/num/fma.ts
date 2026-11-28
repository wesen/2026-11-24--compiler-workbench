/**
 * The binary32 fused multiply-add on numbers (IRWB-078-A, BACKLOG T11): `x * y + z` rounded once, as IEEE 754's
 * fusedMultiplyAdd and CUDA's `__fmaf_rn` compute it. Domain-independent: Tix's evaluator gives its `fma` op and
 * fused sums this meaning; a second client would be Typed's RV32F `fmadd.s`, should selection ever fuse.
 */
// The binary64 bits of one value, as two 32-bit words (`fmaF32`); word LOW is the low word.
const bits = new Float64Array(1),
  words = new Uint32Array(bits.buffer);
const LOW = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1 ? 0 : 1;
const HIGH = 1 - LOW;
/**
 * IRWB-078-A: the fused multiply-add of binary32 values, `x * y + z` rounded once to binary32 (round to nearest,
 * ties to even), as `__fmaf_rn` computes it. `Math.fround(x * y + z)` rounds twice and is wrong near binary32
 * midpoints. Here the product is exact in binary64 (at most 48 significant bits, exponents within [-298, 256]);
 * TwoSum (Knuth) gives the binary64 sum `s` and its exact error `t`; rounding `s` to odd (if `t` is nonzero and the
 * last bit of `s` is 0, step one ulp toward `t`) gives the exact sum rounded to odd in binary64, and rounding that
 * to binary32 is the correctly rounded result, because binary64 has more than 24 + 2 bits and a wider exponent
 * range (Boldo and Melquiond, Emulation of FMA and Correctly Rounded Sums: Proved Algorithms Using Rounding to
 * Odd, IEEE Trans. Computers 57(4), 2008). An infinite or NaN operand gives IEEE's result through binary64; a zero
 * result has IEEE's sign, because `p + z` is IEEE's sum of the exact product. Only for binary32 operands.
 */
export function fmaF32(x: number, y: number, z: number): number {
  const p = x * y,
    s = p + z;
  if (!Number.isFinite(s)) return Math.fround(s);
  const zs = s - p,
    t = p - (s - zs) + (z - zs);
  if (t === 0) return Math.fround(s);
  bits[0] = s;
  if ((words[LOW] & 1) === 0) {
    // s is not 0 (the exact sum is a nonzero multiple of 2^-298), and an even low word does not carry
    if (t > 0 === s > 0) words[LOW] += 1;
    else if (words[LOW] === 0) {
      words[LOW] = 0xffffffff;
      words[HIGH] -= 1;
    } else words[LOW] -= 1;
  }
  return Math.fround(bits[0]);
}
