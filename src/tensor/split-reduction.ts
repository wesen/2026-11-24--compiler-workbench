import { canonical } from '../framework/core/data.js';
import {
  add,
  constant,
  extentWidth,
  mapExpr,
  substitute,
  variable,
  type Affine,
  type Expr,
} from './model.js';

type Sum = Extract<Expr, { kind: 'reduce' }>;
export const warpLanes = 32;

const sum = (e: Expr): e is Sum => e.kind === 'reduce' && e.op === 'sum' && e.axes.length === 1;

export function substituteAxis(body: Expr, id: string, index: Affine): Expr {
  const bindings = new Map([[id, index]]);
  return mapExpr(body, e =>
    e.kind === 'load' ? { ...e, indices: e.indices.map(a => substitute(a, bindings)) } : e,
  );
}

export function chunkSum(e: Sum, width: number): Sum {
  const [axis, ...rest] = e.axes;
  const {
    id,
    extent: { dim },
  } = axis;
  const block = id + '/chunk';
  const lane = id + '/lane';
  return {
    ...e,
    axes: [{ id: block, extent: { kind: 'blocks', dim, rounding: 'ceil', width } }],
    body: {
      ...e,
      axes: [{ id: lane, extent: { kind: 'tail', dim, block, width } }, ...rest],
      body: substituteAxis(e.body, id, add(variable(lane), variable(block), width)),
    },
  };
}

export function chunkForm(e: Expr) {
  if (!sum(e) || !sum(e.body)) return;
  const [block] = e.axes;
  const [lane] = e.body.axes;
  if (
    block.extent.kind !== 'blocks' ||
    block.extent.rounding !== 'ceil' ||
    lane.extent.kind !== 'tail' ||
    lane.extent.block !== block.id ||
    extentWidth(block.extent) !== extentWidth(lane.extent) ||
    canonical(block.extent.dim) !== canonical(lane.extent.dim)
  )
    return;
  return { outer: e, inner: e.body, block: block.id, width: extentWidth(block.extent) };
}

function balanced(leaves: readonly Expr[]): Expr {
  if (leaves.length === 1) return leaves[0];
  const half = leaves.length / 2;
  return { kind: 'op', op: '+', args: [balanced(leaves.slice(0, half)), balanced(leaves.slice(half))] };
}

/** Lane t's bound is floor((dim + lanes - 1 - t) / lanes), including empty lanes. */
export function warpTree(e: Sum): Expr {
  const [
    {
      id,
      extent: { dim },
    },
  ] = e.axes;
  const lane = id;
  return balanced(
    Array.from({ length: warpLanes }, (_, t) => ({
      ...e,
      axes: [
        {
          id: lane,
          extent: {
            kind: 'blocks',
            dim: add(dim, constant(warpLanes - 1 - t)),
            rounding: 'floor',
            width: warpLanes,
          },
        },
      ],
      body: substituteAxis(e.body, id, add(constant(t), variable(lane), warpLanes)),
    })),
  );
}

/** Recover the zero lane and verify every other leaf and addition against that stencil. */
export function warpForm(e: Expr) {
  let leaf = e;
  for (let span = warpLanes; span > 1; span /= 2) {
    if (leaf.kind !== 'op' || leaf.op !== '+' || leaf.args.length !== 2) return;
    leaf = leaf.args[0];
  }
  if (!sum(leaf)) return;
  const [{ id, extent }] = leaf.axes;
  if (extent.kind !== 'blocks' || extent.rounding !== 'floor' || extentWidth(extent) !== warpLanes) return;
  const dim = add(extent.dim, constant(1 - warpLanes));
  let affineStride = true;
  const body = mapExpr(leaf.body, x => {
    if (x.kind !== 'load') return x;
    return {
      ...x,
      indices: x.indices.map(a => ({
        ...a,
        terms: a.terms.map(([axis, coefficient]) => {
          if (axis !== id) return [axis, coefficient];
          if (coefficient % warpLanes) affineStride = false;
          return [id, coefficient / warpLanes];
        }),
      })),
    };
  });
  const restored: Sum = { ...leaf, axes: [{ id, extent: { kind: 'dim', dim } }], body };
  if (affineStride && canonical(warpTree(restored)) === canonical(e)) return { tree: e, dim, axis: id, body };
}

export function warpSite(expr: Expr): ReturnType<typeof warpForm> {
  const direct = warpForm(expr);
  if (direct || expr.kind !== 'op') return direct;
  const sites = expr.args.map(warpSite).filter(s => s !== undefined);
  return sites.length === 1 ? sites[0] : undefined;
}
