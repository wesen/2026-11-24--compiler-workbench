// IRWB-095: the census's categories for the symbols defined in this lane's files, from various/02-census.json
// (written by scripts/01-census.mjs). Usage: node 02-file-census.mjs [census.json]
import fs from 'node:fs';
const ticket = 'ttmp/2026/11/28/IRWB-095--k2-the-labs-only-contract-surface-out-of-the-framework-effects-objectives-the-v6-transaction-path';
const file = process.argv[2] ?? `${ticket}/various/02-census.json`;
const files = ['analysis-manager', 'definitions', 'types', 'effects', 'index', 'registry'].map(
  f => `src/framework/contracts/${f}.ts`,
);
const census = JSON.parse(fs.readFileSync(file, 'utf8'));
const counts = {};
const nobody = [];
for (const e of census.exports) {
  if (!files.includes(e.definition)) continue;
  // the design's five groups (IRWB-093 section 2): "nobody" is no importing file outside the defining one
  const areas = Object.keys(e.users);
  const group = !areas.length
    ? 'nobody'
    : e.category === 'no external users'
      ? 'framework only'
      : e.category === 'tests only'
        ? 'tests only'
        : areas.every(a => ['src/labs', 'tests', 'src/framework', 'src/stdlib'].includes(a))
          ? 'labs and tests only'
          : 'a domain';
  counts[e.definition] ??= {};
  counts[e.definition][group] = (counts[e.definition][group] ?? 0) + 1;
  if (group === 'nobody') nobody.push(`${e.definition.split('/').pop()}#${e.name}`);
}
const total = {};
for (const c of Object.values(counts)) for (const [k, v] of Object.entries(c)) total[k] = (total[k] ?? 0) + v;
console.log(JSON.stringify({ counts, total, nobody }, null, 1));
