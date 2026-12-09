// A curvature comb: along a curve, teeth square to it as long as it is curved there (scaled to show), on the side
// away from where it bends to, their tips joined. Where the teeth jump, the curve's bend jumps (two arcs meeting
// smoothly but of different radius); where they change sign, it bends the other way.

import type { Vec3 } from "../doc/types";

export interface Comb {
  /** Each tooth: a point of the curve and its tip. */
  teeth: [Vec3, Vec3][];
  /** The curvature (1/mm) at each point, and the greatest. */
  curvature: number[];
  max: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/**
 * The comb of a curve given by points along it (closely enough spaced). `scale`: how long a tooth of curvature 1/mm
 * is; missing, the longest tooth is a fifth of the curve's length.
 */
export function combOf(pts: Vec3[], scale?: number): Comb {
  const n = pts.length;
  const curvature: number[] = new Array(n).fill(0);
  const dirs: Vec3[] = new Array(n).fill([0, 0, 0]);
  for (let i = 1; i + 1 < n; i++) {
    // The circle through three neighbours: 1/r = 2 sin(angle at the middle) / (the far side).
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const ab = sub(b, a);
    const bc = sub(c, b);
    const ac = sub(c, a);
    const cr: Vec3 = [ab[1] * bc[2] - ab[2] * bc[1], ab[2] * bc[0] - ab[0] * bc[2], ab[0] * bc[1] - ab[1] * bc[0]];
    const k = (2 * len(cr)) / (len(ab) * len(bc) * len(ac) || Infinity);
    curvature[i] = Number.isFinite(k) ? k : 0;
    // Towards where it bends: from b to the middle of a and c; the tooth the other way.
    const mid: Vec3 = [(a[0] + c[0]) / 2 - b[0], (a[1] + c[1]) / 2 - b[1], (a[2] + c[2]) / 2 - b[2]];
    const l = len(mid);
    dirs[i] = l > 1e-12 ? [-mid[0] / l, -mid[1] / l, -mid[2] / l] : [0, 0, 0];
  }
  // (The ends as their neighbours.)
  if (n > 2) {
    curvature[0] = curvature[1];
    dirs[0] = dirs[1];
    curvature[n - 1] = curvature[n - 2];
    dirs[n - 1] = dirs[n - 2];
  }
  const max = Math.max(0, ...curvature);
  let length = 0;
  for (let i = 1; i < n; i++) length += len(sub(pts[i], pts[i - 1]));
  const s = scale ?? (max > 0 ? (length * 0.2) / max : 0);
  const teeth = pts.map((p, i): [Vec3, Vec3] => [p, [p[0] + dirs[i][0] * curvature[i] * s, p[1] + dirs[i][1] * curvature[i] * s, p[2] + dirs[i][2] * curvature[i] * s]]);
  return { teeth, curvature, max };
}

/** The comb as line pairs to draw: the teeth, and the line through their tips. */
export function combSegments(c: Comb): Float32Array {
  const out: number[] = [];
  for (const [p, q] of c.teeth) out.push(...p, ...q);
  for (let i = 1; i < c.teeth.length; i++) out.push(...c.teeth[i - 1][1], ...c.teeth[i][1]);
  return new Float32Array(out);
}
