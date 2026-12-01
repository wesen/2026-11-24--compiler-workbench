/**
 * IRWB-130 (Q1 lane Q-B): the observation `query.result` (guide IRWB-123 sections 3.3 and 3.4). What the checks
 * compare is not the rows an interpreter returns but their observation, per query: each row's output values in
 * output order as canonical text, sorted for a bag (a query with `ordered: false`), in order for a list. Equality of
 * observations is then bag (or list) equality, which is the framework's `exact` relation on this observation.
 *
 * Under `within` (decision D3), the bounded output columns (FLOAT SUM and AVG) are taken out of the text and kept
 * as numbers; the reference side also keeps their bounds and whether the bounds decide (`pairable`). Rows pair by
 * position: a list is in order already, and a bag is sorted by the text of its exactly compared columns, so when
 * those texts are unique the two sides' rows pair by index. Only the reference side computes `pairable`: a
 * candidate cannot make its own case inconclusive, and a candidate that repeats a row is refuted on the texts.
 */
import type { Artifact } from '../framework/index.js';
import { evaluateBounded, QueryError, type Database, type Evaluation, type Row } from './evaluate.js';
import { execute } from './execute.js';
import { PhysicalIR, type PhysicalModule } from './physical.js';
import { LogicalIR } from './ir.js';
import type { ColumnId, LogicalModule, Query, Value } from './model.js';

export type Outcome =
  | {
      readonly kind: 'rows';
      readonly query: string;
      readonly ordered: boolean;
      /** Canonical row texts (of the exactly compared columns under `within`); sorted unless `ordered`. */
      readonly rows: readonly string[];
      /** Under `within`: per row, the bounded columns' values; on the reference side their bounds and `pairable`. */
      readonly floats?: {
        readonly values: readonly (readonly (number | null)[])[];
        readonly bounds?: readonly (readonly number[])[];
        readonly pairable: boolean;
      };
    }
  | { readonly kind: 'error'; readonly query: string; readonly code: string };

/** How `observe` treats bounded columns: which output columns, and on the reference side the evaluation's bounds. */
export interface Approximate {
  readonly columns: ReadonlySet<ColumnId>;
  readonly reference?: Pick<Evaluation, 'bound' | 'claim'>;
}

/** Canonical text of values: JSON (-0 prints as 0; NULL and the string "NULL" differ); a non-finite number tagged. */
const text = (values: readonly Value[]): string =>
  JSON.stringify(values, (_k, v) =>
    typeof v === 'number' && !Number.isFinite(v) ? { nonFinite: String(v) } : v,
  );

/** The observation of `rows`, the result of `q`. */
export function observe(q: Query<unknown>, rows: readonly Row[], approx?: Approximate): Outcome {
  const bounded = approx ? q.output.filter(c => approx.columns.has(c.id)) : [];
  if (!bounded.length) {
    const texts = rows.map(r => text(q.output.map(c => r[c.id])));
    return { kind: 'rows', query: q.name, ordered: q.ordered, rows: q.ordered ? texts : texts.sort() };
  }
  const exact = q.output.filter(c => !approx!.columns.has(c.id)),
    ref = approx!.reference;
  let entries = rows.map(r => ({
    key: text(exact.map(c => r[c.id])),
    values: bounded.map(c => r[c.id] as number | null),
    bounds: ref && bounded.map(c => (r[c.id] === null ? 0 : (ref.bound(r)?.[c.id] ?? Infinity))),
  }));
  if (!q.ordered) entries = entries.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const pairable =
    !ref ||
    (ref.claim &&
      entries.every(e => e.bounds!.every(b => b < Infinity)) &&
      (q.ordered || entries.every((e, i) => i === 0 || e.key !== entries[i - 1].key)));
  return {
    kind: 'rows',
    query: q.name,
    ordered: q.ordered,
    rows: entries.map(e => e.key),
    floats: {
      values: entries.map(e => e.values),
      ...(ref ? { bounds: entries.map(e => e.bounds!) } : {}),
      pairable,
    },
  };
}

/**
 * Under `within`: which output columns of each query are bounded (from the reference, the origin), and whether this
 * side is the reference.
 */
export interface Within {
  readonly columns: (query: string) => ReadonlySet<ColumnId>;
  readonly reference: boolean;
}

/** One query of an artifact on `db`: the logical plan is evaluated. A `QueryError` is the outcome `error`. */
export function observeQuery(
  artifact: Artifact<unknown>,
  name: string,
  db: Database,
  within?: Within,
): Outcome {
  try {
    if (artifact.kind === PhysicalIR.id) {
      const m = artifact.value as PhysicalModule;
      const q = m.queries.find(x => x.name === name);
      if (!q) throw new Error(`${artifact.id}: no query ${name}`);
      return observe(q, execute(q, m.catalog, db).rows, within && { columns: within.columns(name) });
    }
    if (artifact.kind !== LogicalIR.id) throw new Error(`no interpreter for IR ${artifact.kind}`);
    const m = artifact.value as LogicalModule;
    const q = m.queries.find(x => x.name === name);
    if (!q) throw new Error(`${artifact.id}: no query ${name}`);
    const ev = evaluateBounded(q, m.catalog, db);
    return observe(
      q,
      ev.rows,
      within && { columns: within.columns(name), ...(within.reference ? { reference: ev } : {}) },
    );
  } catch (error) {
    if (error instanceof QueryError) return { kind: 'error', query: name, code: error.code };
    throw error;
  }
}

/** Every query of an artifact (or those named) on one database, in the module's order. */
export function observeAll(
  artifact: Artifact<unknown>,
  db: Database,
  within?: Within,
  queries: readonly string[] = (artifact.value as { queries: readonly { name: string }[] }).queries.map(
    q => q.name,
  ),
): readonly Outcome[] {
  return queries.map(name => observeQuery(artifact, name, db, within));
}

/** Whether a reference outcome and a candidate's agree, query by query (`a` the reference: it holds the bounds). */
export function sameOutcomes(
  a: readonly Outcome[],
  b: readonly Outcome[],
): true | { readonly ok: false; readonly reason: string } {
  if (a.length !== b.length) return { ok: false, reason: `${a.length} queries against ${b.length}` };
  for (let i = 0; i < a.length; i++) {
    const r = sameOutcome(a[i], b[i]);
    if (r !== true) return { ok: false, reason: `query ${a[i].query}: ${r}` };
  }
  return true;
}

function sameOutcome(a: Outcome, b: Outcome): true | string {
  const show = (o: Outcome) => (o.kind === 'error' ? `error ${o.code}` : `${o.rows.length} rows`);
  if (a.kind === 'error' || b.kind === 'error')
    return a.kind === b.kind && a.kind === 'error' && a.code === (b as { code: string }).code
      ? true
      : `${show(a)} against ${show(b)}`;
  if (a.ordered !== b.ordered)
    return `a ${a.ordered ? 'list' : 'bag'} against a ${b.ordered ? 'list' : 'bag'}`;
  if (a.rows.length !== b.rows.length) return `${show(a)} against ${show(b)}`;
  for (let i = 0; i < a.rows.length; i++)
    if (a.rows[i] !== b.rows[i]) return `row ${i}: ${a.rows[i]} against ${b.rows[i]}`;
  if (!a.floats && !b.floats) return true;
  if (!a.floats?.bounds || !b.floats) return 'bounded columns observed on one side only';
  for (let i = 0; i < a.rows.length; i++)
    for (let j = 0; j < a.floats.values[i].length; j++) {
      const x = a.floats.values[i][j],
        y = b.floats.values[i][j],
        e = a.floats.bounds[i][j];
      if (x === null || y === null ? x !== y : !(Math.abs(y - x) <= e))
        return `row ${i} (${a.rows[i]}): ${y} is not within ${e} of ${x}`;
    }
  return true;
}
