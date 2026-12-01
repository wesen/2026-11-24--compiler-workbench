import {
  type Artifact,
  type Certificate,
  type EntityCorrespondence,
  type IRAdapter,
  type IRRelation,
  project,
  traceBack,
  traceEntity,
} from '../framework/index.js';

export interface PlanRow {
  readonly id: string;
  readonly depth: number;
  readonly reference: boolean;
  readonly label: string;
  readonly kind: string;
  readonly attributes: Readonly<Record<string, unknown>>;
}

/** Flatten a dependency forest in display order. Optional roots select a subplan and its dependencies. */
export function planData<T>(
  artifact: Artifact<T>,
  adapter: IRAdapter<T>,
  options: { roots?: readonly string[]; estimates?: ReadonlyMap<string, number> } = {},
): PlanRow[] {
  const value = artifact.value;
  const graph = project(adapter, value);
  const entities = new Map(graph.entities.map(entity => [entity.id, entity]));
  const children = new Map<string, IRRelation[]>();
  const inputs = new Set<string>();
  for (const edge of graph.relations) {
    if (edge.category !== 'dependency') continue;
    const edges = children.get(edge.from) ?? [];
    edges.push(edge);
    children.set(edge.from, edges);
    inputs.add(edge.to);
  }
  for (const edges of children.values()) edges.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const rows: PlanRow[] = [];
  const seen = new Set<string>();
  function visit(root: string) {
    if (seen.has(root)) return;
    const pending = [{ id: root, depth: 0 }];
    while (pending.length) {
      const { id, depth } = pending.pop()!;
      const entity = entities.get(id)!;
      const estimate = options.estimates?.get(id);
      const reference = seen.has(id);
      rows.push({
        id,
        depth,
        reference,
        kind: entity.kind,
        label: adapter.describe(value, id).label,
        attributes: estimate === undefined ? entity.attributes : { ...entity.attributes, estimate },
      });
      if (reference) continue;
      seen.add(id);
      const edges = children.get(id) ?? [];
      for (let i = edges.length - 1; i >= 0; i--) pending.push({ id: edges[i].to, depth: depth + 1 });
    }
  }
  if (options.roots) options.roots.forEach(visit);
  else {
    const roots = [...entities.keys()].filter(id => !inputs.has(id));
    roots.forEach(visit);
    for (const id of entities.keys()) visit(id); // Include rootless dependency cycles.
  }
  return rows;
}

export function certificateData({ steps, relation, choices }: Certificate) {
  return {
    steps: steps.map(({ id, status, evidence }) => ({ id, status, evidence })),
    relation,
    choices: choices ?? [],
  };
}

export function correspondingNodes(chain: readonly EntityCorrespondence[], id: string, reverse = false) {
  if (!chain.length) return [id];
  if (reverse) return traceBack(chain, id);
  return traceEntity({ ...chain[0].from, entity: id }, chain).current.map(ref => ref.entity);
}

/** Only published revisions can be selected. Unchanged attempts still appear in the certificate panel. */
export function planHistory(origin: Artifact, certificate?: Certificate) {
  const revisions = [{ label: 'Origin', artifact: origin }];
  const chain: EntityCorrespondence[] = [];
  for (const { id, outcome, correspondence } of certificate?.steps ?? []) {
    if (outcome.status === 'accepted' && outcome.result.changed) {
      revisions.push({ label: id, artifact: outcome.result.artifact });
      chain.push(correspondence!);
    }
  }
  return {
    revisions,
    panel: certificate && certificateData(certificate),
    related: (index: number, id: string, reverse: boolean) =>
      correspondingNodes(chain.slice(0, index), id, reverse),
  };
}
