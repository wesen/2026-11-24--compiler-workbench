// IRWB-132 (Q1 lane Q-D): the rule table and its verification. Every rule's recorded evidence matches its
// fingerprint; every rule is sound (its campaign re-run here agrees with the record: R1, R2 and R3 proved under the
// one-row argument's premises, the others sampled over small bags); the mutants of guide 3.7 that are rules (and R4
// without a non-empty grouping) are refuted with a counterexample; the term view keeps node ids and mints new ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindQuery } from '../../dist/query/bind.js';
import { parseQuery } from '../../dist/query/parser.js';
import {
  DISTINCT_RULES,
  fold,
  fromTerm,
  NORMALIZE_RULES,
  PRUNE_COLUMNS,
  PUSH_RULES,
  ruleContext,
  toTerm,
} from '../../dist/query/rules.js';
import {
  MUTANT_CAMPAIGNS,
  PROOF_PREMISES,
  RULE_CAMPAIGNS,
  RULE_EVIDENCE,
  ruleFingerprint,
  verifyRule,
} from '../../dist/query/rules-verify.js';

const PROVED = [
  'split-conjunction',
  'push-selection-join-left',
  'push-selection-join-right',
  'selection-into-join',
];

test('every rule of the passes has a campaign, and every campaign a recorded evidence matching its fingerprint', () => {
  const names = [...NORMALIZE_RULES, ...PUSH_RULES, ...DISTINCT_RULES, PRUNE_COLUMNS].map(r => r.name).sort();
  assert.deepEqual(RULE_CAMPAIGNS.map(c => c.rule.name).sort(), names);
  assert.deepEqual(Object.keys(RULE_EVIDENCE).sort(), names);
  for (const c of RULE_CAMPAIGNS) {
    const record = RULE_EVIDENCE[c.rule.name];
    assert.equal(record.version, c.rule.version, c.rule.name);
    assert.equal(
      record.fingerprint,
      ruleFingerprint(c),
      `${c.rule.name} changed since it was verified; re-run IRWB-132's scripts/01-rules-evidence.mjs write`,
    );
  }
});

test('a fingerprint changes with the rule, the code it closes over, and its campaign', () => {
  const c = RULE_CAMPAIGNS[0];
  const base = ruleFingerprint(c);
  const variants = [
    { ...c, rule: { ...c.rule, where: [] } },
    { ...c, rule: { ...c.rule, version: '2' } },
    { ...c, source: `${c.source} ` },
    { ...c, semantics: () => c.semantics() },
    { ...c, options: { ...c.options, domain: `${c.options.domain} ` } },
  ];
  for (const v of variants) assert.notEqual(ruleFingerprint(v), base);
});

test('every recorded rule holds: R1-R3 proved with the domain and the three premises, the others sampled', () => {
  for (const [name, { evidence: e }] of Object.entries(RULE_EVIDENCE)) {
    assert.equal(e.claim, `rule:${name}@1`);
    assert.equal(e.verdict, 'holds', name);
    assert.equal(e.counts.fails + e.counts.unknown, 0, name);
    assert.ok(e.counts.holds > 0, name);
    if (PROVED.includes(name)) {
      assert.equal(e.strength, 'proved', name);
      assert.equal(e.method, 'exhaustive one-row');
      assert.deepEqual(e.premises.slice(1), PROOF_PREMISES, name);
    } else {
      assert.equal(e.strength, 'sampled', name);
      assert.equal(e.method, 'exhaustive small-bag');
      assert.equal(e.premises.length, 1, name);
    }
  }
});

test('every rule is sound: its campaign, run again, agrees with the record', () => {
  for (const c of RULE_CAMPAIGNS) {
    const { evidence } = verifyRule(c);
    const recorded = RULE_EVIDENCE[c.rule.name].evidence;
    assert.deepEqual(evidence, recorded, c.rule.name);
  }
});

test('the mutants that are rules are refuted, each with its counterexample', () => {
  const refuted = Object.fromEntries(MUTANT_CAMPAIGNS.map(c => [c.rule.name, verifyRule(c).evidence]));
  for (const [name, e] of Object.entries(refuted)) {
    assert.deepEqual([e.verdict, e.strength], ['fails', 'proved'], name);
    assert.ok(e.counts.fails > 0 && e.witness, name);
  }
  // R2 without its side condition: a selection on f's column pushed onto e is not a plan of Q0's IR
  const unguarded = refuted['push-selection-join-left/mutant-unguarded'].witness;
  assert.equal(unguarded.case.p.args[0].id, 'f.c');
  assert.match(unguarded.reason, /not a plan: node s: unproduced column f\.c/);
  // the side conditions the guide's table omits (errors are strict): an expression that can raise must not be moved
  // to rows it was not evaluated on. R2 pushed onto e evaluates e.a + e.a on a row the empty f would have dropped;
  // R1 with the raising conjunct outside evaluates it on fewer rows than the conjunction did
  for (const name of ['push-selection-join-left/mutant-unsafe', 'split-conjunction/mutant-unsafe-outer']) {
    const w = refuted[name].witness;
    assert.ok(
      w.case.e.some(row => row[0] === 2 ** 52),
      name,
    );
    assert.match(w.reason, /"kind":"error","query":"q","code":"overflow"/, name);
  }
  // x = x to TRUE on a nullable column: the row whose a is NULL is kept
  const self = refuted['fold-predicates/mutant-nullable-self-equality'].witness;
  assert.deepEqual(self.case.p, {
    kind: 'cmp',
    op: '=',
    args: [
      { kind: 'col', id: 'g.a' },
      { kind: 'col', id: 'g.a' },
    ],
  });
  assert.ok(self.case.g.some(row => row[0] === null));
  // σ_q ⊎ σ_¬q → E, in the IR as q OR NOT q → TRUE: the row on which q is unknown
  const middle = refuted['fold-predicates/mutant-excluded-middle'].witness;
  assert.equal(middle.case.p.kind, 'or');
  assert.ok(middle.case.g.some(row => row[0] === null));
  // R4 without G ≠ ∅: σ_FALSE(γ_∅(e)) is empty, γ_∅(σ_FALSE(e)) one row (count 0)
  const empty = refuted['push-selection-aggregate/mutant-empty-group'].witness;
  assert.deepEqual(empty.case.G, []);
  assert.match(empty.reason, /"rows":\[\]\} against .*"rows":\["\[0\]"\]/);
});

test('toTerm and fromTerm keep every node and id of every corpus query', () => {
  for (const schema of ['shop', 'uni', 'graph', 'star']) {
    const m = bindQuery(parseQuery(readFileSync(`corpus/query/${schema}/main.sql`, 'utf8')));
    for (const q of m.queries) {
      const back = fromTerm(q, toTerm(q));
      assert.deepEqual(back.nodes, q.nodes, q.name);
      assert.equal(back.root, q.root);
    }
  }
});

test('ids are minted from their origin, never reused; two nodes with one id are refused', () => {
  const q = {
    name: 'q',
    root: 'n4',
    output: [],
    ordered: false,
    nodes: {
      n4: { op: 'scan', table: 't', alias: 't', columns: [] },
      'n4.1': { op: 'scan', table: 't', alias: 'u', columns: [] },
    },
  };
  const ctx = ruleContext({ tables: {} }, q);
  assert.deepEqual([ctx.fresh('n4'), ctx.fresh('n4'), ctx.fresh('n4.2')], ['n4.2', 'n4.3', 'n4.2.1']);
  const t = toTerm(q);
  assert.throws(() => fromTerm(q, { ...t, inputs: [t] }), /two nodes share the id n4/);
});

test('R7 folds: literals, NULL comparisons, NOT NULL self-equality; never a nullable self-equality or an excluded middle', () => {
  const col = id => ({ kind: 'col', id }),
    lit = value => ({ kind: 'lit', value }),
    cmp = (op, a, b) => ({ kind: 'cmp', op, args: [a, b] });
  const notNull = id => id === 'k';
  assert.deepEqual(fold(cmp('<', lit(0), lit(1)), notNull), lit(true));
  assert.deepEqual(fold(cmp('=', col('a'), lit(null)), notNull), lit(null));
  assert.deepEqual(fold(cmp('=', col('k'), col('k')), notNull), lit(true));
  assert.deepEqual(fold(cmp('=', col('a'), col('a')), notNull), cmp('=', col('a'), col('a')));
  const q = cmp('=', col('a'), lit(0));
  const middle = { kind: 'or', args: [q, { kind: 'not', arg: q }] };
  assert.deepEqual(fold(middle, notNull), middle);
  assert.deepEqual(fold({ kind: 'and', args: [q, lit(true)] }, notNull), q);
  // FALSE absorbs an AND only when every argument is safe (errors are strict)
  const arith = cmp('>', { kind: 'arith', op: '*', args: [col('a'), col('a')] }, lit(0));
  assert.deepEqual(fold({ kind: 'and', args: [q, lit(false)] }, notNull), lit(false));
  assert.deepEqual(fold({ kind: 'and', args: [arith, lit(false)] }, notNull), {
    kind: 'and',
    args: [arith, lit(false)],
  });
});
