// IRWB-078-A: an independent oracle for the binary32 fused multiply-add, and adversarial cases for it.
//
// The oracle computes x * y + z exactly as an integer times a power of two (BigInt), then rounds it to binary32
// by hand (round to nearest, ties to even, with subnormals and overflow). It shares nothing with `fmaF32`'s
// TwoSum and rounding-to-odd argument. Non-finite operands take IEEE's special results, which binary64 gives
// exactly (no finite binary32 product overflows binary64).

const f32 = new Float32Array(1),
  u32 = new Uint32Array(f32.buffer);

/** A finite binary32 value as sign, integer significand and exponent: x = (-1)^sign * m * 2^e. */
function decompose(x) {
  f32[0] = x;
  const w = u32[0],
    sign = w >>> 31,
    exp = (w >>> 23) & 0xff,
    frac = w & 0x7fffff;
  return exp === 0 ? { sign, m: BigInt(frac), e: -149 } : { sign, m: BigInt(frac | 0x800000), e: exp - 150 };
}
const bitLength = n => n.toString(2).length;

export function fmaOracle(x, y, z) {
  if (![x, y, z].every(Number.isFinite)) return Math.fround(x * y + z);
  const a = decompose(x),
    b = decompose(y),
    c = decompose(z);
  const ps = a.sign ^ b.sign,
    pm = a.m * b.m,
    pe = a.e + b.e;
  if (pm === 0n && c.m === 0n) return ps && c.sign ? -0 : 0;
  const e = Math.min(pe, c.e);
  const n = (ps ? -pm : pm) * (1n << BigInt(pe - e)) + (c.sign ? -c.m : c.m) * (1n << BigInt(c.e - e));
  if (n === 0n) return 0; // exact cancellation is +0 in round to nearest
  const negative = n < 0n,
    mag = negative ? -n : n;
  // the ulp exponent of the result: 24 significant bits, or the subnormal grid 2^-149
  const q = Math.max(e + bitLength(mag) - 24, -149);
  let m;
  if (q <= e) m = mag << BigInt(e - q);
  else {
    const shift = BigInt(q - e);
    m = mag >> shift;
    const rest = mag & ((1n << shift) - 1n),
      half = 1n << (shift - 1n);
    if (rest > half || (rest === half && (m & 1n) === 1n)) m += 1n;
  }
  const v = Number(m) * 2 ** q; // exact: m <= 2^24 and q >= -149
  const r = v >= 2 ** 128 ? Infinity : v;
  return negative ? -r : r;
}

/** A small seeded generator (mulberry32), so the cases are the same on every run. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fromBits = w => {
  u32[0] = w >>> 0;
  return f32[0];
};

/**
 * Adversarial cases, each [x, y, z] of binary32 values, by family:
 *   - midpoint: x * y is a binary32 midpoint (an odd 25-bit integer times a power of two) and z a tiny power of
 *     two of either sign, below half a binary64 ulp of the product: binary64 rounds the sum onto the midpoint,
 *     and `fround` then breaks the tie the wrong way about half the time (the double rounding);
 *   - near-midpoint: the same with z a few binary64 ulps of the product, either side of the threshold;
 *   - cancellation: z = -fround(x * y) (the result is the product's exact rounding error) and z one binary32 ulp
 *     either side of it;
 *   - subnormal: products and sums whose result is subnormal or underflows;
 *   - zeros: every sign combination of zero products and zero addends;
 *   - overflow: results at and beyond the largest finite binary32 value;
 *   - special: infinities and NaN;
 *   - random: uniformly random bit patterns.
 */
export function adversarialCases(count = 4096, seed = 78) {
  const random = rng(seed);
  const int = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  const sign = () => (random() < 0.5 ? -1 : 1);
  const out = {
    midpoint: [],
    'near-midpoint': [],
    cancellation: [],
    subnormal: [],
    zeros: [],
    overflow: [],
    special: [],
    random: [],
  };
  // an odd A and an odd B whose product has exactly 25 bits
  const oddPair = () => {
    for (;;) {
      const A = 2 * int(2 ** 10, 2 ** 13) + 1,
        B = 2 * int(2 ** 10, 2 ** 13) + 1;
      if (bitLength(BigInt(A * B)) === 25) return [A, B];
    }
  };
  for (let i = 0; i < count; i++) {
    const [A, B] = oddPair();
    const ea = int(-40, 20),
      eb = int(-40, 20);
    const x = sign() * A * 2 ** ea,
      y = B * 2 ** eb;
    const top = Math.floor(Math.log2(Math.abs(x * y)));
    out.midpoint.push([x, y, sign() * 2 ** (top - int(56, 90))]);
    out['near-midpoint'].push([x, y, sign() * 2 ** (top - int(50, 55)) * (1 + int(0, 7) / 8)]);
  }
  for (let i = 0; i < count; i++) {
    const x = Math.fround(sign() * (1 + random()) * 2 ** int(-60, 60)),
      y = Math.fround(sign() * (1 + random()) * 2 ** int(-60, 60));
    const z = Math.fround(-x * y),
      ulp = 2 ** (Math.floor(Math.log2(Math.abs(z))) - 23);
    out.cancellation.push([x, y, z], [x, y, Math.fround(z + ulp)], [x, y, Math.fround(z - ulp)]);
  }
  for (let i = 0; i < count; i++) {
    const x = Math.fround(sign() * (1 + random()) * 2 ** int(-90, -60)),
      y = Math.fround(sign() * (1 + random()) * 2 ** int(-90, -60));
    const z =
      random() < 0.5 ? fromBits(int(0, 0x7fffff) | (random() < 0.5 ? 0x80000000 : 0)) : Math.fround(-x * y);
    out.subnormal.push(
      [x, y, z],
      [fromBits(int(1, 0x7fffff)), Math.fround((1 + random()) * 2 ** int(-3, 3)), 0],
    );
  }
  for (const x of [0, -0, 1, -1, 2 ** -149, -(2 ** -149)])
    for (const y of [0, -0, 3, -3]) for (const z of [0, -0, 5, -5]) out.zeros.push([x, y, z]);
  out.zeros.push([1, -1, 1], [-1, -1, -1], [3, 5, -15], [-3, 5, 15]);
  const MAX = (2 - 2 ** -23) * 2 ** 127;
  for (let i = 0; i < count / 4; i++) {
    const x = Math.fround((1 + random()) * 2 ** int(60, 66)),
      y = Math.fround((1 + random()) * 2 ** int(60, 66));
    out.overflow.push(
      [x, y, sign() * MAX],
      [x, y, 0],
      [MAX, 1, MAX * 2 ** -24],
      [MAX, 1, MAX * 2 ** -25],
      [MAX, -1, -(2 ** 103)],
    );
  }
  const specials = [Infinity, -Infinity, NaN, 0, -0, 1, -1, MAX];
  for (const x of specials) for (const y of specials) for (const z of specials) out.special.push([x, y, z]);
  for (let i = 0; i < 4 * count; i++)
    out.random.push([0, 0, 0].map(() => fromBits(Math.floor(random() * 2 ** 32))));
  return out;
}
