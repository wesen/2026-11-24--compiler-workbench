import type { Artifact } from '../core/types.js';
import { wait, type Steps } from '../core/steps.js';
import {
  memoryStore,
  sessionKey,
  type Observation,
  type ObservationStore,
  type Session,
} from './observations.js';

export interface Cost<T> {
  readonly id: string;
  readonly version: string;
  readonly unit: string;
  readonly kind: 'exact' | 'sampled';
  /**
   * What the values are about, as named fields (a device, a workload, a protocol): a claim made from this cost holds
   * given them. `choose` copies them into each `ChoiceRecord` (IRWB-140, census F5).
   */
  readonly provenance?: Readonly<Record<string, string>>;
  observe(candidates: readonly Artifact<T>[], n: number): Steps<readonly Observation[]>;
}

export function exactCost<T>(
  id: string,
  version: string,
  unit: string,
  value: (artifact: Artifact<T>) => number | Promise<number>,
  options: { readonly provenance?: Readonly<Record<string, string>> } = {},
): Cost<T> {
  return {
    id,
    version,
    unit,
    kind: 'exact',
    ...(options.provenance && { provenance: { ...options.provenance } }),
    *observe(candidates) {
      const observations: Observation[] = [];
      for (const candidate of candidates)
        observations.push({
          key: candidate.contentHash,
          kind: 'exact',
          values: [yield* wait(value(candidate))],
          unit,
        });
      return observations;
    },
  };
}

export function sampledCost<T>(spec: {
  id: string;
  version: string;
  unit: string;
  device: string;
  workload: string;
  protocol: string;
  key(artifact: Artifact<T>): string;
  sample(candidates: readonly Artifact<T>[], rounds: number): Steps<number[][]>;
  store?: ObservationStore;
  fresh?: boolean;
  seed?: number;
  provenance?: Readonly<Record<string, string>>;
}): Cost<T> {
  const store = spec.store ?? memoryStore();
  return {
    id: spec.id,
    version: spec.version,
    unit: spec.unit,
    kind: 'sampled',
    ...(spec.provenance && { provenance: { ...spec.provenance } }),
    *observe(candidates, n) {
      const keys = candidates.map(spec.key);
      const unique = new Map<string, Artifact<T>>();
      candidates.forEach((candidate, i) => {
        if (!unique.has(keys[i])) unique.set(keys[i], candidate);
      });
      const sorted = [...unique.keys()].sort();
      const key = sessionKey(sorted, {
        workload: spec.workload,
        device: spec.device,
        protocol: spec.protocol,
      });
      const previous = spec.fresh ? undefined : store.session(key);
      const observations: Record<string, Observation> = Object.create(null);
      for (const k of sorted)
        observations[k] = previous?.observations[k] ?? {
          key: k,
          kind: 'sampled',
          values: [],
          unit: spec.unit,
        };
      const rounds = [...(previous?.rounds ?? [])];
      let state = (spec.seed ?? 0) >>> 0;
      // Advance the same shuffle stream when extending an existing session.
      const shuffle = () => {
        const order = [...sorted];
        for (let i = order.length - 1; i > 0; i--) {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          const j = state % (i + 1);
          [order[i], order[j]] = [order[j], order[i]];
        }
        return order;
      };
      for (let i = 0; i < rounds.length; i++) shuffle();
      while (sorted.some(k => observations[k].values.length < n)) {
        const order = shuffle().filter(k => observations[k].values.length < n);
        const samples = yield* spec.sample(
          order.map(k => unique.get(k)!),
          1,
        );
        order.forEach((k, i) => {
          observations[k] = { ...observations[k], values: [...observations[k].values, ...samples[i]] };
        });
        rounds.push(order);
      }
      const session: Session = {
        key,
        started: previous?.started ?? new Date().toISOString(),
        observations,
        rounds,
      };
      if (!spec.fresh) store.save(session);
      return keys.map(k => observations[k]);
    },
  };
}
