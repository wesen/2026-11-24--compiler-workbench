// IRWB-087-A: the binary16 test's rounding relies on Node 24's Float16Array being IEEE 754 binary16 with
// round-to-nearest-even (the design note says "probed"). This is the probe, kept with its output in
// 01-float16-probe.out.txt. It checks: existence; the value lines (max 65504, and the overflow threshold — the
// midpoint 65520 rounds away to Infinity); ties-to-even (2^-25 is half the smallest subnormal 2^-24 and goes to
// +0, 1.5 * 2^-24 goes to 2 * 2^-24); and that assigning a subnormal and reading it back is exact.
const f = new Float16Array(1);
const round16 = x => {
  f[0] = x;
  return f[0];
};
const cases = [
  ['exists', typeof Float16Array === 'function'],
  ['1.1 -> 1.099609375', round16(1.1) === 1.099609375],
  ['65519 -> 65504 (below the overflow midpoint)', round16(65519) === 65504],
  ['65520 -> Infinity (the midpoint rounds away)', round16(65520) === Infinity],
  ['max stays', round16(65504) === 65504],
  ['tie 2^-25 -> +0 (ties to even)', Object.is(round16(2 ** -25), 0)],
  ['tie 1.5*2^-24 -> 2^-23 (ties to even)', round16(1.5 * 2 ** -24) === 2 ** -23],
  ['smallest subnormal exact', round16(2 ** -24) === 2 ** -24],
  ['negative zero kept', Object.is(round16(-0), -0)],
];
for (const [name, ok] of cases) console.log(`${ok ? 'ok' : 'FAIL'}  ${name}`);
if (cases.some(([, ok]) => !ok)) process.exit(1);
