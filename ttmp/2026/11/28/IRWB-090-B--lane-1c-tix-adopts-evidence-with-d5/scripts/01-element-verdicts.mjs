#!/usr/bin/env node
// IRWB-090-B (IRWB-083 lane 1C) probe 01: what the running rule decides per element, today.
//
// The gate compares whole tensors under `running` (contract.ts `compare`, about :144): an element whose bound is
// infinite is `inconclusive`, and today only `differ` rejects, so an inconclusive element counts as agreeing. D5
// makes it `unknown`. This probe measures, on every corpus program and every pass sequence the Tix tests apply
// under `running`, how many cases have an inconclusive element, and what the check's verdict would be under the two
// readings:
//   today: a case agrees if no element differs (an inconclusive element is ignored);
//   D5:    a case's verdict is Kleene conjunction over its elements (all agree -> agrees; some differ -> differs;
//          else inconclusive), and the check is undecided when no case agrees and none differs.
// Run from the repository root after `npm run build`:
//   node ttmp/2026/11/28/IRWB-090-B--*/scripts/01-element-verdicts.mjs
import fs from 'node:fs';
import { compileTix } from '../../../../../../dist/tensor/index.js';
import { cases, meaningGate, runningVerdict, seed } from '../../../../../../dist/tensor/contract.js';
import { evaluate } from '../../../../../../dist/tensor/evaluate.js';
import { contractPass, inlinePass, splitPass } from '../../../../../../dist/tensor/passes.js';
import { applyTransformationSync } from '../../../../../../dist/framework/passes/index.js';
import { seededRandom } from '../../../../../../dist/framework/contracts/index.js';

const PROGRAMS = ['attention', 'conv2d', 'layernorm', 'matmul', 'mlp', 'softmax'];
const SEQUENCES = [['split-sum'], ['inline'], ['inline', 'split-sum'], ['split-sum', 'inline'], ['contract']];
const PASS = { 'split-sum': splitPass, inline: inlinePass, contract: contractPass };
const corpus = name => compileTix(fs.readFileSync(`corpus/tensor/${name}/main.tix`, 'utf8'));

const elementCensus = (ref, got) => {
  const c = { agree: 0, inconclusive: 0, differ: 0 };
  for (let i = 0; i < ref.data.length; i++) c[runningVerdict(ref.data[i], ref.bound[i], got.data[i])]++;
  return c;
};

const rows = [];
for (const name of PROGRAMS) {
  const p = corpus(name);
  for (const sequence of SEQUENCES) {
    // the candidate: the passes applied in order, checked under the default (fixed) rule as optimizeTix does
    let current = p.current;
    let rejected = false;
    for (const pass of sequence) {
      try {
        current = applyTransformationSync(PASS[pass], current, { inputs: { origin: p.origin } }).artifact;
      } catch {
        rejected = true;
        break;
      }
    }
    if (rejected) {
      rows.push({ name, sequence: sequence.join(';'), skipped: 'rejected under the fixed rule' });
      continue;
    }
    // the running rule's cases and reference, exactly as the gate generates them
    const fn = p.origin.value.functions[0];
    const samples = cases(fn, fn, 'tolerance', seededRandom(seed), false, 'running');
    let elements = 0,
      agreeCases = 0,
      inconclusiveCases = 0,
      differCases = 0,
      allInconclusiveCases = 0,
      elements_ = { agree: 0, inconclusive: 0, differ: 0 };
    for (const s of samples) {
      const got = evaluate(current.value.functions.find(f => f.name === s.fn), s.inputs, 'f32');
      const c = elementCensus(s.reference, got);
      elements += s.reference.data.length;
      for (const k of Object.keys(elements_)) elements_[k] += c[k];
      if (c.differ > 0) differCases++;
      else if (c.inconclusive > 0) inconclusiveCases++;
      else agreeCases++;
      if (c.agree === 0 && c.differ === 0) allInconclusiveCases++;
    }
    // the gate's own verdict: today and the gate's tally
    const verdict = meaningGate(p.origin, 'tolerance', { rule: 'running' })(p.current, current);
    const tally = verdict.evidence ?? {};
    rows.push({
      name,
      sequence: sequence.join(';'),
      cases: samples.length,
      elements,
      elements_,
      cases_: { agree: agreeCases, inconclusive: inconclusiveCases, differ: differCases },
      allInconclusiveCases,
      today: { ok: verdict.ok, status: tally.status, agree: tally.agree, inconclusive: tally.inconclusive },
      // D5: a case decides only when every element decides; the check is undecided when no case decides
      d5: differCases > 0 ? 'fails' : agreeCases > 0 ? 'holds' : 'unknown',
    });
  }
}

for (const row of rows) console.log(JSON.stringify(row));
const deciding = rows.filter(r => !r.skipped);
console.log(
  JSON.stringify({
    summary: {
      programs: deciding.length,
      casesWithAnInconclusiveElement: deciding.reduce((a, r) => a + r.cases_.inconclusive, 0),
      cases: deciding.reduce((a, r) => a + r.cases, 0),
      elements: deciding.reduce((a, r) => a + r.elements, 0),
      inconclusiveElements: deciding.reduce((a, r) => a + r.elements_.inconclusive, 0),
      flipsToUnknownUnderD5: deciding.filter(r => r.today.ok && r.d5 !== 'holds').map(r => r.name + ' ' + r.sequence),
    },
  }),
);
