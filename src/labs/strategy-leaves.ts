/**
 * Two strategy leaf kinds that only the labs build: `verify` (check the current value with a versioned invariant)
 * and `checkpoint` (record a value as evidence). Moved from the framework's strategy interpreter (IRWB-098). They
 * install through the interpreter's extension point, `registerStrategyLeaf`, and the open `StrategyLeafNodes` map,
 * so the framework's validator, editor, serializer and both drivers handle them like any built-in leaf.
 *
 * Importing this module registers both kinds once per process. A plan that contains them validates and runs only
 * after that import. The kind names and plan JSON are the ones the framework used before the move.
 */
import { immutable } from '../framework/core/data.js';
import {
  StrategyFault,
  StrategyRejected,
  registerStrategyLeaf,
  type AlgorithmRef,
  type CallOptions,
  type NodeBase,
  type Template,
} from '../framework/strategy/index.js';

interface VerifyNode extends NodeBase, CallOptions {
  readonly kind: 'verify';
  readonly invariant: AlgorithmRef;
  readonly code?: string;
}
interface CheckpointNode extends NodeBase {
  readonly kind: 'checkpoint';
  readonly name: string;
  readonly data?: Template;
}
declare module '../framework/strategy/ir.js' {
  interface StrategyLeafNodes {
    verify: VerifyNode;
    checkpoint: CheckpointNode;
  }
}
/** What an invariant algorithm returns, when it does not return a plain boolean. */
export interface Verification {
  readonly ok: boolean;
  readonly reason?: string;
  readonly evidence?: unknown;
}

type Common = Pick<NodeBase, 'bind' | 'label'>;
export const verify = (
  id: string,
  invariant: AlgorithmRef,
  options: CallOptions & Common & { code?: string } = {},
) => immutable({ id, kind: 'verify' as const, invariant, ...options });
export const checkpoint = (id: string, name: string, data?: Template, options: Common = {}) =>
  immutable({ id, kind: 'checkpoint' as const, name, ...(data === undefined ? {} : { data }), ...options });

const names = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

registerStrategyLeaf(
  'verify',
  {
    fields: ['invariant', 'code', 'args', 'input'],
    validate(v, path, { algorithm, issue, template }) {
      if (v.args !== undefined) template(v.args, `${path}.args`);
      if (v.input !== undefined) template(v.input, `${path}.input`);
      algorithm(v.invariant, 'invariant', `${path}.invariant`);
      if (v.code !== undefined && !names(v.code))
        issue(`${path}.code`, 'rejection-code', 'Verification rejection code must be nonempty');
    },
  },
  function* (node, { current, evaluate, call, evidence }) {
    const raw = yield* call(
      node.invariant,
      'invariant',
      evaluate(node.input, current),
      evaluate(node.args, {}),
    );
    const verification: Verification = typeof raw === 'boolean' ? { ok: raw } : (raw as Verification);
    if (
      !isRecord(verification) ||
      typeof verification.ok !== 'boolean' ||
      (verification.reason !== undefined && typeof verification.reason !== 'string')
    )
      throw new StrategyFault('invariant-result', 'Invariant must return boolean or {ok,reason?,evidence?}');
    evidence('verification', verification);
    if (!verification.ok)
      throw new StrategyRejected(
        node.code ?? 'invariant-failed',
        verification.reason ?? `Invariant ${node.invariant.id} rejected the value`,
        verification.evidence,
      );
    return current;
  },
);
registerStrategyLeaf(
  'checkpoint',
  {
    fields: ['name', 'data'],
    validate(v, path, { template, issue }) {
      if (v.data !== undefined) template(v.data, `${path}.data`);
      if (!names(v.name)) issue(`${path}.name`, 'checkpoint-name', 'Checkpoint needs a nonempty name');
    },
  },
  function* (node, { current, evaluate, evidence }) {
    evidence(node.name, evaluate(node.data, current));
    return current;
  },
);
