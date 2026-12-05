// In-flight batches under onUnavailable. Usage: node e3-inflight.mjs <worktree>
const W = process.argv[2];
const C = await import(`${W}/dist/framework/contracts/index.js`);
const Num = C.defineType({ id: 'e3.num', version: '1', description: 'n', validate() {} });
let up = false; const batches = [];
const inv = C.differential({ id: 'e3', version: '1', description: 'd', inputs: { a: Num, b: Num }, baseline: 'a', subject: 'b',
  count: 3, cases: () => [0, 1, 2], run: (_s, v, n) => n, compare: (x, y) => x === y,
  baselineKey: () => 'base', subjectKey: (v, n) => `${v}:${n}`,
  decide: (_i, _c, todo) => { batches.push([...todo]); return new Promise((res, rej) => setTimeout(() => up ? res(todo.map(() => ({ v: 'agree' }))) : rej(new Error('down')), 10)); } });
const chk = C.differentialCheck(inv, x => x);
C.differentialStats(true);
const [r1, r2, r3] = await Promise.allSettled([chk.run({ a: 0, b: 0 }), inv.check(null, { a: 0, b: 0 }), chk.run({ a: 0, b: 0 })]);
console.log('check:', r1.value?.verdict, r1.value?.reason, '| invariant:', r2.status, r2.reason?.message, '| check2:', r3.value?.verdict);
console.log('batches after outage', JSON.stringify(batches), 'stats', JSON.stringify(C.differentialStats()));
up = true;
const after = await chk.run({ a: 0, b: 0 });
console.log('after recovery:', after.verdict, 'batches', JSON.stringify(batches));
console.log('memo replay (sync):', JSON.stringify(chk.run({ a: 0, b: 0 }).counts));
