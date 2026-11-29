"""Replay the first mechanical extraction against interpreter.ts at 5d0b369."""
from pathlib import Path
import re
from textwrap import dedent

source = Path('src/framework/strategy/interpreter.ts')
s = source.read_text()
start = s.index('      let value: unknown;\n      switch (node.kind)')
end = s.index('      check();', start)
arms = s[start:end].split('      switch (node.kind) {\n')[1].removesuffix('      }\n')
state = '''
interface HandlerState {
  current: unknown;
  frame: Frame;
  r: MutableRecord;
  path: string;
  maxConcurrency: number;
  evaluate(template: Template | undefined, current: unknown, frame: Frame, fallback: unknown): unknown;
  call(ref: AlgorithmRef, kind: AlgorithmKind, current: unknown, args: unknown, record: MutableRecord): Steps<unknown>;
  evidence(record: MutableRecord, label: string, data: unknown): void;
  sub(child: StrategyNode, slot: string, value?: unknown, frame?: Frame): Steps<unknown>;
  skip(child: StrategyNode, record: MutableRecord, path: string, frame: Frame, reason: string): void;
  group<T>(items: readonly T[], limit: number, run: (item: T, index: number) => Steps<unknown>, skip: (item: T, index: number) => void): Steps<unknown[]>;
}
type Handlers = {
  [K in StrategyNode['kind']]: (node: Extract<StrategyNode, {kind: K}>, state: HandlerState) => Steps<unknown>;
};
const handlers: Handlers = {
'''
parts = re.split(r"^        case '([^']+)':(?: \{)?\n", arms, flags=re.M)
for kind, body in zip(parts[1::2], parts[2::2]):
    body = dedent(body.removesuffix('        }\n').removesuffix('          break;\n'))
    if kind == 'sequence':
        body = body.replace('value = current;', 'let value = current;') + 'return value;\n'
    elif kind == 'fork':
        body = body.replace('value = {', 'const value = {') + 'return value;\n'
    elif kind == 'repeatUntilStable':
        body = body.replace('let converged = false;\n', '').replace('    value = next;\n    converged = true;\n    break;', '    return next;').replace('if (!converged)\n', '')
    elif kind == 'attempt':
        body = body.replace('value = yield* sub(node.body', 'const value = yield* sub(node.body').replace('} catch (error)', '  return value;\n} catch (error)').replace('value = yield* sub(node.fallback', 'return yield* sub(node.fallback')
    else:
        body = re.sub(r'^value = ', 'return ', body, flags=re.M)
    args = [k for k in ['current','frame','r','path','maxConcurrency','evaluate','call','evidence','sub','skip','group'] if re.search(r'\b' + k + r'\b', body)]
    state += '*'+kind+'(node, { '+', '.join(args)+' }) {\n'+body+'},\n'
state += '};\n'
dispatch = '''      // The table checks each handler against its own discriminant. Indexing by a union
      // loses that correlation in TypeScript. The same node supplies the key and the argument.
      const handle = handlers[node.kind] as (node: StrategyNode, state: HandlerState) => Steps<unknown>;
      const value = yield* handle(node, { current, frame, r, path, maxConcurrency, evaluate, call, evidence, sub, skip, group });
'''
s = s[:start] + dispatch + s[end:]
s = s.replace('/** Execute an immutable plan', state+'\n/** Execute an immutable plan')
source.write_text(s)
