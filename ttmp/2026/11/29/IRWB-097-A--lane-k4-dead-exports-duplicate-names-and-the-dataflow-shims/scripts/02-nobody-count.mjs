// IRWB-097-A: count the census's "nobody" rows (no import anywhere outside the defining
// file) for K4's files (src/framework/core/, ir/, dataflow/, contracts/differential.ts),
// overall and split by file. Usage: node scripts/02-nobody-count.mjs <census.json> [more.json ...]
import fs from 'node:fs';

const inK4 = (r) =>
  /^src\/framework\/(core\/|ir\/|dataflow\/)/.test(r.definition) ||
  r.definition === 'src/framework/contracts/differential.ts';

for (const path of process.argv.slice(2)) {
  const c = JSON.parse(fs.readFileSync(path, 'utf8'));
  const rows = c.exports;
  const nobody = rows.filter((r) => Object.keys(r.users).length === 0);
  const frameworkRows = rows.filter((r) => r.definition.startsWith('src/framework/'));
  const frameworkNobody = frameworkRows.filter((r) => Object.keys(r.users).length === 0);
  const mine = nobody.filter(inK4);
  const perFile = {};
  for (const r of mine) perFile[r.definition] = (perFile[r.definition] ?? 0) + 1;
  console.log(path);
  console.log(
    `  rows ${rows.length}, framework rows ${frameworkRows.length}, nobody ${nobody.length}, framework nobody ${frameworkNobody.length}, K4 nobody ${mine.length}`
  );
  for (const [file, n] of Object.entries(perFile).sort()) console.log(`    ${n}  ${file}`);
}
