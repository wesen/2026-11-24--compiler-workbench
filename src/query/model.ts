export type ColumnType = 'int' | 'float' | 'string' | 'bool';
/** A value of a column: null is SQL's NULL. An int is a safe integer; a float any binary64 number. */
export type Value = number | string | boolean | null;

export interface Column {
  readonly name: string;
  readonly type: ColumnType;
  readonly nullable: boolean;
}
export interface TableStats {
  readonly rows: number;
  readonly ndv: Readonly<Record<string, number>>; // distinct non-null values per column
  readonly nulls: Readonly<Record<string, number>>; // fraction of NULLs per column
  readonly range: Readonly<Record<string, readonly [number, number]>>;
}
export interface Table {
  readonly name: string;
  readonly columns: readonly Column[];
  readonly key?: readonly string[]; // a declared primary key (unique, not null)
  readonly stats: TableStats;
}
export interface Catalog {
  readonly tables: Readonly<Record<string, Table>>;
}

/** A bound column: `alias.column` for a scan's column, `node.name` for a computed one (an aggregate, an expression). */
export type ColumnId = string;

/** Scalar expressions, typed by the binder. */
export type Expr =
  | { readonly kind: 'col'; readonly id: ColumnId }
  /** `type` is present only where the value's own type is not the literal's: an integral FLOAT literal (`3.0`). */
  | { readonly kind: 'lit'; readonly value: Value; readonly type?: 'float' }
  | {
      readonly kind: 'cmp';
      readonly op: '=' | '<>' | '<' | '<=' | '>' | '>=';
      readonly args: readonly [Expr, Expr];
    }
  | { readonly kind: 'and' | 'or'; readonly args: readonly Expr[] }
  | { readonly kind: 'not'; readonly arg: Expr }
  | { readonly kind: 'isnull'; readonly arg: Expr; readonly negated: boolean }
  | { readonly kind: 'arith'; readonly op: '+' | '-' | '*'; readonly args: readonly [Expr, Expr] };

export type AggFn = 'count*' | 'count' | 'sum' | 'min' | 'max' | 'avg';
export interface Agg {
  readonly id: ColumnId;
  readonly fn: AggFn;
  readonly arg?: Expr;
  readonly distinct?: boolean;
}
export interface SortKey {
  readonly expr: Expr;
  readonly desc: boolean;
}

/** Logical operators. A node names its inputs by node id; a query is a tree of nodes. */
export type LogicalNode =
  | {
      readonly op: 'scan';
      readonly table: string;
      readonly alias: string;
      readonly columns: readonly string[];
    }
  | { readonly op: 'select'; readonly input: string; readonly pred: Expr }
  | {
      readonly op: 'project';
      readonly input: string;
      readonly exprs: readonly { readonly id: ColumnId; readonly expr: Expr }[];
    }
  | { readonly op: 'join'; readonly left: string; readonly right: string; readonly cond: Expr } // inner; TRUE is a product
  | {
      readonly op: 'aggregate';
      readonly input: string;
      readonly group: readonly ColumnId[];
      readonly aggs: readonly Agg[];
    }
  | { readonly op: 'distinct'; readonly input: string }
  | { readonly op: 'sort'; readonly input: string; readonly keys: readonly SortKey[] }
  | { readonly op: 'limit'; readonly input: string; readonly count: number };

export interface OutputColumn {
  readonly name: string;
  readonly id: ColumnId;
  readonly type: ColumnType;
  readonly nullable: boolean;
}
export interface Query<N> {
  readonly name: string;
  readonly root: string;
  readonly nodes: Readonly<Record<string, N>>;
  readonly output: readonly OutputColumn[];
  /** The result is a list (ORDER BY at the root, possibly under LIMIT), else a bag. */
  readonly ordered: boolean;
}
export interface Module<N> {
  readonly catalog: Catalog;
  readonly queries: readonly Query<N>[];
}
export type LogicalModule = Module<LogicalNode>;
