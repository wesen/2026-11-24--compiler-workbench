// Second cross-run layer: neutralize assertions that depend on choices the guide left open, to see whether the
// rest of each failing test passes. Each neutralization is printed. Usage: node 08-neutralize-choices.mjs <dir>
import fs from 'node:fs';
const dir = process.argv[2];
const edits = {
  '03-x-tests-on-y.test.mjs': [
    ['L3: X skips a copy of the incumbent (no comparison); Y compares it (fails), as guide 6.3 L3 words it',
      "      assert.deepEqual(record.comparisons, []);", "      assert.ok(record.comparisons.every(e => e.verdict === 'fails'));"],
    ['refusals: record.incumbent names the first accepted (X) or the first proposed (Y)',
      "assert.deepEqual([record.incumbent, record.chosen, record.reason], ['a', 'c', 'faster']);",
      "assert.deepEqual([record.chosen, record.reason], ['c', 'faster']);"],
    ['refusals: X records refused[phase]; Y has no `refused` field on a record entry',
      "        a.refused?.phase,\n", "        undefined,\n"],
    ['L7: fused prefix discharged before the alternatives run (X) or deferred (Y, guide 6.2 wording)',
      "  assert.equal(o.status, 'rejected');\n  assert.equal(o.certificate.choices, undefined);\n});",
      "  assert.equal(o.status, 'rejected');\n});"],
    ['…and the cost there must not throw on Y (it is observed after the prefix): use an exact cost',
      "seq(rejected, choose('l7', alts(['a', A], ['c', C]), untouchable('sampled')))", "seq(rejected, choose('l7', alts(['a', A], ['c', C]), exact()))"],
    ['drivers: duplicate names / zero alternatives refused at construction (X) — input outside the spec',
      "  assert.throws(\n    () => choose('d', alts(['a', A], ['a', C]), exact()),\n    /choose d needs alternatives with distinct names/,\n  );\n  assert.throws(() => choose('d', [], exact()), /distinct names/);", ""],
    ['store: fused publishes per segment (X) or once (Y); keep only the head and the losers',
      "    assert.ok(published.has(loser(C, afterP)), `${mode}: the winner is published`);", ""],
    ['store: re-run determinism fault only exists in X (Y does not re-run)',
      "  assert.throws(\n    () => runSync(choose('s', alts(['a', A], ['drift', drifting]), exact()), store.retain(r0()), { store }),\n    /choose s: alternative drift gave another outcome when run again to publish it/,\n  );", ""],
  ],
  '04-y-tests-on-x.test.mjs': [
    ['L1/pending equivalent(): Y compares outcome evidence by deep equality; X wraps a single step in all(chain) — compare verdict/strength and flattened claims',
      "  assert.deepEqual(a.evidence, b.evidence);",
      "  { const f = e => [e.verdict, e.strength, (e.claim === 'chain' ? e.parts : [e]).map(p => p.claim)]; assert.deepEqual(f(a.evidence), f(b.evidence)); }"],
    ['L1/pending equivalent(): certificate deep equality likewise compares the evidence field loosely',
      "  const { choices: ac, steps: as, ...left } = a.certificate;\n  const { choices: bc, steps: bs, ...right } = b.certificate;\n  assert.deepEqual(left, right);",
      "  const { choices: ac, steps: as, evidence: ae, ...left } = a.certificate;\n  const { choices: bc, steps: bs, evidence: be, ...right } = b.certificate;\n  assert.deepEqual(left, right);\n  assert.deepEqual([ae.verdict, ae.strength], [be.verdict, be.strength]);"],
    ['L3: Y compares the copy (fails); X skips it',
      "  assert.equal(r.comparisons[0].verdict, 'fails');", "  assert.ok(r.comparisons.every(e => e.verdict === 'fails'));"],
    ['L6: Y ignores an explicit margin on an exact cost; X honours it — drop the margin',
      "choose('outer', [a, inner], cost, { margin: 100 })", "choose('outer', [a, inner], cost)"],
    ['L7: stepwise publication of an alternative\'s intermediate steps (X: as written; Y: the winner\'s result only); fused: X publishes per segment',
      "      mode === 'fused' ? ['x', 'suffix'] : ['x', 'prefix', '1', 'suffix'],",
      "      mode === 'fused' ? ['x', 'prefix', 'intermediate', '1', 'suffix'] : ['x', 'prefix', 'intermediate', '1', 'suffix'],"],
    ['L7: X publishes the prefix before costing in fused mode (discharge point) — drop the store assertion inside the cost',
      "      assert.ok(!store.revisions(input.id).some(a => ['intermediate', '1', '2'].includes(label(a))));", ""],
    ['refusals: refusing evidence is the obligation\'s own check (Y) or the step outcome containing it (X)',
      "  assert.deepEqual(r.alternatives[1].evidence, evidence('wrong', 'fails'));",
      "  assert.ok([r.alternatives[1].evidence, ...(r.alternatives[1].evidence.parts ?? [])].some(e => e.claim === 'wrong' && e.verdict === 'fails'));"],
    ['refusals: Y records the attempted relation of refused alternatives; X only for those with a result',
      "  assert.ok(r.alternatives.slice(0, 3).every(a => a.refusal && a.relation.kind === 'exact'));",
      "  assert.ok(r.alternatives.slice(0, 3).every(a => a.refusal));"],
  ],
};
for (const [file, list] of Object.entries(edits)) {
  let s = fs.readFileSync(`${dir}/${file}`, 'utf8');
  for (const [why, a, b] of list) {
    if (!s.includes(a)) throw new Error(`${file}: not found: ${why}`);
    s = s.replace(a, b);
    console.log(`${file}: ${why}`);
  }
  fs.writeFileSync(`${dir}/${file.replace('.test.mjs', '-neutral.test.mjs')}`, s);
}
