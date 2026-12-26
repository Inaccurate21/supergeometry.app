// The air past a part's outlets: what duct.ts works out ends at the openings; here the air it blows out goes on into the
// room. A box of cubes of its own over the outlets and as far beyond them as asked, open to the room at every side (so the
// jet draws the room's air along with it); the part in it as a solid block, the outlets letting in the air at the speeds
// the part gave, the openings it takes air through drawing it out. The part's own numbers stay as they were: what is
// past an outlet in open air holds back what is inside by next to nothing. Plain functions: tests/ductroom.test.ts.

import { AIRC, INLET, OPEN, SOLID, workHere, type LatticeWork, speedAt, surfaceCells, toGrid, toWorld, traceLines, voxelize, type Grid, type Vec3 } from "./airflow";
import { facePlane, type DuctResult, type Opening } from "./duct";

type Meshes = { positions: ArrayLike<number>; indices: ArrayLike<number> }[];

export interface RoomOptions {
  /** How far past the outlets (mm). */
  length: number;
  /** About how many cubes at most. */
  cells: number;
  lines?: number;
  progress?: (f: number) => void;
}

/** Some of the room: its cubes and the air in them. */
export interface RoomPart {
  grid: Grid;
  dims: [number, number, number];
  solid: Uint8Array;
  /** Speed in each cube, × the part's own reference speed (DuctResult.vref). */
  u: Float32Array;
  /** Lines the air follows from the outlets on, in this grid. */
  lines: { pts: Vec3[]; speed: number[] }[];
}

export interface RoomResult extends RoomPart {
  /** Further on, in bigger cubes: the whole room, this part (which counts where it has air) in it too. */
  far?: RoomPart;
  /** The strongest jet: how fast its fastest air still goes, so far past the outlet (mm, m/s). */
  reach: { at: number; speed: number }[];
  /** How far the air goes until it is down to half the speed it left with (mm; none: further than was worked out). */
  half?: number;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

type Field = Pick<RoomPart, "grid" | "dims" | "solid" | "u">;

/** The air past the outlets, or null when none blows out. */
export const solveRoom = (duct: DuctResult, meshes: Meshes, openings: Opening[], opt: RoomOptions): RoomResult | null => workHere(roomWork(duct, meshes, openings, opt));
export function* roomWork(duct: DuctResult, meshes: Meshes, openings: Opening[], opt: RoomOptions): LatticeWork<RoomResult | null> {
  const planes = openings.map(facePlane);
  const outs = openings.map((_, k) => k).filter((k) => duct.openings[k].flow < 0 && duct.openings[k].area > 0);
  if (!outs.length) return null;
  const L = opt.length;
  const main = outs.reduce((a, b) => (duct.openings[b].flow < duct.openings[a].flow ? b : a));
  // A long way on, in two goes: first a few widths of the outlet in small cubes, then all the way in bigger ones, the
  // first one's air let into it - by there the jet is wide enough for them. In one go the cubes that reached the far
  // end were nearly as big as the outlet, and shut it.
  const near = 8 * Math.max(...outs.map((k) => Math.sqrt(planes[k].area)));
  const progress = opt.progress;
  if (L <= 1.25 * near) return (yield* stage(duct, meshes, planes, outs, main, L, opt))?.room ?? null;
  const first = yield* stage(duct, meshes, planes, outs, main, near, { ...opt, progress: progress && ((f) => progress(f * 0.5)) });
  if (!first) return null;
  // What of the first is kept: not its last stretch, where the jet meets its open edge.
  const { grid, dims } = first.room;
  const lo = [0, 1, 2].map((a) => 2 + (outs.some((k) => planes[k].n[a] < -0.3) ? (0.15 * near) / grid.h : 0));
  const hi = [0, 1, 2].map((a) => dims[a] - 2 - (outs.some((k) => planes[k].n[a] > 0.3) ? (0.15 * near) / grid.h : 0));
  const core = (p: Vec3) => {
    const g = toGrid(grid, p);
    return g.every((v, a) => v > lo[a] && v < hi[a]);
  };
  // Where each jet drifts to (air that came round a bend does not leave straight): the second's box goes with it.
  const drift = planes.map((f): Vec3 => {
    const sum: Vec3 = [0, 0, 0];
    let on = 0;
    for (const l of first.room.lines) {
      const [a, b] = [toWorld(grid, l.pts[0]), toWorld(grid, l.pts[l.pts.length - 1])];
      const d: Vec3 = [a[0] - f.c[0], a[1] - f.c[1], a[2] - f.c[2]];
      if (Math.abs(dot(d, f.n)) > grid.h || !f.inside(dot(d, f.t), dot(d, f.b))) continue;
      const w: Vec3 = [b[0] - f.c[0], b[1] - f.c[1], b[2] - f.c[2]], far = dot(w, f.n);
      if (far < 0.3 * near) continue;
      on += far;
      for (let c = 0; c < 3; c++) sum[c] += w[c] - far * f.n[c];
    }
    return on > 0 ? (sum.map((v) => v / on) as Vec3) : sum;
  });
  const second = yield* stage(duct, meshes, planes, outs, main, L, { ...opt, progress: progress && ((f) => progress(0.5 + f * 0.5)) }, { field: first.room, core, from: 0.85 * near, drift });
  // (Not past it: the first's alone, as far as it goes.)
  if (!second) return first.room;
  // Past its kept part the first gives way to the second; its lines go on in it.
  const [nx, ny] = dims;
  const shut = first.room.solid.slice();
  for (let i = 0; i < shut.length; i++) if (!core(toWorld(grid, [(i % nx) + 0.5, (Math.floor(i / nx) % ny) + 0.5, Math.floor(i / (nx * ny)) + 0.5]))) shut[i] = 1;
  const kept = { ...first.room, solid: shut };
  const lines = traceLines(kept, first.seeds, (dims[0] + dims[1] + dims[2]) * 6);
  const ends = lines.map((l) => toWorld(grid, l.pts[l.pts.length - 1]));
  const far = second.room;
  const far2: RoomPart = { grid: far.grid, dims: far.dims, solid: far.solid, u: far.u, lines: traceLines(far, ends.map((p) => toGrid(far.grid, p)), (far.dims[0] + far.dims[1] + far.dims[2]) * 6) };
  const most = (at: number) => (at < 0.8 * near ? first : second).most(at);
  return { ...kept, lines, far: far2, ...reachOf(most, L, Math.min(grid.h, far.grid.h), Math.abs(duct.openings[main].speed)) };
}

/** The jet's fastest air at four distances, and where it is down to half the speed it left with. */
function reachOf(most: (at: number) => number, L: number, step: number, v0: number): Pick<RoomResult, "reach" | "half"> {
  const reach = [0.25, 0.5, 0.75, 1].map((q) => ({ at: q * L, speed: most(q * L - 0.5 * step) }));
  for (let at = 0.5 * step; at < L; at += step) if (most(at) < 0.5 * v0) return { reach, half: at };
  return { reach };
}

/** One go of it: as far as `L`. `inner`: a finer one already worked out, its kept part's air let in at its edges. */
function* stage(duct: DuctResult, meshes: Meshes, planes: ReturnType<typeof facePlane>[], outs: number[], main: number, L: number, opt: RoomOptions, inner?: { field: Field; core: (p: Vec3) => boolean; from: number; drift: Vec3[] }): LatticeWork<{ room: RoomResult; seeds: Vec3[]; most: (at: number) => number } | null> {
  // The box: each outlet, its jet's way on (wider as it goes: a free jet opens by about a fifth of its way to each
  // side), and a little behind it.
  const lo: Vec3 = [Infinity, Infinity, Infinity], hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  let across = Infinity;
  for (const k of outs) {
    const f = planes[k];
    const w = Math.sqrt(f.area);
    across = Math.min(across, 2 * f.r || w);
    for (const [s, side] of [[-0.5 * w, 1.2 * w], [L, 0.5 * w + 0.2 * L]] as const)
      for (let a = 0; a < 3; a++) {
        const c = f.c[a] + s * (f.n[a] + (inner && s > 0 ? inner.drift[k][a] : 0));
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
  if (!inner && across / h < 4) h = Math.max(duct.grid.h * 0.75, across / 4, Math.cbrt(volume / (3 * opt.cells)));
  const dims = size.map((s) => Math.max(6, Math.ceil(s / h) + 2)) as [number, number, number];
  const grid: Grid = { dims, h, origin: [lo[0] - h, lo[1] - h, lo[2] - h], frame: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
  const [nx, ny, nz] = dims;
  const N = nx * ny * nz;
  const solid = voxelize(grid, meshes);
  const wall = surfaceCells(grid, meshes);
  const kind = new Uint8Array(N);
  const inU = new Float32Array(3 * N);
  const flux = new Float64Array(planes.length);
  const mine = new Int16Array(N).fill(-1);
  const field = { dims: duct.dims, u: duct.u, solid: duct.solid };
  const [dx, dy, dz] = duct.dims;
  let fastest = 0;
  const partly = new Uint8Array(planes.length);
  const held = inner ? new Uint8Array(N) : null;
  const u = new Float32Array(3 * N);
  const shut = new Uint8Array(N);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = x + nx * (y + ny * z);
        const p = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
        // In the finer one's kept part: its air (the mean over this cube).
        if (inner?.core(p)) {
          held![i] = 1;
          const v = meanOf(inner.field, p, h);
          if (v) u.set(v, 3 * i);
          else shut[i] = 1;
          planes.forEach((f, k) => {
            const d: Vec3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]];
            if (Math.abs(dot(d, f.n)) < 1.02 * h && f.inside(dot(d, f.t), dot(d, f.b))) partly[k] = 1;
          });
          continue;
        }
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
        // (Right before an outlet its rim touches the cubes: they are the way out, not a wall.)
        const way = !solid[i] && outs.some((k) => {
          const f = planes[k], d: Vec3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]];
          const off = dot(d, f.n) / h;
          return off > 0 && off < 1.02 && f.inside(dot(d, f.t), dot(d, f.b));
        });
        if (solid[i] || (wall[i] && !way) || inside) kind[i] = SOLID;
        else if (x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) kind[i] = OPEN;
      }
  // The finer one's air is let in by its outer cubes; those further in are not worked out again.
  if (held)
    for (let i = 0; i < N; i++) {
      if (!held[i]) continue;
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      let edge = false;
      for (let c = 0; c < 27 && !edge; c++) {
        const [a, b, d] = [x + (c % 3) - 1, y + (Math.floor(c / 3) % 3) - 1, z + Math.floor(c / 9) - 1];
        edge = a >= 0 && b >= 0 && d >= 0 && a < nx && b < ny && d < nz && !held[a + nx * (b + ny * d)];
      }
      kind[i] = edge && !shut[i] ? INLET : SOLID;
      if (kind[i] !== INLET) continue;
      for (let a = 0; a < 3; a++) inU[3 * i + a] = u[3 * i + a];
      fastest = Math.max(fastest, Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2]));
    }
  // As much air through each opening here as the part gave it (its outline falls on other cubes in this grid).
  for (let i = 0; i < N; i++) {
    const k = mine[i];
    if (k < 0) continue;
    const want = -duct.openings[k].flow / 3600 / duct.vref / (h * h * 1e-6);
    // (One the finer part holds some of: as it was read.)
    const s = partly[k] ? 1 : Math.abs(flux[k]) > 1e-9 ? Math.max(0, Math.min(3, want / flux[k])) : 0;
    for (let a = 0; a < 3; a++) inU[3 * i + a] *= s;
    fastest = Math.max(fastest, Math.hypot(inU[3 * i], inU[3 * i + 1], inU[3 * i + 2]));
  }
  if (!(fastest > 0)) return null;
  // The fastest air at a tenth in the lattice, whatever the part's own reference speed was.
  const ul = 0.1 / fastest;
  for (let i = 0; i < 3 * N; i++) inU[i] *= ul;
  // The air let in has the pressure of the air it comes to: with a set one, a jet left some of its push at the edge.
  const inRho = new Int32Array(N).fill(-1);
  const next = [1, -1, nx, -nx, nx * ny, -nx * ny];
  for (let i = 0; i < N; i++) {
    if (kind[i] !== INLET) continue;
    // (The way its air goes, first; no cube at the grid's very edge is one of these.)
    const v = [inU[3 * i], inU[3 * i + 1], inU[3 * i + 2]];
    const a = [0, 1, 2].sort((p, q) => Math.abs(v[q]) - Math.abs(v[p]));
    const ways = a.flatMap((k) => (v[k] >= 0 ? [next[2 * k], next[2 * k + 1]] : [next[2 * k + 1], next[2 * k]]));
    const to = ways.find((w) => i + w >= 0 && i + w < N && kind[i + w] === AIRC);
    if (to !== undefined) inRho[i] = i + to;
  }
  const width = Math.sqrt(planes[main].area);
  // A free jet's eddies stir it as a thicker air would, the same all along it: by its speed and its width (0.007 v D,
  // with what the cubes themselves smear about the measured 0.014). Real thin air in cubes this big gave a jet that shook.
  const out0 = duct.openings[main];
  const tau0 = Math.max(0.5002, 0.5 + (3 * 0.007 * Math.abs(out0.speed) * Math.sqrt(out0.area) * ul) / (duct.vref * h));
  // The front of a jet goes at about half its middle's speed, which falls with the way, and the air it takes along at
  // its edges is slower still: twice what the front needs to the far side (with once, the far half took no more air
  // along), then the mean over the last quarter.
  let steps: number;
  if (inner) steps = (2 * (L * L - inner.from ** 2)) / (inner.from * h) / 0.1;
  else {
    // (The speed its push goes by: where the air leaves unevenly, well under the fastest's.)
    let m = 0, q = 0;
    for (let i = 0; i < N; i++) {
      if (mine[i] !== main) continue;
      const v = Math.hypot(inU[3 * i], inU[3 * i + 1], inU[3 * i + 2]);
      m += v * v;
      q += v;
    }
    steps = ((L / h) * (6 + (0.24 * L) / width)) / Math.max(0.05, q > 0 ? m / q : 0.1);
  }
  steps = Math.round(steps);
  // (Sooner once it no longer changes: by how lively all of its air is, which grows until the jet is all the way there.)
  const some: number[] = [];
  for (let i = 0; i < N; i++) if (kind[i] === AIRC) some.push(i);
  const settle = (f: Float32Array, M: number) => {
    let sum = 0;
    for (const i of some) {
      const v = (q: number) => f[q * M + i];
      const mx = v(1) - v(2) + v(7) - v(8) + v(9) - v(10) + v(11) - v(12) + v(13) - v(14);
      const my = v(3) - v(4) + v(7) - v(8) - v(9) + v(10) + v(15) - v(16) + v(17) - v(18);
      const mz = v(5) - v(6) + v(11) - v(12) - v(13) + v(14) + v(15) - v(16) - v(17) + v(18);
      sum += mx * mx + my * my + mz * mz;
    }
    return sum;
  };
  const out = yield ({ dims, kind, inU, inRho, steps, settle, ramp: Math.min(steps / 6, 600), tau0, regular: true, tail: 0.25, tooFast: 0.4, progress: opt.progress });
  if (out.wild !== undefined) return null;
  for (let i = 0; i < N; i++) {
    if (held?.[i]) continue;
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
    if (kind[i] !== AIRC && !(held?.[i] && !shut[i])) continue;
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
  const at = (d: number) => most[Math.max(0, Math.min(slabs - 1, Math.floor(d / h)))] * duct.vref;
  return { room: { grid, dims, solid: shut, u, lines, ...reachOf(at, L, h, Math.abs(duct.openings[main].speed)) }, seeds, most: at };
}

/** A field's mean speed over a cube of side `h` round `p`; null where there is no air in it. */
function meanOf(f: Field, p: Vec3, h: number): Vec3 | null {
  const n = Math.max(2, Math.min(4, Math.ceil(h / f.grid.h)));
  const [nx, ny, nz] = f.dims;
  const v: Vec3 = [0, 0, 0];
  let air = 0;
  for (let k = 0; k < n * n * n; k++) {
    const g = toGrid(f.grid, [p[0] + ((k % n) + 0.5) * (h / n) - h / 2, p[1] + ((Math.floor(k / n) % n) + 0.5) * (h / n) - h / 2, p[2] + (Math.floor(k / (n * n)) + 0.5) * (h / n) - h / 2]);
    const [x, y, z] = g.map(Math.floor);
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || f.solid[x + nx * (y + ny * z)]) continue;
    air++;
    const w = speedAt(f, g);
    for (let a = 0; a < 3; a++) v[a] += w[a] / n ** 3;
  }
  return air * 2 >= n ** 3 ? v : null;
}
