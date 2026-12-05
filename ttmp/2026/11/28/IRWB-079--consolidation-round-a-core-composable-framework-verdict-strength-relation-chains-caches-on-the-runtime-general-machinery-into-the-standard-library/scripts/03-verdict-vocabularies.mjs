// IRWB-079 probe 03: every place in src/ that declares its own vocabulary for "did the check hold, and how
// strongly". Reads source text only. Prints file:line and the literal union for declarations whose members
// include one of the verdict or strength words below.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = new URL('../../../../../../', import.meta.url).pathname;
const walk = (dir, out = []) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
};
const WORDS =
  /'(agree|disagree|differ|inconclusive|pass|fail|n\/a|sound|unsound|proof|sampled|exhaustive|checked|checked-sampled|checked-exact|accepted|rejected|pending|stable|exhausted|error|declared|transferred|by-construction)'/;
const rows = [];
for (const file of walk(join(root, 'src'))) {
  const lines = readFileSync(file, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    // a property or alias whose type is a union of string literals, possibly continued on following lines
    if (!/(^export type \w+ =|readonly \w+\??:|^\s+\w+\??:)\s*(\|\s*)?$|:\s*'[\w/+-]+'(\s*\|\s*'[\w/+-]+')+|=\s*'[\w/+-]+'(\s*\|\s*'[\w/+-]+')+/.test(lines[i]))
      continue;
    let text = lines[i];
    for (let j = i + 1; j < Math.min(i + 8, lines.length) && /^\s*\|/.test(lines[j]); j++) text += ' ' + lines[j].trim();
    const literals = [...text.matchAll(/'([\w/+-]+)'/g)].map(m => m[1]);
    if (literals.length < 2 || !WORDS.test(text)) continue;
    if (!/\|/.test(text)) continue;
    const name = text.match(/(?:type|readonly)?\s*(\w+)\??\s*[:=]/)?.[1] ?? '?';
    rows.push({ at: `${relative(root, file)}:${i + 1}`, name, literals: [...new Set(literals)] });
  }
}
const seen = new Map();
for (const r of rows) {
  const key = r.literals.join(' | ');
  seen.set(key, [...(seen.get(key) ?? []), r]);
}
for (const [key, rs] of [...seen].sort((a, b) => b[1].length - a[1].length))
  console.log(`${key}\n${rs.map(r => `    ${r.at}  (${r.name})`).join('\n')}`);
console.log(`\n${seen.size} distinct vocabularies in ${rows.length} declarations`);
