// Construction geometry worked out from picks (no kernel): planes through two lines, through a line and a point,
// and points on a path, at the middle of several, where a line meets a plane, where three planes meet, between two
// lines, at the centre of a circle.

import type { PlaneDef, Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub, xDirFor } from "../geom";

const tiny = (a: number, size: number) => Math.abs(a) <= 1e-9 * Math.max(1, size);

/** The plane holding two straight lines (parallel or crossing); null when they are skew (no plane holds both) or the same line. */
export function planeThroughLines(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): PlaneDef | null {
  const da = sub(a1, a0);
  if (!(len(da) > 1e-12)) return null;
  const u = norm(da);
  const size = Math.max(len(da), len(sub(b1, b0)), len(sub(b0, a0)));
  // Of the second line's two ends, the one further off the first: with the first line, that makes the plane.
  const off = (p: Vec3) => sub(sub(p, a0), scale(u, dot(sub(p, a0), u)));
  const far = len(off(b0)) >= len(off(b1)) ? b0 : b1;
  const n = cross(u, off(far));
  if (!(len(n) > 1e-9 * size)) return null;
  const normal = norm(n);
  // Both ends of the second line on it.
  if (!tiny(dot(sub(b0, a0), normal), size) || !tiny(dot(sub(b1, a0), normal), size)) return null;
  return { origin: a0, normal, xDir: u };
}

/** The plane holding a straight line and a point off it; null when the point is on the line. */
export function planeLinePoint(a0: Vec3, a1: Vec3, p: Vec3): PlaneDef | null {
  const da = sub(a1, a0);
  if (!(len(da) > 1e-12)) return null;
  const u = norm(da);
  const n = cross(u, sub(p, a0));
  if (!(len(n) > 1e-9 * Math.max(1, len(da), len(sub(p, a0))))) return null;
  return { origin: a0, normal: norm(n), xDir: u };
}

/** The plane through a point, square to a direction. */
export function planePointNormal(p: Vec3, d: Vec3): PlaneDef | null {
  if (!(len(d) > 1e-12)) return null;
  const n = norm(d);
  return { origin: p, normal: n, xDir: xDirFor(n) };
}

/** The point a fraction `t` (0 – 1) of the way along a path of points, by length. */
export function pointAlong(pts: Vec3[], t: number): Vec3 | null {
  if (!pts.length) return null;
  const k = Math.max(0, Math.min(1, t));
  const lens = pts.slice(1).map((p, i) => len(sub(p, pts[i])));
  const total = lens.reduce((s, x) => s + x, 0);
  if (!(total > 0)) return pts[0];
  let want = k * total;
  for (let i = 0; i < lens.length; i++) {
    if (want <= lens[i] || i === lens.length - 1) {
      const f = lens[i] > 0 ? Math.min(1, want / lens[i]) : 0;
      return add(pts[i], scale(sub(pts[i + 1], pts[i]), f));
    }
    want -= lens[i];
  }
  return pts[pts.length - 1];
}

/** The middle of several points (their average). */
export function averagePoint(pts: Vec3[]): Vec3 | null {
  if (!pts.length) return null;
  return scale(pts.reduce((s, p) => add(s, p), [0, 0, 0] as Vec3), 1 / pts.length);
}

/** Where the line through a and b (carried on past them) meets a plane; null when it runs along it. */
export function linePlane(a: Vec3, b: Vec3, plane: PlaneDef): Vec3 | null {
  const d = sub(b, a);
  const n = norm(plane.normal);
  const den = dot(d, n);
  if (Math.abs(den) <= 1e-9 * Math.max(1e-12, len(d))) return null;
  const t = dot(sub(plane.origin, a), n) / den;
  return add(a, scale(d, t));
}

/** Where three planes meet; null when two of them are parallel (or all three share a line). */
export function threePlanes(p: PlaneDef, q: PlaneDef, r: PlaneDef): Vec3 | null {
  const [n1, n2, n3] = [norm(p.normal), norm(q.normal), norm(r.normal)];
  const den = dot(n1, cross(n2, n3));
  if (Math.abs(den) < 1e-9) return null;
  const [d1, d2, d3] = [dot(n1, p.origin), dot(n2, q.origin), dot(n3, r.origin)];
  return scale(add(add(scale(cross(n2, n3), d1), scale(cross(n3, n1), d2)), scale(cross(n1, n2), d3)), 1 / den);
}

/** Between two lines (carried on past their ends): halfway along the shortest link, and how long it is; null when parallel. */
export function betweenLines(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): { at: Vec3; gap: number } | null {
  const u = sub(a1, a0);
  const v = sub(b1, b0);
  const w = sub(a0, b0);
  const a = dot(u, u);
  const b = dot(u, v);
  const c = dot(v, v);
  const d = dot(u, w);
  const e = dot(v, w);
  const den = a * c - b * b;
  if (!(den > 1e-12 * a * c)) return null;
  const s = (b * e - c * d) / den;
  const t = (a * e - b * d) / den;
  const p = add(a0, scale(u, s));
  const q = add(b0, scale(v, t));
  return { at: scale(add(p, q), 0.5), gap: len(sub(p, q)) };
}

/** The centre of the circle through three points; null when they are in a line. */
export function circleCentre(a: Vec3, b: Vec3, c: Vec3): Vec3 | null {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const n = cross(ab, ac);
  const n2 = dot(n, n);
  if (!(n2 > 1e-18 * dot(ab, ab) * dot(ac, ac))) return null;
  const t = add(scale(cross(n, ab), dot(ac, ac)), scale(cross(ac, n), dot(ab, ab)));
  return add(a, scale(t, 1 / (2 * n2)));
}
