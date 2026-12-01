import type { AggFn, Column, Expr, Value } from './model.js';

export interface Position {
  readonly line: number;
  readonly column: number;
}

interface Name {
  readonly name: string;
  readonly at: Position;
}

type Arithmetic = Extract<Expr, { kind: 'arith' }>['op'];
type Comparison = Extract<Expr, { kind: 'cmp' }>['op'];

export type SyntaxExpr = { readonly at: Position } & (
  | { readonly kind: 'col'; readonly name: string; readonly qualifier?: string }
  | { readonly kind: 'lit'; readonly value: Value; readonly float?: boolean }
  | {
      readonly kind: 'binary';
      readonly op: Arithmetic | Comparison | 'and' | 'or';
      readonly left: SyntaxExpr;
      readonly right: SyntaxExpr;
    }
  | { readonly kind: 'not' | 'negate'; readonly arg: SyntaxExpr }
  | { readonly kind: 'isnull'; readonly arg: SyntaxExpr; readonly negated: boolean }
  | { readonly kind: 'agg'; readonly fn: AggFn; readonly arg?: SyntaxExpr }
);

type From =
  | { readonly kind: 'table'; readonly table: Name; readonly alias: Name }
  | { readonly kind: 'join'; readonly left: From; readonly right: From; readonly on?: SyntaxExpr };

export interface Select {
  readonly name: Name;
  readonly distinct: boolean;
  readonly items: readonly (
    | { readonly star: Position }
    | { readonly expr: SyntaxExpr; readonly alias?: Name }
  )[];
  readonly from: From;
  readonly where?: SyntaxExpr;
  readonly group: readonly Extract<SyntaxExpr, { kind: 'col' }>[];
  readonly having?: SyntaxExpr;
  readonly order: readonly { readonly expr: SyntaxExpr; readonly desc: boolean }[];
  readonly limit?: { readonly count: number; readonly at: Position };
}

export interface QuerySyntax {
  readonly tables: readonly {
    readonly name: Name;
    readonly columns: readonly (Column & { readonly at: Position })[];
    readonly key?: readonly Name[];
  }[];
  readonly statistics: readonly {
    readonly table: Name;
    readonly rows: number;
    readonly entries: readonly (
      | { readonly kind: 'ndv' | 'nulls'; readonly column: Name; readonly value: number }
      | { readonly kind: 'range'; readonly column: Name; readonly value: readonly [number, number] }
    )[];
  }[];
  readonly queries: readonly Select[];
}

export function sourceError(at: Position, message: string): never {
  throw new Error(`${at.line}:${at.column}: ${message}`);
}

interface Token {
  readonly kind: 'word' | 'number' | 'string' | 'symbol' | 'end';
  readonly text: string;
  readonly at: Position;
}

function tokenize(source: string): Token[] {
  const pattern =
    /(?<skip>\s+|--[^\r\n]*)|(?<word>[A-Za-z_][A-Za-z_0-9]*)|(?<number>(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?)|(?<string>'(?:[^']|'')*'(?!'))|(?<symbol><>|<=|>=|[(),;.*+<>=-])/y;
  const tokens: Token[] = [];
  let line = 1;
  let column = 1;
  while (pattern.lastIndex < source.length) {
    const offset = pattern.lastIndex;
    const at = { line, column };
    const match = pattern.exec(source);
    if (!match) {
      sourceError(
        at,
        source[offset] === "'"
          ? 'unterminated string'
          : `unexpected character ${JSON.stringify(source[offset])}`,
      );
    }
    const raw = match[0];
    const groups = match.groups!;
    if (!groups.skip) {
      const kind = groups.word ? 'word' : groups.number ? 'number' : groups.string ? 'string' : 'symbol';
      tokens.push({ kind, text: kind === 'word' ? raw.toLowerCase() : raw, at });
    }
    const lines = raw.split(/\r\n|[\r\n]/);
    line += lines.length - 1;
    column = lines.length === 1 ? column + raw.length : lines.at(-1)!.length + 1;
  }
  tokens.push({ kind: 'end', text: '', at: { line, column } });
  return tokens;
}

const types = ['int', 'float', 'string', 'bool'] as const;
const aggregates = ['count', 'sum', 'min', 'max', 'avg'] as const;
const statsKinds = ['ndv', 'nulls', 'range'] as const;
const comparisons = ['=', '<>', '<', '<=', '>', '>='] as const;
const reserved = new Set([
  'create',
  'table',
  'primary',
  'key',
  'stats',
  'rows',
  ...statsKinds,
  'query',
  'as',
  'select',
  'distinct',
  'from',
  'inner',
  'join',
  'on',
  'where',
  'group',
  'by',
  'having',
  'order',
  'asc',
  'desc',
  'limit',
  'null',
  'true',
  'false',
  'and',
  'or',
  'not',
  'is',
  ...types,
]);

export function parseQuery(source: string): QuerySyntax {
  const tokens = tokenize(source);
  let cursor = 0;
  const peek = () => tokens[cursor];
  const take = (text: string) => (peek().text === text ? tokens[cursor++] : undefined);
  const expect = (text: string) => take(text) ?? sourceError(peek().at, `expected ${text.toUpperCase()}`);
  const isName = (token: Token) => token.kind === 'word' && !reserved.has(token.text);
  function name(): Name {
    const token = peek();
    if (!isName(token)) sourceError(token.at, 'expected identifier');
    cursor++;
    return { name: token.text, at: token.at };
  }
  function list<T>(item: () => T): T[] {
    const items = [item()];
    while (take(',')) items.push(item());
    return items;
  }
  function number(): { value: number; float: boolean; at: Position } {
    const at = peek().at;
    const sign = take('-')?.text ?? take('+')?.text ?? '';
    const token = peek();
    if (token.kind !== 'number') sourceError(token.at, 'expected number');
    cursor++;
    const value = Number(sign + token.text);
    const float = /[.e]/i.test(token.text);
    if (!Number.isFinite(value)) sourceError(at, 'expected a finite number');
    return { value, float, at };
  }
  function natural(label: string): { count: number; at: Position } {
    const { value, float, at } = number();
    if (float || !Number.isSafeInteger(value) || value < 0) {
      sourceError(at, `expected a nonnegative safe integer for ${label}`);
    }
    return { count: value, at };
  }
  function column(first = name()): Extract<SyntaxExpr, { kind: 'col' }> {
    return take('.')
      ? { kind: 'col', qualifier: first.name, name: name().name, at: first.at }
      : { kind: 'col', name: first.name, at: first.at };
  }
  function atom(): SyntaxExpr {
    const { kind, text, at } = peek();
    if (take('(')) {
      const expr = expression();
      expect(')');
      return expr;
    }
    const fn = aggregates.find(fn => fn === text);
    if (fn && tokens[cursor + 1].text === '(') {
      cursor += 2;
      if (fn === 'count' && take('*')) {
        expect(')');
        return { kind: 'agg', fn: 'count*', at };
      }
      const arg = expression();
      expect(')');
      return { kind: 'agg', fn, arg, at };
    }
    if (kind === 'string') {
      cursor++;
      return { kind: 'lit', at, value: text.slice(1, -1).replaceAll("''", "'") };
    }
    if (take('null')) return { kind: 'lit', at, value: null };
    if (take('true') || take('false')) return { kind: 'lit', at, value: text === 'true' };
    return column();
  }
  function unary(): SyntaxExpr {
    const token = peek();
    if (
      token.kind === 'number' ||
      (['-', '+'].includes(token.text) && tokens[cursor + 1].kind === 'number')
    ) {
      const { value, float, at } = number();
      if (!float && !Number.isSafeInteger(value))
        sourceError(at, 'INT literal is outside the safe integer range');
      return { kind: 'lit', value, float, at };
    }
    if (take('-')) return { kind: 'negate', arg: unary(), at: token.at };
    return atom();
  }
  function binary(operand: () => SyntaxExpr, operators: readonly (Arithmetic | 'and' | 'or')[]): SyntaxExpr {
    let left = operand();
    for (;;) {
      const op = operators.find(op => op === peek().text);
      if (!op) return left;
      const { at } = tokens[cursor++];
      left = { kind: 'binary', op, left, right: operand(), at };
    }
  }
  const product = () => binary(unary, ['*']);
  const sum = () => binary(product, ['+', '-']);
  function predicate(): SyntaxExpr {
    const left = sum();
    const { at, text } = peek();
    if (take('is')) {
      const negated = Boolean(take('not'));
      expect('null');
      return { kind: 'isnull', arg: left, negated, at };
    }
    const op = comparisons.find(op => op === text);
    if (!op) return left;
    cursor++;
    return { kind: 'binary', op, left, right: sum(), at };
  }
  function not(): SyntaxExpr {
    const token = take('not');
    return token ? { kind: 'not', arg: not(), at: token.at } : predicate();
  }
  const conjunction = () => binary(not, ['and']);
  const expression = () => binary(conjunction, ['or']);

  function table(): QuerySyntax['tables'][number] {
    expect('table');
    const tableName = name();
    expect('(');
    const columns: QuerySyntax['tables'][number]['columns'][number][] = [];
    let key: Name[] | undefined;
    do {
      const primary = take('primary');
      if (primary) {
        if (key) sourceError(primary.at, 'duplicate PRIMARY KEY');
        expect('key');
        expect('(');
        key = list(name);
        expect(')');
      } else {
        const col = name();
        const type = types.find(type => type === peek().text);
        if (!type) sourceError(peek().at, 'expected column type INT, FLOAT, STRING or BOOL');
        cursor++;
        const nullable = !take('not');
        if (!nullable) expect('null');
        else take('null');
        columns.push({ ...col, type, nullable });
      }
    } while (take(','));
    expect(')');
    if (!columns.length) sourceError(tableName.at, 'expected at least one column');
    return { name: tableName, columns, key };
  }

  function statistics(): QuerySyntax['statistics'][number] {
    const table = name();
    expect('rows');
    const { count: rows } = natural('ROWS');
    const entries: QuerySyntax['statistics'][number]['entries'][number][] = [];
    const seen = new Set<string>();
    for (;;) {
      const kind = statsKinds.find(kind => kind === peek().text);
      if (!kind) return { table, rows, entries };
      const token = expect(kind);
      if (seen.has(kind)) sourceError(token.at, `duplicate ${kind.toUpperCase()} statistics`);
      seen.add(kind);
      expect('(');
      entries.push(
        ...list((): (typeof entries)[number] => {
          const column = name();
          if (kind === 'ndv') return { kind, column, value: natural('NDV').count };
          const first = number();
          if (kind === 'range') return { kind, column, value: [first.value, number().value] };
          if (first.value < 0 || first.value > 1)
            sourceError(first.at, 'expected a NULLS fraction between 0 and 1');
          return { kind, column, value: first.value };
        }),
      );
      expect(')');
    }
  }

  function target(): From {
    const table = name();
    const alias = take('as') || isName(peek()) ? name() : table;
    return { kind: 'table', table, alias };
  }
  function join(): From {
    let left = target();
    while (peek().text === 'join' || take('inner')) {
      expect('join');
      const right = target();
      expect('on');
      left = { kind: 'join', left, right, on: expression() };
    }
    return left;
  }
  function select(): Select {
    const query = name();
    expect('as');
    expect('select');
    const distinct = Boolean(take('distinct'));
    const items = list(() => {
      const star = take('*');
      if (star) return { star: star.at };
      const expr = expression();
      return { expr, alias: take('as') ? name() : undefined };
    });
    expect('from');
    let from = join();
    while (take(',')) from = { kind: 'join', left: from, right: join() };
    const where = take('where') ? expression() : undefined;
    let group: Select['group'] = [];
    if (take('group')) {
      expect('by');
      group = list(() => column());
    }
    const having = take('having') ? expression() : undefined;
    let order: Select['order'] = [];
    if (take('order')) {
      expect('by');
      order = list(() => {
        const expr = expression();
        const desc = Boolean(take('desc'));
        if (!desc) take('asc');
        return { expr, desc };
      });
    }
    const limitToken = take('limit');
    const limit = limitToken ? { count: natural('LIMIT').count, at: limitToken.at } : undefined;
    return { name: query, distinct, items, from, where, group, having, order, limit };
  }
  const tables: QuerySyntax['tables'][number][] = [];
  const stats: QuerySyntax['statistics'][number][] = [];
  const queries: Select[] = [];
  while (peek().kind !== 'end') {
    if (take('create')) tables.push(table());
    else if (take('stats')) stats.push(statistics());
    else if (take('query')) queries.push(select());
    else sourceError(peek().at, 'expected CREATE TABLE, STATS or QUERY');
    expect(';');
  }
  return { tables, statistics: stats, queries };
}
