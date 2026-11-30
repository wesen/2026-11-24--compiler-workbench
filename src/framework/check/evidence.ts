/**
 * IRWB-081-A (IRWB-079 lane 0C, a prototype): evidence, the one record every check returns, and ways to
 * combine it. Design doc IRWB-079 section 4.3.
 *
 *   - `Verdict` is Kleene's strong three-valued logic: `unknown` is "not decided" (a step limit, an expression
 *     outside a decision procedure, an obligation owed), ordered below both decisions.
 *   - `Strength` is how the verdict was reached: `proved` > `sampled` > `declared`.
 *   - `all` is Kleene conjunction (associative, commutative, idempotent; unit holds/proved; fails absorbs).
 *   - `either` joins alternative evidence for one claim, keeping any failure.
 *   - `firstDecided` runs checks of one claim in order and stops at the first that decides.
 *   - `byParts` checks one claim per part and conjoins the parts, with the decided share as `counts`.
 *
 * A check's `run` may answer with a promise; the combinators answer with a value when every part did, so a
 * synchronous driver can run them (core/steps.ts `drive`).
 *
 * IRWB-084 (IRWB-083 lane 1A): the laws as phase 0 corrected them (design 13.1, corrections 1 and 2) are stated at
 * `all` and `firstDecided` and tested in tests/framework/c1-evidence.test.mjs; `toCheckResult` and `verdictOf`
 * relate evidence to today's `CheckResult`, whose `ok` is the derived view `verdict === 'holds'`.
 */
import { drive, wait, type Steps } from '../core/steps.js';
import type { CheckResult } from '../contracts/types.js';

export type Verdict = 'holds' | 'fails' | 'unknown';
/** Totally ordered: `proved` > `sampled` > `declared`. */
export type Strength = 'proved' | 'sampled' | 'declared';

export interface Counts {
  readonly unit: string;
  readonly holds: number;
  readonly fails: number;
  readonly unknown: number;
}
export interface Evidence {
  /** The claim's id, e.g. `rv32.equations`. */
  readonly claim: string;
  readonly verdict: Verdict;
  /** The strength of the verdict that was reached. */
  readonly strength: Strength;
  /** How, for reports: `sampled`, `exact`, `exhaustive`, `symbolic`, `all`, ... */
  readonly method: string;
  /** Facts the verdict rests on (range facts, a validator's stated assumptions). */
  readonly premises: readonly string[];
  readonly counts?: Counts;
  /** A counterexample when the verdict is `fails`. */
  readonly witness?: unknown;
  /** What this evidence was combined from. */
  readonly parts?: readonly Evidence[];
  /** Why `unknown`, or how it failed, in one line. */
  readonly reason?: string;
  /** The producing check's own record (a differential's tally, a validator's problems), unchanged. */
  readonly detail?: unknown;
}
export interface Check<Ctx> {
  readonly id: string;
  readonly version: string;
  run(ctx: Ctx): Evidence | Promise<Evidence>;
}

const RANK: Record<Strength, number> = { declared: 0, sampled: 1, proved: 2 };
const PRIORITY: Record<Verdict, number> = { unknown: 0, holds: 1, fails: 2 };
const strongest = (a: Strength, b: Strength): Strength => (RANK[a] >= RANK[b] ? a : b);
const weakest = (a: Strength, b: Strength): Strength => (RANK[a] <= RANK[b] ? a : b);

/**
 * The strength a method name supports, for evidence that records a method but no strength (today's `CheckResult`
 * evidence and `Assurance`). F34's rule: a method that is not known to be exact counts as sampled, never as proved.
 */
export function strengthOfMethod(method: string | undefined): Strength {
  switch (method) {
    case 'exact':
    case 'exhaustive':
    case 'proof':
    case 'proved':
    case 'checked-exact':
    case 'symbolic':
      return 'proved';
    case 'declared':
      return 'declared';
    default:
      return 'sampled';
  }
}

const union = (lists: readonly (readonly string[])[]): string[] => [...new Set(lists.flat())];

/**
 * Kleene conjunction of evidence for one claim. The verdict is `fails` if some part fails, `holds` if every part
 * holds, else `unknown`. The strength is taken over the parts that decided the verdict: for `holds` and `unknown`
 * the weakest of them (a chain of three proofs and one sampled step is a sampled chain); for `fails` the strongest
 * of the failing parts, since one proved counterexample refutes a conjunction whatever the others say. The
 * premises are the union; the reason is the first deciding part's. `all(claim)` of no parts is holds/proved.
 */
export function all(claim: string, ...parts: readonly Evidence[]): Evidence {
  const failing = parts.filter(p => p.verdict === 'fails'),
    open = parts.filter(p => p.verdict === 'unknown');
  const verdict: Verdict = failing.length ? 'fails' : open.length ? 'unknown' : 'holds';
  const deciding = failing.length ? failing : open.length ? open : parts;
  const strength = !deciding.length
    ? 'proved'
    : failing.length
      ? deciding.map(p => p.strength).reduce(strongest)
      : deciding.map(p => p.strength).reduce(weakest);
  const reason = verdict === 'holds' ? undefined : deciding.find(p => p.reason)?.reason;
  return {
    claim,
    verdict,
    strength,
    method: 'all',
    premises: union(parts.map(p => p.premises)),
    parts,
    ...(reason !== undefined ? { reason } : {}),
  };
}

/**
 * Alternative evidence for one claim. Prefer fails over holds over unknown, then the strongest part of that
 * verdict. The verdict, strength and premise set are commutative, associative and idempotent. The empty value
 * is unknown/declared, the unit. Any unknown is neutral against a decision.
 *
 * In the graded order below this is not monotone: adding information by improving an unknown to fails/sampled
 * can lower the result from holds/proved to fails/sampled.
 */
export function either(claim: string, ...parts: readonly Evidence[]): Evidence {
  let best: Evidence | undefined;
  for (const part of parts) {
    if (
      !best ||
      PRIORITY[part.verdict] > PRIORITY[best.verdict] ||
      (part.verdict === best.verdict && RANK[part.strength] > RANK[best.strength])
    )
      best = part;
  }
  return {
    claim,
    verdict: best?.verdict ?? 'unknown',
    strength: best?.strength ?? 'declared',
    method: 'either',
    premises: union(parts.map(p => p.premises)),
    parts,
    ...(best?.reason !== undefined ? { reason: best.reason } : {}),
  };
}

/**
 * Checks of one claim, strongest first: run them in order and keep the first that is not `unknown`. Sound only
 * when every check is a check of the same claim. None decided: `unknown`, with the last check's strength and
 * every reason. The evidence's parts are the checks that ran.
 *
 * Laws (design 13.1, correction 1). Associative, with unit a check that always answers `unknown`; not commutative.
 * It is NOT monotone in the plain information order (`unknown` below two incomparable decisions): an undecided proof
 * followed by a sampled `holds` gives holds/sampled, and improving the proof to a counterexample gives fails/proved.
 * It is monotone in the graded order, where lower strength lies below higher whatever the verdict:
 *
 *   e ⊑ e'  iff  e is unknown, or both decide and e.strength < e'.strength, or both decide equally
 *   (so unknown ⊑ x/sampled ⊑ y/proved, for any verdicts x and y)
 *
 * under this precondition: each check decides at one strength only, the checks are listed in non-increasing
 * strength, and two checks of equal strength never decide differently. Then replacing each check by one whose answer
 * lies above it gives a result above the old one: improving a check of fixed strength only turns `unknown` into a
 * decision, so the first deciding check can only move earlier, to one of greater strength (strictly above) or of
 * equal strength (the same verdict, by the precondition). Two sampled checks over different case sets can break the
 * precondition. It is documented, not asserted (decision 1A-7: no client needs the assertion yet).
 */
export function firstDecided<Ctx>(id: string, ...checks: readonly Check<Ctx>[]): Check<Ctx> {
  return {
    id,
    version: checks.map(c => `${c.id}@${c.version}`).join('|'),
    run(ctx: Ctx) {
      return drive(
        (function* (): Steps<Evidence> {
          const tried: Evidence[] = [];
          for (const c of checks) {
            const e = yield* wait(c.run(ctx));
            tried.push(e);
            if (e.verdict !== 'unknown') return { ...e, claim: id, parts: tried };
          }
          const last = tried.at(-1);
          return {
            claim: id,
            verdict: 'unknown',
            strength: last?.strength ?? 'declared',
            method: 'first-decided',
            premises: union(tried.map(e => e.premises)),
            parts: tried,
            reason: tried.map(e => `${e.claim}: ${e.reason ?? 'unknown'}`).join('; ') || 'no check',
          };
        })(),
      );
    },
  };
}

/**
 * One claim per part (a function, a block, a case): `check` runs on `[ctx, part]` for every part, and the results
 * are conjoined with `all`, with the decided share as `counts` in `unit`.
 */
export function byParts<Ctx, P>(
  id: string,
  parts: (ctx: Ctx) => readonly P[],
  check: Check<readonly [Ctx, P]>,
  unit: string,
): Check<Ctx> {
  return {
    id,
    version: `${check.id}@${check.version}/${unit}`,
    run(ctx: Ctx) {
      return drive(
        (function* (): Steps<Evidence> {
          const each: Evidence[] = [];
          for (const p of parts(ctx)) each.push(yield* wait(check.run([ctx, p] as const)));
          const counts: Counts = {
            unit,
            holds: each.filter(e => e.verdict === 'holds').length,
            fails: each.filter(e => e.verdict === 'fails').length,
            unknown: each.filter(e => e.verdict === 'unknown').length,
          };
          return { ...all(id, ...each), method: `by-${unit}`, counts };
        })(),
      );
    },
  };
}

/**
 * Evidence as today's `CheckResult`: `ok` is derived from the verdict, and `evidence` is the producing check's own
 * record (`detail`), or the evidence itself when it is that record (a differential's tally).
 */
export function toCheckResult(e: Evidence): CheckResult {
  return {
    ok: e.verdict === 'holds',
    verdict: e.verdict,
    ...(e.reason !== undefined ? { reason: e.reason } : {}),
    evidence: e.detail ?? e,
  };
}

/**
 * The verdict of a `CheckResult`: its `verdict` when its producer set one (`toCheckResult`); otherwise today's
 * reading, `ok` holds, a tally with no decided case (`evidence.status === 'inconclusive'`) is unknown, and anything
 * else fails. A domain's hand-written result stays valid.
 */
export function verdictOf(r: CheckResult): Verdict {
  if (r.verdict !== undefined) return r.verdict;
  if (r.ok) return 'holds';
  return (r.evidence as { status?: unknown } | undefined)?.status === 'inconclusive' ? 'unknown' : 'fails';
}

/** A check that answers the same evidence whatever the context: a declaration, or an owed obligation. */
export function declared(claim: string, verdict: Verdict, reason?: string): Evidence {
  return {
    claim,
    verdict,
    strength: 'declared',
    method: 'declared',
    premises: [],
    ...(reason !== undefined ? { reason } : {}),
  };
}
