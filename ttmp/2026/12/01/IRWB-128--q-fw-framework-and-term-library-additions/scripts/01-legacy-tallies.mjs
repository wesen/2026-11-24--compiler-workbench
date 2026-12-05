// Run after npm run build. The legacy bytes are pinned in tests/framework/ext-e5.test.mjs.
import { runDifferential } from '../../../../../../dist/framework/contracts/index.js';

const spec = {
  id: 'test.tally-bytes',
  version: '1',
  baseline: 'origin',
  subject: 'candidate',
  count: 2,
  cases: () => [0, 1],
  run: (side, _value, kase) => (side === 'baseline' ? kase : kase + 1),
  compare: (a, b) => a === b,
};

for (const overrides of [
  { compare: () => true, inconclusive: v => v === 0 },
  {},
  { inconclusive: () => true },
]) {
  console.log(JSON.stringify(runDifferential({ ...spec, ...overrides }, {})));
}
