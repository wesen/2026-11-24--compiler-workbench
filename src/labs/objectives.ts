/**
 * Objectives: a finite numerical analysis with a min/max direction. Moved from the framework's contract layer
 * (IRWB-095): no compiler domain uses them; the mesh lab chooses its candidate by one.
 */
import { deepFreeze } from '../framework/core/data.js';
import type { Artifact } from '../framework/core/types.js';
import {
  ContractError,
  type AnalysisDefinition,
  type AnalysisManager,
  type AnalysisRecord,
} from '../framework/contracts/index.js';

export interface ObjectiveDefinition<S = unknown> {
  readonly id: string;
  readonly version: string;
  readonly description: string;
  readonly category: 'objective';
  readonly analysis: AnalysisDefinition<S, number>;
  readonly direction: 'min' | 'max';
}
export interface ObjectiveValue {
  readonly value: number;
  readonly direction: 'min' | 'max';
  readonly analysis: AnalysisRecord<number>;
}

const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function defineObjective<S>(d: Omit<ObjectiveDefinition<S>, 'category'>): ObjectiveDefinition<S> {
  if (!nonempty(d.id) || !nonempty(d.version) || typeof d.description !== 'string')
    throw new Error('Definitions need id, version and description');
  if (!['min', 'max'].includes(d.direction)) throw new Error('Objective direction must be min/max');
  return deepFreeze({ ...d, category: 'objective' as const });
}

/** The objective's analysis on `subject` (computed or reused by the manager), which must be a finite number. */
export async function evaluateObjective<S>(
  manager: AnalysisManager,
  objective: ObjectiveDefinition<S>,
  subject: Artifact<S>,
): Promise<ObjectiveValue> {
  const analysis = await manager.analyse(objective.analysis, subject);
  if (typeof analysis.value !== 'number' || !Number.isFinite(analysis.value))
    throw new ContractError('objective-value', 'Objective must produce a finite number');
  return {
    value: analysis.value,
    direction: objective.direction,
    analysis,
  };
}
