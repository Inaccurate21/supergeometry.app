// Points along curves laid flat (an unrolled face, a flat pattern) made sketch curves: a straight run a line, a run
// on one circle an arc (or the whole circle), anything else a smooth curve through some of its points.

import type { SketchEntity, Vec2 } from "../doc/types";

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const len = (a: Vec2) => Math.hypot(a[0], a[1]);

/** The circle through three points (null: on a line). */
export function circleThrough(a: Vec2, b: Vec2, c: Vec2): { c: Vec2; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = a[0] ** 2 + a[1] ** 2;
  const b2 = b[0] ** 2 + b[1] ** 2;
  const c2 = c[0] ** 2 + c[1] ** 2;
  const x = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const y = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  return { c: [x, y], r: Math.hypot(a[0] - x, a[1] - y) };
}

/** One run of points as a sketch curve, within `tol` of every point. */
export function curveThrough(pts: Vec2[], id: string, tol = 1e-4): SketchEntity | null {
  if (pts.length < 2) return null;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const span = Math.max(...pts.map((p) => len(sub(p, a))));
  if (span < 1e-9) return null;
  const t = Math.max(tol, span * 1e-7);
  const closed = len(sub(a, b)) < t;
  // Straight: every point on the line from end to end.
  if (!closed) {
    const d = sub(b, a);
    const L = len(d);
    if (L > 1e-12 && pts.every((p) => Math.abs((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / L < t)) return { id, kind: "line", a, b };
  }
  // On one circle.
  const m = pts[Math.floor(pts.length / 2)];
  const q = pts[Math.floor(pts.length / 4)];
  const circ = closed ? circleThrough(a, q, m) : circleThrough(a, m, b);
  if (circ && circ.r < span * 1e4 && pts.every((p) => Math.abs(len(sub(p, circ.c)) - circ.r) < t)) {
    if (closed) return { id, kind: "circle", center: circ.c, radius: circ.r };
    return { id, kind: "arc", a, m, b };
  }
  // A smooth curve through 17 of its points (or all, when fewer).
  const n = Math.min(pts.length - 1, 16);
  const take = Array.from({ length: n + 1 }, (_, i) => pts[Math.round((i * (pts.length - 1)) / n)]);
  if (closed) take.pop();
  return { id, kind: "spline", points: take, closed, mode: "fit" };
}

/** Runs of points as sketch curves, moved so the lowest left corner of them all is at `at`. */
export function flatCurves(runs: Vec2[][], idOf: (i: number) => string, at: Vec2 = [0, 0]): SketchEntity[] {
  let x0 = Infinity;
  let y0 = Infinity;
  for (const r of runs) for (const p of r) (x0 = Math.min(x0, p[0])), (y0 = Math.min(y0, p[1]));
  const shift = (p: Vec2): Vec2 => [p[0] - x0 + at[0], p[1] - y0 + at[1]];
  return runs.flatMap((r, i) => {
    const e = curveThrough(r.map(shift), idOf(i));
    return e ? [e] : [];
  });
}
