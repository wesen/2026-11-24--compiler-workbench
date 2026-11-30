// Substitute blend's source and inputs at the tool's gallery import. All O2 and reporting code is the tool's.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const source = readFileSync('corpus/projects/blend/main.typed', 'utf8');
const { inputs } = JSON.parse(readFileSync('corpus/projects/blend/project.json', 'utf8'));
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './candela.mjs' && context.parentURL.endsWith('/tools/candela-o2.mjs')) {
      const module = `export const candelaSource = () => ${JSON.stringify(source)},
        candelaInputs = () => (${JSON.stringify(inputs)}), MAX_SOURCE = ${source.length};`;
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(module) };
    }
    return next(specifier, context);
  },
});
