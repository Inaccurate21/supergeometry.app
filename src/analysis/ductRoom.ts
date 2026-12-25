// The air past a part's outlets: what duct.ts works out ends at the openings; here the air it blows out goes on into the
// room. A box of cubes of its own over the outlets and as far beyond them as asked, open to the room at every side (so the
// jet draws the room's air along with it); the part in it as a solid block, the outlets letting in the air at the speeds
// the part gave, the openings it takes air through drawing it out. The part's own numbers stay as they were: what is
// past an outlet in open air holds back what is inside by next to nothing. Plain functions: tests/ductroom.test.ts.

import { AIRC, INLET, OPEN, SOLID, TAU0, realTau, solveLattice, speedAt, surfaceCells, toGrid, toWorld, traceLines, voxelize, type Grid, type Vec3 } from "./airflow";
import { facePlane, type DuctResult, type Opening } from "./duct";

type Meshes = { positions: ArrayLike<number>; indices: ArrayLike<number> }[];

export interface RoomOptions {
  /** How far past the outlets (mm). */
  length: number;
  /** About how many cubes at most. */
  cells: number;
  real?: boolean;
  air?: { rho: number; nu: number };
  lines?: number;
  progress?: (f: number) => void;
}

export interface RoomResult {
  grid: Grid;
  dims: [number, number, number];
  solid: Uint8Array;
  /** Speed in each cube, × the part's own reference speed (DuctResult.vref). */
  u: Float32Array;
  /** Lines the air follows from the outlets on, in this grid. */
  lines: { pts: Vec3[]; speed: number[] }[];
  /** The strongest jet: how fast its fastest air still goes, so far past the outlet (mm, m/s). */
  reach: { at: number; speed: number }[];
  /** How far the air goes until it is down to half the speed it left with (mm; none: further than was worked out). */
  half?: number;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The air past the outlets, or null when none blows out. */
export function solveRoom(duct: DuctResult, meshes: Meshes, openings: Opening[], opt: RoomOptions): RoomResult | null {
  const planes = openings.map(facePlane);
  const outs = openings.map((_, k) => k).filter((k) => duct.openings[k].flow < 0 && duct.openings[k].area > 0);
  if (!outs.length) return null;
  const L = opt.length;
  // The box: each outlet, its jet's way on (wider as it goes: a free jet opens by about a fifth of its way to each
  // side), and a little behind it.
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  let across = Infinity;
  for (const k of outs) {
    const f = planes[k];
    const w = Math.sqrt(f.area);
    across = Math.min(across, w);
    for (const [s, side] of [[-0.5 * w, 1.2 * w], [L, 0.5 * w + 0.28 * L]] as const)
      for (let a = 0; a < 3; a++) {
        const c = f.c[a] + s * f.n[a];
        // (Across the way out only: along it, the sides add nothing.)
        const r = side * Math.sqrt(Math.max(0, 1 - f.n[a] ** 2));
        lo[a] = Math.min(lo[a], c - r);
        hi[a] = Math.max(hi[a], c + r);
      }
  }
  const size = [0, 1, 2].map((a) => hi[a] - lo[a]);
  const volume = size[0] * size[1] * size[2];
  // As fine as the part's own grid, or as the cubes allow; at least four across the smallest outlet, though that takes
  // up to three times as many.
  let h = Math.max(duct.grid.h, Math.cbrt(volume / opt.cells));
  if (across / h < 4) h = Math.max(duct.grid.h * 0.75, across / 4, Math.cbrt(volume / (3 * opt.cells)));
  const dims = size.map((s) => Math.max(6, Math.ceil(s / h) + 2)) as [number, number, number];
  const grid: Grid = { dims, h, origin: [lo[0] - h, lo[1] - h, lo[2] - h], frame: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
  const [nx, ny, nz] = dims;
  const N = nx * ny * nz;
  const solid = voxelize(grid, meshes);
  const wall = surfaceCells(grid, meshes);
  const kind = new Uint8Array(N);
  const inU = new Float32Array(3 * N);
  const flux = new Float64Array(openings.length);
  const mine = new Int16Array(N).fill(-1);
  const field = { dims: duct.dims, u: duct.u, solid: duct.solid };
  const [dx, dy, dz] = duct.dims;
  let fastest = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = x + nx * (y + ny * z);
        const p = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
        // Just inside an opening: the air it gives (or takes), at the speed the part had there.
        for (let k = 0; k < planes.length && mine[i] < 0; k++) {
          const f = planes[k];
          const d: Vec3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]];
          const off = dot(d, f.n) / h;
          if (off <= -1.02 || off > 1e-6 || !f.inside(dot(d, f.t), dot(d, f.b))) continue;
          // (Read half a cube of the part's inside its opening: there its own numbers are, not the lid's.)
          const back = off * h + 0.6 * duct.grid.h;
          const v = speedAt(field, toGrid(duct.grid, [p[0] - back * f.n[0], p[1] - back * f.n[1], p[2] - back * f.n[2]]));
          mine[i] = k;
          kind[i] = INLET;
          inU.set(v, 3 * i);
          flux[k] += dot(v, f.n);
        }
        if (mine[i] >= 0) continue;
        // The part, and the air inside it: one block.
        const g = toGrid(duct.grid, p).map(Math.floor) as Vec3;
        const inside = g[0] >= 0 && g[1] >= 0 && g[2] >= 0 && g[0] < dx && g[1] < dy && g[2] < dz && !duct.solid[g[0] + dx * (g[1] + dy * g[2])] && !planes.some((f) => dot([p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]], f.n) > 0 && f.inside(dot([p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]], f.t), dot([p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]], f.b)));
        if (solid[i] || wall[i] || inside) kind[i] = SOLID;
        else if (x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) kind[i] = OPEN;
      }
  // As much air through each opening here as the part gave it (its outline falls on other cubes in this grid).
  for (let i = 0; i < N; i++) {
    const k = mine[i];
    if (k < 0) continue;
    const want = -duct.openings[k].flow / 3600 / duct.vref / (h * h * 1e-6);
    const s = Math.abs(flux[k]) > 1e-9 ? Math.max(0, Math.min(3, want / flux[k])) : 0;
    for (let a = 0; a < 3; a++) inU[3 * i + a] *= s;
    fastest = Math.max(fastest, Math.hypot(inU[3 * i], inU[3 * i + 1], inU[3 * i + 2]));
  }
  if (!(fastest > 0)) return null;
  // The fastest air at a tenth in the lattice, whatever the part's own reference speed was.
  const ul = 0.1 / fastest;
  for (let i = 0; i < 3 * N; i++) inU[i] *= ul;
  const main = outs.reduce((a, b) => (duct.openings[b].flow < duct.openings[a].flow ? b : a));
  const wCells = Math.sqrt(planes[main].area) / h;
  const v0 = Math.abs(duct.openings[main].speed);
  const tau0 = opt.real ? realTau(v0, wCells * h, wCells, opt.air?.nu, 0.1) : TAU0;
  // The front of a jet goes at about half its middle's speed, which falls with the way, and the air it takes along at
  // its edges is slower still: twice what the front needs to the far side (with once, the far half took no more air
  // along), then the mean over the last quarter.
  const cellsOn = L / h;
  const steps = Math.round((cellsOn * (6 + 0.24 * (L / Math.sqrt(planes[main].area)))) / 0.1);
  const out = solveLattice({ dims, kind, inU, steps, ramp: Math.min(steps / 6, 600), tau0, regular: true, tail: 0.25, tooFast: 0.4, progress: opt.progress });
  if (out.wild !== undefined) return null;
  const u = new Float32Array(3 * N);
  const shut = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (kind[i] === SOLID) shut[i] = 1;
    else for (let a = 0; a < 3; a++) u[3 * i + a] = out.u[3 * i + a] / ul;
  }
  // Lines on from the outlets: from the cubes that let the air in.
  const seeds: Vec3[] = [];
  for (const k of outs) {
    const cells: number[] = [];
    for (let i = 0; i < N; i++) if (mine[i] === k) cells.push(i);
    const each = Math.max(1, cells.length / Math.max(8, (opt.lines ?? 60) / outs.length));
    for (let q = 0; q < cells.length; q += each) {
      const i = cells[Math.floor(q)];
      const f = planes[k];
      // (From just past the opening.)
      const c = toWorld(grid, [(i % nx) + 0.5, (Math.floor(i / nx) % ny) + 0.5, Math.floor(i / (nx * ny)) + 0.5]);
      const back = dot([c[0] - f.c[0], c[1] - f.c[1], c[2] - f.c[2]], f.n) - 0.05 * h;
      seeds.push(toGrid(grid, [c[0] - back * f.n[0], c[1] - back * f.n[1], c[2] - back * f.n[2]]));
    }
  }
  const r = { dims, u, solid: shut };
  const lines = traceLines(r, seeds, (nx + ny + nz) * 6);
  // Along the strongest jet: the fastest air at each distance.
  const f = planes[main];
  const slabs = Math.max(1, Math.floor(L / h));
  const most = new Float64Array(slabs);
  for (let i = 0; i < N; i++) {
    if (kind[i] !== AIRC) continue;
    const p = toWorld(grid, [(i % nx) + 0.5, (Math.floor(i / nx) % ny) + 0.5, Math.floor(i / (nx * ny)) + 0.5]);
    const d: Vec3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]];
    const on = dot(d, f.n);
    const s = Math.floor(on / h);
    if (s < 0 || s >= slabs) continue;
    // (Only near this jet: another outlet's is not its reach.)
    const off = Math.hypot(dot(d, f.t), dot(d, f.b));
    if (off > Math.sqrt(f.area) * 0.8 + 0.3 * on) continue;
    most[s] = Math.max(most[s], Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2]));
  }
  const reach = [0.25, 0.5, 0.75, 1].map((q) => ({ at: q * L, speed: most[Math.min(slabs - 1, Math.floor(q * slabs - 0.5))] * duct.vref }));
  let half: number | undefined;
  for (let s = 0; s < slabs && half === undefined; s++) if (most[s] * duct.vref < 0.5 * v0) half = (s + 0.5) * h;
  return { grid, dims, solid: shut, u, lines, reach, half };
}
