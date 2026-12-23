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
  /** `shear`: seen along a slant (u, v moved by this much per unit of height) - rays along it become straight. */
  constructor(meshes: Tris[], plane: PlaneDef, shear: [number, number] = [0, 0]) {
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
        const h = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
        return [d[0] * x[0] + d[1] * x[1] + d[2] * x[2] - shear[0] * h, d[0] * y[0] + d[1] * y[1] + d[2] * y[2] - shear[1] * h, h];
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
export function projectOnto(curves: SketchEntity[], plane: PlaneDef, meshes: Tris[], opts: { top?: boolean; step?: number; newId: () => string; along?: Vec3; nearest?: boolean }): Projected {
  // Along another way than the sketch's normal: the model seen slanted so that way runs straight through it; each
  // point found is then moved back along it (it lands off its place on the plane, where the slanted ray meets the
  // surface). The nearest point instead: straight to the closest place of the surface.
  let shear: [number, number] = [0, 0];
  if (opts.along) {
    const y = cross(plane.normal, plane.xDir);
    const [a, b, c] = [dot3(opts.along, plane.xDir), dot3(opts.along, y), dot3(opts.along, plane.normal)];
    if (Math.abs(c) < 1e-6) throw new Error("that way runs along the sketch's plane");
    shear = [a / c, b / c];
  }
  const seen = new Seen(meshes, plane, shear);
  const near = opts.nearest ? new Near(meshes, plane) : null;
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
        let at: [number, number, number] | null;
        if (near) at = near.closest(q[0], q[1]);
        else {
          const h = seen.height(q[0], q[1], top);
          at = h === null ? null : [q[0] + shear[0] * h, q[1] + shear[1] * h, h];
        }
        if (at === null) {
          cur = null;
          continue;
        }
        if (!cur) pieces.push((cur = { p: [], z: [] }));
        cur.p.push([Math.round(at[0] * 1e6) / 1e6, Math.round(at[1] * 1e6) / 1e6]);
        cur.z.push(Math.round(at[2] * 1e6) / 1e6);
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

const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The triangles in the plane's frame (u, v, height), binned in a 3D grid: the nearest point of the surface to one. */
class Near {
  private T: number[] = [];
  private cells = new Map<string, number[]>();
  private size: number;
  constructor(meshes: Tris[], plane: PlaneDef) {
    const x = plane.xDir, y = cross(plane.normal, plane.xDir), n = plane.normal, o = plane.origin;
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const m of meshes) {
      const P = m.positions;
      for (let t = 0; t + 2 < m.indices.length; t += 3)
        for (let k = 0; k < 3; k++) {
          const i = m.indices[t + k];
          const d: Vec3 = [P[3 * i] - o[0], P[3 * i + 1] - o[1], P[3 * i + 2] - o[2]];
          const q = [dot3(d, x), dot3(d, y), dot3(d, n)];
          this.T.push(...q);
          lo = lo.map((v, j) => Math.min(v, q[j]));
          hi = hi.map((v, j) => Math.max(v, q[j]));
        }
    }
    const count = this.T.length / 9;
    this.size = Math.max(1e-6, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / Math.max(1, Math.cbrt(count)));
    for (let t = 0; t < count; t++) {
      const b = 9 * t;
      const c0 = [0, 1, 2].map((j) => Math.floor(Math.min(this.T[b + j], this.T[b + 3 + j], this.T[b + 6 + j]) / this.size));
      const c1 = [0, 1, 2].map((j) => Math.floor(Math.max(this.T[b + j], this.T[b + 3 + j], this.T[b + 6 + j]) / this.size));
      for (let i = c0[0]; i <= c1[0]; i++)
        for (let j = c0[1]; j <= c1[1]; j++)
          for (let k = c0[2]; k <= c1[2]; k++) {
            const key = `${i},${j},${k}`;
            const l = this.cells.get(key);
            if (l) l.push(t);
            else this.cells.set(key, [t]);
          }
    }
  }

  /** The nearest point of the surface to (u, v) on the plane, searched in rings of cells outwards. Null: no triangles. */
  closest(u: number, v: number): [number, number, number] | null {
    if (!this.T.length) return null;
    const p: Vec3 = [u, v, 0];
    const c = [Math.floor(u / this.size), Math.floor(v / this.size), 0];
    let best = Infinity;
    let at: Vec3 | null = null;
    const seen = new Set<number>();
    for (let r = 0; r < 4096; r++) {
      // (Everything nearer than this ring's inner edge is found already.)
      if (at && (r - 1) * this.size > Math.sqrt(best)) break;
      let any = false;
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++)
          for (let k = -r; k <= r; k++) {
            if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== r) continue;
            const l = this.cells.get(`${c[0] + i},${c[1] + j},${c[2] + k}`);
            if (!l) continue;
            any = true;
            for (const t of l) {
              if (seen.has(t)) continue;
              seen.add(t);
              const q = closestOnTri(this.T, 9 * t, p);
              const d = (q[0] - u) ** 2 + (q[1] - v) ** 2 + q[2] ** 2;
              if (d < best) (best = d), (at = q);
            }
          }
      if (!any && seen.size === this.T.length / 9) break;
    }
    return at;
  }
}

/** The nearest point of a triangle to p (Ericson, Real-Time Collision Detection 5.1.5). */
function closestOnTri(T: number[], o: number, p: Vec3): Vec3 {
  const a: Vec3 = [T[o], T[o + 1], T[o + 2]], b: Vec3 = [T[o + 3], T[o + 4], T[o + 5]], c: Vec3 = [T[o + 6], T[o + 7], T[o + 8]];
  const sub = (x: Vec3, y: Vec3): Vec3 => [x[0] - y[0], x[1] - y[1], x[2] - y[2]];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot3(ab, ap), d2 = dot3(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b);
  const d3 = dot3(ab, bp), d4 = dot3(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const w = d1 / (d1 - d3);
    return [a[0] + w * ab[0], a[1] + w * ab[1], a[2] + w * ab[2]];
  }
  const cp = sub(p, c);
  const d5 = dot3(ab, cp), d6 = dot3(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return [a[0] + w * ac[0], a[1] + w * ac[1], a[2] + w * ac[2]];
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return [b[0] + w * (c[0] - b[0]), b[1] + w * (c[1] - b[1]), b[2] + w * (c[2] - b[2])];
  }
  const den = 1 / (va + vb + vc);
  const v = vb * den, w = vc * den;
  return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}
