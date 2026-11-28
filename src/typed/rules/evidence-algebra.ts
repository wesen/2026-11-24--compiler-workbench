/** Generated verification records; regenerate evidence-algebra.json with the IRWB-072-B verifier. */
import evidence from './evidence-algebra.json' with { type: 'json' };
import type { RuleEvidence } from './verify.js';

export const ALGEBRA_EVIDENCE_OPTIONS = evidence.options as {
  readonly random: 100000;
  readonly seed: 7;
  readonly maxW8: 65536;
};
export const ALGEBRA_EVIDENCE = evidence.evidence as Readonly<Record<string, RuleEvidence>>;
