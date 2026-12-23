// Print check (L106): everything a print would have trouble with, at once, for the way the part stands now - faces
// hanging out over nothing (past the angle a printer bridges without support), walls thinner than two lines of the
// nozzle, bits too small to print, whether it fits the bed and stands on it - and each triangle marked for the view.
// Our own.

import { fitsBed, type V3 } from "./orient";

export interface PrintCheckOptions {
  /** Faces leaning out more than this from upright (degrees) need support. */
  lean?: number;
  /** Walls thinner than this (mm) are thin. */
  wall?: number;
  /** The printer's bed and its height (mm). */
  bed?: V3;
}

export interface PrintCheck {
  /** Area hanging out over nothing (mm²), and of it how much is flat underneath (a bridge, 0°–10°). */
  overhang: number;
  bridge: number;
  /** Area sitting on the bed (mm²). */
  contact: number;
  /** The thinnest wall found (mm; null: none measured) and the area of walls thinner than asked. */
  thinnest: number | null;
  thinArea: number;
  /** Its size as it stands (mm) and whether it fits the bed (as it is, or turned a quarter on the bed). */
  size: V3;
  fits: boolean;
  turned: boolean;
  /** Each triangle: 0 fine, 1 overhang, 2 thin wall, 3 both. */
  marks: Uint8Array;
  total: number;
}

/**
 * The check of a mesh as it stands (Z up, the bed under its lowest point). `thickness`: each vertex's wall thickness
 * (mm; the view's analysis gives it - -1 where nothing was met); missing: walls are not judged.
 */
export function printCheck(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, thickness: ArrayLike<number> | null, o: PrintCheckOptions = {}): PrintCheck {
  const lean = ((o.lean ?? 45) * Math.PI) / 180;
  const least = o.wall ?? 0.8;
  const bed = o.bed ?? [220, 220, 250];
  const P = m.positions;
  const F = m.indices;
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) ((lo[k] = Math.min(lo[k], P[i + k])), (hi[k] = Math.max(hi[k], P[i + k])));
  const n = F.length / 3;
  const marks = new Uint8Array(n);
  let overhang = 0;
  let bridge = 0;
  let contact = 0;
  let thinArea = 0;
  let total = 0;
  let thinnest: number | null = null;
  // (Down past this: needs support. A face lying flat on the bed's height is on the bed.)
  const limit = -Math.sin(lean);
  const flat = -Math.cos((10 * Math.PI) / 180);
  const tol = 0.02;
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [3 * F[3 * t], 3 * F[3 * t + 1], 3 * F[3 * t + 2]];
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
    const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const nx = u[1] * v[2] - u[2] * v[1];
    const ny = u[2] * v[0] - u[0] * v[2];
    const nz = u[0] * v[1] - u[1] * v[0];
    const L = Math.hypot(nx, ny, nz);
    if (L < 1e-12) continue;
    const area = L / 2;
    total += area;
    const z = nz / L;
    const low = Math.max(P[a + 2], P[b + 2], P[c + 2]) <= lo[2] + tol;
    if (z < limit) {
      if (low) contact += area;
      else {
        overhang += area;
        if (z < flat) bridge += area;
        marks[t] |= 1;
      }
    }
    if (thickness) {
      const ts = [thickness[a / 3], thickness[b / 3], thickness[c / 3]].filter((x) => x > 0);
      if (ts.length) {
        const w = Math.min(...ts);
        thinnest = thinnest === null ? w : Math.min(thinnest, w);
        if (w < least - 1e-6) {
          thinArea += area;
          marks[t] |= 2;
        }
      }
    }
  }
  const size: V3 = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const f = fitsBed(size, bed);
  return { overhang, bridge, contact, thinnest, thinArea, size, fits: f.fits, turned: f.turned, marks, total };
}

/** The marks as colours for the view (a colour for each vertex of each triangle, the mesh split per triangle). */
export function markColours(m: { positions: ArrayLike<number>; indices: ArrayLike<number> }, marks: Uint8Array): { positions: number[]; indices: number[]; colors: Float32Array } {
  const F = m.indices;
  const P = m.positions;
  const positions: number[] = [];
  const indices: number[] = [];
  const colors = new Float32Array(F.length * 3);
  const COL: [number, number, number][] = [
    [0.72, 0.72, 0.72],
    [0.86, 0.27, 0.27],
    [0.95, 0.62, 0.15],
    [0.75, 0.2, 0.6],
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
