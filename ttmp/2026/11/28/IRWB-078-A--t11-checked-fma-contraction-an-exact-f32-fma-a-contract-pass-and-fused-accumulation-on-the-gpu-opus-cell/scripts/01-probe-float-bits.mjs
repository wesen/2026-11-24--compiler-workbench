// IRWB-078-A probe 01: a Float64Array and a Uint32Array over one buffer alias the binary64 bits, the platform is
// little-endian (word 0 is the low word), and stepping the low word moves the value by one ulp.
const f = new Float64Array(1), w = new Uint32Array(f.buffer);
f[0] = 1;
console.log('1.0 words', w[0].toString(16), w[1].toString(16));
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
console.log('little-endian', littleEndian);
w[0] += 1;
console.log('1 + ulp', f[0] === 1 + 2 ** -52);
f[0] = 2; w[0] = 0xffffffff; w[1] -= 1;
console.log('pred(2)', f[0] === 2 - 2 ** -52);
console.log('node', process.version);
