// IRWB-130 probe 01: the JavaScript facts values.ts, observe.ts and the exactSum test rely on (Node 24).
//   node ttmp/2026/12/01/IRWB-130--*/scripts/01-language-probe.mjs
const out = [];
// 1. Array.prototype.sort is stable (ES2019): equal keys keep their input order
const xs = Array.from({ length: 2000 }, (_, i) => ({ k: i % 3, i }));
const sorted = [...xs].sort((a, b) => a.k - b.k);
out.push(['sort stable', sorted.every((x, j) => j === 0 || x.k > sorted[j - 1].k || x.i > sorted[j - 1].i)]);
// 2. JSON.stringify: -0 prints as 0, strings are quoted, so "NULL" and null differ; non-finite prints null (excluded)
out.push(['JSON -0', JSON.stringify([-0, null, 'NULL', true, 1e16, 0.1])]);
out.push(['JSON Infinity', JSON.stringify([Infinity, NaN])]);
// 3. string < compares UTF-16 code units, not locale: 'Z' < 'a', 'Tromsø' vs 'Trondheim'
out.push(['code-unit order', 'Z' < 'a', 'Tromsø' < 'Trondheim', '￿' < '\u{10000}']);
// 4. -0 === 0, Object.is distinguishes; Map keys use SameValueZero (-0 and 0 one key)
const m = new Map([[0, 'zero']]);
out.push(['-0', -0 === 0, Object.is(-0, 0), m.get(-0)]);
// 5. BigInt shifts and the bits of a double through DataView
const dv = new DataView(new ArrayBuffer(8));
dv.setFloat64(0, 0.1);
out.push(['bits of 0.1', dv.getBigUint64(0).toString(16), 1n << 1074n > 0n]);
// 6. 1e16 + 1 - 1e16 depends on order (why FLOAT pools hold 1e16)
out.push(['order matters', 1e16 + 1 - 1e16, 1e16 - 1e16 + 1]);
for (const line of out) console.log(line.map(String).join('  '));
