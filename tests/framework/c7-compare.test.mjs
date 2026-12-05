import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareExact,
  compareSampled,
  hodgesLehmann,
  mannWhitneyCounts,
} from '../../dist/framework/check/index.js';

const sample = (key, values) => ({ key, values });
const options = { margin: 0.02, confidence: 0.95 };
const times = [1, 1.001, 1.002, 1.003, 1.004];

function near(actual, expected) {
  // These fixtures need only a few binary64 arithmetic operations.
  assert.ok(
    Math.abs(actual - expected) <= 4 * Number.EPSILON * Math.max(1, Math.abs(expected)),
    `${actual} != ${expected}`,
  );
}

// Table I in Mann and Whitney (1947), https://doi.org/10.1214/aoms/1177730491.
test('Moses intervals recover the published null tails for 5 by 5 and 4 by 4', () => {
  const five = hodgesLehmann([1, 2, 3, 4, 5], [6, 7, 8, 9, 10], 0.95);
  const four = hodgesLehmann([1, 2, 3, 4], [5, 6, 7, 8], 0.95);
  near((1 - five.confidence) / 2, 4 / 252);
  near((1 - four.confidence) / 2, 1 / 70);
  assert.equal(four.lower, 5 / 4);
  assert.equal(four.upper, 8);
});

test('Moses picks ranks 3 and 23 at 95%, and moves to ranks 2 and 24 at the first T7 look', () => {
  const a = [1, 2, 3, 4, 5];
  const b = [6, 7, 8, 9, 10];
  const interval = hodgesLehmann(a, b, 0.95);
  assert.equal(interval.lower, 6 / 4);
  assert.equal(interval.upper, 8);
  assert.equal(interval.estimate, 8 / 3);
  assert.equal(interval.confidence.toFixed(3), '0.968');

  const firstLook = hodgesLehmann(a, b, 1 - 0.05 / 3);
  assert.equal(firstLook.lower, 7 / 5);
  assert.equal(firstLook.upper, 9);
  assert.equal(firstLook.confidence.toFixed(3), '0.984');
});

test('an observation compared with itself has point speedup one and fails', () => {
  const x = sample('same', times);
  for (const margin of [0, options.margin]) {
    const result = compareSampled(x, x, { ...options, margin });
    assert.equal(result.verdict, 'fails');
    assert.deepEqual(result.detail.speedup, { estimate: 1, lower: 1, upper: 1, confidence: 1 });
  }
});

test('a 20% shift holds and records the inputs, effect and comparable pairs', () => {
  const baseline = times.map(x => x * 1.2);
  const premises = ['same workload and device'];
  const result = compareSampled(sample('candidate', times), sample('baseline', baseline), {
    ...options,
    premises,
  });
  assert.equal(result.verdict, 'holds');
  assert.equal(result.strength, 'sampled');
  assert.equal(result.claim, 'faster:candidate:baseline');
  assert.equal(result.method, 'hodges-lehmann/moses');
  assert.deepEqual(result.premises, premises);
  assert.deepEqual(result.counts, { unit: 'pair', holds: 25, fails: 0, unknown: 0 });
  assert.deepEqual(result.detail.n, [5, 5]);
  assert.deepEqual(result.detail.median, [times[2], baseline[2]]);
  assert.deepEqual(result.detail.keys, ['candidate', 'baseline']);
  assert.equal(result.detail.margin, 0.02);
  near(result.detail.speedup.estimate, 1.2);
});

test('a 1% shift falls below the 2% margin and the sampled boundary is inclusive', () => {
  const result = compareSampled(
    sample('candidate', times),
    sample(
      'baseline',
      times.map(x => x * 1.01),
    ),
    options,
  );
  assert.equal(result.verdict, 'fails');
  assert.ok(result.detail.speedup.upper < 1.02);

  const a = sample(
    'a',
    times.map(() => 1),
  );
  const b = sample(
    'b',
    times.map(() => 1.02),
  );
  const boundary = compareSampled(a, b, options);
  assert.equal(boundary.detail.speedup.lower, 1.02);
  assert.equal(boundary.verdict, 'holds');
});

test('interleaved samples straddle the margin and leave the comparison unknown', () => {
  const result = compareSampled(sample('a', [1, 3, 5, 7, 9]), sample('b', [2, 4, 6, 8, 10]), options);
  assert.equal(result.verdict, 'unknown');
  assert.match(result.reason, /interval.*margin/);
  assert.deepEqual(result.counts, { unit: 'pair', holds: 15, fails: 10, unknown: 0 });
});

test('three untied samples per side cannot reach 95% even with separation', () => {
  const result = compareSampled(sample('a', [1, 2, 3]), sample('b', [4, 5, 6]), options);
  assert.equal(result.verdict, 'unknown');
  assert.deepEqual(result.detail.speedup, { estimate: 2.5, lower: 0, upper: Infinity, confidence: 1 });
});

test('ties contribute half a win to U and remain visible as raw pair counts', () => {
  const a = [1, 1, 2];
  const b = [1, 2, 3];
  const counts = mannWhitneyCounts(a, b);
  assert.deepEqual(counts, { less: 5, greater: 1, ties: 3 });
  assert.equal(counts.less + counts.ties / 2, 6.5);
  const result = compareSampled(sample('a', a), sample('b', b), options);
  assert.deepEqual(result.counts, { unit: 'pair', holds: 5, fails: 1, unknown: 3 });
  assert.equal(result.verdict, 'unknown');
});

test('normal approximation above 30 uses the tie-corrected variance and continuity correction', () => {
  const a = Array.from({ length: 31 }, (_, i) => (i < 20 ? 1 : i - 18));
  const b = Array.from({ length: 31 }, (_, i) => 20 + i);
  const interval = hodgesLehmann(a, b, 0.95);
  // U has mean 480.5 and the tie group of size 20 gives SD 69.830... . The normal tail admits k=344.
  const ratios = a.flatMap(x => b.map(y => y / x)).sort((x, y) => x - y);
  assert.equal(interval.lower, ratios[343]);
  assert.equal(interval.upper, ratios[ratios.length - 344]);
  assert.equal(interval.confidence.toFixed(4), '0.9502');
});

test('exact comparison is proved under the named model and keeps ties and the strict margin boundary', () => {
  const a = sample('a', [100]);
  const b = sample('b', [102]);
  const premises = ['cost counted-work@1'];
  const result = compareExact(a, b, { premises });
  assert.equal(result.verdict, 'holds');
  assert.equal(result.strength, 'proved');
  assert.deepEqual(result.premises, premises);
  assert.deepEqual(result.detail.speedup, { estimate: 1.02, lower: 1.02, upper: 1.02, confidence: 1 });
  assert.equal(compareExact(a, b, { margin: 0.02 }).verdict, 'fails');
  assert.equal(compareExact(b, a).verdict, 'fails');
  const tie = compareExact(a, sample('c', [100]));
  assert.equal(tie.verdict, 'fails');
  assert.deepEqual(tie.counts, { unit: 'pair', holds: 0, fails: 0, unknown: 1 });

  const zero = sample('zero', [0]);
  assert.equal(compareExact(zero, a).verdict, 'holds');
  assert.equal(compareExact(zero, a).detail.speedup.estimate, Infinity);
  assert.equal(compareExact(zero, sample('smallest', [Number.MIN_VALUE]), { margin: 1 }).verdict, 'holds');
  assert.equal(compareExact(zero, zero).detail.speedup.estimate, 1);
});
