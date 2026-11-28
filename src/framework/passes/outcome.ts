/**
 * IRWB-084 (IRWB-083 lane 1A): the outcome of one application, as a value. Design doc IRWB-079 section 4.5.
 *
 * `runApplication` (transformation.ts) returns one of five statuses where `runTransformation` throws:
 *   - `accepted`   the candidate is published; its obligations hold (`result`, as today);
 *   - `unchanged`  the identity: nothing to publish (`result`, `changed: false`);
 *   - `ineligible` a `requires` check or `eligible` said no; nothing was prepared;
 *   - `rejected`   an obligation's verdict is `fails`: a counterexample, a preservation claim that is false;
 *   - `undecided`  an obligation's verdict is `unknown` (a differential with no decided case), or the obligations
 *                  were left owed (`options.pending`: then `result` is today's pending result).
 * Every outcome carries `evidence` (the `all` over what was checked) and `obligations`, the record of every
 * obligation that ran, the one that refused included. A thrown error is a fault: an undeclared write, a bad result,
 * a store refusal, a contract that could not begin verification.
 *
 * `orThrow` is today's behaviour: the result, or the very `PassError` today's runner throws (its code, message,
 * evidence and cause), which each non-accepted outcome carries. `runTransformation` is `orThrow` over the runner, so
 * every existing caller behaves as before; `strategy/chain.ts` relies on its `PassError('illegal')`.
 *
 * Two exported `Outcome` types exist for one phase: this one, of a single application, and the chain's
 * (strategy/chain.ts), which adds a certificate. Lane 2A makes the chain's this one plus its certificate; no barrel
 * exports both.
 */
import type { Artifact } from '../core/types.js';
import type { Evidence } from '../check/evidence.js';
import type { PassError } from './define-pass.js';
import type { ObligationEvidence, TransformationResult } from './transformation.js';

interface Recorded {
  /** `all` over the evidence of the obligations that ran (see `TransformationResult.evidence`). */
  readonly evidence: Evidence;
  /** Every obligation that ran, in order, the one that refused included. */
  readonly obligations: readonly ObligationEvidence[];
}
export type Outcome<S, Out = S> =
  | (Recorded & { readonly status: 'accepted' | 'unchanged'; readonly result: TransformationResult<S, Out> })
  | (Recorded & { readonly status: 'ineligible'; readonly reason: string; readonly error: PassError })
  | (Recorded & {
      /** `rejected`: an obligation fails; `undecided`: one could not decide. Either is today's error. */
      readonly status: 'rejected' | 'undecided';
      readonly candidate: Artifact<Out>;
      readonly error: PassError;
    })
  | (Recorded & {
      readonly status: 'undecided';
      readonly candidate: Artifact<Out>;
      /** Owed (`options.pending`): the candidate, published nowhere, as today's pending result. */
      readonly result: TransformationResult<S, Out>;
    });

/** Today's behaviour: the result of an accepted, unchanged or owed application; otherwise today's error, thrown. */
export function orThrow<S, Out = S>(o: Outcome<S, Out>): TransformationResult<S, Out> {
  if ('result' in o) return o.result;
  throw o.error;
}
