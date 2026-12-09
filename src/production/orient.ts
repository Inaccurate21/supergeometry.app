// Which way up to print a part: each way it could lie (a flat face of its down, or the six square ways) scored by
// how much of it hangs out over nothing (needs support), how tall it stands and how much of it sits on the bed;
// and whether it fits the printer's bed.

export type V3 = [number, number, number];

export interface Lay {
  /** The way of the part that points down. */
  down: V3;
  /** Turned by this about `axis` (radians) so `down` points down. */
  axis: V3;
  angle: number;
  /** Area needing support, mm² (faces leaning out past the limit, not on the bed). */
  overhang: number;
  /** Area on the bed, mm². */
  contact: number;
  /** Its size as it lies, mm (x, y, z). */
  size: V3;
  /** Lower is better. */
  score: number;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The turn taking `d` to straight down (-Z): an axis and an angle. */
export function turnDown(d: V3): { axis: V3; angle: number } {
  const u = unit(d);
  const down: V3 = [0, 0, -1];
  const c = Math.max(-1, Math.min(1, dot(u, down)));
  if (c > 1 - 1e-9) return { axis: [1, 0, 0], angle: 0 };
  if (c < -1 + 1e-9) return { axis: [1, 0, 0], angle: Math.PI };
  return { axis: unit(cross(u, down)), angle: Math.acos(c) };
}

/** `p` turned about `axis` (unit) through the origin by `angle` (Rodrigues). */
export function rotate(p: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = axis;
  const kxp = cross(k, p);
  const kp = dot(k, p);
  return [p[0] * c + kxp[0] * s + k[0] * kp * (1 - c), p[1] * c + kxp[1] * s + k[1] * kp * (1 - c), p[2] * c + kxp[2] * s + k[2] * kp * (1 - c)];
}

/** One way to lay the part (triangles `positions`/`indices`), `lean`: the steepest overhang printed without support (degrees from upright). */
export function layScore(positions: ArrayLike<number>, indices: ArrayLike<number>, down: V3, lean = 45): Lay {
  const { axis, angle } = turnDown(down);
  const n = positions.length / 3;
  const pts: V3[] = [];
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const p = rotate([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]], axis, angle);
    pts.push(p);
    for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k]));
  }
  const limit = -Math.sin((Math.max(1, Math.min(89, lean)) * Math.PI) / 180);
  const tol = Math.max(0.05, (hi[2] - lo[2]) * 1e-3);
  let overhang = 0;
  let contact = 0;
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = pts[indices[t]];
    const b = pts[indices[t + 1]];
    const c = pts[indices[t + 2]];
    const nrm = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    const area = len(nrm) / 2;
    if (area < 1e-12) continue;
    const nz = nrm[2] / (2 * area);
    const onBed = a[2] - lo[2] < tol && b[2] - lo[2] < tol && c[2] - lo[2] < tol;
    if (onBed && nz < -0.99) contact += area;
    else if (nz < limit) overhang += area * -nz;
  }
  const size: V3 = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  // Support is what costs most; a tall part prints slowly; a small foot comes off the bed.
  const diag = len(size) || 1;
  const score = overhang + size[2] * diag * 0.05 + (contact < diag * diag * 0.002 ? diag * diag * 0.05 : 0);
  return { down: unit(down), axis, angle, overhang, contact, size, score };
}

/** The ways worth trying: the six square ways and the largest flat faces' outward ways (each pointed down), best first. */
export function bestLays(positions: ArrayLike<number>, indices: ArrayLike<number>, lean = 45, faceNormals: V3[] = []): Lay[] {
  const ways: V3[] = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], ...faceNormals];
  const seen: V3[] = [];
  const out: Lay[] = [];
  for (const w of ways) {
    const u = unit(w);
    if (seen.some((s) => dot(s, u) > 0.999)) continue;
    seen.push(u);
    out.push(layScore(positions, indices, u, lean));
  }
  return out.sort((a, b) => a.score - b.score);
}

/** Whether a size fits a bed (x, y, height); turned a quarter on the bed if that fits better. */
export function fitsBed(size: V3, bed: V3): { fits: boolean; turned: boolean } {
  const ok = (w: number, d: number) => w <= bed[0] + 1e-6 && d <= bed[1] + 1e-6 && size[2] <= bed[2] + 1e-6;
  if (ok(size[0], size[1])) return { fits: true, turned: false };
  if (ok(size[1], size[0])) return { fits: true, turned: true };
  return { fits: false, turned: false };
}
