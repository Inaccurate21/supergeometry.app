// Sketch curve math, shared by the UI and the kernel worker.
// Every sketch entity is broken into primitives (line / circular arc /
// elliptical arc / spline) that can be evaluated at a parameter t ∈ [0, 1].

import type { PlaneDef, SketchEntity, Vec2, Vec3 } from "../doc/types";
import { toWorld } from "../geom";

export type Prim =
  | { t: "line"; a: Vec2; b: Vec2; src: string }
  | { t: "circle"; c: Vec2; r: number; a0: number; sweep: number; src: string }
  | { t: "ellipse"; c: Vec2; rx: number; ry: number; rot: number; a0: number; sweep: number; src: string }
  | { t: "spline"; pts: Vec2[]; closed: boolean; src: string; ctrl?: SplineDef };

/** The points a spline was drawn with (its samples are 16 per span of these). */
export interface SplineDef {
  points: Vec2[];
  closed: boolean;
  mode: "fit" | "control";
  /** Lead points past an open spline's ends (see the entity's `ends`). */
  ends?: [Vec2 | null, Vec2 | null];
  /** A control-point curve of degree 5 (see the entity's `degree`). */
  degree?: 5;
  /** Inner knots set by hand (see the entity's `knots`). */
  knots?: number[];
  /** Direction handles at its points (see the entity's `handles`). */
  handles?: (Vec2 | null)[];
}

export const SPLINE_PER_SPAN = 16;

const TAU = Math.PI * 2;

export function evalPrim(p: Prim, t: number): Vec2 {
  switch (p.t) {
    case "line":
      return [p.a[0] + (p.b[0] - p.a[0]) * t, p.a[1] + (p.b[1] - p.a[1]) * t];
    case "circle": {
      const ang = p.a0 + p.sweep * t;
      return [p.c[0] + p.r * Math.cos(ang), p.c[1] + p.r * Math.sin(ang)];
    }
    case "ellipse": {
      const ang = p.a0 + p.sweep * t;
      const x = p.rx * Math.cos(ang);
      const y = p.ry * Math.sin(ang);
      const c = Math.cos(p.rot);
      const s = Math.sin(p.rot);
      return [p.c[0] + x * c - y * s, p.c[1] + x * s + y * c];
    }
    case "spline": {
      const n = p.pts.length - 1;
      const f = Math.min(Math.max(t, 0), 1) * n;
      const i = Math.min(Math.floor(f), n - 1);
      const u = f - i;
      const a = p.pts[i];
      const b = p.pts[i + 1];
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    }
  }
}

export function isClosedPrim(p: Prim): boolean {
  if (p.t === "circle" || p.t === "ellipse") return Math.abs(Math.abs(p.sweep) - TAU) < 1e-9;
  if (p.t === "spline") return p.closed;
  return false;
}

/** Number of straight segments used to approximate a primitive. */
export function primSegments(p: Prim): number {
  switch (p.t) {
    case "line":
      return 1;
    case "circle":
    case "ellipse":
      return Math.max(6, Math.ceil((Math.abs(p.sweep) / TAU) * 96));
    case "spline":
      return p.pts.length - 1;
  }
}

/** Break an entity into primitives. Construction geometry still yields prims (for drawing). */
export function entityPrims(e: SketchEntity): Prim[] {
  const src = e.id;
  switch (e.kind) {
    case "point":
      // (A lone point is no curve: nothing to draw as a line, cut or close a shape with.)
      return [];
    case "line":
      return [{ t: "line", a: e.a, b: e.b, src }];
    case "arc": {
      const arc = arcFrom3(e.a, e.m, e.b);
      if (!arc) return [{ t: "line", a: e.a, b: e.b, src }];
      return [{ t: "circle", c: arc.c, r: arc.r, a0: arc.a0, sweep: arc.sweep, src }];
    }
    case "circle":
      return [{ t: "circle", c: e.center, r: e.radius, a0: 0, sweep: TAU, src }];
    case "ellipse":
      return [{ t: "ellipse", c: e.center, rx: e.rx, ry: e.ry, rot: e.rotation, a0: e.sweep === undefined ? 0 : (e.a0 ?? 0), sweep: e.sweep ?? TAU, src }];
    case "spline":
      return [{ t: "spline", pts: splinePoints(e.points, e.closed, e.mode, SPLINE_PER_SPAN, e.ends, e), closed: e.closed && e.points.length > 2, src, ...(e.points.length > 2 || (e.ends && !e.closed) || hasHandles(e) ? { ctrl: { points: e.points, closed: e.closed, mode: e.mode, ...(e.ends ? { ends: e.ends } : {}), ...(e.degree === 5 && e.mode === "control" ? { degree: 5 as const, ...(e.knots ? { knots: e.knots } : {}) } : {}), ...(hasHandles(e) ? { handles: e.handles } : {}) } } : {}) }];
    case "rect":
    case "polygon":
    case "polyline": {
      const pts = entityCorners(e);
      const closed = e.kind !== "polyline" || e.closed;
      const out: Prim[] = [];
      for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
        out.push({ t: "line", a: pts[i], b: pts[(i + 1) % pts.length], src });
      }
      return out;
    }
  }
}

/** Corner points of straight-sided entities. */
export function entityCorners(e: Extract<SketchEntity, { kind: "rect" | "polygon" | "polyline" }>): Vec2[] {
  if (e.kind === "polyline") return e.points;
  if (e.kind === "polygon") {
    return Array.from({ length: e.sides }, (_, i) => {
      const t = e.angle + (i / e.sides) * TAU;
      return [e.center[0] + e.radius * Math.cos(t), e.center[1] + e.radius * Math.sin(t)] as Vec2;
    });
  }
  const c = Math.cos(e.rotation);
  const s = Math.sin(e.rotation);
  const hw = e.w / 2;
  const hh = e.h / 2;
  return ([
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ] as Vec2[]).map(([x, y]) => [e.center[0] + x * c - y * s, e.center[1] + x * s + y * c] as Vec2);
}

/** A spline's heights off its sketch's plane, one for each of its points - null when it is flat (or they don't fit its points). */
export function splineHeights(e: SketchEntity): number[] | null {
  if (e.kind !== "spline" || !e.z || e.z.length !== e.points.length || !e.z.some((v) => Math.abs(v) > 1e-12)) return null;
  return e.z;
}

/**
 * The height at each point of the spline's drawn polyline (entityPolylines' own points, in step with them): the
 * heights of its points run through the same curve as their places. Null for a flat one.
 */
export function splineHeightSamples(e: SketchEntity): number[] | null {
  const z = splineHeights(e);
  if (!z || e.kind !== "spline") return null;
  return splinePoints(z.map((v): Vec2 => [v, 0]), e.closed && e.points.length > 2, e.mode).map((p) => p[0]);
}

/**
 * An entity's drawn polylines where they are in space: on the sketch's plane - and a spline with points off the
 * plane up where it runs. (What picks a place on a curve - a plane on it, a preview along it - goes by this, not by
 * the curve's shadow on the plane.)
 */
export function entityWorldPolylines(e: SketchEntity, plane: PlaneDef): Vec3[][] {
  const high = splineHeightSamples(e);
  const n = plane.normal;
  return entityPolylines(e).map((poly) =>
    poly.map((q, i) => {
      const at = toWorld(plane, q);
      const h = high ? (high[Math.min(i, high.length - 1)] ?? 0) : 0;
      return h ? ([at[0] + n[0] * h, at[1] + n[1] * h, at[2] + n[2] * h] as Vec3) : at;
    }),
  );
}

/** Dense polyline for drawing an entity. */
export function entityPolylines(e: SketchEntity): Vec2[][] {
  return entityPrims(e).map((p) => samplePrim(p, 0, 1));
}

export function samplePrim(p: Prim, t0: number, t1: number, segs?: number): Vec2[] {
  const n = segs ?? Math.max(1, Math.ceil(primSegments(p) * Math.abs(t1 - t0)));
  if (p.t === "spline") {
    // Follow the stored samples exactly so pieces line up with the full curve.
    const N = p.pts.length - 1;
    const out: Vec2[] = [evalPrim(p, t0)];
    const lo = Math.min(t0, t1) * N;
    const hi = Math.max(t0, t1) * N;
    const inner: Vec2[] = [];
    for (let i = Math.floor(lo) + 1; i < hi - 1e-9; i++) inner.push(p.pts[i]);
    if (t1 < t0) inner.reverse();
    out.push(...inner, evalPrim(p, t1));
    return out;
  }
  return Array.from({ length: n + 1 }, (_, i) => evalPrim(p, t0 + ((t1 - t0) * i) / n));
}

/** Circle through three points, with the sweep that passes through the middle one. */
export function arcFrom3(a: Vec2, m: Vec2, b: Vec2): { c: Vec2; r: number; a0: number; sweep: number } | null {
  const ax = a[0];
  const ay = a[1];
  const bx = m[0];
  const by = m[1];
  const cx = b[0];
  const cy = b[1];
  const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
  if (Math.abs(d) < 1e-12) return null;
  const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d;
  const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d;
  const r = Math.hypot(ax - ux, ay - uy);
  const a0 = Math.atan2(ay - uy, ax - ux);
  const am = Math.atan2(by - uy, bx - ux);
  const a1 = Math.atan2(cy - uy, cx - ux);
  const ccw = (x: number) => ((x % TAU) + TAU) % TAU;
  const toM = ccw(am - a0);
  const toB = ccw(a1 - a0);
  const sweep = toM < toB ? toB : toB - TAU;
  return { c: [ux, uy], r, a0, sweep };
}

/**
 * Densely sampled spline. "fit" passes through the points (centripetal
 * Catmull-Rom); "control" treats them as B-spline control points.
 */
export function splinePoints(pts: Vec2[], closed: boolean, mode: "fit" | "control", perSpan = 16, ends?: [Vec2 | null, Vec2 | null], more?: { degree?: 5; handles?: (Vec2 | null)[]; knots?: number[] }): Vec2[] {
  if (pts.length < 2) return pts.slice();
  const handles = more && mode === "fit" && more.handles?.some((h) => h) ? more.handles : undefined;
  if (pts.length === 2 && (closed || !ends) && !handles) return [pts[0], pts[1]];
  const n = pts.length;
  const spans = closed ? n : n - 1;
  const d: SplineDef = { points: pts, closed, mode, ...(ends ? { ends } : {}), ...(more?.degree === 5 && mode === "control" ? { degree: 5 as const, ...(more.knots ? { knots: more.knots } : {}) } : {}), ...(handles ? { handles } : {}) };
  const out: Vec2[] = [];
  for (let s = 0; s < spans; s++) {
    for (let k = 0; k < perSpan; k++) out.push(splineSpanAt(d, s, k / perSpan));
  }
  if (closed) out.push(out[0]);
  else out.push(pts[n - 1]);
  return out;
}

/** Exact point on span `s` of a spline (each span is one cubic), u in [0, 1]. */
export function splineSpanAt(d: SplineDef, s: number, u: number): Vec2 {
  const get = (i: number): Vec2 => pointAt(d.points, i, d.closed, d.mode, d.ends);
  if (d.mode === "control" && d.degree === 5 && d.points.length > 2) return deBoor(d.points, d.closed, 5, (s + u) / splineSpans(d), d.knots);
  if (d.mode === "fit" && d.handles) {
    const n = d.points.length;
    const i0 = d.closed ? ((s % n) + n) % n : s;
    const i1 = d.closed ? (i0 + 1) % n : s + 1;
    const h0 = d.handles[i0];
    const h1 = d.handles[i1];
    if (h0 || h1) {
      // A piece with a handle at either end: a cubic from its handles (the curve's own way at an end without one).
      const own = (at: 0 | 1): Vec2 => {
        const e = 1e-5;
        const f = (x: number) => catmull(get(s - 1), get(s), get(s + 1), get(s + 2), x);
        const [a, b] = at === 0 ? [f(0), f(e)] : [f(1 - e), f(1)];
        return [(b[0] - a[0]) / e, (b[1] - a[1]) / e];
      };
      const p0 = get(s), p1 = get(s + 1);
      const m0: Vec2 = h0 ? [3 * h0[0], 3 * h0[1]] : own(0);
      const m1: Vec2 = h1 ? [3 * h1[0], 3 * h1[1]] : own(1);
      const u2 = u * u, u3 = u2 * u;
      const a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, e = u3 - u2;
      return [a * p0[0] + b * m0[0] + c * p1[0] + e * m1[0], a * p0[1] + b * m0[1] + c * p1[1] + e * m1[1]];
    }
  }
  return d.mode === "fit" ? catmull(get(s - 1), get(s), get(s + 1), get(s + 2), u) : bspline(get(s - 1), get(s), get(s + 1), get(s + 2), u);
}

/**
 * The way the curve leaves point i of a spline through its points, as a handle (a third of the first derivative):
 * its handle if it has one, else the curve's own way there. What a handle starts at when it is put on.
 */
export function ownHandle(d: SplineDef, i: number): Vec2 {
  const spans = splineSpans(d);
  const e = 1e-5;
  // Leaving from the piece that starts at i (or, the last point of an open one, the piece ending there).
  const [s, u0] = i < spans ? [i, 0] : [spans - 1, 1 - e];
  const a = splineSpanAt(d, s, u0);
  const b = splineSpanAt(d, s, u0 + e);
  return [(b[0] - a[0]) / e / 3, (b[1] - a[1]) / e / 3];
}

/** Whether a spline has any direction handle set. */
export function hasHandles(e: { kind: string; mode?: string; handles?: (Vec2 | null)[] }): boolean {
  return e.kind === "spline" && e.mode === "fit" && !!e.handles?.some((h) => h);
}

/**
 * A B-spline of degree `p` by its control points at t in [0, 1]: open ones clamped (from the first point to the last,
 * heading towards their neighbours), closed ones periodic. Fewer points than p + 1: the degree they allow.
 */
export function deBoor(pts: Vec2[], closed: boolean, p: number, t: number, inner?: number[]): Vec2 {
  const n0 = pts.length;
  if (closed) {
    // Periodic: the first p points again after the last, uniform knots, the run over one turn.
    const ctrl = [...pts, ...pts.slice(0, p)];
    const knots = Array.from({ length: ctrl.length + p + 1 }, (_, i) => i);
    const x = p + (((t % 1) + 1) % 1) * n0;
    return evalDeBoor(ctrl, knots, p, x);
  }
  const deg = Math.min(p, n0 - 1);
  const count = n0 - deg - 1;
  const given = validKnots(inner, count);
  const knots = [...Array(deg + 1).fill(0), ...(given ?? Array.from({ length: count }, (_, i) => (i + 1) / (count + 1))), ...Array(deg + 1).fill(1)];
  return evalDeBoor(pts, knots, deg, Math.min(1, Math.max(0, t)));
}
/** Inner knots as set by hand, if they will do: `count` of them, each in (0, 1), rising (equal ones allowed). */
export function validKnots(k: number[] | undefined, count: number): number[] | null {
  if (!k || k.length !== count || count <= 0) return null;
  for (let i = 0; i < k.length; i++) if (!(k[i] > 0 && k[i] < 1) || (i && k[i] < k[i - 1])) return null;
  return k;
}

function evalDeBoor(ctrl: Vec2[], knots: number[], p: number, x: number): Vec2 {
  // The knot span holding x (the last one for its end).
  let k = p;
  while (k < ctrl.length - 1 && x >= knots[k + 1]) k++;
  const d: Vec2[] = Array.from({ length: p + 1 }, (_, j) => [...ctrl[j + k - p]] as Vec2);
  for (let r = 1; r <= p; r++)
    for (let j = p; j >= r; j--) {
      const i = j + k - p;
      const den = knots[i + p - r + 1] - knots[i];
      const a = den ? (x - knots[i]) / den : 0;
      d[j] = [(1 - a) * d[j - 1][0] + a * d[j][0], (1 - a) * d[j - 1][1] + a * d[j][1]];
    }
  return d[p];
}

/** Number of cubic spans of a spline. */
export function splineSpans(d: SplineDef): number {
  return d.closed ? d.points.length : d.points.length - 1;
}

/**
 * Point i of a spline's list, past the ends too: closed splines wrap; an open
 * spline gets a mirrored point beyond each end, so it starts and ends exactly
 * on its first and last point (control-point splines too - no gap at the
 * ends) and leaves them heading towards the neighbour (a repeated end point
 * would leave it at a tangent of its own making - e.g. along a revolve axis,
 * which can't revolve).
 * `ends`: lead points set by Smooth instead of the mirrored ones.
 */
function pointAt(pts: Vec2[], i: number, closed: boolean, mode: "fit" | "control", ends?: [Vec2 | null, Vec2 | null]): Vec2 {
  const n = pts.length;
  if (closed) return pts[((i % n) + n) % n];
  if (n >= 2) {
    // A lead point set (Smooth): the way past the end, and so the end's bend. (A curve through its points only:
    // one bent by its control points would leave its end point for it.)
    if (mode === "fit" && i === -1 && ends?.[0]) return ends[0];
    if (mode === "fit" && i === n && ends?.[1]) return ends[1];
    if (i < 0) return [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
    if (i > n - 1) return [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]];
  }
  return pts[Math.max(0, Math.min(n - 1, i))];
}

function catmull(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, u: number): Vec2 {
  // Centripetal parameterisation avoids cusps and self-intersections.
  const d = (a: Vec2, b: Vec2) => Math.max(1e-9, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])));
  const t0 = 0;
  const t1 = t0 + d(p0, p1);
  const t2 = t1 + d(p1, p2);
  const t3 = t2 + d(p2, p3);
  const t = t1 + (t2 - t1) * u;
  const lerp = (a: Vec2, b: Vec2, ta: number, tb: number): Vec2 => {
    const w = (t - ta) / (tb - ta || 1e-9);
    return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
  };
  const a1 = lerp(p0, p1, t0, t1);
  const a2 = lerp(p1, p2, t1, t2);
  const a3 = lerp(p2, p3, t2, t3);
  const b1 = lerp(a1, a2, t0, t2);
  const b2 = lerp(a2, a3, t1, t3);
  return lerp(b1, b2, t1, t2);
}

function bspline(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, u: number): Vec2 {
  const u2 = u * u;
  const u3 = u2 * u;
  const b0 = (1 - 3 * u + 3 * u2 - u3) / 6;
  const b1 = (4 - 6 * u2 + 3 * u3) / 6;
  const b2 = (1 + 3 * u + 3 * u2 - 3 * u3) / 6;
  const b3 = u3 / 6;
  return [b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0], b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1]];
}

/** How far a point is from a curve, whatever its number of pieces. */
export function distanceTo(e: SketchEntity, q: Vec2): number {
  let d = Infinity;
  for (const p of entityPrims(e)) d = Math.min(d, closestOnPrim(p, q).d);
  return d;
}

/** The box round points: lowest and highest of each. (Point by point: given to Math.min all at once, the 200,000
 * points of a big drawing were more than a call takes, and it could not be brought in or opened.) */
export function boundsOf(pts: Iterable<Vec2>): [Vec2, Vec2] {
  const lo: Vec2 = [Infinity, Infinity];
  const hi: Vec2 = [-Infinity, -Infinity];
  for (const p of pts)
    for (const i of [0, 1] as const) {
      if (p[i] < lo[i]) lo[i] = p[i];
      if (p[i] > hi[i]) hi[i] = p[i];
    }
  return [lo, hi];
}

/** Closest parameter on a primitive to a point (coarse sample + refinement). */
export function closestOnPrim(p: Prim, q: Vec2): { t: number; d: number; pt: Vec2 } {
  const n = Math.max(16, primSegments(p) * 2);
  let best = { t: 0, d: Infinity, pt: evalPrim(p, 0) };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const pt = evalPrim(p, t);
    const d = Math.hypot(pt[0] - q[0], pt[1] - q[1]);
    if (d < best.d) best = { t, d, pt };
  }
  let step = 1 / n;
  // (A closed curve goes on past its start: a point just before it, where the first and last samples were equally
  // near, was looked for after the start only - 0.8 mm off on a circle 1 m across.)
  const loop = isClosedPrim(p);
  for (let k = 0; k < 30; k++) {
    step /= 2;
    for (let t of [best.t - step, best.t + step]) {
      if (loop) t = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      if (t < 0 || t > 1) continue;
      const pt = evalPrim(p, t);
      const d = Math.hypot(pt[0] - q[0], pt[1] - q[1]);
      if (d < best.d) best = { t, d, pt };
    }
  }
  return best;
}

export function polyArea(poly: Vec2[]): number {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return -a / 2;
}

export function polyCentroid(poly: Vec2[]): Vec2 {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
    a += f;
    cx += (poly[j][0] + poly[i][0]) * f;
    cy += (poly[j][1] + poly[i][1]) * f;
  }
  if (Math.abs(a) < 1e-12) return poly[0] ?? [0, 0];
  return [cx / (3 * a), cy / (3 * a)];
}

export function pointInPoly(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
