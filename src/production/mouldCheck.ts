// Moulding check (etap 23): the rules for a part moulded in plastic, judged at once on the part as it is - its walls
// against their nominal thickness (the one most of its skin has: thick spots sink and leave voids, thin ones may not
// fill), ribs no thicker than 60% of the wall (thicker ones leave a sink mark on the face opposite), and the faces along
// the way the mould opens leaning at least the draft asked (a face with less sticks in the mould). Each triangle marked
// for the view. Our own.

import { Solid } from "../assembly/contact";
import type { Vec3 } from "../doc/types";

export interface MouldCheckOptions {
  /** The way the mould opens (the part comes out along it); missing: +Z. */
  pull?: [number, number, number];
  /** The least draft a face along the pull has to lean (degrees); missing: 1. */
  draft?: number;
  /** The nominal wall (mm); missing: the thickness most of the skin has. */
  wall?: number;
}

/** What a triangle is marked: 0 fine, 1 thicker than the wall allows, 2 too thin, 3 a rib too thick, 4 too little draft. */
export type MouldMark = 0 | 1 | 2 | 3 | 4;

export interface MouldCheck {
  /** The nominal wall it is judged by (mm; null: nothing measured). */
  wall: number | null;
  /** Of its skin (mm²): thicker than 1.25 walls, thinner than half a wall, between 60% and 90% of a wall (a rib that thick), with less draft than asked. */
  thick: number;
  thin: number;
  rib: number;
  noDraft: number;
  total: number;
  /** The thickest (by the local measure) and the thinnest measured (mm). */
  most: number | null;
  least: number | null;
  marks: Uint8Array;
}

/** The ways a mould opens, to pick from. */
export const MOULD_PULLS: Record<"+z" | "-z" | "+x" | "-x" | "+y" | "-y", [number, number, number]> = {
  "+z": [0, 0, 1],
  "-z": [0, 0, -1],
  "+x": [1, 0, 0],
  "-x": [-1, 0, 0],
  "+y": [0, 1, 0],
  "-y": [0, -1, 0],
};

/** Above this many walls: thick (sinks, voids). */
export const THICK = 1.25;
/** Below this many walls: thin (may not fill). */
export const THIN = 0.5;
/** A rib no thicker than this many walls; from it to RIB_TOP flagged as a rib that thick. */
export const RIB = 0.6;
export const RIB_TOP = 0.9;

/**
 * How thick the part is under each triangle's middle (mm; -1: nothing met - an open surface): `straight`, in against
 * its normal to the far side; `local`, the least of that and rays leaning 40° from it, each taken as far as it goes
 * along the normal (its length × cos 40°) - the same for a flat wall, but a slender part's (a rib's top, its end) own
 * width rather than its length. No more than `limit` triangles measured (the rest given the last one measured's).
 */
export function wallsOf(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, limit = 40000): { straight: Float32Array; local: Float32Array } {
  const P = m.positions instanceof Float32Array ? m.positions : Float32Array.from(m.positions);
  const I = m.indices instanceof Uint32Array ? m.indices : Uint32Array.from(m.indices);
  const solid = new Solid(P, I);
  const n = I.length / 3;
  const straight = new Float32Array(n).fill(-1);
  const local = new Float32Array(n).fill(-1);
  const step = Math.max(1, Math.ceil(n / limit));
  const lean = (40 * Math.PI) / 180;
  const cl = Math.cos(lean);
  const sl = Math.sin(lean);
  for (let t = 0; t < n; t++) {
    if (t % step && t > 0) {
      straight[t] = straight[t - 1];
      local[t] = local[t - 1];
      continue;
    }
    const [a, b, c] = [3 * I[3 * t], 3 * I[3 * t + 1], 3 * I[3 * t + 2]];
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    const L = Math.hypot(nx, ny, nz);
    if (L < 1e-12) continue;
    const d: Vec3 = [-nx / L, -ny / L, -nz / L];
    const mid: Vec3 = [(P[a] + P[b] + P[c]) / 3 + d[0] * 1e-4, (P[a + 1] + P[b + 1] + P[c + 1]) / 3 + d[1] * 1e-4, (P[a + 2] + P[b + 2] + P[c + 2]) / 3 + d[2] * 1e-4];
    const t0 = solid.firstHit(mid, d, 1e-5);
    if (!Number.isFinite(t0)) continue;
    straight[t] = t0 + 1e-4;
    // Two ways across the face, then six rays round the inward normal.
    const ul = Math.hypot(u[0], u[1], u[2]) || 1;
    const e1: Vec3 = [u[0] / ul, u[1] / ul, u[2] / ul];
    const e2: Vec3 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
    let w = t0 + 1e-4;
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI) / 3;
      const ca = Math.cos(ang) * sl;
      const sa = Math.sin(ang) * sl;
      const r: Vec3 = [d[0] * cl + e1[0] * ca + e2[0] * sa, d[1] * cl + e1[1] * ca + e2[1] * sa, d[2] * cl + e1[2] * ca + e2[2] * sa];
      const h = solid.firstHit(mid, r, 1e-5);
      if (Number.isFinite(h)) w = Math.min(w, (h + 1e-4) * cl);
    }
    local[t] = w;
  }
  return { straight, local };
}

/**
 * The check of a mesh: each triangle's wall measured under its middle (see wallsOf). Thick by the local measure (a
 * rib's top is not thick for running down its height), thin and rib by the straight one.
 */
export function mouldCheck(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, o: MouldCheckOptions = {}, walls = wallsOf(m)): MouldCheck {
  const P = m.positions;
  const F = m.indices;
  const n = F.length / 3;
  const pull0 = o.pull ?? [0, 0, 1];
  const pl = Math.hypot(...pull0) || 1;
  const pull = pull0.map((v) => v / pl);
  const sinDraft = Math.sin(((o.draft ?? 1) * Math.PI) / 180);
  const area = new Float64Array(n);
  const wallOf = walls.straight;
  const along = new Float64Array(n);
  let total = 0;
  let most: number | null = null;
  let least: number | null = null;
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [3 * F[3 * t], 3 * F[3 * t + 1], 3 * F[3 * t + 2]];
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    const L = Math.hypot(nx, ny, nz);
    if (L < 1e-12) continue;
    area[t] = L / 2;
    total += area[t];
    along[t] = (nx * pull[0] + ny * pull[1] + nz * pull[2]) / L;
    const w = wallOf[t];
    if (!(w > 0)) continue;
    most = most === null ? walls.local[t] : Math.max(most, walls.local[t]);
    least = least === null ? w : Math.min(least, w);
  }
  // The nominal wall: the thickness half the measured skin is under (by area), unless given.
  let wall: number | null = o.wall && o.wall > 0 ? o.wall : null;
  if (wall === null) {
    const ms = [...wallOf.keys()].filter((t) => wallOf[t] > 0).sort((x, y) => wallOf[x] - wallOf[y]);
    const half = ms.reduce((s, t) => s + area[t], 0) / 2;
    let run = 0;
    for (const t of ms) {
      run += area[t];
      if (run >= half) {
        wall = wallOf[t];
        break;
      }
    }
  }
  const marks = new Uint8Array(n);
  let thick = 0;
  let thin = 0;
  let rib = 0;
  let noDraft = 0;
  for (let t = 0; t < n; t++) {
    if (!(area[t] > 0)) continue;
    const w = wallOf[t];
    if (wall !== null && w > 0) {
      if (walls.local[t] > wall * THICK + 1e-6) ((marks[t] = 1), (thick += area[t]));
      else if (w < wall * THIN - 1e-6) ((marks[t] = 2), (thin += area[t]));
      else if (w > wall * RIB + 1e-6 && w < wall * RIB_TOP - 1e-6) ((marks[t] = 3), (rib += area[t]));
    }
    // (Along the pull: a face leaning less than the draft - standing straight, or nearly.)
    if (Math.abs(along[t]) < sinDraft - 1e-9) {
      noDraft += area[t];
      if (!marks[t]) marks[t] = 4;
    }
  }
  return { wall, thick, thin, rib, noDraft, total, most, least, marks };
}

/** The marks as colours for the view (a colour for each vertex of each triangle, the mesh split per triangle). */
export function mouldColours(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, marks: Uint8Array): { positions: number[]; indices: number[]; colors: Float32Array } {
  const F = m.indices;
  const P = m.positions;
  const positions: number[] = [];
  const indices: number[] = [];
  const colors = new Float32Array(F.length * 3);
  const COL: [number, number, number][] = [
    [0.72, 0.72, 0.72],
    [0.86, 0.27, 0.27],
    [0.95, 0.62, 0.15],
    [0.9, 0.82, 0.2],
    [0.25, 0.5, 0.9],
  ];
  for (let t = 0; t < F.length / 3; t++) {
    for (let k = 0; k < 3; k++) {
      const i = 3 * F[3 * t + k];
      positions.push(P[i], P[i + 1], P[i + 2]);
      indices.push(3 * t + k);
      colors.set(COL[marks[t]], (3 * t + k) * 3);
    }
  }
  return { positions, indices, colors };
}
