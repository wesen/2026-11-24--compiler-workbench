// The manager's correspondence refusals, case by case. Usage: node e1-manager-msgs.mjs <root with dist/>
const W = process.argv[2];
const C = await import(`${W}/dist/framework/contracts/index.js`);
const ir = (id, version = '1') => C.defineIR({ id, version, description: id, validate() {}, entities: v => v.ids });
const A = ir('e1.a'), B = ir('e1.b');
const a = C.createArtifact(A, 'in', { ids: ['x', 'y'] });
const b = C.createArtifact(B, 'out', { ids: ['p', 'q'] });
const a2 = C.createArtifact(A, 'out2', { ids: ['x', 'z'] });
const ref = t => ({ artifact: t.id, revision: t.revision });
const def = (to, coverage, toT = B) => C.defineTransformation({ id: 'e1.' + Math.random(), version: '1', description: 'd',
  inputs: { i: A }, outputs: { o: toT }, correspondence: [{ id: 'c', from: 'i', to: 'o', relation: 'r', coverage }], ensures: [] });
const good = { id: 'c', relation: 'r', from: ref(a), to: ref(b), sourceEntities: ['x', 'y'], targetEntities: ['p', 'q'],
  entities: [{ from: ['x'], to: ['p'] }, { from: ['y'], to: ['q'] }] };
const cases = [
  ['ok', good, 'nonempty'],
  ['revision', { ...good, to: { ...good.to, revision: 'zz' } }, 'nonempty'],
  ['no id', { ...good, id: '' }, 'nonempty'],
  ['non-string', { ...good, entities: [{ from: [1], to: ['p'] }] }, 'nonempty'],
  ['source mismatch', { ...good, sourceEntities: ['x'] }, 'nonempty'],
  ['unknown target', { ...good, entities: [...good.entities, { from: ['x'], to: ['w'] }] }, 'nonempty'],
  ['empty', { ...good, entities: [] }, 'nonempty'],
  ['empty partial', { ...good, entities: [] }, 'partial'],
  ['source cover', { ...good, entities: [{ from: ['x'], to: ['p', 'q'] }] }, 'source'],
  ['target cover', { ...good, entities: [{ from: ['x', 'y'], to: ['p'] }] }, 'target'],
  ['both', { ...good, entities: [{ from: ['x', 'y'], to: ['p'] }] }, 'both'],
  ['relation', { ...good, relation: 'other' }, 'nonempty'],
  ['non-canonical', { ...good, extra: () => 1 }, 'nonempty'],
  ['no from', { ...good, from: undefined }, 'nonempty'],
];
for (const [label, corr, coverage] of cases) {
  try {
    await new C.AnalysisManager().verifyTransformation({ i: a }, { o: b }, def('o', coverage), [corr]);
    console.log(label.padEnd(16), 'accepted');
  } catch (e) { console.log(label.padEnd(16), e.constructor.name, e.code ?? '', '|', e.message); }
}
// same IR: deletes / inserts a surviving entity
const sameGood = { id: 'c', relation: 'r', from: ref(a), to: ref(a2), sourceEntities: ['x', 'y'], targetEntities: ['x', 'z'] };
for (const [label, entities] of [
  ['deletes survivor', [{ from: ['x'], to: [] }, { from: ['y'], to: ['z'] }]],
  ['inserts survivor', [{ from: [], to: ['x'] }, { from: ['y'], to: ['z'] }]],
  ['same ok', [{ from: ['x'], to: ['x'] }, { from: ['y'], to: [] }, { from: [], to: ['z'] }]],
]) {
  try {
    await new C.AnalysisManager().verifyTransformation({ i: a }, { o: a2 }, def('o', 'nonempty', A), [{ ...sameGood, entities }]);
    console.log(label.padEnd(16), 'accepted');
  } catch (e) { console.log(label.padEnd(16), e.constructor.name, e.code ?? '', '|', e.message); }
}
