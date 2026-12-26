// Air through a part (ducts, housings, nozzles): the openings picked as faces - air let in at a set speed or flow, air
// let out to the room, openings simply open to the room - and maybe a fan inside. The part's box is cut into cubes; the
// air outside the part is shut off (filled), so the air moves only inside, between the openings, and the flow is
// worked out with the same lattice Boltzmann solver as the tunnel (airflow.ts). What comes out: the speed through each
// opening, the flow in m³/h, the pressure drop from the inlets to the outlets, where the air goes fastest (where it is
// choked), and for a fan the point it runs at on its curve. Plain functions: tests/duct.test.ts runs them.

import { rowLift } from "./blades";
import { AIRC, INLET, OPEN, SOLID, TAU0, U0, AIR as SEA_AIR, realTau, workHere, type LatticeInput, type LatticeWork, wallDistances, mixingLengths, surfaceCells, toGrid, toWorld, traceLines, voxelize, wallLinks, type Grid, type Vec3 } from "./airflow";

type Meshes = { positions: ArrayLike<number>; indices: ArrayLike<number> }[];

/** An opening, given as the face round it (or over it): its triangles (9 numbers each) and its outward normal. */
export interface Opening {
  tris: ArrayLike<number>;
  normal: Vec3;
  /** in: air let in at the speed given; out: air let out to the room; open: open to the room either way (a fan drives). */
  role: "in" | "out" | "open";
}

/** A fan: where it sits, which way it blows, how big, and its curve (a straight line from the most pressure at no flow
 *  to the most flow at no pressure). */
export interface Fan {
  center: Vec3;
  /** Which way it blows (any length). */
  axis: Vec3;
  /** Diameter (mm). */
  diameter: number;
  /** Flow with nothing in the way (m³/h; its curve - not needed with `blades`). */
  q0?: number;
  /** Pressure with the way shut (Pa). */
  p0?: number;
  /** Worked out from its blades instead of a curve (needs `rpm`): how many, their angle at the tip from the turning
   *  plane (degrees; nearer the middle steeper, as a propeller's of even pitch), their width (chord, mm) and the hub's
   *  diameter (mm, no blade inside it). */
  blades?: { count: number; pitch: number; chord: number; hub: number };
  /** Spinning blades: turns a minute, right-handed round `axis` (negative: the other way). 0 or none: the fan only
   *  pushes along its axis (a disc). */
  rpm?: number;
}

/**
 * An outlet much narrower than the way to it: the air goes on narrowing past its edge (to about 0.6 of a sharp-edged
 * hole), and most of the pressure is lost there - with the room right at the outlet it came out 25-60% too low. So some
 * of the room is worked out with the part: this many of the outlet's widths on, and to each side of its middle.
 */
const PAST = 2, PAST_SIDE = 1.5;

/** The grid made bigger by whole cubes, to hold that much of the room past these outlets. */
function gridPast(grid: Grid, outs: Opening[]): Grid {
  const lo = [0, 0, 0], hi = [...grid.dims];
  for (const f of outs.map(facePlane)) {
    const w = Math.sqrt(f.area);
    for (const s of [0, PAST * w]) for (let a = 0; a < 3; a++) {
      const c = (f.c[a] + s * f.n[a] - grid.origin[a]) / grid.h;
      const side = ((Math.abs(f.t[a]) + Math.abs(f.b[a])) * PAST_SIDE * w) / grid.h;
      lo[a] = Math.min(lo[a], Math.floor(c - side));
      hi[a] = Math.max(hi[a], Math.ceil(c + side));
    }
  }
  return { ...grid, dims: hi.map((v, a) => v - lo[a]) as [number, number, number], origin: grid.origin.map((v, a) => v + lo[a] * grid.h) as Vec3 };
}

/** The part's box in cubes: `n` along its longest side, `margin` cubes round it (identity frame). */
export function boxGrid(positions: ArrayLike<number>, n: number, margin = 3): Grid {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3)
    for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], positions[i + k])), (hi[k] = Math.max(hi[k], positions[i + k])));
  const big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const h = big / n;
  const dims = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / h - 1e-9)) + 2 * margin) as [number, number, number];
  return { dims, h, origin: [lo[0] - margin * h, lo[1] - margin * h, lo[2] - margin * h], frame: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
}

/** The convex outline of 2D points (monotone chain), anticlockwise. */
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: [number, number][] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** A face's plane and its outline in that plane (convex: a ring's outline covers its hole). */
export function facePlane(o: Opening) {
  const n = unit(o.normal);
  const t = Math.abs(n[0]) < 0.9 ? unit([0, n[2], -n[1]]) : unit([-n[2], 0, n[0]]);
  const b: Vec3 = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  let c: Vec3 = [0, 0, 0];
  const m = o.tris.length / 3;
  for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) c[k] += o.tris[i * 3 + k] / m;
  // The plane through the face's points (their mean along the normal).
  const pts: [number, number][] = [];
  for (let i = 0; i < m; i++) {
    const p: Vec3 = [o.tris[i * 3] - c[0], o.tris[i * 3 + 1] - c[1], o.tris[i * 3 + 2] - c[2]];
    pts.push([dot(p, t), dot(p, b)]);
  }
  const outline = hull(pts);
  // Where the outline's middle is (the ring's centre, not its triangles' mean).
  let cx = 0, cy = 0, A = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i], d = outline[(i + 1) % outline.length];
    const w = a[0] * d[1] - d[0] * a[1];
    A += w;
    cx += (a[0] + d[0]) * w;
    cy += (a[1] + d[1]) * w;
  }
  if (Math.abs(A) > 1e-12) ((cx /= 3 * A), (cy /= 3 * A));
  else ((cx = outline[0]?.[0] ?? 0), (cy = outline[0]?.[1] ?? 0));
  c = [c[0] + t[0] * cx + b[0] * cy, c[1] + t[1] * cx + b[1] * cy, c[2] + t[2] * cx + b[2] * cy];
  const shifted = outline.map((q) => [q[0] - cx, q[1] - cy] as [number, number]);
  const inside = (u: number, v: number) => {
    let ok = true;
    for (let i = 0; i < shifted.length && ok; i++) {
      const a = shifted[i], d = shifted[(i + 1) % shifted.length];
      ok = (d[0] - a[0]) * (v - a[1]) - (d[1] - a[1]) * (u - a[0]) >= -1e-9;
    }
    return ok && shifted.length >= 3;
  };
  let r = Infinity;
  for (let i = 0; i < shifted.length; i++) {
    const a = shifted[i], d = shifted[(i + 1) % shifted.length];
    const L = Math.hypot(d[0] - a[0], d[1] - a[1]) || 1;
    r = Math.min(r, Math.abs((d[0] - a[0]) * a[1] - (d[1] - a[1]) * a[0]) / L);
  }
  return { n, t, b, c, inside, r: Number.isFinite(r) ? r : 0, area: Math.abs(A) / 2 };
}

/** Where a fan goes on an opening's face: its middle, blowing in, as wide as the outline allows. */
export function fanOnFace(o: Pick<Opening, "tris" | "normal">): { center: Vec3; axis: Vec3; diameter: number } {
  const f = facePlane({ ...o, role: "open" });
  return { center: f.c, axis: [-f.n[0], -f.n[1], -f.n[2]], diameter: 2 * f.r };
}

export interface DuctSetup {
  grid: Grid;
  /** Walls thinner than a cube taken as a cube thick (see ductSetup). */
  thin?: boolean;
  kind: Uint8Array;
  inU: Float32Array;
  inRho: Int32Array;
  /** Each opening: the cubes just inside it (to measure through) and the direction into the part. */
  openings: { role: Opening["role"]; inner: number[]; lid: number[]; into: Vec3 }[];
  fanCells?: Int32Array;
  fanDir?: Vec3;
  /** Per fan cube the way round its axis over its radius (cubes; spinning blades). */
  fanRound?: Float32Array;
  /** A fan from its blades: per fan cube the way it turns, radius, blade angle and the blades' share (see solveLattice). */
  fanBlades?: { round: Float32Array; r: Float32Array; beta: Float32Array; share: Float32Array; row: Float32Array; past: Float32Array; open: number };
  fanThick: number;
  /** Cubes of the room just past the narrow outlets, worked out with the part but not part of the answer (see roomPast). */
  past?: Uint8Array;
}

const N6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/**
 * The cubes: solid, the air inside the part, the openings' lids (air let in or out) and the air outside shut off. Throws
 * when the air gets out another way (an opening not picked) or there is no room inside.
 */
export function ductSetup(grid: Grid, meshes: Meshes, openings: Opening[], fan?: Fan, ulat = U0, thin = false, narrow: number[] = []): DuctSetup {
  if (!fan && !openings.some((o) => o.role === "in")) throw new Error("pick an inlet (or put in a fan)");
  if (!fan && !openings.some((o) => o.role !== "in")) throw new Error("pick an outlet: where the air leaves");
  const [nx, ny, nz] = grid.dims;
  const N = nx * ny * nz;
  const solid = voxelize(grid, meshes);
  const planes = openings.map(facePlane);
  // (Walls thinner than a cube - a sheet-metal box, a thin pipe -: every cube a wall passes through is wall, but not
  // the openings' own faces.)
  if (thin) {
    const wall = surfaceCells(grid, meshes, (c, n) => planes.some((f) => {
      const d: Vec3 = [c[0] - f.c[0], c[1] - f.c[1], c[2] - f.c[2]];
      return Math.abs(dot(d, f.n)) < 1e-3 * grid.h && Math.abs(dot(n, f.n)) > 0.99 && f.inside(dot(d, f.t), dot(d, f.b));
    }));
    for (let i = 0; i < N; i++) if (wall[i]) solid[i] = 1;
  }
  // Lid cubes: the air just outside each opening's face, inside its outline.
  const lidOf = new Int16Array(N).fill(-1);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = x + nx * (y + ny * z);
        if (solid[i]) continue;
        const p = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
        planes.forEach((f, k) => {
          const d: Vec3 = [p[0] - f.c[0], p[1] - f.c[1], p[2] - f.c[2]];
          const off = dot(d, f.n) / grid.h;
          if (off < -0.05 || off >= 1.5) return;
          if (f.inside(dot(d, f.t), dot(d, f.b))) lidOf[i] = k;
        });
      }
  // The air outside: reached from the box's edge without crossing a solid or a lid.
  const outside = new Uint8Array(N);
  const stack: number[] = [];
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++)
        if (x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1) {
          const i = x + nx * (y + ny * z);
          if (!solid[i] && lidOf[i] < 0 && !outside[i]) ((outside[i] = 1), stack.push(i));
        }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
    for (const [dx, dy, dz] of N6) {
      const a = x + dx, b = y + dy, c = z + dz;
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      const j = a + nx * (b + ny * c);
      if (solid[j] || lidOf[j] >= 0 || outside[j]) continue;
      outside[j] = 1;
      stack.push(j);
    }
  }
  const kind = new Uint8Array(N);
  let inside = 0;
  for (let i = 0; i < N; i++) {
    if (solid[i] || outside[i]) kind[i] = SOLID;
    else if (lidOf[i] >= 0) kind[i] = SOLID; // (for now: kept below if next to the air inside)
    else ((kind[i] = AIRC), inside++);
  }
  if (!inside) throw new Error(openings.length ? "the air gets out another way: pick every opening of the part (as an inlet, an outlet or open)" : "inside the part there is no room for the air");
  // Lids kept: those joined to the air inside (through other lid cubes of the same opening).
  const res: DuctSetup["openings"] = openings.map((o, k) => ({ role: o.role, inner: [], lid: [], into: [-planes[k].n[0], -planes[k].n[1], -planes[k].n[2]] as Vec3 }));
  const kept = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    if (kind[i] !== AIRC) continue;
    const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
    for (const [dx, dy, dz] of N6) {
      const a = x + dx, b = y + dy, c = z + dz;
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      const j = a + nx * (b + ny * c);
      if (lidOf[j] >= 0 && !solid[j] && !kept[j]) ((kept[j] = 1), stack.push(j));
    }
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
    for (const [dx, dy, dz] of N6) {
      const a = x + dx, b = y + dy, c = z + dz;
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      const j = a + nx * (b + ny * c);
      if (lidOf[j] === lidOf[i] && !solid[j] && !kept[j]) ((kept[j] = 1), stack.push(j));
    }
  }
  const inU = new Float32Array(3 * N);
  for (let i = 0; i < N; i++) {
    if (!kept[i]) continue;
    const k = lidOf[i];
    const o = res[k];
    o.lid.push(i);
    if (o.role === "in" && !fan) {
      kind[i] = INLET;
      for (let a = 0; a < 3; a++) inU[3 * i + a] = ulat * o.into[a];
    } else kind[i] = OPEN;
    // The cubes of air just inside it.
    const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
    for (const [dx, dy, dz] of N6) {
      const a = x + dx, b = y + dy, c = z + dz;
      if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue;
      const j = a + nx * (b + ny * c);
      if (kind[j] === AIRC && !o.inner.includes(j)) o.inner.push(j);
    }
  }
  res.forEach((o, k) => {
    if (!o.lid.length) throw new Error(`opening ${k + 1}: no air behind it (is the face on the part's opening?)`);
  });
  // Each inlet cube takes its density from the air inside nearest along the way in (its pressure floats).
  const inRho = new Int32Array(N).fill(-1);
  for (const o of res) {
    if (o.role !== "in" || fan) continue;
    const st = [0, 1, 2].map((a) => Math.round(o.into[a]));
    for (const i of o.lid) {
      let x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      for (let k = 0; k < 4; k++) {
        ((x += st[0]), (y += st[1]), (z += st[2]));
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break;
        const j = x + nx * (y + ny * z);
        if (kind[j] === AIRC) {
          inRho[i] = j;
          break;
        }
        if (kind[j] !== INLET) break;
      }
    }
  }
  const out: DuctSetup = { grid, kind, inU, inRho, openings: res, fanThick: 2 };
  if (narrow.length) {
    // The room just past the narrow outlets: free cubes in front of each, open to the room where they end.
    const past = new Uint8Array(N);
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++)
        for (let x = 0; x < nx; x++) {
          const i = x + nx * (y + ny * z);
          if (solid[i] || kind[i] === AIRC || (kept[i] && !narrow.includes(lidOf[i]))) continue;
          const c = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
          if (narrow.some((k) => {
            const f = planes[k], w = Math.sqrt(f.area);
            const d: Vec3 = [c[0] - f.c[0], c[1] - f.c[1], c[2] - f.c[2]];
            const off = dot(d, f.n);
            return off >= -0.05 * grid.h && off <= PAST * w && Math.max(Math.abs(dot(d, f.t)), Math.abs(dot(d, f.b))) <= PAST_SIDE * w;
          })) past[i] = 1;
        }
    for (let i = 0; i < N; i++) {
      if (!past[i]) continue;
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      const edge = x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1 ||
        N6.some(([a, b, c]) => { const j = i + a + nx * (b + ny * c); return !solid[j] && !past[j] && kind[j] !== AIRC && kind[j] !== INLET && kind[j] !== OPEN; });
      kind[i] = edge ? OPEN : AIRC;
    }
    // (The outlets' own cubes stay in the answer, as ever.)
    for (const k of narrow) for (const i of res[k].lid) past[i] = 2;
    out.past = past;
  }
  if (fan) {
    const ax = unit(fan.axis);
    const cells: number[] = [];
    for (let i = 0; i < N; i++) {
      if (kind[i] !== AIRC) continue;
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      const p = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
      const d: Vec3 = [p[0] - fan.center[0], p[1] - fan.center[1], p[2] - fan.center[2]];
      const s = dot(d, ax) / grid.h;
      // (Two cubes thick, starting a cube and a half past its face: wholly inside, clear of the opening's own cubes.)
      if (s < 1.5 || s >= 1.5 + out.fanThick) continue;
      const r = Math.hypot(d[0] - s * grid.h * ax[0], d[1] - s * grid.h * ax[1], d[2] - s * grid.h * ax[2]);
      if (r <= fan.diameter / 2) cells.push(i);
    }
    if (cells.length < out.fanThick) throw new Error("the fan has no room there: it must sit inside the part");
    out.fanCells = Int32Array.from(cells);
    // Per fan cube the way round the axis (right-handed) and its radius in cubes (for the blades' swirl).
    if (fan.rpm) {
      const round = new Float32Array(3 * cells.length);
      const hub = (0.25 * fan.diameter) / 2 / grid.h;
      cells.forEach((i, k) => {
        const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
        const p = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
        const d: Vec3 = [p[0] - fan.center[0], p[1] - fan.center[1], p[2] - fan.center[2]];
        const a = dot(d, ax);
        const rv: Vec3 = [(d[0] - a * ax[0]) / grid.h, (d[1] - a * ax[1]) / grid.h, (d[2] - a * ax[2]) / grid.h];
        const r = Math.hypot(rv[0], rv[1], rv[2]);
        if (r < 1e-6) return;
        // ax × r̂: the way round. Stored over its radius (at least the hub's: no endless push at the middle).
        const t: Vec3 = [(ax[1] * rv[2] - ax[2] * rv[1]) / r, (ax[2] * rv[0] - ax[0] * rv[2]) / r, (ax[0] * rv[1] - ax[1] * rv[0]) / r];
        const w = Math.sign(fan.rpm!) / Math.max(r, hub);
        round[3 * k] = t[0] * w;
        round[3 * k + 1] = t[1] * w;
        round[3 * k + 2] = t[2] * w;
      });
      out.fanRound = round;
    }
    if (fan.blades) {
      if (!fan.rpm) throw new Error("a fan from its blades needs its speed (rpm)");
      const R = fan.diameter / 2 / grid.h, hub = fan.blades.hub / 2 / grid.h;
      const tanTip = Math.tan((Math.min(80, Math.max(-80, fan.blades.pitch)) * Math.PI) / 180);
      const sg = Math.sign(fan.rpm);
      const round = new Float32Array(3 * cells.length), rr = new Float32Array(cells.length);
      const beta = new Float32Array(cells.length), share = new Float32Array(cells.length);
      const row = new Float32Array(cells.length).fill(1), past = new Float32Array(cells.length);
      cells.forEach((i, k) => {
        const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
        const p = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
        const d: Vec3 = [p[0] - fan.center[0], p[1] - fan.center[1], p[2] - fan.center[2]];
        const a = dot(d, ax);
        const rv: Vec3 = [(d[0] - a * ax[0]) / grid.h, (d[1] - a * ax[1]) / grid.h, (d[2] - a * ax[2]) / grid.h];
        const r = Math.hypot(rv[0], rv[1], rv[2]);
        if (r < Math.max(hub, 0.5)) return;
        round[3 * k] = (sg * (ax[1] * rv[2] - ax[2] * rv[1])) / r;
        round[3 * k + 1] = (sg * (ax[2] * rv[0] - ax[0] * rv[2])) / r;
        round[3 * k + 2] = (sg * (ax[0] * rv[1] - ax[1] * rv[0])) / r;
        rr[k] = r;
        beta[k] = Math.atan((R * tanTip) / r);
        share[k] = (fan.blades!.count * (fan.blades!.chord / grid.h)) / (2 * Math.PI * r * out.fanThick);
        row[k] = rowLift(share[k] * out.fanThick, beta[k]);
        past[k] = (fan.blades!.count * Math.max(0, R - r)) / (2 * r);
      });
      // How open it is round the ends: looked for outwards from the tips, all round, to a wall. One within a cube of them
      // shuts it (the gap is smaller than the cubes tell), one a blade's width off or none leaves it open.
      const e1 = unit(Math.abs(ax[2]) < 0.9 ? [ax[1], -ax[0], 0] : [0, ax[2], -ax[1]]);
      const e2: Vec3 = [ax[1] * e1[2] - ax[2] * e1[1], ax[2] * e1[0] - ax[0] * e1[2], ax[0] * e1[1] - ax[1] * e1[0]];
      const wide = Math.max(2.5, fan.blades.chord / grid.h);
      const mid = (1.5 + out.fanThick / 2) * grid.h;
      let open = 0;
      const ROUND = 48;
      for (let q = 0; q < ROUND; q++) {
        const [c, s] = [Math.cos((2 * Math.PI * q) / ROUND), Math.sin((2 * Math.PI * q) / ROUND)];
        let gap = wide;
        for (let g = 0; g < wide; g += 0.25) {
          const g0 = toGrid(grid, [0, 1, 2].map((a) => fan.center[a] + mid * ax[a] + (R + g) * grid.h * (c * e1[a] + s * e2[a])) as Vec3);
          const [x, y, z] = g0.map(Math.floor);
          if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break;
          if (kind[x + nx * (y + ny * z)] !== AIRC) {
            gap = g;
            break;
          }
        }
        open += Math.min(1, Math.max(0, (gap - 1) / (wide - 1))) / ROUND;
      }
      out.fanBlades = { round, r: rr, beta, share, row, past, open };
    }
    // In grid terms (identity frame: as it is).
    out.fanDir = ax;
  }
  if (thin) out.thin = true;
  return out;
}

export { surfaceCells };

export interface DuctOptions {
  /** Air let in through the inlets: a speed (m/s) or a flow (m³/h) shared over them. */
  speed?: number;
  flow?: number;
  fan?: Fan;
  /** Real air: the viscosity for the real Reynolds number (with the eddy model) instead of the steady thick one. */
  real?: boolean;
  /** With real air, the law of the wall at the walls (default on; off: the eddy model alone, as before 25.12). */
  wallLaw?: boolean;
  /** Walls where the surface is (not on the cubes' steps). Default on. */
  smooth?: boolean;
  /** The air's own relaxation time (tests: a thick, slow air for a flow that settles quickly). */
  tau0?: number;
  steps?: number;
  /** The lattice speed the reference speed is run at (smaller: less squeezed air, more steps). */
  ulat?: number;
  /** Some of the room past narrow outlets worked out with the part (default on; off: the room right at the outlet). */
  past?: boolean;
  /** The air's density and viscosity (none: at 15 °C; see airAt). */
  air?: { rho: number; nu: number };
  /** Lines traced from the inlets or the fan (default 60). */
  lines?: number;
  progress?: (f: number) => void;
}

export interface DuctResult {
  grid: Grid;
  dims: [number, number, number];
  /** Solid for drawing and tracing: everything that is not air inside the part. */
  solid: Uint8Array;
  /** Speed in each cube, × the reference speed (the inlet's; the fan's with nothing in the way). */
  u: Float32Array;
  /** Pressure in Pa against the room (the outlets'), at the real speed. */
  p: Float32Array;
  /** The reference speed (m/s): what 1 in `u` is. */
  vref: number;
  openings: { role: Opening["role"]; area: number; speed: number; flow: number; pressure: number }[];
  /** Pressure drop from the inlets to the outlets (Pa; with a fan: what the fan lifts). */
  drop: number;
  /** Where the air goes fastest (world) and how fast (m/s). */
  fastest: { at: Vec3; speed: number };
  /** The fan's working point; with spinning blades also how fast the air goes round just past it (m/s). */
  fan?: { flow: number; pressure: number; swirl?: number };
  /** Reynolds number the flow was worked out at, and the real one. */
  re: number;
  reReal: number;
  /** Cubes across the inlet (or the fan): the law of the wall wants about 8 or more. */
  across: number;
  steps: number;
  lines: { pts: Vec3[]; speed: number[] }[];
  /** Walls thinner than a cube were taken as a cube thick (the passages up to a cube narrower). */
  thin?: boolean;
}

/**
 * The air through the part. An outlet narrower than the inlets (a nozzle, a slot) makes the air run many times faster
 * there than where it comes in: the whole is then worked out slower in the lattice's time, so that nowhere it gets near
 * the lattice's speed of sound (it came out as nonsense, or as no numbers at all) - and slower again if a narrow place
 * inside still does.
 */
export const solveDuct = (grid: Grid, meshes: Meshes, openings: Opening[], opt: DuctOptions): DuctResult => workHere(ductWork(grid, meshes, openings, opt));
export function* ductWork(grid: Grid, meshes: Meshes, openings: Opening[], opt: DuctOptions): LatticeWork<DuctResult> {
    const wide = (role: "in" | "out") => openings.filter((o) => (role === "in" ? o.role === "in" : o.role !== "in")).reduce((s, o) => s + outlineArea(o), 0);
  const tight = opt.fan ? 1 : wide("in") / (wide("out") || 1);
  const way = opt.fan ? (Math.PI / 4) * opt.fan.diameter ** 2 : wide("in");
  const narrow = opt.past === false ? [] : openings.flatMap((o, k) => (o.role !== "in" && outlineArea(o) < 0.6 * way ? [k] : []));
  if (narrow.length) grid = gridPast(grid, narrow.map((k) => openings[k]));
  let ul = Math.min(U0, (narrow.length ? 0.12 : 0.16) / Math.max(1e-6, tight));
  if (opt.ulat) return yield* ductOnce(grid, meshes, openings, opt, opt.ulat, narrow);
  for (let k = 0; ; k++) {
    try {
      return yield* ductOnce(grid, meshes, openings, opt, ul, narrow);
    } catch (e) {
      if (!(e instanceof TooFast) || k > 3) throw e instanceof TooFast ? new Error("the air is choked too much somewhere for this grid: a finer grid, or wider openings") : e;
      ul *= Number.isFinite(e.speed) ? Math.min(0.6, 0.2 / e.speed) : 0.4;
    }
  }
}

class TooFast extends Error {
  constructor(readonly speed: number) {
    super("too fast");
  }
}

/** The area of an opening's outline (a ring's covers its hole). */
function outlineArea(o: Opening): number {
  return facePlane(o).area;
}

function* ductOnce(grid: Grid, meshes: Meshes, openings: Opening[], opt: DuctOptions, ul: number, narrow: number[]): LatticeWork<DuctResult> {
  const { rho: AIR, nu: NU } = opt.air ?? { rho: SEA_AIR, nu: 1.5e-5 };
  // (Walls thinner than a cube let the air out between the cubes' middles: then again with every cube a wall passes
  // through taken as wall.)
  let set: DuctSetup;
  try {
    set = ductSetup(grid, meshes, openings, opt.fan, ul, false, narrow);
  } catch (e) {
    if (!(e instanceof Error) || !/gets out another way|no room for the air|no air behind it/.test(e.message)) throw e;
    set = ductSetup(grid, meshes, openings, opt.fan, ul, true, narrow);
  }
  const [nx, ny, nz] = grid.dims;
  const N = nx * ny * nz;
  const h = grid.h;
  const kind = set.kind;
  const inlets = set.openings.filter((o) => o.role === "in");
  // Opening area: the lid's face cubes (one layer: the lid cubes next to the air inside).
  const faceCells = (o: DuctSetup["openings"][number]) => {
    const inner = new Set(o.inner);
    let c = 0;
    for (const i of o.lid) {
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      if (N6.some(([dx, dy, dz]) => inner.has(x + dx + nx * (y + dy + ny * (z + dz))))) c++;
    }
    return c;
  };
  const areas = set.openings.map(faceCells);
  let vref: number;
  let fanLat: { force: (flux: number) => number; flux0: number; p0: number } | undefined;
  if (opt.fan?.blades) {
    // From its blades: the reference speed a share of the tips' (the air through a fan goes some way below them).
    vref = ((Math.abs(opt.fan.rpm!) * 2 * Math.PI) / 60) * (opt.fan.diameter / 2) * 1e-3 * 0.35;
    fanLat = { flux0: 0, p0: 0, force: () => 0 };
  } else if (opt.fan) {
    if (!(opt.fan.q0! > 0 && opt.fan.p0! > 0)) throw new Error("set the fan's free flow and its most pressure");
    const nf = set.fanCells!.length / set.fanThick;
    // Its free flow through the cubes it fills (q0 when nothing is in the way, whatever the grid makes of its disc).
    const vfree = opt.fan.q0! / 3600 / (nf * h * h * 1e-6);
    // The reference speed: the most the air can go through it - no faster than its free flow, nor than its whole
    // pressure turned to speed (½ρv² = p0). The air then runs at a good share of the lattice's speed, never past it.
    vref = Math.min(vfree, Math.sqrt((2 * opt.fan.p0!) / AIR));
    const p0 = (opt.fan.p0! / (AIR * vref * vref)) * ul * ul;
    const flux0 = ul * nf * (vfree / vref);
    fanLat = { flux0, p0, force: (flux) => (p0 * Math.max(-0.5, 1 - flux / flux0)) / set.fanThick };
  } else {
    const aIn = inlets.reduce((s, o) => s + areas[set.openings.indexOf(o)], 0) * h * h;
    vref = opt.speed ?? (opt.flow ?? 0) / 3600 / (aIn * 1e-6);
    if (!(vref > 0)) throw new Error("set the air's speed or flow");
  }
  // The size the Reynolds number goes by: the inlets' (the fan's) width.
  const widthCells = opt.fan ? opt.fan.diameter / h : Math.sqrt((4 * Math.max(1, inlets.reduce((s, o) => s + areas[set.openings.indexOf(o)], 0))) / Math.PI);
  let reReal = (vref * widthCells * h * 1e-3) / NU;
  const tau0 = opt.tau0 ?? (opt.real ? realTau(vref, widthCells * h, widthCells, NU, ul) : TAU0);
  const smooth = opt.smooth ?? true;
  // Real air: the law of the wall (the wall's drag from the law; the cubes' plain bounce only pushes back across it).
  const law = !!opt.real && (opt.wallLaw ?? true);
  const walls = smooth && !law && !set.thin ? wallLinks(grid, meshes, (i) => kind[i] === SOLID, (i) => kind[i] === AIRC) : undefined;
  // Steps: the air through the part's length a few times, stopping early once the flow through the outlets settles.
  const steps = opt.steps ?? Math.round((6 * (nx + ny + nz)) / ul);
  const measure = set.openings.filter((o) => o.role !== "in");
  const settle = (f: Float32Array, n: number) => {
    let s = 0;
    for (const o of measure.length ? measure : set.openings)
      for (const i of o.inner) {
        let r = 0, m = 0;
        for (let q = 0; q < 19; q++) {
          const v = f[q * n + i];
          r += v;
          m += v * (CXs[q] * o.into[0] + CYs[q] * o.into[1] + CZs[q] * o.into[2]);
        }
        s += m / r;
      }
    return s;
  };
  // Spinning blades: the way round over ω r, ω in the lattice's time (a step is h / vref × the lattice speed).
  let swirl: Float32Array | undefined;
  let bladesLat: NonNullable<NonNullable<LatticeInput["fan"]>["blades"]> | undefined;
  if (set.fanBlades && opt.fan?.rpm) {
    const wLat = ((Math.abs(opt.fan.rpm) * 2 * Math.PI) / 60) * ((h * 1e-3 * ul) / vref);
    bladesLat = { ...set.fanBlades, omega: wLat };
  } else if (set.fanRound && opt.fan?.rpm) {
    const wLat = ((Math.abs(opt.fan.rpm) * 2 * Math.PI) / 60) * ((h * 1e-3 * ul) / vref);
    swirl = set.fanRound.map((v) => v / wLat);
  }
  const out = yield ({
    dims: grid.dims,
    kind,
    inU: set.inU,
    inRho: set.inRho,
    steps,
    tau0,
    regular: !!opt.real,
    walls,
    ...(law ? { wallDist: wallDistances(grid.dims, kind), mix2: mixingLengths(grid.dims, kind, 0.07 * widthCells) } : {}),
    fan: set.fanCells && fanLat ? { cells: set.fanCells, dir: set.fanDir!, thick: set.fanThick, force: fanLat.force, swirl, blades: bladesLat } : undefined,
    settle: opt.fan ? undefined : settle,
    progress: opt.progress,
    // (Slowed down: the speed let in still rises as fast as at the usual speed - long enough for the pressure waves.)
    ...(opt.ulat ? {} : { tooFast: 0.38, ramp: Math.min(steps / 3, (2 * (nx + ny + nz)) / U0) }),
  });
  if (out.wild !== undefined) throw new TooFast(out.wild);
  // A flow asked for is the flow that goes in: cubes at an inlet's edge that fall in its wall let nothing through (an owner
  // asked for 800 m³/h and got 681), so the speeds are read against as much more.
  if (opt.flow && !opt.fan && opt.speed === undefined) {
    let got = 0;
    set.openings.forEach((o, k) => {
      if (o.role !== "in" || !o.inner.length) return;
      let s = 0;
      for (const i of o.inner) s += out.rho[i] * (out.u[3 * i] * o.into[0] + out.u[3 * i + 1] * o.into[1] + out.u[3 * i + 2] * o.into[2]);
      got += (s / o.inner.length / ul) * vref * areas[k] * h * h * 1e-6 * 3600;
    });
    const more = opt.flow / got;
    if (more > 0.5 && more < 2) ((vref *= more), (reReal *= more));
  }
  // Pressure against the room: the open openings' level (the outlets'), as Pa at the real speed.
  const opens = set.openings.filter((o) => o.role !== "in" || opt.fan);
  let ref = 1;
  if (opens.length) {
    let s = 0, c = 0;
    for (const o of opens) for (const i of o.inner) ((s += out.rho[i]), c++);
    // (With the room worked out past an outlet, its pressure is the room's edges'.)
    ref = c && !set.past ? s / c : 1;
  }
  const toPa = (drho: number) => (drho / 3 / (ul * ul)) * AIR * vref * vref;
  const u = new Float32Array(3 * N);
  const p = new Float32Array(N);
  const solid = new Uint8Array(N);
  let best = 0, bestAt = 0;
  for (let i = 0; i < N; i++) {
    if (set.past?.[i] === 1) {
      solid[i] = 1;
      continue;
    }
    if (kind[i] !== AIRC) {
      solid[i] = kind[i] === SOLID ? 1 : 0;
      if (kind[i] === SOLID) continue;
    }
    for (let k = 0; k < 3; k++) u[3 * i + k] = out.u[3 * i + k] / ul;
    p[i] = toPa(out.rho[i] - ref);
    if (kind[i] === AIRC && !set.past?.[i]) {
      const m = Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2]);
      if (m > best) ((best = m), (bestAt = i));
    }
  }
  // The lid's cubes over the wall round the hole (a whole face picked, not only its hole) let nothing through: not air to
  // draw - a slice showed the inlet's speed all over a shut top.
  for (const o of set.openings) {
    const at = Math.max(...o.into.map(Math.abs));
    for (const i of o.lid) {
      let joined = false;
      for (let s = 1; s <= 3 && !joined; s++) {
        const [x, y, z] = [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))].map((v, a) => v + Math.round((o.into[a] / at) * s));
        const j = x + nx * (y + ny * z);
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || kind[j] === SOLID) break;
        joined = kind[j] === AIRC;
      }
      if (joined) continue;
      solid[i] = 1;
      u.fill(0, 3 * i, 3 * i + 3);
    }
  }
  const res = set.openings.map((o, k) => {
    // Through the opening: the air just inside it, along the way in (negative: going out).
    // (Mass through it, as air at the room's density.)
    let flux = 0, pr = 0;
    for (const i of o.inner) {
      flux += out.rho[i] * (out.u[3 * i] * o.into[0] + out.u[3 * i + 1] * o.into[1] + out.u[3 * i + 2] * o.into[2]);
      pr += out.rho[i];
    }
    const mean = o.inner.length ? flux / o.inner.length : 0;
    const area = areas[k] * h * h;
    const speed = (mean / ul) * vref;
    return { role: o.role, area, speed, flow: speed * area * 1e-6 * 3600, pressure: o.inner.length ? toPa(pr / o.inner.length - ref) : 0 };
  });
  const ins = res.filter((o) => o.role === "in");
  const drop = ins.length && !opt.fan ? ins.reduce((s, o) => s + o.pressure * o.area, 0) / ins.reduce((s, o) => s + o.area, 0) : 0;
  const bx = bestAt % nx, by = Math.floor(bestAt / nx) % ny, bz = Math.floor(bestAt / (nx * ny));
  const r = { dims: grid.dims, u, solid };
  // Lines: from the inlets (or the fan, or every opening) inward.
  const seedsFrom = opt.fan ? Array.from(set.fanCells!) : set.openings.filter((o) => o.role === "in").flatMap((o) => o.inner);
  const pick = seedsFrom.filter((_, k) => k % Math.max(1, Math.floor(seedsFrom.length / (opt.lines ?? 60))) === 0);
  const seeds: Vec3[] = pick.map((i) => [(i % nx) + 0.5, (Math.floor(i / nx) % ny) + 0.5, Math.floor(i / (nx * ny)) + 0.5]);
  const lines = traceLines(r, seeds, (nx + ny + nz) * 8);
  // Spinning blades: how fast the air goes round just past the fan (the layer after it, weighted by the flow).
  let swirlSpeed: number | undefined;
  if (opt.fan?.rpm) {
    const ax = unit(opt.fan.axis);
    let num = 0, den = 0;
    for (let i = 0; i < N; i++) {
      if (kind[i] !== AIRC) continue;
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny));
      const w = toWorld(grid, [x + 0.5, y + 0.5, z + 0.5]);
      const d: Vec3 = [w[0] - opt.fan.center[0], w[1] - opt.fan.center[1], w[2] - opt.fan.center[2]];
      const sa = dot(d, ax) / h;
      if (sa < 1.5 + set.fanThick || sa >= 2.5 + set.fanThick) continue;
      const rv: Vec3 = [d[0] - sa * h * ax[0], d[1] - sa * h * ax[1], d[2] - sa * h * ax[2]];
      const rl = Math.hypot(rv[0], rv[1], rv[2]);
      if (rl < 1e-9 || rl > opt.fan.diameter / 2) continue;
      const t: Vec3 = [(ax[1] * rv[2] - ax[2] * rv[1]) / rl, (ax[2] * rv[0] - ax[0] * rv[2]) / rl, (ax[0] * rv[1] - ax[1] * rv[0]) / rl];
      const ua = Math.max(0, u[3 * i] * ax[0] + u[3 * i + 1] * ax[1] + u[3 * i + 2] * ax[2]);
      num += ua * (u[3 * i] * t[0] + u[3 * i + 1] * t[1] + u[3 * i + 2] * t[2]);
      den += ua;
    }
    swirlSpeed = den > 0 ? Math.abs(num / den) * vref : 0;
  }
  return {
    grid,
    dims: grid.dims,
    solid,
    u,
    p,
    vref,
    openings: res,
    drop,
    fastest: { at: toWorld(grid, [bx + 0.5, by + 0.5, bz + 0.5]), speed: best * vref },
    fan: out.fan && fanLat ? { flow: (out.fan.flux / ul) * vref * h * h * 1e-6 * 3600, pressure: (out.fan.force * set.fanThick / (ul * ul)) * AIR * vref * vref, ...(swirlSpeed !== undefined ? { swirl: swirlSpeed } : {}) } : undefined,
    re: (ul * widthCells) / ((tau0 - 0.5) / 3),
    across: widthCells,
    reReal,
    steps: out.steps,
    lines,
    ...(set.thin ? { thin: true } : {}),
  };
}


// (The lattice's directions, for the settling measure.)
const CXs = [0, 1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0];
const CYs = [0, 0, 0, 1, -1, 0, 0, 1, -1, -1, 1, 0, 0, 0, 0, 1, -1, 1, -1];
const CZs = [0, 0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 1, -1, -1, 1, 1, -1, -1, 1];

/**
 * How far off the pressure drop (Pa) and a fan's flow (m³/h) may still be: what changed since the same was worked out on
 * a coarser grid, and what the narrowest place's rounding to whole cubes may do. (Its width told by the flow over the
 * fastest speed. `rough` null: too coarse for the part to be there at all. Checked on sharp holes in a plate of 3 to 9 cubes, where the drop was 0 to 90% off the textbook's.)
 */
export function ductMargin(fine: DuctResult, rough: DuctResult | null): { drop: number; flow: number } {
  const through = fine.openings.reduce((s, o) => s + Math.max(0, o.flow), 0) / 3600;
  const narrow = Math.max(1, (Math.sqrt(through / Math.max(fine.fastest.speed, 1e-9)) * 1000) / fine.grid.h);
  const drop = Math.abs(fine.drop), flow = Math.abs(fine.fan?.flow ?? 0);
  // (Of a grid too coarse for the part the coarser one's result may be anything: it counts for no more than the drop.)
  const moved = (a: number, b: number) => Math.min(Math.abs(a), 1.5 * Math.abs(a - b));
  return { drop: moved(fine.drop, rough?.drop ?? 0) + (0.1 + 2 / narrow) * drop, flow: moved(flow, Math.abs(rough?.fan?.flow ?? 0)) + (0.05 + 1 / narrow) * flow };
}
