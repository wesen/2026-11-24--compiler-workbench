import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { stronglyConnected } from '../../../../../../dist/stdlib/graph/scc.js';

for (const [path, extension] of [
  ['src/query', '.ts'],
  ['dist/query', '.js'],
]) {
  const dir = fileURLToPath(new URL('../../../../../../' + path + '/', import.meta.url));
  const nodes = readdirSync(dir)
    .filter(file => file.endsWith(extension) && !file.endsWith('.d.ts'))
    .map(file => resolve(dir, file));
  const local = new Set(nodes);
  const graph = new Map(
    nodes.map(file => {
      const { importedFiles } = ts.preProcessFile(readFileSync(file, 'utf8'));
      const targets = importedFiles
        .map(({ fileName }) => resolve(dirname(file), fileName.replace(/\.js$/, extension)))
        .filter(target => local.has(target));
      return [file, targets];
    }),
  );
  const { members, cyclic } = stronglyConnected({ nodes, succ: file => graph.get(file) });
  const cycles = members.filter((_, index) => cyclic[index]);
  if (cycles.length) {
    console.error(
      path + ' cyclic components:',
      cycles.map(group => group.map(file => basename(file))),
    );
    process.exitCode = 1;
  } else {
    console.log(path + ': ' + nodes.length + ' modules, no import cycles');
  }
}
