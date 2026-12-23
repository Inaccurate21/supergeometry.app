// Sketch › Revolve profile: the outline a body sweeps when it spins round a line of the sketch - at each place along
// the line, how far out the body reaches (its farthest point from the line there). Drawn on one side of the line and
// closed along it, it is the shape a lathe would turn: revolve it round the same line and you have the body's turned
// envelope (a round part: the part itself).

import type { PlaneDef, Vec2, Vec3 } from "../doc/types";
import { cross } from "../geom";
import type { Tris } from "./projectOnto";

export interface RevolveProfile {
  /** The closed outline in the sketch: from the line out, along the reach, back to the line. */
  points: Vec2[];
  /** How far the body reaches from the line at most, and from where to where along it (sketch units). */
  reach: number;
  from: number;
  to: number;
}

/**
 * The profile of the meshes round the axis a→b (sketch points; the axis lies in the sketch's plane). `samples`: how
 * many places along it are measured (each corner of the mesh is one too). `side`: +1 the left of a→b, -1 the right;
 * missing: the side most of the body is on. Null: no body there.
 */
export function revolveProfile(meshes: Tris[], plane: PlaneDef, a: Vec2, b: Vec2, opts: { samples?: number; side?: 1 | -1 } = {}): RevolveProfile | null {
  const x = plane.xDir;
  const y = cross(plane.normal, plane.xDir);
  const w = (q: Vec2): Vec3 => [plane.origin[0] + q[0] * x[0] + q[1] * y[0], plane.origin[1] + q[0] * x[1] + q[1] * y[1], plane.origin[2] + q[0] * x[2] + q[1] * y[2]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 1e-9) return null;
  const A = w(a);
  const B = w(b);
  const d: Vec3 = [(B[0] - A[0]) / L, (B[1] - A[1]) / L, (B[2] - A[2]) / L];
  // Each corner: how far along the axis, how far from it; and which side of the line in the plane it is on.
  const ts: number[] = [];
  const rs: number[] = [];
  const tris: number[] = [];
  let lean = 0;
  const inPlane: Vec2 = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  const left: Vec3 = [inPlane[0] * x[0] + inPlane[1] * y[0], inPlane[0] * x[1] + inPlane[1] * y[1], inPlane[0] * x[2] + inPlane[1] * y[2]];
  for (const m of meshes) {
    const P = m.positions;
    const base = ts.length;
    for (let i = 0; i < P.length / 3; i++) {
      const v: Vec3 = [P[3 * i] - A[0], P[3 * i + 1] - A[1], P[3 * i + 2] - A[2]];
      const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      const r = Math.hypot(v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]);
      ts.push(t);
      rs.push(r);
      lean += v[0] * left[0] + v[1] * left[1] + v[2] * left[2];
    }
    for (let k = 0; k + 2 < m.indices.length; k += 3) tris.push(base + m.indices[k], base + m.indices[k + 1], base + m.indices[k + 2]);
  }
  if (!tris.length) return null;
  const pos = (i: number): Vec3 => {
    let n = i;
    for (const m of meshes) {
      const c = m.positions.length / 3;
      if (n < c) return [m.positions[3 * n], m.positions[3 * n + 1], m.positions[3 * n + 2]];
      n -= c;
    }
    return [0, 0, 0];
  };
  const radius = (q: Vec3): number => {
    const v: Vec3 = [q[0] - A[0], q[1] - A[1], q[2] - A[2]];
    const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
    return Math.hypot(v[0] - t * d[0], v[1] - t * d[1], v[2] - t * d[2]);
  };
  const t0 = Math.min(...ts);
  const t1 = Math.max(...ts);
  if (t1 - t0 < 1e-9) return null;
  // The places measured: evenly along, and every corner's own place (a step in the outline falls on one).
  const n = Math.max(8, opts.samples ?? 160);
  const places = new Set<number>();
  for (let i = 0; i <= n; i++) places.add(Math.round((t0 + ((t1 - t0) * i) / n) * 1e7) / 1e7);
  if (ts.length <= 20000) for (const t of ts) places.add(Math.round(t * 1e7) / 1e7);
  const at = [...places].sort((p, q) => p - q);
  // At each place: the farthest of the corners there and of where the triangles' edges cross it (the distance from a
  // line along a straight edge is largest at an end, so these are all that can be farthest).
  const reach = at.map(() => 0);
  const index = (t: number) => {
    let lo = 0;
    let hi = at.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (at[mid] < t) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  for (let k = 0; k < tris.length; k += 3) {
    const c = [tris[k], tris[k + 1], tris[k + 2]];
    for (let e = 0; e < 3; e++) {
      const [i, j] = [c[e], c[(e + 1) % 3]];
      const [ti, tj] = ts[i] <= ts[j] ? [ts[i], ts[j]] : [ts[j], ts[i]];
      const [pi, pj] = ts[i] <= ts[j] ? [i, j] : [j, i];
      for (let s = index(ti - 1e-9); s < at.length && at[s] <= tj + 1e-9; s++) {
        const span = tj - ti;
        let r: number;
        if (span < 1e-12) r = Math.max(rs[pi], rs[pj]);
        else {
          const f = Math.min(1, Math.max(0, (at[s] - ti) / span));
          const P = pos(pi);
          const Q = pos(pj);
          r = radius([P[0] + (Q[0] - P[0]) * f, P[1] + (Q[1] - P[1]) * f, P[2] + (Q[2] - P[2]) * f]);
        }
        if (r > reach[s]) reach[s] = r;
      }
    }
  }
  const side = opts.side ?? (lean < 0 ? -1 : 1);
  const toSketch = (t: number, r: number): Vec2 => [a[0] + ((b[0] - a[0]) / L) * t + inPlane[0] * side * r, a[1] + ((b[1] - a[1]) / L) * t + inPlane[1] * side * r];
  let run: Vec2[] = [toSketch(at[0], 0), ...at.map((t, i) => toSketch(t, reach[i])), toSketch(at[at.length - 1], 0)];
  // Points where it goes straight on dropped (a cylinder's side is one line, a cone's too).
  run = straighten(run, 1e-6 * Math.max(1, t1 - t0));
  return { points: run.map((q) => [Math.round(q[0] * 1e6) / 1e6, Math.round(q[1] * 1e6) / 1e6] as Vec2), reach: Math.max(...reach), from: t0, to: t1 };
}

function straighten(run: Vec2[], tol: number): Vec2[] {
  const out: Vec2[] = [run[0]];
  for (let i = 1; i < run.length - 1; i++) {
    const p = out[out.length - 1];
    const q = run[i];
    const r = run[i + 1];
    const L = Math.hypot(r[0] - p[0], r[1] - p[1]);
    const off = L < 1e-12 ? Math.hypot(q[0] - p[0], q[1] - p[1]) : Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / L;
    if (off > tol && Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-9) out.push(q);
  }
  out.push(run[run.length - 1]);
  return out;
}
