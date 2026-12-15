// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// How far a point is from a triangle mesh: a tree of boxes over the triangles (in place of the libigl one the
// original asks), used to check that a face built on a surface really lies on the region's own triangles.

import type { V3 } from "./linalg";

/** The square of the distance from p to the triangle a, b, c (Ericson, Real-Time Collision Detection). */
export function pointTriangle2(p: V3, a: V3, b: V3, c: V3): number {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
  const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  const sq = (x: number, y: number, z: number) => x * x + y * y + z * z;
  if (d1 <= 0 && d2 <= 0) return sq(apx, apy, apz);
  const bpx = p[0] - b[0], bpy = p[1] - b[1], bpz = p[2] - b[2];
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) return sq(bpx, bpy, bpz);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return sq(apx - v * abx, apy - v * aby, apz - v * abz);
  }
  const cpx = p[0] - c[0], cpy = p[1] - c[1], cpz = p[2] - c[2];
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) return sq(cpx, cpy, cpz);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return sq(apx - w * acx, apy - w * acy, apz - w * acz);
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return sq(bpx - w * (c[0] - b[0]), bpy - w * (c[1] - b[1]), bpz - w * (c[2] - b[2]));
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den;
  const w = vc * den;
  return sq(apx - abx * v - acx * w, apy - aby * v - acy * w, apz - abz * v - acz * w);
}

/** A tree of boxes over a mesh's triangles: the distance from any point to the mesh, quickly. */
export class MeshDistance {
  private readonly lo: Float64Array;
  private readonly hi: Float64Array;
  /** For each node: its two children (-1: a leaf), and the run of `order` it holds. */
  private readonly left: Int32Array;
  private readonly right: Int32Array;
  private readonly from: Int32Array;
  private readonly to: Int32Array;
  private readonly order: Int32Array;
  private nodes = 0;

  constructor(
    private readonly V: V3[],
    private readonly F: [number, number, number][],
  ) {
    const n = F.length;
    const cap = Math.max(1, 2 * n);
    this.lo = new Float64Array(cap * 3);
    this.hi = new Float64Array(cap * 3);
    this.left = new Int32Array(cap).fill(-1);
    this.right = new Int32Array(cap).fill(-1);
    this.from = new Int32Array(cap);
    this.to = new Int32Array(cap);
    this.order = Int32Array.from({ length: n }, (_, i) => i);
    const mid = new Float64Array(n * 3);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) mid[3 * t + k] = (V[F[t][0]][k] + V[F[t][1]][k] + V[F[t][2]][k]) / 3;
    if (n) this.build(0, n, mid);
  }

  private build(from: number, to: number, mid: Float64Array): number {
    const node = this.nodes++;
    this.from[node] = from;
    this.to[node] = to;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++)
      for (const v of this.F[this.order[i]])
        for (let k = 0; k < 3; k++) {
          const x = this.V[v][k];
          if (x < lo[k]) lo[k] = x;
          if (x > hi[k]) hi[k] = x;
        }
    for (let k = 0; k < 3; k++) (this.lo[3 * node + k] = lo[k]), (this.hi[3 * node + k] = hi[k]);
    if (to - from <= 8) return node;
    // Split across the box's longest side, at the middle one of the triangles' middles.
    let axis = 0;
    if (hi[1] - lo[1] > hi[axis] - lo[axis]) axis = 1;
    if (hi[2] - lo[2] > hi[axis] - lo[axis]) axis = 2;
    const part = Array.from(this.order.subarray(from, to)).sort((a, b) => mid[3 * a + axis] - mid[3 * b + axis]);
    this.order.set(part, from);
    const half = from + ((to - from) >> 1);
    this.left[node] = this.build(from, half, mid);
    this.right[node] = this.build(half, to, mid);
    return node;
  }

  private box2(node: number, p: V3): number {
    let d = 0;
    for (let k = 0; k < 3; k++) {
      const lo = this.lo[3 * node + k];
      const hi = this.hi[3 * node + k];
      const x = p[k] < lo ? lo - p[k] : p[k] > hi ? p[k] - hi : 0;
      d += x * x;
    }
    return d;
  }

  /** The square of the distance from p to the mesh. */
  squared(p: V3): number {
    if (!this.nodes) return Infinity;
    let best = Infinity;
    const stack = [0];
    while (stack.length) {
      const node = stack.pop()!;
      if (this.box2(node, p) >= best) continue;
      if (this.left[node] < 0) {
        for (let i = this.from[node]; i < this.to[node]; i++) {
          const f = this.F[this.order[i]];
          const d = pointTriangle2(p, this.V[f[0]], this.V[f[1]], this.V[f[2]]);
          if (d < best) best = d;
        }
        continue;
      }
      // The nearer child first: the farther one is then often not looked into at all.
      const l = this.left[node];
      const r = this.right[node];
      if (this.box2(l, p) < this.box2(r, p)) stack.push(r, l);
      else stack.push(l, r);
    }
    return best;
  }
}
