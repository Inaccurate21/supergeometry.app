// Silhouette: a body's outline as seen square to a sketch's plane, made the sketch's own curves - lines, arcs,
// circles and splines - from the body's triangles (no camera, no hidden lines: the edge of its shadow on the plane).

import type { PlaneDef, SketchEntity, Vec2 } from "../doc/types";
import { toPlane } from "../geom";
import { arcFrom3 } from "./curves";
import { fitSpline } from "./freehand";

type Tri = [Vec2, Vec2, Vec2];

/** Where a point is inside one of the triangles (a grid of buckets keeps it quick). */
class Cover {
  private cells = new Map<number, Tri[]>();
  private lo: Vec2;
  private step: number;
  private n: number;
  constructor(tris: Tri[], lo: Vec2, hi: Vec2) {
    this.lo = lo;
    this.n = Math.max(1, Math.min(256, Math.round(Math.sqrt(tris.length))));
    this.step = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-9) / this.n;
    for (const t of tris) {
      const xs = t.map((p) => this.cell(p[0], 0));
      const ys = t.map((p) => this.cell(p[1], 1));
      for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
        for (let j = Math.min(...ys); j <= Math.max(...ys); j++) {
          const k = i * 1000 + j;
          const list = this.cells.get(k);
          if (list) list.push(t);
          else this.cells.set(k, [t]);
        }
    }
  }
  private cell(v: number, axis: 0 | 1): number {
    return Math.max(0, Math.min(this.n - 1, Math.floor((v - this.lo[axis]) / this.step)));
  }
  has(p: Vec2): boolean {
    for (const [a, b, c] of this.cells.get(this.cell(p[0], 0) * 1000 + this.cell(p[1], 1)) ?? []) {
      const d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      const d2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
      const d3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
      if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) return true;
    }
    return false;
  }
}

/**
 * The outline of a body (its triangles: positions x,y,z and the index of each corner) seen square to `plane`, as the
 * plane's points: closed runs of points, each once round. Inside outlines too (a hole right through it).
 */
export function silhouetteLoops(positions: ArrayLike<number>, indices: ArrayLike<number>, plane: PlaneDef): Vec2[][] {
  // Corners on the same spot are one (a mesh repeats them face by face).
  const at = new Map<string, number>();
  const pts: Vec2[] = [];
  let size = 0;
  for (let i = 0; i + 2 < positions.length; i += 3) size = Math.max(size, Math.abs(positions[i]), Math.abs(positions[i + 1]), Math.abs(positions[i + 2]));
  const q = Math.max(size, 1) * 1e-7;
  const vid: number[] = [];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const key = `${Math.round(positions[i] / q)},${Math.round(positions[i + 1] / q)},${Math.round(positions[i + 2] / q)}`;
    let k = at.get(key);
    if (k === undefined) {
      k = pts.length;
      at.set(key, k);
      pts.push(toPlane(plane, [positions[i], positions[i + 1], positions[i + 2]]));
    }
    vid.push(k);
  }
  const tris: Tri[] = [];
  let lo: Vec2 = [Infinity, Infinity];
  let hi: Vec2 = [-Infinity, -Infinity];
  for (const p of pts) {
    lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])];
    hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])];
  }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-9);
  // Each edge of the shadow is one of the triangles' edges: those not between two triangles turned the same way.
  const edges = new Map<string, { a: number; b: number; s: number[] }>();
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const [i, j, k] = [vid[indices[t]], vid[indices[t + 1]], vid[indices[t + 2]]];
    if (i === j || j === k || k === i) continue;
    const [A, B, C] = [pts[i], pts[j], pts[k]];
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    const s = Math.abs(area) < span * span * 1e-12 ? 0 : Math.sign(area);
    if (s) tris.push([A, B, C]);
    for (const [u, v] of [[i, j], [j, k], [k, i]]) {
      const key = u < v ? `${u}|${v}` : `${v}|${u}`;
      const e = edges.get(key);
      if (e) e.s.push(s);
      else edges.set(key, { a: Math.min(u, v), b: Math.max(u, v), s: [s] });
    }
  }
  if (!tris.length) return [];
  const cover = new Cover(tris, lo, hi);
  const eps = span * 1e-5;
  // Kept: an edge with the shadow on one side of it only (looked at a little way off its middle and its quarters).
  const kept: [Vec2, Vec2][] = [];
  for (const e of edges.values()) {
    if (e.s.length === 2 && e.s[0] === e.s[1] && e.s[0] !== 0) continue;
    const [A, B] = [pts[e.a], pts[e.b]];
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
    if (len < span * 1e-9) continue;
    const n: Vec2 = [-(B[1] - A[1]) / len, (B[0] - A[0]) / len];
    let edge = 0;
    for (const f of [0.25, 0.5, 0.75]) {
      const m: Vec2 = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
      if (cover.has([m[0] + n[0] * eps, m[1] + n[1] * eps]) !== cover.has([m[0] - n[0] * eps, m[1] - n[1] * eps])) edge++;
    }
    if (edge >= 2) kept.push([A, B]);
  }
  // Pieces along one straight line that overlap or touch (a wall seen edge on: its top and its foot, cut into
  // triangles differently) made one.
  const lines = new Map<string, { d: Vec2; n: Vec2; o: number; iv: [number, number][] }>();
  for (const [A, B] of kept) {
    let ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
    if (ang < 0) ang += Math.PI;
    if (ang >= Math.PI - 1e-7) ang -= Math.PI;
    const d: Vec2 = [Math.cos(ang), Math.sin(ang)];
    const nn: Vec2 = [-d[1], d[0]];
    const o = nn[0] * A[0] + nn[1] * A[1];
    const key = `${Math.round(ang * 1e6)}|${Math.round(o / (span * 1e-6))}`;
    const t0 = d[0] * A[0] + d[1] * A[1];
    const t1 = d[0] * B[0] + d[1] * B[1];
    const g = lines.get(key) ?? { d, n: nn, o, iv: [] };
    g.iv.push([Math.min(t0, t1), Math.max(t0, t1)]);
    lines.set(key, g);
  }
  const segs: [Vec2, Vec2][] = [];
  for (const g of lines.values()) {
    g.iv.sort((x, y) => x[0] - y[0]);
    let cur = g.iv[0].slice() as [number, number];
    const flush = () => segs.push([[g.d[0] * cur[0] + g.n[0] * g.o, g.d[1] * cur[0] + g.n[1] * g.o], [g.d[0] * cur[1] + g.n[0] * g.o, g.d[1] * cur[1] + g.n[1] * g.o]]);
    for (const iv of g.iv.slice(1)) {
      if (iv[0] <= cur[1] + span * 1e-6) cur[1] = Math.max(cur[1], iv[1]);
      else (flush(), (cur = iv.slice() as [number, number]));
    }
    flush();
  }
  // Joined end to end into runs (points on one spot as one).
  const spot = (p: Vec2) => `${Math.round(p[0] / (span * 1e-5))},${Math.round(p[1] / (span * 1e-5))}`;
  type Step = { to: string; p: Vec2; used: boolean; mate?: Step };
  const next = new Map<string, Step[]>();
  const where = new Map<string, Vec2>();
  for (const [a, b] of segs) {
    const [ka, kb] = [spot(a), spot(b)];
    if (ka === kb) continue;
    where.set(ka, where.get(ka) ?? a);
    where.set(kb, where.get(kb) ?? b);
    const ab: Step = { to: kb, p: b, used: false };
    const ba: Step = { to: ka, p: a, used: false, mate: ab };
    ab.mate = ba;
    next.set(ka, [...(next.get(ka) ?? []), ab]);
    next.set(kb, [...(next.get(kb) ?? []), ba]);
  }
  const loops: Vec2[][] = [];
  for (const [start, outs] of next) {
    for (const first of outs) {
      if (first.used) continue;
      const run: Vec2[] = [where.get(start)!];
      let step: Step | undefined = first;
      while (step && !step.used) {
        step.used = true;
        if (step.mate) step.mate.used = true;
        const was: Vec2 = run[run.length - 1];
        const p = where.get(step.to)!;
        run.push(p);
        if (step.to === start) break;
        // On through a meeting of several: the way that turns least.
        const dir = Math.atan2(p[1] - was[1], p[0] - was[0]);
        const free: Step[] = (next.get(step.to) ?? []).filter((o) => !o.used);
        free.sort((x, y) => turn(dir, where.get(x.to)!, p) - turn(dir, where.get(y.to)!, p));
        step = free[0];
      }
      if (run.length > 2) loops.push(run);
    }
  }
  return loops;
}

function turn(dir: number, to: Vec2, from: Vec2): number {
  const d = Math.atan2(to[1] - from[1], to[0] - from[0]) - dir;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}

/**
 * A run of outline points made curves the sketch can work with: broken at its corners, each piece a line, an arc (a
 * whole loop round one centre: a circle) or else a spline through it. `tol`: how far a piece may stray. `cornerSpan`: see
 * below (traced pictures).
 */
export function outlineCurves(loop: Vec2[], tol: number, id: () => string, cornerSpan = 0): SketchEntity[] {
  const closed = loop.length > 3 && Math.hypot(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) < tol * 1e-3;
  const pts = closed ? loop.slice(0, -1) : loop.slice();
  const n = pts.length;
  if (n < 2) return [];
  const wrap = (i: number) => ((i % n) + n) % n;
  const turnAt = (a: Vec2, b: Vec2, c: Vec2) => {
    const d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  // How sharply the way turns at a point: from one point to the next - or, with `cornerSpan` (a traced picture's
  // steps), between the chords to the points that far back and that far on.
  const reach = (i: number, dir: 1 | -1): Vec2 | null => {
    let acc = 0;
    for (let k = 1; k < n; k++) {
      const j = i + dir * k;
      if (!closed && (j < 0 || j >= n)) return null;
      const [p, q] = [pts[wrap(j - dir)], pts[wrap(j)]];
      acc += Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (acc >= cornerSpan) return pts[wrap(j)];
    }
    return null;
  };
  const sharp = pts.map((p, i) => {
    if (!cornerSpan) return !closed && (i === 0 || i === n - 1) ? Math.PI : turnAt(pts[wrap(i - 1)], p, pts[wrap(i + 1)]);
    const [a, c] = [reach(i, -1), reach(i, 1)];
    return a && c ? turnAt(a, p, c) : !closed ? Math.PI : 0;
  });
  // Corners: where the way turns sharply (over 25 degrees at one point; over 50 across a span, and only the sharpest
  // point of the bend).
  const corner = (i: number): boolean => {
    if (!closed && (i === 0 || i === n - 1)) return true;
    if (!cornerSpan) return sharp[i] > (25 * Math.PI) / 180;
    if (sharp[i] <= (50 * Math.PI) / 180) return false;
    // (Two as sharp within the span - the two ends of a pixel step: the first of them.)
    for (const dir of [1, -1] as const) {
      let acc = 0;
      for (let k = 1; k < n; k++) {
        const [p, q] = [pts[wrap(i + dir * (k - 1))], pts[wrap(i + dir * k)]];
        acc += Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (acc > cornerSpan) break;
        const o = sharp[wrap(i + dir * k)];
        if (o > sharp[i] || (dir === -1 && o === sharp[i])) return false;
      }
    }
    return true;
  };
  const cs = pts.map((_, i) => i).filter(corner);
  // A smooth loop (a round hole, a disc): one closed piece.
  if (!cs.length) {
    const ring = [...pts, pts[0]];
    const circ = fitRound(ring, tol);
    if (circ) return [{ id: id(), kind: "circle", center: circ.c, radius: circ.r }];
    return [{ id: id(), kind: "spline", points: fitSpline(ring, true, tol), closed: true, mode: "fit" }];
  }
  const out: SketchEntity[] = [];
  const pieces = closed ? cs.map((c, k) => [c, cs[(k + 1) % cs.length]]) : cs.slice(0, -1).map((c, k) => [c, cs[k + 1]]);
  for (const [s, e] of pieces) {
    const run: Vec2[] = [];
    for (let i = s; ; i = (i + 1) % n) {
      run.push(pts[i]);
      if (i === e && run.length > 1) break;
      if (run.length > n + 1) break;
    }
    const [a, b] = [run[0], run[run.length - 1]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const off = Math.max(0, ...run.map((p) => (L > 1e-12 ? Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L : Math.hypot(p[0] - a[0], p[1] - a[1]))));
    if (off <= tol && L > 1e-12) {
      out.push({ id: id(), kind: "line", a, b });
      continue;
    }
    const round = run.length >= 3 ? fitRound(run, tol) : null;
    if (round) {
      const m = run[Math.floor(run.length / 2)];
      out.push({ id: id(), kind: "arc", a, m, b });
      continue;
    }
    out.push({ id: id(), kind: "spline", points: fitSpline(run, false, tol), closed: false, mode: "fit" });
  }
  return out;
}

/** The circle through a run's first, middle and last points, if every point of it is on that circle (within tol). */
function fitRound(run: Vec2[], tol: number): { c: Vec2; r: number } | null {
  const k = arcFrom3(run[0], run[Math.floor(run.length / 3)], run[Math.floor((2 * run.length) / 3)]);
  if (!k || k.r > 1e6) return null;
  return run.every((p) => Math.abs(Math.hypot(p[0] - k.c[0], p[1] - k.c[1]) - k.r) <= tol) ? { c: k.c, r: k.r } : null;
}

/** A body's silhouette on a sketch's plane as its curves (see silhouetteLoops, outlineCurves). */
export function silhouetteCurves(positions: ArrayLike<number>, indices: ArrayLike<number>, plane: PlaneDef, id: () => string): SketchEntity[] {
  const loops = silhouetteLoops(positions, indices, plane);
  let span = 0;
  for (const l of loops) for (const p of l) span = Math.max(span, Math.abs(p[0]), Math.abs(p[1]));
  // (A mesh's round faces stray from round by about 1/1000 of the body: the pieces are allowed a little more.)
  const tol = Math.max(span, 1) * 2e-3;
  return loops.flatMap((l) => outlineCurves(l, tol, id));
}
