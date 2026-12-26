// The wind tunnel round the bodies, as the airflow tool works it out (airflow.ts has the method): wide enough for its
// walls not to press the air on the body, long enough in time for the eddies behind it to have come and gone a few
// times, the drag from the body's own outline - and a second, coarser go that tells how far off it may still be.

import { flowWork, frontalWidth, realTau, solidOf, U0, wallLinks, type FlowResult, type Grid, type LatticeWork, type Vec3 } from "./airflow";

type Meshes = { positions: ArrayLike<number>; indices: ArrayLike<number> }[];

/** Room round the bodies in their own width: before them, behind them, and on both sides together. */
const BEFORE = 2, AFTER = 3, ASIDE = 3;
/** How long the air is followed, in the times it takes to cross the body's width; and the share of it, at the end, that
 *  the forces and the flow are the mean of. (Eddies leave a blunt body every eight such times or so.) */
const LONG = 40, SHARE = 0.65;

/** The bodies along the wind's axes. */
function extent(meshes: Meshes, frame: number[][]): { lo: Vec3; hi: Vec3 } {
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { positions: p } of meshes)
    for (let i = 0; i < p.length; i += 3)
      for (let r = 0; r < 3; r++) {
        const v = frame[r][0] * p[i] + frame[r][1] * p[i + 1] + frame[r][2] * p[i + 2];
        lo[r] = Math.min(lo[r], v);
        hi[r] = Math.max(hi[r], v);
      }
  return { lo, hi };
}

/** The width the air sees: of a square as big as the bodies' front, though no less than half its longer side. */
function widthOf(size: Vec3): number {
  return Math.max(Math.sqrt(size[1] * size[2]), 0.5 * Math.max(size[1], size[2])) || 1;
}

/**
 * The tunnel in about `cells` cubes (`behind`: that many more of the bodies' lengths of room after them, on top of
 * those). A tunnel three bodies wide - as it once was - squeezed the air past a cube so that its drag came out a third
 * too high.
 */
export function roomyTunnel(meshes: Meshes, frame: number[][], cells: number, behind = 0): Grid {
  const { lo, hi } = extent(meshes, frame);
  const size: Vec3 = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const b = widthOf(size);
  const room: Vec3 = [size[0] + (BEFORE + AFTER) * b, size[1] + ASIDE * b, size[2] + ASIDE * b];
  const h = Math.cbrt((room[0] * room[1] * room[2]) / cells);
  const dims = room.map((r) => Math.max(8, Math.round(r / h))) as Vec3;
  const start = [lo[0] - BEFORE * b, (lo[1] + hi[1] - dims[1] * h) / 2, (lo[2] + hi[2] - dims[2] * h) / 2];
  if (behind > 0) dims[0] += Math.ceil((behind * Math.max(...size)) / h);
  return { dims, h, frame, origin: [0, 1, 2].map((k) => frame[0][k] * start[0] + frame[1][k] * start[1] + frame[2][k] * start[2]) as Vec3 };
}

/** The bodies' outline seen from upstream (mm²): what the drag coefficient is counted over. */
export function silhouette(meshes: Meshes, frame: number[][]): number {
  const { lo, hi } = extent(meshes, frame);
  const step = Math.max(hi[1] - lo[1], hi[2] - lo[2]) / 512;
  if (!(step > 0)) return 0;
  const w = Math.ceil((hi[1] - lo[1]) / step) || 1, t = Math.ceil((hi[2] - lo[2]) / step) || 1;
  const seen = new Uint8Array(w * t);
  for (const { positions: p, indices: ix } of meshes) {
    const at = (k: number, r: number) => (frame[r][0] * p[3 * k] + frame[r][1] * p[3 * k + 1] + frame[r][2] * p[3 * k + 2] - lo[r]) / step - 0.5;
    for (let q = 0; q + 2 < ix.length; q += 3) {
      const [a, b, c] = [ix[q], ix[q + 1], ix[q + 2]].map((k) => [at(k, 1), at(k, 2)]);
      const turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(turn) < 1e-12) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); j <= Math.min(t - 1, Math.max(a[1], b[1], c[1])); j++) {
        // Where the row through these middles goes into the triangle and out.
        let from = Infinity, to = -Infinity;
        for (const [m, n] of [[a, b], [b, c], [c, a]]) {
          if ((m[1] <= j) === (n[1] <= j)) continue;
          const x = m[0] + ((j - m[1]) / (n[1] - m[1])) * (n[0] - m[0]);
          from = Math.min(from, x);
          to = Math.max(to, x);
        }
        for (let i = Math.max(0, Math.ceil(from)); i <= Math.min(w - 1, to); i++) seen[j * w + i] = 1;
      }
    }
  }
  let n = 0;
  for (const s of seen) n += s;
  return n * step * step;
}

export interface TunnelOptions {
  /** About how many cubes. */
  cells: number;
  /** That many more body lengths of room behind the bodies. */
  behind?: number;
  /** × the usual time. */
  longer?: number;
  /** Real air at this speed (m/s) and viscosity; none: thick, calm air. */
  real?: { speed: number; nu: number };
  /** A second, coarser go to tell the margin from. */
  check?: boolean;
  progress?: (f: number) => void;
}

export interface TunnelDone {
  grid: Grid;
  result: FlowResult;
  tau0?: number;
  /** The bodies' outline from upstream (mm²). */
  outline: number;
  /** ± on each of the three coefficients. */
  margin?: Vec3;
}

/** How much of a coefficient may be off whatever the two goes say: the turbulence model's and the walls' own share. */
const MODEL = 0.08;

/** The air round the bodies; its coefficients by their real outline. */
export function* tunnelWork(meshes: Meshes, frame: number[][], opt: TunnelOptions): LatticeWork<TunnelDone> {
  const outline = silhouette(meshes, frame);
  const once = function* (cells: number, behind: number, progress?: (f: number) => void): LatticeWork<TunnelDone & { spread: Vec3 }> {
    const grid = roomyTunnel(meshes, frame, cells, behind);
    const { solid, thin } = solidOf(grid, meshes);
    if (!solid.some((v) => v)) throw new Error("the bodies are too thin for this grid: no cube is inside them");
    const wide = frontalWidth(grid.dims, solid);
    const tau0 = opt.real ? realTau(opt.real.speed, wide * grid.h, wide, opt.real.nu) : undefined;
    // (The walls where the surface is, not on the cubes' steps.)
    const walls = thin ? undefined : wallLinks(grid, meshes, (i) => solid[i] === 1, (i) => solid[i] === 0);
    const { lo, hi } = extent(meshes, frame);
    const size: Vec3 = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], b = widthOf(size);
    const steps = Math.round((((LONG + (2 * size[0]) / b) * (opt.longer ?? 1) * b) / grid.h) / U0);
    const real = !!opt.real;
    const result = yield* flowWork({ dims: grid.dims, solid, walls, tau0, regular: real, wallStress: real, wallsToo: real, attachedOnly: real, steps, tail: SHARE, progress });
    const by = outline > 0 ? (result.area * grid.h * grid.h) / outline : 1;
    for (let k = 0; k < 3; k++) result.coeff[k] *= by;
    const spread = result.spread.map((s) => s * by) as Vec3;
    return { grid, result, tau0, outline, spread };
  };
  if (!opt.check) return yield* once(opt.cells, opt.behind ?? 0, opt.progress);
  // The coarser go first (cubes half as big again: a fifth of the work); what the coefficients changed by since says how
  // much is still to come. The eddies' coming and going, that the mean has not evened out, on top.
  const part = 0.18, p = opt.progress;
  let first: Vec3 = [0, 0, 0];
  try {
    first = (yield* once(opt.cells / 3.375, 0, p && ((f) => p(f * part)))).result.coeff;
  } catch {
    // (The bodies too thin for so coarse a grid: nothing to go by, so all of it may be missing.)
  }
  const fine = yield* once(opt.cells, opt.behind ?? 0, p && ((f) => p(part + f * (1 - part))));
  const size = Math.hypot(...fine.result.coeff);
  const margin = fine.result.coeff.map((c, k) => 1.5 * Math.abs(c - first[k]) + 2 * fine.spread[k] + MODEL * (k ? 0.3 * size : Math.abs(c))) as Vec3;
  return { ...fine, margin };
}
