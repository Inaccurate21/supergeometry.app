// Infill for printing: a body made hollow inside a shell, the hollow crossed by a lattice - a gyroid (a curved wall
// that runs the same way in all three directions), a honeycomb (hexagon walls standing upright) or a square grid.
// The solid itself is untouched: the outer skin goes into the STL and 3MF as it is, and the hollow's own surface
// is added inside it (facing in), so the file is one closed body with the lattice standing in the hollow.
//
// Our own way of it: the inside found on a grid of points by rays up each column (in and out at each crossing of
// the skin); how deep each point is, by a distance transform; the lattice by its own formula; the hollow's surface
// where "deep enough and off the lattice" turns over - one point per grid cell, four-sided faces between them.
import { weld, type PlainMesh } from "./decimate";

export interface InfillSpec {
  /** "cubic": struts along a cubic cell's edges; "bcc": its edges and the diagonals through its middle (a cell grid of rods). */
  kind: "gyroid" | "honeycomb" | "grid" | "cubic" | "bcc";
  /** The lattice's cell (mm): a gyroid's period, a honeycomb's width across flats, a grid's spacing. */
  cell: number;
  /** The lattice's wall thickness (mm). */
  wall: number;
  /** The solid skin left all round (mm). */
  shell: number;
}

export const INFILL_DEFAULT: InfillSpec = { kind: "gyroid", cell: 10, wall: 1, shell: 2 };

/**
 * How far a point is from the nearest rod of a cell grid: rods along every edge of cubes `h` across (each edge shared
 * by four cells); with "bcc" also the four diagonals of each cube through its middle.
 */
export function strutDistance(kind: "cubic" | "bcc", h: number, x: number, y: number, z: number): number {
  // Into the cell (0..h each way).
  const u = x - Math.floor(x / h) * h;
  const v = y - Math.floor(y / h) * h;
  const w = z - Math.floor(z / h) * h;
  // An edge along X sits at y, z each 0 or h: the nearest of the four is min over the corners in that square.
  const near = (a: number) => Math.min(a, h - a);
  const [nu, nv, nw] = [near(u), near(v), near(w)];
  let d = Math.min(Math.hypot(nv, nw), Math.hypot(nu, nw), Math.hypot(nu, nv));
  if (kind === "bcc") {
    // The diagonals from each corner through the middle: lines through (h/2, h/2, h/2) along (±1, ±1, 1)/√3.
    const p = [u - h / 2, v - h / 2, w - h / 2];
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const t = (p[0] * a + p[1] * b + p[2]) / 3;
      d = Math.min(d, Math.hypot(p[0] - t * a, p[1] - t * b, p[2] - t));
    }
  }
  return d;
}

/** Most grid points a body is worked on (the grid grows coarser on big bodies). */
const MOST_POINTS = 3_000_000;

/** How far a point is from the lattice's middle surface (mm, near enough close to it). */
export function latticeDistance(s: InfillSpec, x: number, y: number, z: number): number {
  if (s.kind === "gyroid") {
    const k = (2 * Math.PI) / s.cell;
    const [a, b, c] = [k * x, k * y, k * z];
    const g = Math.sin(a) * Math.cos(b) + Math.sin(b) * Math.cos(c) + Math.sin(c) * Math.cos(a);
    // (Its slope across the wall averages about 1.2 k.)
    return Math.abs(g) / (1.2 * k);
  }
  if (s.kind === "cubic" || s.kind === "bcc") return strutDistance(s.kind, s.cell, x, y, z);
  if (s.kind === "grid") {
    const h = s.cell;
    const fx = Math.abs(x / h - Math.round(x / h)) * h;
    const fy = Math.abs(y / h - Math.round(y / h)) * h;
    return Math.min(fx, fy);
  }
  // Honeycomb: hexagons with flats `cell` apart (pointy side along y); the nearest centre, then how far in from its walls.
  const a = s.cell / 2;
  const dx = s.cell;
  const dy = s.cell * Math.sqrt(3) / 2;
  const row = Math.round(y / dy);
  let best = Infinity;
  for (let r = row - 1; r <= row + 1; r++) {
    const off = (r & 1) * dx / 2;
    const col = Math.round((x - off) / dx);
    for (let c = col - 1; c <= col + 1; c++) {
      const qx = x - (c * dx + off);
      const qy = y - r * dy;
      // (Flat sides face ±x and the two at ±60°.)
      const m = Math.max(Math.abs(qx), Math.abs(qx * 0.5 + qy * 0.8660254), Math.abs(-qx * 0.5 + qy * 0.8660254));
      best = Math.min(best, m);
    }
  }
  return Math.abs(a - best);
}

/** 1D squared distance transform (lower envelope of parabolas), in place on f with stride. */
function edt1(f: Float64Array, start: number, stride: number, n: number, h2: number, v: Int32Array, z: Float64Array, d: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  const at = (q: number) => f[start + q * stride];
  for (let q = 1; q < n; q++) {
    if (at(q) === Infinity && at(v[k]) === Infinity) continue;
    let sx = 0;
    for (;;) {
      const p = v[k];
      sx = ((at(q) + h2 * q * q) - (at(p) + h2 * p * p)) / (2 * h2 * (q - p));
      if (sx <= z[k] && k > 0) k--;
      else break;
    }
    if (sx <= z[k]) {
      v[0] = q;
      z[0] = -Infinity;
      z[1] = Infinity;
      k = 0;
      continue;
    }
    k++;
    v[k] = q;
    z[k] = sx;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const p = v[k];
    d[q] = at(p) === Infinity ? Infinity : h2 * (q - p) * (q - p) + at(p);
  }
  for (let q = 0; q < n; q++) f[start + q * stride] = d[q];
}

export interface Infilled {
  positions: number[];
  indices: number[];
  /** The share of the body's volume still solid (0 to 1). */
  solid: number;
  /** The grid step it was worked on (mm): walls thinner than about this were thickened to it. */
  step: number;
  /** How many of the faces are the outer skin (the first ones; the rest are the hollow's). */
  skin: number;
}

/** The body's mesh with its hollow and lattice inside (the outer skin as given). */
export function infilled(m: PlainMesh, s: InfillSpec, most = MOST_POINTS): Infilled {
  const w = weld(m);
  const P = w.positions;
  const F = w.indices;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], P[i + k])), (hi[k] = Math.max(hi[k], P[i + k]));
  const size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  // The grid step: fine enough for the walls, coarse enough to stay within `most` points.
  const want = Math.min(s.wall / 2, s.cell / 8, s.shell / 2);
  const h = Math.max(want, Math.cbrt((size[0] + 2) * (size[1] + 2) * (size[2] + 2) / most));
  const wall = Math.max(s.wall, 1.5 * h);
  const shell = Math.max(s.shell, 1.5 * h);
  const n = size.map((v) => Math.ceil(v / h) + 3);
  const [nx, ny, nz] = n;
  const o = [lo[0] - h, lo[1] - h, lo[2] - h];
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  const N = nx * ny * nz;

  // Inside: rays up each column (nudged off the grid lines, so a ray never runs along an edge of the skin).
  const inside = new Uint8Array(N);
  const cross: number[][] = Array.from({ length: nx * ny }, () => []);
  const ex = 1.234567e-4 * h;
  const ey = 2.345678e-4 * h;
  for (let t = 0; t < F.length; t += 3) {
    const [a, b, c] = [F[t] * 3, F[t + 1] * 3, F[t + 2] * 3];
    const x0 = Math.min(P[a], P[b], P[c]);
    const x1 = Math.max(P[a], P[b], P[c]);
    const y0 = Math.min(P[a + 1], P[b + 1], P[c + 1]);
    const y1 = Math.max(P[a + 1], P[b + 1], P[c + 1]);
    const det = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]);
    if (Math.abs(det) < 1e-18) continue;
    for (let i = Math.max(0, Math.ceil((x0 - o[0] - ex) / h)); i <= Math.min(nx - 1, Math.floor((x1 - o[0] - ex) / h)); i++) {
      const x = o[0] + i * h + ex;
      for (let j = Math.max(0, Math.ceil((y0 - o[1] - ey) / h)); j <= Math.min(ny - 1, Math.floor((y1 - o[1] - ey) / h)); j++) {
        const y = o[1] + j * h + ey;
        const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / det;
        const v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        cross[i + nx * j].push(P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]));
      }
    }
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const zs = cross[i + nx * j].sort((p, q) => p - q);
      for (let r = 0; r + 1 < zs.length; r += 2) {
        for (let k = Math.max(0, Math.ceil((zs[r] - o[2]) / h)); k <= Math.min(nz - 1, Math.floor((zs[r + 1] - o[2]) / h)); k++) inside[id(i, j, k)] = 1;
      }
    }

  // How deep: the distance to the nearest point outside (squared, worked along x, then y, then z).
  const D = new Float64Array(N);
  for (let q = 0; q < N; q++) D[q] = inside[q] ? Infinity : 0;
  const L = Math.max(nx, ny, nz);
  const v = new Int32Array(L);
  const zz = new Float64Array(L + 1);
  const dd = new Float64Array(L);
  const h2 = h * h;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) edt1(D, id(0, j, k), 1, nx, h2, v, zz, dd);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) edt1(D, id(i, 0, k), nx, ny, h2, v, zz, dd);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) edt1(D, id(i, j, 0), nx * ny, nz, h2, v, zz, dd);

  // The hollow: deeper than the shell and off the lattice (> 0 there).
  const val = new Float32Array(N);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = id(i, j, k);
        if (!inside[q]) {
          val[q] = -1;
          continue;
        }
        const deep = Math.sqrt(D[q]) - h / 2 - shell;
        val[q] = deep <= 0 ? deep : Math.min(deep, latticeDistance(s, o[0] + i * h, o[1] + j * h, o[2] + k * h) - wall / 2);
      }

  // Its surface: one point in each grid cell the sign changes across (where its edges cross zero, averaged)...
  const pos: number[] = [...P];
  const ind: number[] = [...F];
  const vert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const EDGES = [
    [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let pos0 = 0, neg = 0;
        for (let c = 0; c < 8; c++) {
          cv[c] = val[id(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
          if (cv[c] > 0) pos0++;
          else neg++;
        }
        if (!pos0 || !neg) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (const [a, b] of EDGES) {
          if (cv[a] > 0 === cv[b] > 0) continue;
          const t = cv[a] / (cv[a] - cv[b]);
          sx += (a & 1) + t * ((b & 1) - (a & 1));
          sy += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1));
          sz += ((a >> 2) & 1) + t * (((b >> 2) & 1) - ((a >> 2) & 1));
          cnt++;
        }
        vert[cid(i, j, k)] = pos.length / 3;
        pos.push(o[0] + (i + sx / cnt) * h, o[1] + (j + sy / cnt) * h, o[2] + (k + sz / cnt) * h);
      }
  // ...and a four-sided face across each grid edge the sign changes along, between the four cells round it,
  // facing into the hollow (out of the material).
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (flip) ind.push(a, c, b, a, d, c);
    else ind.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const [p, q] = [val[id(i, j, k)] > 0, val[id(i + 1, j, k)] > 0];
        if (p === q) continue;
        quad(vert[cid(i, j - 1, k - 1)], vert[cid(i, j, k - 1)], vert[cid(i, j, k)], vert[cid(i, j - 1, k)], p);
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const [p, q] = [val[id(i, j, k)] > 0, val[id(i, j + 1, k)] > 0];
        if (p === q) continue;
        quad(vert[cid(i - 1, j, k - 1)], vert[cid(i - 1, j, k)], vert[cid(i, j, k)], vert[cid(i, j, k - 1)], p);
      }
  for (let k = 0; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const [p, q] = [val[id(i, j, k)] > 0, val[id(i, j, k + 1)] > 0];
        if (p === q) continue;
        quad(vert[cid(i - 1, j - 1, k)], vert[cid(i, j - 1, k)], vert[cid(i, j, k)], vert[cid(i - 1, j, k)], p);
      }

  const before = volumeOf(P, F);
  const after = volumeOf(pos, ind);
  return { positions: pos, indices: ind, solid: before > 0 ? after / before : 1, step: h, skin: F.length / 3 };
}

/** A closed mesh's volume (signed tetrahedra from the origin). */
export function volumeOf(P: ArrayLike<number>, F: ArrayLike<number>): number {
  let v = 0;
  for (let t = 0; t < F.length; t += 3) {
    const [a, b, c] = [F[t] * 3, F[t + 1] * 3, F[t + 2] * 3];
    v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
  }
  return v / 6;
}

/**
 * The mesh cut level at a height, everything above it left out (the preview's cut, to see inside): faces crossing
 * the height are clipped to it. `mark` says which of the new points belong to the faces from `split` on (the hollow).
 */
export function cutAbove(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, z: number, split = Infinity): { positions: number[]; indices: number[]; inner: boolean[] } {
  const P = m.positions;
  const F = m.indices;
  const pos: number[] = [];
  const ind: number[] = [];
  const inner: boolean[] = [];
  const put = (x: number, y: number, zz: number, inn: boolean) => (pos.push(x, y, zz), inner.push(inn), pos.length / 3 - 1);
  for (let t = 0; t < F.length; t += 3) {
    const inn = t >= split * 3;
    const v = [F[t] * 3, F[t + 1] * 3, F[t + 2] * 3].map((a) => [P[a], P[a + 1], P[a + 2]]);
    if (v.every((p) => p[2] > z)) continue;
    // (Kept as it is below the cut; clipped to it where it crosses - a triangle or a four-sided piece.)
    const out: number[][] = [];
    for (let e = 0; e < 3; e++) {
      const [a, b] = [v[e], v[(e + 1) % 3]];
      if (a[2] <= z) out.push(a);
      if (a[2] <= z !== b[2] <= z) {
        const k = (z - a[2]) / (b[2] - a[2]);
        out.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1]), z]);
      }
    }
    const ids = out.map((p) => put(p[0], p[1], p[2], inn));
    for (let i = 1; i + 1 < ids.length; i++) ind.push(ids[0], ids[i], ids[i + 1]);
  }
  return { positions: pos, indices: ind, inner };
}
