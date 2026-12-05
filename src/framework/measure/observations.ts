import { sha256Parts } from '../core/sha256.js';

export interface Observation {
  readonly key: string;
  readonly kind: 'sampled' | 'exact';
  readonly values: readonly number[];
  readonly unit: string;
}

export interface Session {
  readonly key: string;
  readonly started: string;
  readonly observations: Readonly<Record<string, Observation>>;
  readonly rounds?: readonly (readonly string[])[];
}

export interface ObservationStore {
  session(key: string): Session | undefined;
  save(session: Session): void;
}

export function memoryStore(): ObservationStore {
  const sessions = new Map<string, Session>();
  return {
    session: key => sessions.get(key),
    save: session => {
      sessions.set(session.key, session);
    },
  };
}

export function sessionKey(
  keys: readonly string[],
  context: { workload: string; device: string; protocol: string },
): string {
  return sha256Parts([
    JSON.stringify([Array.from(new Set(keys)).sort(), context.workload, context.device, context.protocol]),
  ]);
}
