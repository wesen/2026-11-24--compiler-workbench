/** Generated verification records; regenerate evidence.json with the IRWB-006 verifier. */
import evidence from './evidence.json' with { type: 'json' };
import type { RuleEvidence } from './verify.js';

export const EVIDENCE_OPTIONS = evidence.options as {
  readonly random: 1000000;
  readonly seed: 7;
  readonly exhaustive32: true;
};
export const RULE_EVIDENCE = evidence.evidence as Readonly<Record<string, RuleEvidence>>;
