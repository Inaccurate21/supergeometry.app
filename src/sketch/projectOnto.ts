// Sketch › Project onto a body: the curves picked, carried straight along the sketch's normal onto the body's surface
// - a curved one too (a logo onto a dome, a path round a cylinder). Each comes out as a spline through space (its
// points' heights off the plane, the `z` a 3D path has): a path for a sweep, a guide for a loft, a groove to cut.
// Where a curve misses the body, it is broken there: what lands on it is kept, piece by piece.

import type { PlaneDef, SketchEntity, Vec2, Vec3 } from "../doc/types";
import { cross } from "../geom";
import { entityPolylines } from "./curves";

/** A body's triangles, in world space. */
export interface Tris {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

/** Triangles seen along the plane's normal (u, v on the plane, and each corner's height off it), binned in a grid. */
class Seen {
  private cells = new Map<string, number[]>();
  private uvh: number[] = [];
  private size: number;
  constructor(meshes: Tris[], plane: PlaneDef) {
    const x = plane.xDir;
    const y = cross(plane.normal, plane.xDir);
    const n = plane.normal;
    const o = plane.origin;
    const tris: number[] = [];
    let lo = [Infinity, Infinity];
    let hi = [-Infinity, -Infinity];
    for (const m of meshes) {
      const P = m.positions;
      const at = (i: number): [number, number, number] => {
        const d = [P[3 * i] - o[0], P[3 * i + 1] - o[1], P[3 * i + 2] - o[2]];
        return [d[0] * x[0] + d[1] * x[1] + d[2] * x[2], d[0] * y[0] + d[1] * y[1] + d[2] * y[2], d[0] * n[0] + d[1] * n[1] + d[2] * n[2]];
      };
      for (let t = 0; t + 2 < m.indices.length; t += 3) {
        const c = [at(m.indices[t]), at(m.indices[t + 1]), at(m.indices[t + 2])];
        for (const q of c) {
          tris.push(...q);
          lo = [Math.min(lo[0], q[0]), Math.min(lo[1], q[1])];
          hi = [Math.max(hi[0], q[0]), Math.max(hi[1], q[1])];
        }
      }
    }
    this.uvh = tris;
    const count = tris.length / 9;
    this.size = Math.max(1e-6, Math.max(hi[0] - lo[0], hi[1] - lo[1]) / Math.max(1, Math.sqrt(count)));
    for (let t = 0; t < count; t++) {
      const b = 9 * t;
      const u0 = Math.min(tris[b], tris[b + 3], tris[b + 6]);
      const u1 = Math.max(tris[b], tris[b + 3], tris[b + 6]);
      const v0 = Math.min(tris[b + 1], tris[b + 4], tris[b + 7]);
      const v1 = Math.max(tris[b + 1], tris[b + 4], tris[b + 7]);
      for (let i = Math.floor(u0 / this.size); i <= Math.floor(u1 / this.size); i++)
        for (let j = Math.floor(v0 / this.size); j <= Math.floor(v1 / this.size); j++) {
          const k = `${i},${j}`;
          const list = this.cells.get(k);
          if (list) list.push(t);
          else this.cells.set(k, [t]);
        }
    }
  }

  /**
   * The height off the plane of the surface over (u, v): the highest (facing the sketch from its front, `top`) or the
   * lowest. Null: no triangle there.
   */
  height(u: number, v: number, top: boolean): number | null {
    const list = this.cells.get(`${Math.floor(u / this.size)},${Math.floor(v / this.size)}`);
    if (!list) return null;
    let best: number | null = null;
    const T = this.uvh;
    for (const t of list) {
      const b = 9 * t;
      const [ax, ay, ah, bx, by, bh, cx, cy, ch] = [T[b], T[b + 1], T[b + 2], T[b + 3], T[b + 4], T[b + 5], T[b + 6], T[b + 7], T[b + 8]];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-14) continue;
      const l1 = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / d;
      const l2 = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / d;
      const l3 = 1 - l1 - l2;
      const e = -1e-9;
      if (l1 < e || l2 < e || l3 < e) continue;
      const h = l1 * ah + l2 * bh + l3 * ch;
      if (best === null || (top ? h > best : h < best)) best = h;
    }
    return best;
  }
}

/** A run of points, `step` apart at most. */
function densify(run: Vec2[], step: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i + 1 < run.length; i++) {
    const [a, b] = [run[i], run[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  if (run.length) out.push(run[run.length - 1]);
  return out;
}

export interface Projected {
  /** The new splines through space, each with its points' heights (`z`). */
  curves: SketchEntity[];
  /** Curves (or pieces) that missed the body altogether. */
  missed: number;
}

/**
 * The curves projected onto the meshes along the plane's normal. `top`: onto the side facing the sketch's front (its
 * normal) - the near side seen from above; else the far side. `step`: how far apart the points of a result are at
 * most (mm), before thinning: the finer, the closer it follows a tight curve.
 */
export function projectOnto(curves: SketchEntity[], plane: PlaneDef, meshes: Tris[], opts: { top?: boolean; step?: number; newId: () => string }): Projected {
  const seen = new Seen(meshes, plane);
  const top = opts.top ?? true;
  const step = Math.max(0.05, opts.step ?? 1);
  const out: SketchEntity[] = [];
  let missed = 0;
  for (const e of curves) {
    for (const run of entityPolylines(e)) {
      const closed = run.length > 2 && Math.hypot(run[0][0] - run[run.length - 1][0], run[0][1] - run[run.length - 1][1]) < 1e-9;
      const pts = densify(run, step);
      // Pieces that land on the body, one after the other.
      const pieces: { p: Vec2[]; z: number[] }[] = [];
      let cur: { p: Vec2[]; z: number[] } | null = null;
      for (const q of pts) {
        const h = seen.height(q[0], q[1], top);
        if (h === null) {
          cur = null;
          continue;
        }
        if (!cur) pieces.push((cur = { p: [], z: [] }));
        cur.p.push(q);
        cur.z.push(Math.round(h * 1e6) / 1e6);
      }
      const whole = closed && pieces.length === 1 && pieces[0].p.length === pts.length;
      if (!pieces.length) missed++;
      for (const pc of pieces) {
        if (pc.p.length < 2) continue;
        let p = pc.p;
        let z = pc.z;
        // A closed run all on the body: a closed spline (its last point was its first again).
        if (whole) {
          p = p.slice(0, -1);
          z = z.slice(0, -1);
        }
        const thin = thinRun(p, z, step / 20);
        out.push({ id: opts.newId(), kind: "spline", mode: "fit", closed: whole, points: thin.p, z: thin.z });
      }
    }
  }
  return { curves: out, missed };
}

/** Points dropped where the run goes straight on (in place and height) within `tol`: lighter, the same shape. */
function thinRun(p: Vec2[], z: number[], tol: number): { p: Vec2[]; z: number[] } {
  if (p.length <= 3) return { p, z };
  const keep = [0];
  for (let i = 1; i < p.length - 1; i++) {
    const a = keep[keep.length - 1];
    const A: Vec3 = [p[a][0], p[a][1], z[a]];
    const B: Vec3 = [p[i + 1][0], p[i + 1][1], z[i + 1]];
    const Q: Vec3 = [p[i][0], p[i][1], z[i]];
    const d: Vec3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const L = Math.hypot(...d) || 1;
    const w: Vec3 = [Q[0] - A[0], Q[1] - A[1], Q[2] - A[2]];
    const c = cross(d, w);
    // (And never more than 40 left out in a row: a spline through few far points sags between them.)
    if (Math.hypot(...c) / L > tol || i - a > 40) keep.push(i);
  }
  keep.push(p.length - 1);
  return { p: keep.map((i) => p[i]), z: keep.map((i) => z[i]) };
}
