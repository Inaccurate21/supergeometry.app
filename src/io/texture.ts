// A surface texture for printing: the body's mesh made fine enough, then each point moved along the surface's normal -
// at random (a fuzzy skin, as a hand-held grip or a matte look wants) or by an image's light and dark (bumps from a
// picture, tiled over the faces from the side each faces). The solid itself is untouched: the texture goes into the
// STL and 3MF files, and is shown over the body while it is being set. Our own; plain arrays.
import { type PlainMesh } from "./decimate";
import type { FaceRef } from "../doc/types";
import { patternById } from "./patterns";

export interface TextureSpec {
  /** A pattern from the list (patterns.ts), fuzzy skin, or bumps from a picture. */
  kind: "fuzzy" | "image" | "pattern";
  /** How deep (mm): fuzzy, from -depth/2 to +depth/2; an image, white raised by depth (or sunk, inverted). */
  depth: number;
  /** Fuzzy: how far apart its points are (mm). An image: the size of one tile of it (mm). */
  size: number;
  /** The faces lying on the bed (facing straight down) left flat. */
  skipBottom: boolean;
  invert?: boolean;
  /** An image's grey levels, 0 (black) to 1 (white), row by row. */
  image?: { w: number; h: number; grey: number[] };
  /** A pattern's id (patterns.ts). */
  pattern?: string;
  /** How a tile is laid on: from the side each face faces most (blended where they meet), round an axis, or round a ball. */
  mapping?: "box" | "cylinder" | "sphere";
  /** The axis a cylinder or ball is wound round. */
  axis?: "x" | "y" | "z";
  /** The tile turned on the surface (degrees). */
  angle?: number;
  /** How fine the mesh under it is: points across one tile. */
  detail?: number;
  /** Only these faces of the body (none: all of it); their edges stay where they are, so the rest joins on. */
  faces?: FaceRef[];
}

export const TEXTURE_DEFAULT: TextureSpec = { kind: "fuzzy", depth: 0.3, size: 0.8, skipBottom: true };

/**
 * Edges longer than `most` split in two until none is, the same on both triangles of each edge (so it stays closed);
 * stops early at `cap` triangles.
 */
export function refine(m: PlainMesh, most: number, cap = 1_500_000, tags?: ArrayLike<number>): { positions: number[]; indices: number[]; tags?: number[] } {
  const w = weldTagged(m, tags);
  const P = w.positions;
  let F = w.indices;
  let T = w.tags;
  const len2 = (a: number, b: number) => (P[3 * a] - P[3 * b]) ** 2 + (P[3 * a + 1] - P[3 * b + 1]) ** 2 + (P[3 * a + 2] - P[3 * b + 2]) ** 2;
  const L2 = most * most;
  for (let pass = 0; pass < 40; pass++) {
    const mid = new Map<string, number>();
    const at = (a: number, b: number): number => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      let v = mid.get(k);
      if (v === undefined) {
        v = P.length / 3;
        P.push((P[3 * a] + P[3 * b]) / 2, (P[3 * a + 1] + P[3 * b + 1]) / 2, (P[3 * a + 2] + P[3 * b + 2]) / 2);
        mid.set(k, v);
      }
      return v;
    };
    // (Each edge split or not by its own length: the triangles on either side agree.)
    const out: number[] = [];
    const outT: number[] = [];
    let split = 0;
    for (let t = 0; t + 2 < F.length; t += 3) {
      const [a, b, c] = [F[t], F[t + 1], F[t + 2]];
      const s = [len2(a, b) > L2, len2(b, c) > L2, len2(c, a) > L2];
      const n = s.filter(Boolean).length;
      const n0 = out.length;
      if (!n) {
        out.push(a, b, c);
      } else if (n === 3) {
        split++;
        const ab = at(a, b), bc = at(b, c), ca = at(c, a);
        out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      } else if (n === 1) {
        split++;
        // Turned so the split edge is the first: a-b.
        const r = s[0] ? [a, b, c] : s[1] ? [b, c, a] : [c, a, b];
        const m0 = at(r[0], r[1]);
        out.push(r[0], m0, r[2], m0, r[1], r[2]);
      } else {
        split++;
        // Two split: turned so the one not split is c-a.
        const r = !s[2] ? [a, b, c] : !s[0] ? [b, c, a] : [c, a, b];
        const m0 = at(r[0], r[1]), m1 = at(r[1], r[2]);
        out.push(m0, r[1], m1);
        // (The quad left split along its shorter diagonal.)
        if (len2(r[0], m1) < len2(m0, r[2])) out.push(r[0], m0, m1, r[0], m1, r[2]);
        else out.push(r[0], m0, r[2], m0, m1, r[2]);
      }
      // (Each new triangle keeps the one it came from's tag.)
      if (T) for (let k = n0; k < out.length; k += 3) outT.push(T[t / 3]);
    }
    F = out;
    if (T) T = outT;
    if (!split || F.length / 3 > cap) break;
  }
  return { positions: P, indices: F, ...(T ? { tags: T } : {}) };
}

/** Points in the same place made one (as weld), each triangle keeping its tag; triangles with two points the same dropped. */
function weldTagged(m: PlainMesh, tags?: ArrayLike<number>, tol = 1e-6): { positions: number[]; indices: number[]; tags?: number[] } {
  const key = (i: number) => `${Math.round(m.positions[3 * i] / tol)},${Math.round(m.positions[3 * i + 1] / tol)},${Math.round(m.positions[3 * i + 2] / tol)}`;
  const seen = new Map<string, number>();
  const positions: number[] = [];
  const map: number[] = [];
  for (let i = 0; i < m.positions.length / 3; i++) {
    const k = key(i);
    let j = seen.get(k);
    if (j === undefined) {
      j = positions.length / 3;
      seen.set(k, j);
      positions.push(m.positions[3 * i], m.positions[3 * i + 1], m.positions[3 * i + 2]);
    }
    map.push(j);
  }
  const indices: number[] = [];
  const out: number[] = [];
  for (let t = 0; t + 2 < m.indices.length; t += 3) {
    const a = map[m.indices[t]], b = map[m.indices[t + 1]], c = map[m.indices[t + 2]];
    if (a !== b && b !== c && c !== a) {
      indices.push(a, b, c);
      if (tags) out.push(tags[t / 3] ?? 0);
    }
  }
  return { positions, indices, ...(tags ? { tags: out } : {}) };
}

/** A number from 0 to 1 for a point, the same each time (and for the same point in two triangles). */
function hash(x: number, y: number, z: number): number {
  const q = (v: number) => Math.round(v * 1e4);
  let h = (q(x) * 73856093) ^ (q(y) * 19349663) ^ (q(z) * 83492791);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** An image's grey at (u, v) in tiles (repeating), between its pixels. */
function sample(img: NonNullable<TextureSpec["image"]>, u: number, v: number): number {
  const x = (((u % 1) + 1) % 1) * img.w - 0.5, y = (((v % 1) + 1) % 1) * img.h - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const g = (i: number, j: number) => img.grey[(((j % img.h) + img.h) % img.h) * img.w + (((i % img.w) + img.w) % img.w)] ?? 0;
  return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
}

/** The most triangles a texture makes (a print file): finer than this, it is drawn no finer. */
export const TEXTURE_MOST = 2_500_000;

/**
 * The mesh with the texture on it: refined to the texture's own fineness, each point moved along its normal.
 * `mask` (one per triangle, 1 = textured) keeps it to some faces: a point is moved only if every triangle round it is
 * textured, so where a textured face meets a plain one the two still join.
 */
export function textured(m: PlainMesh, t: TextureSpec, mask?: ArrayLike<number>, most = TEXTURE_MOST): { positions: number[]; indices: number[] } {
  const pat = t.kind === "pattern" ? patternById(t.pattern) : undefined;
  const step =
    t.kind === "fuzzy"
      ? Math.max(0.1, t.size)
      : t.kind === "pattern"
        ? Math.max(0.08, t.size / Math.max(6, Math.min(t.detail ?? 24, 64)))
        : Math.max(0.15, t.size / Math.max(8, Math.min(t.image?.w ?? 64, 160)));
  const r = refine(m, step, most, mask);
  const P = r.positions, F = r.indices, T = r.tags;
  const n = P.length / 3;
  const N = new Float64Array(3 * n);
  const flat = new Uint8Array(n);
  for (let k = 0; k + 2 < F.length; k += 3) {
    const [a, b, c] = [F[k], F[k + 1], F[k + 2]];
    const u = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]];
    const v = [P[3 * c] - P[3 * a], P[3 * c + 1] - P[3 * a + 1], P[3 * c + 2] - P[3 * a + 2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const l = Math.hypot(nx, ny, nz);
    for (const i of [a, b, c]) (N[3 * i] += nx), (N[3 * i + 1] += ny), (N[3 * i + 2] += nz);
    // (A triangle lying on the bed, or not one of the faces chosen: its corners stay where they are.)
    if ((t.skipBottom && l > 0 && nz / l < -0.95) || (T && !T[k / 3])) for (const i of [a, b, c]) flat[i] = 1;
  }
  // Round an axis or a ball: about the middle of the part, a whole number of tiles round it (so it meets itself).
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) (cx += P[3 * i]), (cy += P[3 * i + 1]), (cz += P[3 * i + 2]);
  (cx /= n || 1), (cy /= n || 1), (cz /= n || 1);
  const ax = t.axis ?? "z";
  const perm = (x: number, y: number, z: number): [number, number, number] => (ax === "x" ? [y, z, x] : ax === "y" ? [z, x, y] : [x, y, z]);
  let rMean = 0;
  for (let i = 0; i < n; i++) {
    const [px, py] = perm(P[3 * i] - cx, P[3 * i + 1] - cy, P[3 * i + 2] - cz);
    rMean += Math.hypot(px, py);
  }
  rMean /= n || 1;
  const around = Math.max(1, Math.round((2 * Math.PI * rMean) / Math.max(0.1, t.size)));
  const turn = ((t.angle ?? 0) * Math.PI) / 180, ct = Math.cos(turn), st = Math.sin(turn);
  const height = (u: number, v: number): number => {
    let g: number;
    if (pat) {
      const uu = u * ct - v * st, vv = u * st + v * ct;
      g = pat.f(uu, vv);
    } else g = t.image ? sample(t.image, u, v) : 0;
    g = g < 0 ? 0 : g > 1 ? 1 : g;
    return t.invert ? 1 - g : g;
  };
  const out = P.slice();
  for (let i = 0; i < n; i++) {
    if (flat[i]) continue;
    const l = Math.hypot(N[3 * i], N[3 * i + 1], N[3 * i + 2]);
    if (!(l > 0)) continue;
    const nx = N[3 * i] / l, ny = N[3 * i + 1] / l, nz = N[3 * i + 2] / l;
    const x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2];
    let d: number;
    if (t.kind === "fuzzy" || (!pat && !t.image)) d = (hash(x, y, z) - 0.5) * t.depth;
    else if ((t.mapping ?? "box") === "box" || !pat) {
      // From the sides: each of the three views of the tile, weighed by how much the surface faces it (a pattern
      // blends where two views meet - no seam along a rounded edge); a picture takes the side faced most, as before.
      const wx = nx ** 4, wy = ny ** 4, wz = nz ** 4, sw = wx + wy + wz || 1;
      if (pat) d = ((wz * height(x / t.size, y / t.size) + wx * height(y / t.size, z / t.size) + wy * height(x / t.size, z / t.size)) / sw) * t.depth;
      else {
        const aX = Math.abs(nx), aY = Math.abs(ny), aZ = Math.abs(nz);
        const [u, v] = aZ >= aX && aZ >= aY ? [x, y] : aX >= aY ? [y, z] : [x, z];
        d = height(u / t.size, v / t.size) * t.depth;
      }
    } else {
      const [px, py, pz] = perm(x - cx, y - cy, z - cz);
      const a = Math.atan2(py, px) / (2 * Math.PI);
      const u = a * around;
      const v = t.mapping === "sphere" ? (Math.atan2(pz, Math.hypot(px, py)) * rMean) / t.size : pz / t.size;
      d = height(u, v) * t.depth;
    }
    out[3 * i] = x + nx * d;
    out[3 * i + 1] = y + ny * d;
    out[3 * i + 2] = z + nz * d;
  }
  return { positions: out, indices: F };
}

/** One per triangle: 1 where the triangle is on one of the given faces (face index → its run of indices). */
export function faceMask(triangles: number, runs: ([number, number] | undefined)[]): Uint8Array {
  const out = new Uint8Array(triangles);
  for (const run of runs) if (run) out.fill(1, Math.floor(run[0] / 3), Math.floor((run[0] + run[1]) / 3));
  return out;
}

/** A picture's grey levels, at most `most` pixels across (for a texture kept in the project). */
export function greyOf(data: ArrayLike<number>, w: number, h: number, most = 128): NonNullable<TextureSpec["image"]> {
  const k = Math.max(1, Math.ceil(Math.max(w, h) / most));
  const W = Math.max(1, Math.floor(w / k)), H = Math.max(1, Math.floor(h / k));
  const grey: number[] = [];
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      let s = 0, c = 0;
      for (let y = j * k; y < Math.min(h, (j + 1) * k); y++)
        for (let x = i * k; x < Math.min(w, (i + 1) * k); x++) {
          const o = 4 * (y * w + x);
          s += (0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2]) / 255;
          c++;
        }
      grey.push(Math.round((s / Math.max(1, c)) * 1000) / 1000);
    }
  return { w: W, h: H, grey };
}
