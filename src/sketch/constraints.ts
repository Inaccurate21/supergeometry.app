// Sketch constraint solver: every entity is a short parameter vector; each
// constraint is one or more residuals; Levenberg–Marquardt drives them to zero
// while a weak pull towards the current shape keeps under-constrained sketches
// from wandering (so the result is the smallest change that satisfies them).

import type { ConstraintType, PointRef, SketchConstraint, SketchEntity, Vec2 } from "../doc/types";
import { arcFrom3, entityCorners, entityPolylines, splineSpanAt } from "./curves";
import { mirrorXf, offsetEntity, transformEntity } from "./edit";
import { arrangement } from "./regions";
import { blockXf } from "./repeat";

// ------------------------------------------------------------- parameters

/**
 * Entity → flat parameter list (and back). Arcs are solved as centre, radius,
 * start angle and sweep: three points on a circle have a spare direction (the
 * middle one sliding along it) that slows the solver down, and can turn the
 * arc inside out; with angles it keeps its way round.
 */
function params(e: SketchEntity): number[] {
  switch (e.kind) {
    case "line":
      return [...e.a, ...e.b];
    case "arc": {
      const c = arcFrom3(e.a, e.m, e.b);
      return c ? [c.c[0], c.c[1], c.r, c.a0, c.sweep] : [...e.a, ...e.m, ...e.b];
    }
    case "circle":
      return [...e.center, e.radius];
    case "point":
      return [...e.at];
    case "ellipse":
      return [...e.center, e.rx, e.ry, e.rotation];
    case "rect":
      return [...e.center, e.w, e.h, e.rotation];
    case "polygon":
      return [...e.center, e.radius, e.angle];
    case "spline":
      // Its lead points too (Smooth), after its points.
      return [...e.points.flat(), ...(e.ends?.[0] ?? []), ...(e.ends?.[1] ?? [])];
    case "polyline":
      return e.points.flat();
  }
}

/**
 * A shape with a size of its own (a rectangle, an ellipse, a polygon) keeps it sooner than its place: asked to bring
 * a corner somewhere, it goes there - it is not squashed towards it. (Each counted the same, a rectangle whose corner
 * was put on a point 60 away came out 0.00001 tall, and an ellipse flat.)
 */
const STIFF = 4;

/**
 * Length per unit of each parameter (1 for coordinates, the radius for angles). `stiff`: how much sooner a shape
 * keeps its size and its way round than its place (1 while it is dragged: a corner pulled is the shape pulled about).
 */
function pullScale(e: SketchEntity, p: number[], stiff: number): number[] {
  const r = (v: number) => Math.max(Math.abs(v), 1e-9);
  switch (e.kind) {
    case "arc":
      return p.length === 5 ? [1, 1, stiff, stiff * r(p[2]), stiff * r(p[2])] : p.map(() => 1);
    case "ellipse":
      return [1, 1, stiff, stiff, r(Math.max(e.rx, e.ry))];
    case "rect":
      return [1, 1, stiff, stiff, r(Math.hypot(e.w, e.h) / 2)];
    case "polygon":
      return [1, 1, stiff, r(e.radius)];
    case "spline":
      // Its lead points (Smooth) move sooner than the points it was drawn through: a G2 end bends, the curve stays.
      return p.map((_, i) => (i < 2 * e.points.length ? 1 : 0.01));
    default:
      return p.map(() => 1);
  }
}

function withParams(e: SketchEntity, x: number[]): SketchEntity {
  switch (e.kind) {
    case "line":
      return { ...e, a: [x[0], x[1]], b: [x[2], x[3]] };
    case "arc": {
      if (x.length === 6) return { ...e, a: [x[0], x[1]], m: [x[2], x[3]], b: [x[4], x[5]] };
      const [cx, cy, r, a0, sw] = x;
      const at = (t: number): Vec2 => [cx + r * Math.cos(t), cy + r * Math.sin(t)];
      return { ...e, a: at(a0), m: at(a0 + sw / 2), b: at(a0 + sw) };
    }
    case "circle":
      return { ...e, center: [x[0], x[1]], radius: Math.abs(x[2]) };
    case "point":
      return { ...e, at: [x[0], x[1]] };
    case "ellipse":
      return { ...e, center: [x[0], x[1]], rx: Math.abs(x[2]), ry: Math.abs(x[3]), rotation: x[4] };
    case "rect":
      return { ...e, center: [x[0], x[1]], w: Math.abs(x[2]), h: Math.abs(x[3]), rotation: x[4] };
    case "polygon":
      return { ...e, center: [x[0], x[1]], radius: Math.abs(x[2]), angle: x[3] };
    case "spline": {
      const n = e.points.length;
      const pts: Vec2[] = [];
      for (let i = 0; i < 2 * n; i += 2) pts.push([x[i], x[i + 1]]);
      if (!e.ends) return { ...e, points: pts };
      let k = 2 * n;
      const lead = (had: Vec2 | null): Vec2 | null => (had ? [x[k++], x[k++]] : null);
      const a = lead(e.ends[0]);
      return { ...e, points: pts, ends: [a, lead(e.ends[1])] };
    }
    case "polyline": {
      const pts: Vec2[] = [];
      for (let i = 0; i < x.length; i += 2) pts.push([x[i], x[i + 1]]);
      return { ...e, points: pts };
    }
  }
}

/**
 * A curve's end as Smooth (G2) sees it: where it is, the way the curve leaves it (a unit vector into the curve), how
 * much it bends going that way (1/radius, + to the left) and a length to scale with. Lines, arcs and open splines.
 */
export function endFrame(e: SketchEntity, p: string): { at: Vec2; t: Vec2; k: number; len: number } | null {
  const unit = (v: Vec2): Vec2 | null => {
    const l = Math.hypot(v[0], v[1]);
    return l > 1e-12 ? [v[0] / l, v[1] / l] : null;
  };
  if (e.kind === "line") {
    const [at, to] = p === "a" ? [e.a, e.b] : [e.b, e.a];
    const t = unit([to[0] - at[0], to[1] - at[1]]);
    return t ? { at, t, k: 0, len: Math.hypot(to[0] - at[0], to[1] - at[1]) } : null;
  }
  if (e.kind === "arc") {
    const c = arcFrom3(e.a, e.m, e.b);
    if (!c || (p !== "a" && p !== "b")) return null;
    // Anticlockwise from a to b: bends left that way, right the other.
    const ccw = c.sweep > 0 ? 1 : -1;
    const at = p === "a" ? e.a : e.b;
    const r: Vec2 = [(at[0] - c.c[0]) / c.r, (at[1] - c.c[1]) / c.r];
    const dir = p === "a" ? ccw : -ccw;
    return { at, t: [-r[1] * dir, r[0] * dir], k: dir / c.r, len: c.r };
  }
  if (e.kind === "spline" && !e.closed && e.points.length >= 2) {
    const n = e.points.length;
    const last = p === `k${n - 1}`;
    if (p !== "k0" && !last) return null;
    const d = { points: e.points, closed: false, mode: e.mode, ends: e.ends };
    // The end span is one cubic: its Bezier from four of its points gives the way and the bend exactly.
    const s = last ? n - 2 : 0;
    const q = [0, 1 / 3, 2 / 3, 1].map((u) => splineSpanAt(d, s, last ? 1 - u : u));
    const P0 = q[0];
    const P3 = q[3];
    const A: Vec2 = [27 * q[1][0] - 8 * P0[0] - P3[0], 27 * q[1][1] - 8 * P0[1] - P3[1]];
    const B: Vec2 = [27 * q[2][0] - P0[0] - 8 * P3[0], 27 * q[2][1] - P0[1] - 8 * P3[1]];
    const P1: Vec2 = [(2 * A[0] - B[0]) / 18, (2 * A[1] - B[1]) / 18];
    const P2: Vec2 = [(2 * B[0] - A[0]) / 18, (2 * B[1] - A[1]) / 18];
    const d1: Vec2 = [3 * (P1[0] - P0[0]), 3 * (P1[1] - P0[1])];
    const d2: Vec2 = [6 * (P2[0] - 2 * P1[0] + P0[0]), 6 * (P2[1] - 2 * P1[1] + P0[1])];
    const l = Math.hypot(d1[0], d1[1]);
    if (l < 1e-12) return null;
    return { at: P0, t: [d1[0] / l, d1[1] / l], k: (d1[0] * d2[1] - d1[1] * d2[0]) / (l * l * l), len: Math.hypot(P3[0] - P0[0], P3[1] - P0[1]) };
  }
  return null;
}

/**
 * Smooth put on: each spline through its points it joins gets a lead point at that end, where the end headed anyway
 * (the mirror of its neighbour) - the solver then bends the end by moving it, the spline's points staying put.
 */
export function withLeads(entities: SketchEntity[], cs: SketchConstraint[]): SketchEntity[] {
  const want = new Map<string, Set<number>>();
  for (const c of cs)
    if (c.type === "smooth")
      for (const r of c.pts ?? []) {
        const e = entities.find((x) => x.id === r.e);
        if (e?.kind !== "spline" || e.mode !== "fit" || e.closed) continue;
        const end = r.p === "k0" ? 0 : r.p === `k${e.points.length - 1}` ? 1 : -1;
        if (end >= 0) want.set(e.id, (want.get(e.id) ?? new Set()).add(end));
      }
  if (!want.size) return entities;
  return entities.map((e) => {
    const w = want.get(e.id);
    if (!w || e.kind !== "spline") return e;
    const n = e.points.length;
    const mirror = (a: Vec2, b: Vec2): Vec2 => [2 * a[0] - b[0], 2 * a[1] - b[1]];
    const ends: [Vec2 | null, Vec2 | null] = [e.ends?.[0] ?? null, e.ends?.[1] ?? null];
    if (w.has(0) && !ends[0]) ends[0] = mirror(e.points[0], e.points[1]);
    if (w.has(1) && !ends[1]) ends[1] = mirror(e.points[n - 1], e.points[n - 2]);
    return { ...e, ends };
  });
}

/** The ends of two curves that meet (the nearest pair): what Smooth joins. */
export function smoothEnds(e1: SketchEntity, e2: SketchEntity): [string, string] | null {
  const ends = (e: SketchEntity): string[] => (e.kind === "line" || e.kind === "arc" ? ["a", "b"] : e.kind === "spline" && !e.closed ? ["k0", `k${e.points.length - 1}`] : []);
  let best: [string, string] | null = null;
  let bd = Infinity;
  for (const a of ends(e1))
    for (const b of ends(e2)) {
      const pa = pointOf(e1, a);
      const pb = pointOf(e2, b);
      if (!pa || !pb) continue;
      const d = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]);
      if (d < bd) [bd, best] = [d, [a, b]];
    }
  return best;
}

/** Named points of an entity (what constraints can grab). */
export function pointsOf(e: SketchEntity): { p: string; at: Vec2 }[] {
  switch (e.kind) {
    case "line":
      return [{ p: "a", at: e.a }, { p: "b", at: e.b }];
    case "arc": {
      const c = arcFrom3(e.a, e.m, e.b);
      return [{ p: "a", at: e.a }, { p: "b", at: e.b }, ...(c ? [{ p: "c", at: c.c }] : [])];
    }
    case "circle":
      return [{ p: "c", at: e.center }];
    case "point":
      return [{ p: "c", at: e.at }];
    case "ellipse": {
      if (e.sweep === undefined) return [{ p: "c", at: e.center }];
      // Part of an ellipse: its two ends too.
      const at = (t: number): Vec2 => {
        const x = e.rx * Math.cos(t);
        const y = e.ry * Math.sin(t);
        return [e.center[0] + x * Math.cos(e.rotation) - y * Math.sin(e.rotation), e.center[1] + x * Math.sin(e.rotation) + y * Math.cos(e.rotation)];
      };
      return [{ p: "a", at: at(e.a0 ?? 0) }, { p: "b", at: at((e.a0 ?? 0) + e.sweep) }, { p: "c", at: e.center }];
    }
    case "rect":
    case "polygon":
      return [{ p: "c", at: e.center }, ...entityCorners(e).map((at, i) => ({ p: `k${i}`, at }))];
    case "spline":
      // A curve that follows a body's edge (Project): its two ends, as the edge has - the points between are the
      // edge's shape, made again whenever the body changes, and not there to pick, snap to or drag.
      if (e.id.startsWith(LINKED) && !e.closed && e.points.length > 2) return [{ p: "k0", at: e.points[0] }, { p: `k${e.points.length - 1}`, at: e.points[e.points.length - 1] }];
      return e.points.map((at, i) => ({ p: `k${i}`, at }));
    case "polyline":
      return e.points.map((at, i) => ({ p: `k${i}`, at }));
  }
}

export function pointOf(e: SketchEntity, p: string): Vec2 | null {
  // A line's middle ("mid"): not a point to pick or drag, but a line drawn from its middle is held there by it.
  if (p === "mid" && e.kind === "line") return [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];
  return pointsOf(e).find((q) => q.p === p)?.at ?? null;
}

/**
 * Curves moved by `xf` (`was` before, `now` after, the same ids): a rectangle's or polygon's corners tied to by the
 * constraints, named as they are now. Mirrored, its corners go round the other way and k1 is where k3 was: a line
 * joined at k1 stayed tied to "k1" - another corner - and the solver pulled them apart.
 */
export function cornersRenamed(cons: SketchConstraint[], was: SketchEntity[], now: SketchEntity[], xf: (p: Vec2) => Vec2): SketchConstraint[] {
  const before = new Map(was.map((e) => [e.id, e]));
  const after = new Map(now.map((e) => [e.id, e]));
  const rename = (q: PointRef): PointRef => {
    const a = before.get(q.e);
    const b = after.get(q.e);
    if (!a || !b || !/^k\d+$/.test(q.p) || (a.kind !== "rect" && a.kind !== "polygon") || b.kind !== a.kind) return q;
    const at = pointOf(a, q.p);
    if (!at) return q;
    const to = xf(at);
    let best: { p: string; d: number } | null = null;
    for (const c of pointsOf(b)) {
      if (!/^k\d+$/.test(c.p)) continue;
      const d = Math.hypot(c.at[0] - to[0], c.at[1] - to[1]);
      if (!best || d < best.d) best = { p: c.p, d };
    }
    return best && best.p !== q.p ? { ...q, p: best.p } : q;
  };
  return cons.map((c) => (c.pts?.some((q) => /^k\d+$/.test(q.p) && after.has(q.e)) ? { ...c, pts: c.pts.map(rename) } : c));
}

/** Size of an entity by name, for dimension constraints and size fields. */
export function sizeOf(e: SketchEntity, prop: string): number | null {
  switch (prop) {
    case "length":
      if (e.kind === "line") return Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      return null;
    case "radius":
    case "diameter": {
      const r = e.kind === "circle" || e.kind === "polygon" ? e.radius : e.kind === "arc" ? (arcFrom3(e.a, e.m, e.b)?.r ?? null) : null;
      return r === null ? null : prop === "diameter" ? 2 * r : r;
    }
    case "w":
      return e.kind === "rect" ? e.w : null;
    case "h":
      return e.kind === "rect" ? e.h : null;
    case "rx":
      return e.kind === "ellipse" ? e.rx : null;
    case "ry":
      return e.kind === "ellipse" ? e.ry : null;
    // Ellipse axis lengths (full widths, like a circle's diameter).
    case "dx":
      return e.kind === "ellipse" ? 2 * e.rx : null;
    case "dy":
      return e.kind === "ellipse" ? 2 * e.ry : null;
    case "angle":
      return e.kind === "line" ? (Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]) * 180) / Math.PI : null;
    // An ellipse's turn, in degrees: what its Lock holds (not a size offered to type).
    case "turn":
      return e.kind === "ellipse" ? (e.rotation * 180) / Math.PI : null;
  }
  return null;
}

/** Direction of a straight entity (line), or null. */
function dirOf(e: SketchEntity): Vec2 | null {
  if (e.kind !== "line") return null;
  return [e.b[0] - e.a[0], e.b[1] - e.a[1]];
}

/** Centre and radius of round entities. */
function roundOf(e: SketchEntity): { c: Vec2; r: number } | null {
  if (e.kind === "circle") return { c: e.center, r: e.radius };
  if (e.kind === "arc") {
    const a = arcFrom3(e.a, e.m, e.b);
    return a ? { c: a.c, r: a.r } : null;
  }
  return null;
}

/**
 * Two rounds given Tangent: whether they touch from inside - settled once, from how they lie as it is put on, and kept
 * with it (`inner`). From inside when that is nearer than outside; for two of about a size, only when they touch so
 * already, or nearly (a hole touching the inside of its rim) - and not the same size: two of one size touching from
 * inside are one circle. Else from outside: two of about a size overlapping, one inside the other is one on top of
 * it - two the same size were put one on the other, or one grown round the other. Two arcs with an end on one spot
 * (joined, or joined as the Tangent goes on) touch there: from inside when both their centres are on one side of it
 * (a bend going on, kinked or not), from outside when not (an S). Null: not two rounds.
 */
export function tangentInside(e1: SketchEntity, e2: SketchEntity): boolean | null {
  const r1 = roundOf(e1);
  const r2 = roundOf(e2);
  if (!r1 || !r2) return null;
  // (By their sizes alone, R50 running into R46 with a kink of 10 degrees or more was met from outside: the join was
  // taken off, and the second arc thrown far away.)
  if (e1.kind === "arc" && e2.kind === "arc") {
    let size = 1;
    for (const q of [e1.a, e1.b, e2.a, e2.b]) size = Math.max(size, Math.abs(q[0]), Math.abs(q[1]));
    for (const p of [e1.a, e1.b])
      for (const q of [e2.a, e2.b])
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-6 * size) return (r1.c[0] - p[0]) * (r2.c[0] - p[0]) + (r1.c[1] - p[1]) * (r2.c[1] - p[1]) > 0;
  }
  const d = Math.hypot(r1.c[0] - r2.c[0], r1.c[1] - r2.c[1]);
  const gap = Math.abs(r1.r - r2.r);
  const out = d - (r1.r + r2.r);
  const ins = d - gap;
  // ("About a size", and "nearly": within a tenth of the smaller one. "The same size": within a thousandth - a copy
  // dropped on its original, or nudged, was put exactly on top of it.)
  const small = Math.min(r1.r, r2.r);
  return Math.abs(ins) < Math.abs(out) && (gap >= 0.1 * small || (gap > 1e-3 * small && Math.abs(ins) < 0.1 * small));
}

// --------------------------------------------------------------- residuals

type Lookup = (id: string) => SketchEntity | undefined;

/** Residuals of one constraint (empty if it refers to something missing). */
function residuals(c: SketchConstraint, get: Lookup): number[] {
  // (A reference size holds nothing: it only shows what the drawing measures.)
  if (c.ref) return [];
  const P = (r: PointRef) => {
    const e = get(r.e);
    return e ? pointOf(e, r.p) : null;
  };
  const E = (i: number) => (c.curves?.[i] ? get(c.curves[i]) : undefined);
  const unit = (v: Vec2) => {
    const l = Math.hypot(v[0], v[1]) || 1;
    return [v[0] / l, v[1] / l] as Vec2;
  };
  switch (c.type) {
    case "coincident": {
      const [a, b] = (c.pts ?? []).map(P);
      if (a && b) return [a[0] - b[0], a[1] - b[1]];
      // Point on a curve.
      const e = E(0);
      if (a && e) return distToEntity(a, e);
      return [];
    }
    case "horizontal":
    case "vertical": {
      const e = E(0);
      const d = e && dirOf(e);
      if (d) return [c.type === "horizontal" ? d[1] : d[0]];
      const [a, b] = (c.pts ?? []).map(P);
      if (a && b) return [c.type === "horizontal" ? a[1] - b[1] : a[0] - b[0]];
      return [];
    }
    case "parallel":
    case "perpendicular": {
      const [d1, d2] = [E(0), E(1)].map((e) => (e ? dirOf(e) : null));
      if (!d1 || !d2) return [];
      const u = unit(d1);
      const v = unit(d2);
      return [c.type === "parallel" ? u[0] * v[1] - u[1] * v[0] : u[0] * v[0] + u[1] * v[1]];
    }
    case "smooth": {
      // The two ends together, the two ways out opposite each other, and the bends equal as one runs into the other
      // (the bend going out of one end is the other's going in, the other way round).
      const [e1, e2] = [E(0), E(1)];
      const [p1, p2] = [c.pts?.[0]?.p, c.pts?.[1]?.p];
      if (!e1 || !e2 || !p1 || !p2) return [];
      const f1 = endFrame(e1, p1);
      const f2 = endFrame(e2, p2);
      if (!f1 || !f2) return [];
      const L = Math.max(1e-6, Math.min(f1.len, f2.len));
      return [f1.at[0] - f2.at[0], f1.at[1] - f2.at[1], (f1.t[0] * f2.t[1] - f1.t[1] * f2.t[0]) * L, (f1.k + f2.k) * L * L];
    }
    case "collinear": {
      // Both ends of the second line on the first one's way (carried on past its ends).
      const [l1, l2] = [E(0), E(1)];
      if (l1?.kind !== "line" || l2?.kind !== "line") return [];
      return [distPointLineSigned(l2.a, l1.a, l1.b), distPointLineSigned(l2.b, l1.a, l1.b)];
    }
    case "equal": {
      const [e1, e2] = [E(0), E(1)];
      if (!e1 || !e2) return [];
      const s = (e: SketchEntity) => sizeOf(e, e.kind === "line" ? "length" : "radius");
      const a = s(e1);
      const b = s(e2);
      return a !== null && b !== null ? [a - b] : [];
    }
    case "tangent": {
      const [e1, e2] = [E(0), E(1)];
      if (!e1 || !e2) return [];
      const r1 = roundOf(e1);
      const r2 = roundOf(e2);
      const line = e1.kind === "line" ? e1 : e2.kind === "line" ? e2 : null;
      const round = r1 ?? r2;
      // Joined end to end (see tangentAt): the arc's radius at that end square to the line, or the two centres in
      // line with it.
      const at = tangentAt.get(c);
      const p = at && P(at);
      if (p && line && round) {
        const u = unit([line.b[0] - line.a[0], line.b[1] - line.a[1]]);
        return [(p[0] - round.c[0]) * u[0] + (p[1] - round.c[1]) * u[1]];
      }
      if (p && r1 && r2) {
        const u = unit([p[0] - r1.c[0], p[1] - r1.c[1]]);
        return [u[0] * (p[1] - r2.c[1]) - u[1] * (p[0] - r2.c[0])];
      }
      if (line && round) return [distPointLine(round.c, line.a, line.b) - round.r];
      if (r1 && r2) {
        const d = Math.hypot(r1.c[0] - r2.c[0], r1.c[1] - r2.c[1]);
        // Touching from outside, or one inside the other: the way round it was put on with (see tangentInside). Decided
        // again from the sizes at every step, an eccentric's 19 mm hole touching the inside of its 20 mm rim was pulled
        // out beside it on open. None kept (saved before, or put on by the sketch itself): whichever is nearer. (With
        // its sign: the smaller of the two sizes has a kink right at the answer, and the last of the way there was crept.)
        const out = d - (r1.r + r2.r);
        const ins = d - Math.abs(r1.r - r2.r);
        if (c.inner !== undefined) return [c.inner ? ins : out];
        return [Math.abs(out) < Math.abs(ins) ? out : ins];
      }
      // A line and an ellipse: the line is as far from the centre as the ellipse reaches that way.
      const ell = e1.kind === "ellipse" ? e1 : e2.kind === "ellipse" ? e2 : null;
      if (line && ell) {
        const l = Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]) || 1;
        const n: Vec2 = [(line.b[1] - line.a[1]) / l, -(line.b[0] - line.a[0]) / l];
        const cs = Math.cos(ell.rotation);
        const sn = Math.sin(ell.rotation);
        const reach = Math.hypot(ell.rx * (n[0] * cs + n[1] * sn), ell.ry * (-n[0] * sn + n[1] * cs));
        return [distPointLine(ell.center, line.a, line.b) - reach];
      }
      return [];
    }
    case "concentric": {
      const c1 = E(0) && centreOf(E(0)!);
      const c2 = E(1) && centreOf(E(1)!);
      return c1 && c2 ? [c1[0] - c2[0], c1[1] - c2[1]] : [];
    }
    case "midpoint": {
      const a = c.pts?.[0] && P(c.pts[0]);
      const e = E(0);
      if (!a || e?.kind !== "line") return [];
      return [a[0] - (e.a[0] + e.b[0]) / 2, a[1] - (e.a[1] + e.b[1]) / 2];
    }
    case "symmetric": {
      const [a, b, o] = (c.pts ?? []).map(P);
      // About a point (three points, no line): the third is halfway between the other two.
      if (c.pts?.length === 3 && !c.curves?.length) return a && b && o ? [a[0] + b[0] - 2 * o[0], a[1] + b[1] - 2 * o[1]] : [];
      const e = E(0);
      if (!a || !b || e?.kind !== "line") return [];
      const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const d = unit(dirOf(e)!);
      // Midpoint on the line, and a–b perpendicular to it.
      return [distPointLineSigned(m, e.a, e.b), (b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1]];
    }
    case "fix": {
      const a = c.pts?.[0] && P(c.pts[0]);
      return a && c.at ? [a[0] - c.at[0], a[1] - c.at[1]] : [];
    }
    case "pattern": {
      // A copy in a sketch pattern: each of its points is the original's,
      // moved by `at` (or turned round `at` by `value` degrees); sizes the same.
      const o = E(0);
      const k = E(1);
      if (!o || !k || o.kind !== k.kind || !c.at) return [];
      const t = ((c.value ?? 0) * Math.PI) / 180;
      const [cx, cy] = c.at;
      const map = (p: Vec2): Vec2 => (c.turn ? [cx + (p[0] - cx) * Math.cos(t) - (p[1] - cy) * Math.sin(t), cy + (p[0] - cx) * Math.sin(t) + (p[1] - cy) * Math.cos(t)] : [p[0] + cx, p[1] + cy]);
      const out: number[] = [];
      for (const q of pointsOf(o)) {
        const w = pointOf(k, q.p);
        if (!w) return [];
        const m = map(q.at);
        out.push(w[0] - m[0], w[1] - m[1]);
      }
      if ((o.kind === "circle" || o.kind === "polygon") && (k.kind === "circle" || k.kind === "polygon")) out.push(k.radius - o.radius);
      if (o.kind === "ellipse" && k.kind === "ellipse") {
        out.push(k.rx - o.rx, k.ry - o.ry);
        // Which way it leans: a circle's copy has none to follow, an ellipse's has. (The original turned by hand or by
        // a size, its copies stayed as they were. `lean`: the ones of older projects stay as they were saved.)
        if (c.lean) out.push(wrap(k.rotation - o.rotation - (c.turn ? t : 0)) * Math.max(o.rx, o.ry));
      }
      return out;
    }
    case "follow": {
      // A copy made from another curve - its offset, its mirror image: it is that, of the original as it is now.
      // (An offset or a mirrored copy was a curve of its own from the moment it was made: the original given
      // another size - a dimension typed, a variable changed - the copy stayed as it had been.)
      const o = E(0);
      const k = E(1);
      const how = c.how;
      if (!o || !k || !how) return [];
      const want = how.block ? transformEntity(o, blockXf(how.block.base, how.block)) : how.mirror ? transformEntity(o, mirrorXf(how.mirror[0], how.mirror[1])) : how.offset !== undefined ? offsetEntity(o, how.offset) : null;
      if (!want) return [];
      if (how.loose) {
        // A piece of an offset outline: on the original's offset (its ends are its neighbours' business).
        if (want.kind === "line" && k.kind === "line") return [distPointLineSigned(k.a, want.a, want.b), distPointLineSigned(k.b, want.a, want.b)];
        if (want.kind === "arc" && k.kind === "arc") {
          const w = arcFrom3(want.a, want.m, want.b);
          return w ? [k.a, k.m, k.b].map((p) => Math.hypot(p[0] - w.c[0], p[1] - w.c[1]) - w.r) : [];
        }
        return [];
      }
      if (want.kind !== k.kind) return [];
      const out: number[] = [];
      for (const q of pointsOf(want)) {
        const w = pointOf(k, q.p);
        if (!w) return [];
        out.push(w[0] - q.at[0], w[1] - q.at[1]);
      }
      if (want.kind === "arc" && k.kind === "arc") out.push(k.m[0] - want.m[0], k.m[1] - want.m[1]);
      if ((want.kind === "circle" || want.kind === "polygon") && (k.kind === "circle" || k.kind === "polygon")) out.push(k.radius - want.radius);
      if (want.kind === "ellipse" && k.kind === "ellipse") out.push(k.rx - want.rx, k.ry - want.ry, wrap(k.rotation - want.rotation) * Math.max(want.rx, want.ry));
      return out;
    }
    case "distance": {
      if (c.value === undefined) return [];
      // Point to line: perpendicular distance.
      if (c.pts?.length === 1 && c.curves?.length === 1) {
        const p = P(c.pts[0]);
        const l = E(0);
        return p && l?.kind === "line" ? [distPointLine(p, l.a, l.b) - c.value] : [];
      }
      // A closed shape from a line (a face's edge it is held from): the gap between them, square across.
      if (!c.pts?.length && c.curves?.length === 2 && E(0)?.kind === "line" && E(1) && E(1)!.kind !== "line") {
        const l = E(0) as SketchEntity & { kind: "line" };
        const g = gapToLine(E(1)!, l.a, l.b);
        return g ? [g.d - c.value] : [];
      }
      // Line to line: they run the same way, that far apart (the second's middle from the first).
      if (!c.pts?.length && c.curves?.length === 2) {
        const [l, m] = [E(0), E(1)];
        if (l?.kind !== "line" || m?.kind !== "line") return [];
        const [d1, d2] = [dirOf(l), dirOf(m)];
        if (!d1 || !d2) return [];
        const mid: Vec2 = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2];
        const len = Math.hypot(d1[0], d1[1]) || 1;
        // (The turn as a length - the second line's end off the first's way - so it weighs as the distance does.
        // Weighed by both lines' lengths as well, long lines crept towards the distance and never got there: it was
        // refused, as if other constraints were in its way.)
        return [distPointLine(mid, l.a, l.b) - c.value, (d1[0] * d2[1] - d1[1] * d2[0]) / len];
      }
      // Along X or along Y only: a shape's centre (the last point) from a side of the shape round it (its two ends),
      // the side kept square to that axis (else the shape round it would turn a little to meet it).
      if ((c.prop === "x" || c.prop === "y") && c.pts?.length === 3) {
        const [s0, s1, m] = c.pts.map(P);
        const k = c.prop === "x" ? 0 : 1;
        return s0 && s1 && m ? [Math.abs(m[k] - s0[k]) - c.value, s1[k] - s0[k]] : [];
      }
      const [a, b] = (c.pts ?? []).map(P);
      return a && b ? [Math.hypot(a[0] - b[0], a[1] - b[1]) - c.value] : [];
    }
    case "dim": {
      const e = E(0);
      if (!e || !c.prop || c.value === undefined) return [];
      if (c.prop === "angle" && c.curves?.length === 2) {
        const r1 = dirOf(e);
        const r2 = E(1) && dirOf(E(1)!);
        if (!r1 || !r2) return [];
        const d1 = c.rev?.[0] ? [-r1[0], -r1[1]] : r1;
        const d2 = c.rev?.[1] ? [-r2[0], -r2[1]] : r2;
        const ang = Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]);
        // (Either way round will do, the nearer: -30 is 30 the other way round, 270 is 90 the other way. Counted
        // from each way's own target, not as the size of the angle: at 0 and at 180 that has a kink, and lines
        // brought to lie along each other took no other angle after it.)
        // (A size being typed says which way round: over 180 goes on past the straight line, to the other side.)
        const v = (c.value * Math.PI) / 180;
        const s = typedSense?.get(c.id);
        if (s) return [wrap(ang - s * v)];
        return [wrap(Math.abs(ang) - Math.abs(wrap(v)))];
      }
      const s = sizeOf(e, c.prop);
      if (s === null) return [];
      return c.prop === "angle" || c.prop === "turn" ? [wrap(((s - c.value) * Math.PI) / 180)] : [s - c.value];
    }
  }
}

/**
 * What a size measures on the drawing as it is now (a reference size's number; a driving one's, met, is its value).
 * Null: it measures nothing (something it names is gone).
 */
export function measureConstraint(c: SketchConstraint, entities: SketchEntity[] | Lookup): number | null {
  if ((c.type !== "dim" && c.type !== "distance") || c.value === undefined) return null;
  let get: Lookup;
  if (Array.isArray(entities)) {
    const m = new Map(entities.map((e) => [e.id, e]));
    get = (id) => m.get(id);
  } else get = entities;
  const r = residuals({ ...c, ref: undefined }, get);
  if (!r.length || !Number.isFinite(r[0])) return null;
  const angle = c.prop === "angle" || c.prop === "turn";
  return angle ? c.value + (r[0] * 180) / Math.PI : c.value + r[0];
}

/** While a typed angle is being taken: which way round each such angle is measured (see `sense`). */
let typedSense: Map<string, 1 | -1> | null = null;

function wrap(a: number): number {
  // A whole number of turns off at once: taken off one turn at a time, an angle typed as 1000000000 degrees took
  // millions of steps each time it was looked at, and the sketch hung for seconds.
  if (Math.abs(a) > 8 * Math.PI) a %= 2 * Math.PI;
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function centreOf(e: SketchEntity): Vec2 | null {
  if (e.kind === "circle" || e.kind === "ellipse" || e.kind === "rect" || e.kind === "polygon") return e.center;
  return roundOf(e)?.c ?? null;
}

function distPointLine(p: Vec2, a: Vec2, b: Vec2): number {
  return Math.abs(distPointLineSigned(p, a, b));
}

/**
 * How far a closed shape is from a line's way, square across, on the side its middle is on: from the line to the
 * shape's nearest point (`at`). A shape held from a face's edge by a distance (see edgeGaps.ts). Null: not a shape
 * this is worked out for.
 */
export function gapToLine(e: SketchEntity, a: Vec2, b: Vec2): { d: number; at: Vec2 } | null {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (!(L > 1e-12)) return null;
  const n: Vec2 = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  const sd = (p: Vec2) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1];
  const pts: Vec2[] =
    e.kind === "rect" || e.kind === "polygon" ? entityCorners(e) : e.kind === "polyline" ? e.points : e.kind === "spline" ? entityPolylines(e).flat() : [];
  const mid: Vec2 | null = centreOf(e) ?? (pts.length ? [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length] : null);
  if (!mid) return null;
  const s = sd(mid) < 0 ? -1 : 1;
  if (e.kind === "circle") return { d: s * sd(e.center) - e.radius, at: [e.center[0] - s * n[0] * e.radius, e.center[1] - s * n[1] * e.radius] };
  if (e.kind === "ellipse") {
    if (e.sweep !== undefined) return null;
    const u: Vec2 = [Math.cos(e.rotation), Math.sin(e.rotation)];
    const v: Vec2 = [-u[1], u[0]];
    // Its furthest point towards the line.
    const w: Vec2 = [-s * n[0], -s * n[1]];
    const t = Math.atan2(e.ry * (w[0] * v[0] + w[1] * v[1]), e.rx * (w[0] * u[0] + w[1] * u[1]));
    const at: Vec2 = [e.center[0] + e.rx * Math.cos(t) * u[0] + e.ry * Math.sin(t) * v[0], e.center[1] + e.rx * Math.cos(t) * u[1] + e.ry * Math.sin(t) * v[1]];
    return { d: s * sd(at), at };
  }
  if (!pts.length) return null;
  let best = pts[0];
  for (const p of pts) if (s * sd(p) < s * sd(best)) best = p;
  return { d: s * sd(best), at: best };
}

function distPointLineSigned(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / l;
}

function distToEntity(p: Vec2, e: SketchEntity): number[] {
  if (e.kind === "line") return [distPointLineSigned(p, e.a, e.b)];
  const r = roundOf(e);
  if (r) return [Math.hypot(p[0] - r.c[0], p[1] - r.c[1]) - r.r];
  if (e.kind === "ellipse") {
    // In the ellipse's own frame, how far out the point is as a share of the way to it (1: on it).
    const dx = p[0] - e.center[0];
    const dy = p[1] - e.center[1];
    const cs = Math.cos(e.rotation);
    const sn = Math.sin(e.rotation);
    const k = Math.hypot((dx * cs + dy * sn) / Math.max(e.rx, 1e-12), (-dx * sn + dy * cs) / Math.max(e.ry, 1e-12));
    return [(k - 1) * Math.min(e.rx, e.ry)];
  }
  // A rectangle, a polygon, a polyline, a spline: from the nearest place on it (a spline: as it is drawn) to the
  // point, across and up. Two numbers that change evenly as the point goes round a corner, so it gets there from
  // anywhere and the last of the way is not crept. (It was 0 for all of these: a point "put on" a rectangle's edge
  // was taken and stayed where it was.)
  const runs: Vec2[][] = e.kind === "rect" || e.kind === "polygon" ? [closedRun(entityCorners(e))] : e.kind === "polyline" ? [e.closed ? closedRun(e.points) : e.points] : entityPolylines(e);
  let best = Infinity;
  let out = [0, 0];
  for (const run of runs)
    for (let i = 0; i + 1 < run.length; i++) {
      const a = run[i];
      const b = run[i + 1];
      const ux = b[0] - a[0];
      const uy = b[1] - a[1];
      const l2 = ux * ux + uy * uy;
      if (l2 < 1e-24) continue;
      const s = ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / l2;
      const c = Math.max(0, Math.min(1, s));
      const vx = p[0] - a[0] - c * ux;
      const vy = p[1] - a[1] - c * uy;
      const d = Math.hypot(vx, vy);
      if (d >= best) continue;
      best = d;
      out = [vx, vy];
    }
  return out;
}

function closedRun(pts: Vec2[]): Vec2[] {
  return pts.length ? [...pts, pts[0]] : pts;
}

// ------------------------------------------------------------------ solver

/** How the id of a curve that follows a body's edge begins: it is where that edge is, and nothing in the sketch moves it. */
export const LINKED = "ref-";

export interface SolveOptions {
  /** Points to pull towards a target (dragging), with a strong weight. */
  drag?: { ref: PointRef; to: Vec2 }[];
  /** Entities that must not move (e.g. the face outline). */
  fixed?: Set<string>;
  /** Time it may take (ms); past it, what it has is the answer (and likely not met). */
  budget?: number;
  /**
   * A saved sketch opened or built again, not edited: met as the solver of earlier versions measured it counts as met,
   * so it is kept exactly as saved. (A path whose tangent joins an earlier version left a hair off was made exact on
   * opening, moving points by up to 0.001 mm and changing the part a little. Edited, it is made exact.)
   */
  kept?: boolean;
}

export interface SolveResult {
  entities: SketchEntity[];
  /** Largest remaining residual (≈0 when every constraint is met). */
  error: number;
  ok: boolean;
}

/**
 * Solve constraints; returns updated entities (unchanged ones are kept).
 * Groups of curves that no constraint links are solved apart (a sketch of
 * twenty rectangles is twenty small problems, not one big one), and a group
 * whose constraints are already met, with nothing dragged in it, isn't touched.
 */
export function solve(entities: SketchEntity[], constraints: SketchConstraint[], opts: SolveOptions = {}): SolveResult {
  const held = entities.filter((e) => e.id.startsWith(LINKED));
  if (held.length) opts = { ...opts, fixed: new Set([...(opts.fixed ?? []), ...held.map((e) => e.id)]) };
  const ids = new Set(entities.map((e) => e.id));
  const live = constraints.filter((c) => refsOf(c).every((id) => ids.has(id)));
  const drags = opts.drag ?? [];
  if (!live.length && !drags.length) return { entities, error: 0, ok: true };
  // Union–find over curves linked by a constraint (fixed curves don't link: they don't move).
  const parent = new Map<string, string>();
  const find = (a: string): string => {
    let r = a;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    parent.set(a, r);
    return r;
  };
  const join = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const moving = (id: string) => !opts.fixed?.has(id);
  for (const c of live) {
    const r = refsOf(c).filter(moving);
    for (const id of r) find(id);
    for (let i = 1; i < r.length; i++) join(r[0], r[i]);
  }
  for (const d of drags) if (moving(d.ref.e)) find(d.ref.e);
  const groups = new Map<string, { cs: SketchConstraint[]; drag: typeof drags }>();
  const groupOf = (root: string) => {
    let g = groups.get(root);
    if (!g) groups.set(root, (g = { cs: [], drag: [] }));
    return g;
  };
  // Constraints on nothing that may move: either already met, or they can't be.
  const stuck: SketchConstraint[] = [];
  for (const c of live) {
    const r = refsOf(c).filter(moving);
    if (r.length) groupOf(find(r[0])).cs.push(c);
    else stuck.push(c);
  }
  for (const d of drags) if (moving(d.ref.e)) groupOf(find(d.ref.e)).drag.push(d);
  if (groups.size <= 1 && !stuck.length) return solveGroup(entities, live, opts);
  const byId = new Map(entities.map((e) => [e.id, e]));
  let error = constraintError(entities, stuck);
  let ok = error < 1e-9 * Math.max(1, ...entities.flatMap((e) => pointsOf(e).map((p) => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1])))));
  for (const g of groups.values()) {
    if (!g.drag.length && constraintError(entities, g.cs) < 1e-12) continue;
    const need = new Set<string>([...g.cs.flatMap(refsOf), ...g.drag.map((d) => d.ref.e)]);
    const r = solveGroup(entities.filter((e) => need.has(e.id)), g.cs, { ...opts, drag: g.drag });
    for (const e of r.entities) byId.set(e.id, e);
    error = Math.max(error, r.error);
    ok &&= r.ok;
  }
  return { entities: entities.map((e) => byId.get(e.id) ?? e), error, ok };
}

/**
 * Tangent constraints whose two curves are also joined end to end (a Coincident on an end of each), while a group is
 * being solved: the end each is measured at (see residuals).
 */
const tangentAt = new Map<SketchConstraint, PointRef>();

function solveGroup(entities: SketchEntity[], live: SketchConstraint[], opts: SolveOptions): SolveResult {
  if (!live.length && !opts.drag?.length) return { entities, error: 0, ok: true };
  const moves = (id: string) => !opts.fixed?.has(id) && (live.some((c) => refsOf(c).includes(id)) || !!opts.drag?.some((d) => d.ref.e === id));
  const scale = Math.max(1, ...entities.filter((e) => moves(e.id)).flatMap((e) => params(e).map(Math.abs)));
  // A line or arc tangent to an arc it is joined to end to end: measured at that end, as the turn between the two
  // there. As the gap between the line and the circle, it grows only with the square of that turn, so the solver
  // stopped short: a hook's bend was left 0.0006 mm off its line and every later solve moved it again.
  const joins = (ents: SketchEntity[]) => {
    const byId = new Map(ents.map((e) => [e.id, e]));
    const out = new Map<SketchConstraint, PointRef>();
    for (const c of live) {
      if (c.type !== "tangent" || c.curves?.length !== 2) continue;
      const [e1, e2] = c.curves.map((id) => byId.get(id));
      if (!e1 || !e2 || !((e1.kind === "line" || e1.kind === "arc") && e2.kind === "arc") && !(e1.kind === "arc" && e2.kind === "line")) continue;
      const end = (p: PointRef | undefined, e: SketchEntity) => !!p && p.e === e.id && (p.p === "a" || p.p === "b");
      const k = live.find((k) => k.type === "coincident" && k.pts?.length === 2 && ((end(k.pts[0], e1) && end(k.pts[1], e2)) || (end(k.pts[0], e2) && end(k.pts[1], e1))));
      if (!k) continue;
      const at = k.pts!.find((p) => byId.get(p.e)?.kind === "arc")!;
      if (e1.kind === "arc" && e2.kind === "arc" && c.inner !== undefined) {
        // (Two arcs: only kept the way round they were put on, one inside the other or not.)
        const p = pointOf(byId.get(at.e)!, at.p);
        const [r1, r2] = [roundOf(e1), roundOf(e2)];
        if (!p || !r1 || !r2 || (p[0] - r1.c[0]) * (p[0] - r2.c[0]) + (p[1] - r1.c[1]) * (p[1] - r2.c[1]) > 0 !== c.inner) continue;
      }
      out.set(c, at);
    }
    return out;
  };
  const exact = (ents: SketchEntity[], j: Map<SketchConstraint, PointRef>) => {
    for (const [c, at] of j) tangentAt.set(c, at);
    try {
      return constraintError(ents, live);
    } finally {
      tangentAt.clear();
    }
  };
  // Met already: left exactly as it is. Solved again, the numbers moved in their last digits every time (a tangent
  // line and arc crept a millionth of a mm per solve), so Undo, Redo and opening the project changed the sketch.
  // (Joined tangents measured by their turn: by the gap alone, a line meeting an arc a quarter of a degree off
  // its tangent counted as met in a sketch some 60 mm across, and the kink stayed.)
  if (!opts.drag?.length) {
    const e0 = constraintError(entities, live);
    if (e0 < 1e-6 * scale && (opts.kept || exact(entities, joins(entities)) < 1e-6 * scale)) return { entities, error: e0, ok: true };
  }
  const r = solveGroupNow(entities, live, opts);
  if (!r.ok) return r;
  // Then the joined tangents made exact, from that answer. (Measured so from the start, the solver found its way
  // to joins folded back on themselves: a slot given a bigger end round came out with two spikes, or was refused.)
  const j = joins(r.entities);
  // (While a point is dragged, a join already as near as is taken is left for the solve when it is let go: made exact
  // on every frame as well, a drag of a sketch of three linked outlines took 25 ms a frame instead of 8 - it fell
  // behind the finger. Further off than that, it is made exact on the frame too, as before.)
  if (!j.size || exact(r.entities, j) < (opts.drag?.length ? 1e-6 : 1e-10) * scale) return r;
  // (Not from an arc squeezed to a point: Tangent says nothing about one, and made round again it slipped past the
  // check that no curve vanishes. A slot's end round made small again came out a speck with a spike.)
  const round = new Map(r.entities.map((e) => [e.id, e]));
  if ([...j.keys()].some((c) => c.curves!.some((id) => round.get(id)?.kind === "arc" && !roundOf(round.get(id)!)))) return r;
  for (const [c, at] of j) tangentAt.set(c, at);
  let p: SolveResult;
  try {
    p = solveGroupNow(r.entities, live, { ...opts, drag: undefined });
  } finally {
    tangentAt.clear();
  }
  const error = constraintError(p.entities, live);
  // (Nor one that makes a curve much bigger or smaller: an arc squeezed to a speck, blown up to a speck a little
  // bigger, slipped past the check that no curve vanishes.)
  const near = p.entities.every((e) => {
    const [a, b] = [curveSize(round.get(e.id) ?? e), curveSize(e)];
    return b <= 2 * a && a <= 2 * b;
  });
  if (error < 1e-6 * scale && exact(p.entities, j) < 1e-6 * scale && near && sameTurns(turnsOf(round, live), turnsOf(new Map(p.entities.map((e) => [e.id, e])), live))) return { ...p, error, ok: true };
  // (Not to be had: met only by the gap, a join kinked by a fifth of a degree. A slot's end round typed 1% bigger
  // while the far end was held was taken so, the other side of the slot left crooked.)
  return exact(r.entities, j) < 1e-6 * scale ? r : { ...r, ok: false };
}

function solveGroupNow(entities: SketchEntity[], live: SketchConstraint[], opts: SolveOptions): SolveResult {
  // Only entities that take part move; everything else is left as is.
  const involved = new Set<string>(live.flatMap(refsOf));
  for (const d of opts.drag ?? []) involved.add(d.ref.e);
  for (const id of opts.fixed ?? []) involved.delete(id);
  const movers = entities.filter((e) => involved.has(e.id));
  const offsets: number[] = [];
  const counts: number[] = [];
  // How much each parameter's change counts in the pull towards the start: in
  // lengths, so turning an arc by an angle costs what its ends travel (else
  // arcs would spin round freely instead of the sketch keeping its shape).
  const per: number[] = [];
  const x0: number[] = [];
  for (const e of movers) {
    const p = params(e);
    offsets.push(x0.length);
    counts.push(p.length);
    per.push(...pullScale(e, p, opts.drag?.length ? 1 : STIFF));
    x0.push(...p);
  }
  // A line asked to lie a way it is far from (Vertical on one nearly level; an angle 130 degrees off): turned there
  // about its middle first, its length kept. Left to the steps alone it got there by shrinking - shorter is the
  // shortest way to "upright" - and a line given a far angle ended a speck.
  if (!opts.drag?.length) {
    const at = new Map(movers.map((e, i) => [e.id, i]));
    for (const c of live) {
      // (The angle between two lines too: typed again from 45 to 135, or changed by a variable, the free line was met
      // by shrinking it to a speck at the corner.)
      const between = c.type === "dim" && c.prop === "angle" && c.curves?.length === 2 && c.value !== undefined;
      const pair = ((c.type === "parallel" || c.type === "perpendicular" || c.type === "collinear") && c.curves?.length === 2) || between;
      // (Parallel, Perpendicular: the second line is the one turned - the first if only that one may move.)
      const which = pair ? (at.has(c.curves![1]) ? 1 : 0) : 0;
      const i = (pair || c.curves?.length === 1) && !c.pts?.length ? at.get(c.curves![which]) : undefined;
      const e = i === undefined ? undefined : movers[i];
      if (i === undefined || e?.kind !== "line") continue;
      const now = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]);
      let want: number | null = null;
      if (pair) {
        const o = entities.find((x) => x.id === c.curves![1 - which]);
        if (o?.kind !== "line") continue;
        const base = Math.atan2(o.b[1] - o.a[1], o.b[0] - o.a[0]) + (c.type === "perpendicular" ? Math.PI / 2 : 0);
        if (between) {
          // Measured along each line's way (`rev`: from its b end): the turned line's way that far round from the
          // other's, on the side nearer where it is.
          const from = base + (c.rev?.[1 - which] ? Math.PI : 0);
          const own = c.rev?.[which] ? Math.PI : 0;
          const v = (c.value! * Math.PI) / 180;
          const [p, q] = [from + v - own, from - v - own];
          const s = typedSense?.get(c.id);
          want = s ? (s * (which === 1 ? 1 : -1) > 0 ? p : q) : Math.abs(wrap(p - now)) <= Math.abs(wrap(q - now)) ? p : q;
        }
        // (Either way along it will do: the nearer.)
        else want = Math.abs(wrap(base - now)) <= Math.PI / 2 ? base : base + Math.PI;
      }
      if (c.type === "dim" && c.prop === "angle" && c.value !== undefined && !between) want = (c.value * Math.PI) / 180;
      else if (c.type === "horizontal") want = Math.abs(wrap(now)) < Math.PI / 2 ? 0 : Math.PI;
      else if (c.type === "vertical") want = wrap(now) > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (want === null) continue;
      // An angle between two lines, Parallel or Perpendicular: turned round its end that is tied (joined at the
      // corner), when only one is - turned round its middle, the join pulled that end back and the line came out
      // shorter (or the other line was stretched). Then turned even when it is near, as the steps alone shrink it too.
      const tied = (p: "a" | "b") => live.some((k) => k.type !== "dim" && !!k.pts?.some((q) => q.e === e.id && q.p === p));
      const pivot = pair && tied("a") !== tied("b") ? (tied("a") ? -1 : 1) : 0;
      if (!pivot && Math.abs(wrap(want - now)) < Math.PI / 6) continue;
      const o = offsets[i];
      const mx = (e.a[0] + e.b[0]) / 2;
      const my = (e.a[1] + e.b[1]) / 2;
      const h = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / 2;
      const [px, py] = [mx + pivot * h * Math.cos(now), my + pivot * h * Math.sin(now)];
      x0[o] = px - (1 + pivot) * h * Math.cos(want);
      x0[o + 1] = py - (1 + pivot) * h * Math.sin(want);
      x0[o + 2] = px + (1 - pivot) * h * Math.cos(want);
      x0[o + 3] = py + (1 - pivot) * h * Math.sin(want);
    }
  }
  const byId = new Map(entities.map((e) => [e.id, e]));
  const build = (x: number[]) => {
    const m = new Map(byId);
    movers.forEach((e, i) => m.set(e.id, withParams(e, x.slice(offsets[i], offsets[i] + counts[i]))));
    return m;
  };
  const scale = Math.max(1, ...x0.map(Math.abs));
  const drags = opts.drag ?? [];
  // Which constraints (and drags) each moving entity takes part in: nudging one
  // parameter only changes those rows, so the Jacobian is built from just them.
  const moverOf = new Map(movers.map((e, i) => [e.id, i]));
  const usedBy: number[][] = movers.map(() => []);
  live.forEach((c, ci) => {
    for (const id of new Set(refsOf(c))) {
      const i = moverOf.get(id);
      if (i !== undefined) usedBy[i].push(ci);
    }
  });
  const dragsOf: number[][] = movers.map(() => []);
  drags.forEach((d, di) => {
    const i = moverOf.get(d.ref.e);
    if (i !== undefined) dragsOf[i].push(di);
  });

  /** Residuals, laid out per constraint then per drag (rows found from the start). */
  const evalAll = (m: Map<string, SketchEntity>, withDrag: boolean) => {
    const get = (id: string) => m.get(id);
    const parts = live.map((c) => residuals(c, get));
    const dr = withDrag ? drags.map((d) => dragRes(m, d)) : [];
    return { parts, dr };
  };
  const dragRes = (m: Map<string, SketchEntity>, d: { ref: PointRef; to: Vec2 }) => {
    const e = m.get(d.ref.e);
    const p = e && pointOf(e, d.ref.p);
    // The drag target is "soft but strong": constraints still win where they conflict.
    return p ? [(p[0] - d.to[0]) * 0.3, (p[1] - d.to[1]) * 0.3] : [0, 0];
  };
  const errorAt = (x: number[]) => {
    let worst = 0;
    for (const r of evalAll(build(x), false).parts) for (const v of r) worst = Math.max(worst, Number.isFinite(v) ? Math.abs(v) : Infinity);
    return worst;
  };
  const start = evalAll(build(x0), true);
  // A drag frame must keep up with the finger; a typed value can take a moment.
  const deadline = performance.now() + (opts.budget ?? (drags.length ? 40 : 800));
  /** Fraction of the step dx that keeps every arc's change within about its size. */
  const stepLimit = (x: number[], dx: number[]) => {
    let f = 1;
    movers.forEach((e, i) => {
      const o = offsets[i];
      if (e.kind === "arc" && counts[i] === 5) {
        const r = Math.max(Math.abs(x[o + 2]), Math.abs(x0[o + 2]));
        const move = Math.max(Math.abs(dx[o]), Math.abs(dx[o + 1]), Math.abs(dx[o + 2]));
        if (move > 0.5 * r) f = Math.min(f, (0.5 * r) / move);
        const turn = Math.max(Math.abs(dx[o + 3]), Math.abs(dx[o + 4]));
        if (turn > 0.5) f = Math.min(f, 0.5 / turn);
      } else if (e.kind === "ellipse" || e.kind === "rect") {
        const turn = Math.abs(dx[o + 4]);
        if (turn > 0.5) f = Math.min(f, 0.5 / turn);
      } else if (e.kind === "polygon") {
        const turn = Math.abs(dx[o + 3]);
        if (turn > 0.5) f = Math.min(f, 0.5 / turn);
      }
    });
    return f;
  };
  const run = (t: number, from: number[]) => {
    let xs = from;
    // On the way (t < 1) near enough is fine; only the end must be exact.
    const it = t < 1 ? 25 : 40;
    if (drags.length) {
      // Pulled towards the pointer (smallest change elsewhere), then put exactly
      // back on the constraints: the target only says where to go, they always win.
      // (The pull pass only has to get near: once a step gains next to nothing
      // it stops - it used to run all 30 steps every frame, as the pull never
      // reaches zero; the exact pass stops once the constraints are met.)
      xs = lm(xs, 1e-7, true, t, Math.min(30, it), 1e-6, false, 1e-7);
      xs = lm(xs, 1e-8, false, t, it, 1e-10, true, 1e-9);
    } else {
      // A noticeable pull first (smallest change), then almost none (exact constraints).
      xs = lm(xs, 1e-3, false, t, Math.min(30, it));
      xs = lm(xs, 1e-8, false, t, it);
    }
    return xs;
  };
  const t0 = turnsOf(build(x0), live);
  /**
   * The change made in small steps (each from the last), smaller wherever one
   * would flip a corner or arc; one that flips even when tiny is a flip the
   * change really needs. Null if it doesn't get all the way.
   */
  const gradually = (dt0: number, most: number): number[] | null => {
    let xc = x0;
    let t = 0;
    let dt = dt0;
    let turns = t0;
    for (let runs = 0; t < 1 && runs < most && performance.now() < deadline; runs++) {
      const tn = Math.min(1, t + dt);
      const xn = run(tn, xc);
      const tu = turnsOf(build(xn), live);
      if (!sameTurns(turns, tu) && dt > 1 / 256) {
        dt /= 2;
        continue;
      }
      xc = xn;
      t = tn;
      turns = tu;
      dt = Math.min(dt0, dt * 2);
    }
    return t >= 1 ? xc : null;
  };
  const tol = 1e-6 * Math.max(1, scale);
  let xs = run(1, x0);
  // A change can land on a flipped solution (a corner folded the other way, an
  // arc turned inside out); made in small steps it keeps its shape: redo it so.
  // (Not while dragging: each frame goes on from the last, so a flip there is
  // the pointer's doing - and a frame must stay quick.)
  if (!drags.length && !sameTurns(t0, turnsOf(build(xs), live))) {
    const xg = gradually(1 / 16, 60);
    if (xg && errorAt(xg) <= Math.max(errorAt(xs), tol)) xs = xg;
  }
  // Float noise off the answer (a height typed as 93 solved to 92.999999999999,
  // then shown, saved and built so): each value a hair off a clean one is put
  // on it, when that keeps the constraints as well met.
  if (!drags.length) {
    const clean = xs.map((v) => {
      const r = Math.round(v * 1e9) / 1e9;
      return r !== v && Math.abs(r - v) < 1e-10 * Math.max(1, Math.abs(v)) ? r : v;
    });
    if (clean.some((v, i) => v !== xs[i]) && errorAt(clean) <= Math.max(errorAt(xs), tol)) xs = clean;
  }
  const m = build(xs);
  const error = errorAt(xs);
  return { entities: entities.map((e) => m.get(e.id) ?? e), error, ok: error < 1e-6 * Math.max(1, scale) };

  /**
   * Levenberg–Marquardt from `from`. `t` < 1 asks for only that part of the
   * way (the rest of the starting residuals is left), for stepping gradually.
   */
  function lm(from: number[], weight: number, withDrag: boolean, t: number, maxIt: number, minGain = 1e-10, untilMet = false, lambda0 = 1e-3): number[] {
    const keep = 1 - t;
    const flat = (ev: { parts: number[][]; dr: number[][] }) => {
      const out: number[] = [];
      ev.parts.forEach((r, ci) => {
        const s0 = start.parts[ci];
        for (let k = 0; k < r.length; k++) out.push(r[k] - (keep && s0.length === r.length ? s0[k] * keep : 0));
      });
      ev.dr.forEach((r, di) => {
        const s0 = start.dr[di];
        out.push(r[0] - s0[0] * keep, r[1] - s0[1] * keep);
      });
      return out;
    };
    const R = (x: number[]) => {
      const out = flat(evalAll(build(x), withDrag));
      // Weak pull towards the start: picks the smallest change for free directions.
      for (let i = 0; i < x.length; i++) out.push((x[i] - from[i]) * weight * per[i]);
      return out;
    };
    let x = from.slice();
    let m = build(x);
    let ev = evalAll(m, withDrag);
    let r = R(x);
    let cost = dot(r, r);
    // (Starting next to the answer - the exact pass of a drag - hardly any
    // damping: Gauss-Newton gets there in a step or two, damped it crept.)
    let lambda = lambda0;
    const n = x.length;
    let extra = 0;
    for (let it = 0; it < maxIt + extra && cost > 1e-24 && performance.now() < deadline; it++) {
      // Row where each constraint's / drag's residuals start.
      const rowC: number[] = [];
      let row = 0;
      for (const p of ev.parts) {
        rowC.push(row);
        row += p.length;
      }
      const rowD = ev.dr.map((_, di) => row + di * 2);
      const nRes = r.length;
      // Numeric Jacobian, column by column, from only the rows that parameter
      // touches - kept as the few non-zeros of each row.
      const rows: { j: number; v: number }[][] = Array.from({ length: nRes }, () => []);
      const get = (id: string) => m.get(id);
      for (let i = 0; i < movers.length; i++) {
        const id = movers[i].id;
        const was = m.get(id)!;
        const base = x.slice(offsets[i], offsets[i] + counts[i]);
        for (let k = 0; k < counts[i]; k++) {
          const j = offsets[i] + k;
          const h = 1e-6 * Math.max(1, Math.abs(x[j]), scale * 1e-3);
          const pert = base.slice();
          pert[k] += h;
          m.set(id, withParams(movers[i], pert));
          for (const ci of usedBy[i]) {
            const rp = residuals(live[ci], get);
            const r0 = ev.parts[ci];
            if (rp.length !== r0.length) continue;
            for (let q = 0; q < rp.length; q++) {
              const v = (rp[q] - r0[q]) / h;
              if (v !== 0) rows[rowC[ci] + q].push({ j, v });
            }
          }
          if (withDrag)
            for (const di of dragsOf[i]) {
              const rp = dragRes(m, drags[di]);
              const r0 = ev.dr[di];
              const v0 = (rp[0] - r0[0]) / h;
              const v1 = (rp[1] - r0[1]) / h;
              if (v0 !== 0) rows[rowD[di]].push({ j, v: v0 });
              if (v1 !== 0) rows[rowD[di] + 1].push({ j, v: v1 });
            }
          rows[nRes - n + j].push({ j, v: weight * per[j] });
        }
        m.set(id, was);
      }
      // (JᵀJ + λ diag) dx = -Jᵀ r, from those non-zeros (each residual depends
      // on a handful of parameters), not the whole matrix.
      const A: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
      const g = new Array(n).fill(0);
      for (let i = 0; i < nRes; i++) {
        const row = rows[i];
        const ri = r[i];
        for (let p = 0; p < row.length; p++) {
          const { j: a, v: va } = row[p];
          g[a] -= va * ri;
          const Aa = A[a];
          for (let q = p; q < row.length; q++) Aa[row[q].j] += va * row[q].v;
        }
      }
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) A[b][a] = A[a][b];
      let improved = false;
      let gain = 0;
      // Damped the same in every direction (each parameter in its own length): the step is then the shortest one
      // that does it. Damped by each parameter's own share (Marquardt's way), a sketch with room to spare - most
      // are - stepped furthest in the direction that helped least: a line given a length drew its ends together
      // sideways until it stood upright, and stopped there, the length not met.
      let mean = 0;
      for (let i = 0; i < n; i++) mean += A[i][i] / (per[i] * per[i]);
      mean = mean / Math.max(1, n) || 1;
      for (let tries = 0; tries < 8; tries++) {
        const diag = A.map((rowA, i) => rowA[i] + lambda * mean * per[i] * per[i] + 1e-12);
        let dx = solveSPD(A, diag, g);
        if (!dx) {
          const M = A.map((rowA, i) => rowA.map((v, j) => (i === j ? diag[i] : v)));
          dx = solveLinear(M, g);
        }
        if (!dx) {
          lambda *= 10;
          continue;
        }
        // Curved things are only near-linear within about their own size: a
        // longer step would land somewhere arbitrary (folded, inside out).
        const f = stepLimit(x, dx);
        if (f < 1) {
          for (let i = 0; i < n; i++) dx[i] *= f;
          if (tries === 0) extra = Math.min(extra + 1, 160);
        }
        const xn = x.map((v, i) => v + dx[i]);
        const rn = R(xn);
        const cn = dot(rn, rn);
        if (cn < cost) {
          gain = (cost - cn) / cost;
          x = xn;
          r = rn;
          cost = cn;
          m = build(x);
          ev = evalAll(m, withDrag);
          lambda = Math.max(1e-9, lambda / 3);
          improved = true;
          break;
        }
        lambda *= 10;
      }
      // Done: nothing left to gain.
      if (!improved || gain < minGain) break;
      // Exact pass of a drag: the constraints are met (far inside what counts as
      // solved) - the tiny pull left doesn't need more steps.
      if (untilMet && t >= 1) {
        let worst = 0;
        for (const rr of ev.parts) for (const v of rr) worst = Math.max(worst, Math.abs(v));
        if (worst < tol * 1e-4) break;
      }
    }
    return x;
  }
}

/** Which way each joined corner of two lines turns, and each arc: a flip changes a sign. */
function turnsOf(m: Map<string, SketchEntity>, cs: SketchConstraint[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of m.values()) {
    if (e.kind !== "arc") continue;
    const a = arcFrom3(e.a, e.m, e.b);
    if (a) out.set(e.id, Math.sign(a.sweep));
  }
  // Corners: two lines joined end to end (by a coincident constraint). Legs
  // that are next to nothing don't count - they can tip either way.
  let size = 0;
  for (const e of m.values()) if (e.kind === "line") size = Math.max(size, Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]));
  for (const c of cs) {
    if (c.type !== "coincident" || c.pts?.length !== 2) continue;
    const [p, q] = c.pts;
    const l1 = m.get(p.e);
    const l2 = m.get(q.e);
    if (l1?.kind !== "line" || l2?.kind !== "line" || l1 === l2 || (p.p !== "a" && p.p !== "b") || (q.p !== "a" && q.p !== "b")) continue;
    const o = p.p === "a" ? l1.a : l1.b;
    const u = p.p === "a" ? l1.b : l1.a;
    const v = q.p === "a" ? l2.b : l2.a;
    const lu = Math.hypot(u[0] - o[0], u[1] - o[1]);
    const lv = Math.hypot(v[0] - o[0], v[1] - o[1]);
    if (lu < size * 1e-4 || lv < size * 1e-4) continue;
    const cr = (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0]);
    // Straight-through or folded flat: no clear side.
    if (Math.abs(cr) > lu * lv * 0.02) out.set(c.id, Math.sign(cr));
  }
  return out;
}

function sameTurns(a: Map<string, number>, b: Map<string, number>): boolean {
  for (const [k, v] of a) {
    const w = b.get(k);
    if (w !== undefined && w !== v) return false;
  }
  return true;
}

/** Entity ids a constraint refers to. */
/**
 * Which curves the constraints hold completely - nothing about them can
 * change without breaking one (a sketch drawn green there) - and whether that's
 * all of them. From the rank of the constraints' Jacobian: a parameter is held
 * when no free direction of the system moves it. Null for a sketch too big
 * to work it out quickly.
 */
export function definedCurves(entities: SketchEntity[], constraints: SketchConstraint[]): { defined: Set<string>; all: boolean; free: number } | null {
  const ids = new Set(entities.map((e) => e.id));
  const live = constraints.filter((c) => refsOf(c).every((id) => ids.has(id)));
  // Curves that follow a body's edge are where the edge is: held already.
  const movers = entities.filter((e) => !e.id.startsWith(LINKED));
  const offsets: number[] = [];
  const counts: number[] = [];
  const x0: number[] = [];
  for (const e of movers) {
    const p = params(e);
    offsets.push(x0.length);
    counts.push(p.length);
    x0.push(...p);
  }
  const n = x0.length;
  const linked = new Set(entities.filter((e) => e.id.startsWith(LINKED)).map((e) => e.id));
  if (!n) return { defined: linked, all: true, free: 0 };
  if (n > 300) return null;
  const byId = new Map(entities.map((e) => [e.id, e]));
  const at = (id: string) => byId.get(id);
  const rowStart: number[] = [];
  let m = 0;
  for (const c of live) {
    rowStart.push(m);
    m += residuals(c, at).length;
  }
  const J: Float64Array[] = Array.from({ length: m }, () => new Float64Array(n));
  const moverOf = new Map(movers.map((e, i) => [e.id, i]));
  const usedBy: number[][] = movers.map(() => []);
  live.forEach((c, ci) => {
    for (const id of new Set(refsOf(c))) {
      const i = moverOf.get(id);
      if (i !== undefined) usedBy[i].push(ci);
    }
  });
  let big = 0;
  movers.forEach((e, i) => {
    const xs = x0.slice(offsets[i], offsets[i] + counts[i]);
    for (let k = 0; k < counts[i]; k++) {
      const j = offsets[i] + k;
      const h = 1e-6 * Math.max(1, Math.abs(xs[k]));
      const up = xs.slice();
      const down = xs.slice();
      up[k] += h;
      down[k] -= h;
      const ep = withParams(e, up);
      const em = withParams(e, down);
      for (const ci of usedBy[i]) {
        const rp = residuals(live[ci], (id) => (id === e.id ? ep : byId.get(id)));
        const rm = residuals(live[ci], (id) => (id === e.id ? em : byId.get(id)));
        for (let r = 0; r < rp.length; r++) {
          const v = (rp[r] - rm[r]) / (2 * h);
          if (Number.isFinite(v)) {
            J[rowStart[ci] + r][j] = v;
            big = Math.max(big, Math.abs(v));
          }
        }
      }
    }
  });
  // Reduced row echelon form; the columns without a pivot are free directions.
  const tol = 1e-7 * Math.max(1, big);
  const pivotRow = new Int32Array(n).fill(-1);
  let row = 0;
  for (let col = 0; col < n && row < m; col++) {
    let p = row;
    for (let r = row + 1; r < m; r++) if (Math.abs(J[r][col]) > Math.abs(J[p][col])) p = r;
    if (Math.abs(J[p][col]) < tol) continue;
    [J[row], J[p]] = [J[p], J[row]];
    const R = J[row];
    const d = R[col];
    for (let c = col; c < n; c++) R[c] /= d;
    for (let r = 0; r < m; r++) {
      if (r === row) continue;
      const f = J[r][col];
      if (Math.abs(f) < 1e-15) continue;
      const Rr = J[r];
      for (let c = col; c < n; c++) Rr[c] -= f * R[c];
    }
    pivotRow[col] = row++;
  }
  const free: number[] = [];
  for (let j = 0; j < n; j++) if (pivotRow[j] < 0) free.push(j);
  // A pivot parameter is held when no free direction moves it.
  const held = (j: number) => pivotRow[j] >= 0 && free.every((f) => Math.abs(J[pivotRow[j]][f]) < 1e-6);
  const defined = new Set(linked);
  movers.forEach((e, i) => {
    let ok = true;
    for (let k = 0; k < counts[i] && ok; k++) ok = held(offsets[i] + k);
    if (ok) defined.add(e.id);
  });
  // (`free`: how many ways the drawing can still change - the sizes and constraints it still wants.)
  return { defined, all: defined.size === entities.length, free: free.length };
}

export function refsOf(c: SketchConstraint): string[] {
  return [...(c.pts ?? []).map((p) => p.e), ...(c.curves ?? [])];
}

function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/**
 * Cholesky for the symmetric positive definite normal equations, keeping to
 * each row's envelope (from its first non-zero): sketch parameters link mostly
 * to their neighbours, so this is far less work than full elimination.
 * Null if the matrix turns out not positive definite.
 */
function solveSPD(A: number[][], diag: number[], b: number[]): number[] | null {
  // A holds the upper triangle (A[j][i], j ≤ i); diag replaces its diagonal.
  const n = b.length;
  const first = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let f = i;
    for (let j = 0; j < i; j++)
      if (A[j][i] !== 0) {
        f = j;
        break;
      }
    first[i] = f;
  }
  const L: Float64Array[] = A.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    const Li = L[i];
    for (let j = first[i]; j <= i; j++) {
      const Lj = L[j];
      let sum = j === i ? diag[i] : A[j][i];
      for (let k = Math.max(first[i], first[j]); k < j; k++) sum -= Li[k] * Lj[k];
      if (j === i) {
        if (!(sum > 0)) return null;
        Li[i] = Math.sqrt(sum);
      } else Li[j] = sum / Lj[j];
    }
  }
  // L y = b, then Lᵀ x = y.
  const y = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let sum = b[i];
    for (let k = first[i]; k < i; k++) sum -= L[i][k] * y[k];
    y[i] = sum / L[i][i];
  }
  const x = y.slice();
  for (let i = n - 1; i >= 0; i--) {
    x[i] /= L[i][i];
    const xi = x[i];
    for (let k = first[i]; k < i; k++) x[k] -= L[i][k] * xi;
  }
  return x.every(Number.isFinite) ? x : null;
}

/** Gaussian elimination with partial pivoting. */
function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-18) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (!f) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

// ------------------------------------------------------------- utilities

/** Which constraints the current selection allows (for enabling buttons). */
export function applicable(type: ConstraintType, pts: PointRef[], curves: SketchEntity[]): boolean {
  const lines = curves.filter((e) => e.kind === "line");
  const rounds = curves.filter((e) => e.kind === "circle" || e.kind === "arc");
  switch (type) {
    // (Not a curve's own point on that curve - a line's end is always on its line, a circle's centre never on its
    // circle - nor a line's or an arc's two ends as one point. They were offered: one did nothing, the other was
    // refused.)
    case "coincident":
      return pts.length === 2 ? !(pts[0].e === pts[1].e && pts.every((p) => p.p === "a" || p.p === "b")) : pts.length === 1 && curves.length === 1 && pts[0].e !== curves[0].id;
    case "horizontal":
    case "vertical":
      return (lines.length === 1 && curves.length === 1 && !pts.length) || (pts.length === 2 && !curves.length);
    case "parallel":
    case "perpendicular":
    case "collinear":
      return lines.length === 2 && curves.length === 2;
    case "equal":
      return curves.length === 2 && (lines.length === 2 || rounds.length === 2);
    case "smooth": {
      // A spline through its points with a line, an arc or another such spline, end to end.
      const fit = (e: SketchEntity) => e.kind === "spline" && !e.closed && e.mode === "fit" && !e.id.startsWith(LINKED);
      const end = (e: SketchEntity) => e.kind === "line" || (e.kind === "arc" && !!arcFrom3(e.a, e.m, e.b)) || (e.kind === "spline" && !e.closed);
      return !pts.length && curves.length === 2 && curves.some(fit) && curves.every(end) && !!smoothEnds(curves[0], curves[1]);
    }
    case "tangent":
      // A circle or an arc with a line or another of them; a line with an ellipse. (It was offered for a circle with
      // anything - a rectangle, a spline, an ellipse - and taken, and did nothing.)
      return curves.length === 2 && (rounds.length === 2 || (rounds.length === 1 && lines.length === 1) || (lines.length === 1 && curves.some((e) => e.kind === "ellipse")));
    case "concentric":
      return curves.length === 2 && curves.every((e) => e.kind !== "line" && e.kind !== "spline" && e.kind !== "polyline");
    // (Not a line's own end at its middle, nor both ends of the line mirrored across itself: no line of any length
    // can do that. They were offered, and refused with words about constraints to take off, where there were none.)
    case "midpoint":
      return pts.length === 1 && lines.length === 1 && curves.length === 1 && pts[0].e !== curves[0].id;
    case "symmetric":
      // About a line (two points and the line), or about a point (three points: the last picked is the middle).
      return (pts.length === 2 && lines.length === 1 && curves.length === 1 && !pts.every((p) => p.e === curves[0].id)) || (pts.length === 3 && !curves.length);
    case "distance":
      // (Not a line's own end from that line: always 0.)
      return (pts.length === 2 && !curves.length) || (pts.length === 1 && lines.length === 1 && curves.length === 1 && pts[0].e !== curves[0].id) || (!pts.length && lines.length === 2 && curves.length === 2);
    case "fix":
      // Points, or whole curves (all their points).
      return pts.length >= 1 || curves.length >= 1;
    default:
      return false;
  }
}

/**
 * Add constraints strictly: they go in only if everything still works out
 * together. A new constraint that contradicts existing ones is refused
 * (nothing already there is taken away).
 */
/**
 * A line given a new length, one end of it tied to something (the end of another line, a lock) and the other
 * free: the tied end stays where it is and the free one takes all of the change. Left to the solver, both ends
 * moved half each, and the line on the tied end was dragged along. The entities to solve from, the free end
 * already where it goes. (Both ends tied, or neither: as they are - the solver shares it out.)
 */
export function lengthFromHeldEnd(entities: SketchEntity[], constraints: SketchConstraint[], id: string, v: number): SketchEntity[] {
  const e = entities.find((x) => x.id === id);
  if (!e || e.kind !== "line" || !(v > 0)) return entities;
  const held = (p: "a" | "b") => constraints.some((c) => c.type !== "dim" && !!c.pts?.some((q) => q.e === id && q.p === p));
  const [ha, hb] = [held("a"), held("b")];
  if (ha === hb) return entities;
  const [fix, free] = ha ? [e.a, e.b] : [e.b, e.a];
  const l = Math.hypot(free[0] - fix[0], free[1] - fix[1]);
  if (l < 1e-12) return entities;
  const moved: [number, number] = [fix[0] + ((free[0] - fix[0]) / l) * v, fix[1] + ((free[1] - fix[1]) / l) * v];
  return entities.map((x) => (x.id === id ? ({ ...x, ...(ha ? { b: moved } : { a: moved }) } as SketchEntity) : x));
}

/**
 * A rectangle given a new width or height, one corner tied to something (the origin, another shape's point) and its
 * centre free: that corner stays where it is, the rectangle keeps its turn and grows away from it. Left to the solver,
 * it turned to keep the corner, and a rectangle drawn level from the origin came out leaning. The entities to solve
 * from, the rectangle already at its new size. (No corner tied, or more than one: as they are.)
 */
export function sizeFromHeldCorner(entities: SketchEntity[], constraints: SketchConstraint[], id: string, prop: string, v: number): SketchEntity[] {
  const e = entities.find((x) => x.id === id);
  if (!e || e.kind !== "rect" || (prop !== "w" && prop !== "h") || !(v > 0)) return entities;
  const tied = new Set<string>();
  for (const c of constraints) if (c.type !== "dim") for (const q of c.pts ?? []) if (q.e === id) tied.add(q.p);
  const ks = [...tied].filter((p) => /^k\d+$/.test(p));
  if (ks.length !== 1 || tied.has("c")) return entities;
  const at = pointOf(e, ks[0]);
  if (!at) return entities;
  const cs = Math.cos(e.rotation);
  const sn = Math.sin(e.rotation);
  // The corner's side of the centre, along the rectangle's own width and height.
  const dx = at[0] - e.center[0];
  const dy = at[1] - e.center[1];
  const sx = Math.sign(dx * cs + dy * sn) || 1;
  const sy = Math.sign(-dx * sn + dy * cs) || 1;
  const w = prop === "w" ? v : e.w;
  const h = prop === "h" ? v : e.h;
  const lx = (sx * w) / 2;
  const ly = (sy * h) / 2;
  const center: Vec2 = [at[0] - (lx * cs - ly * sn), at[1] - (lx * sn + ly * cs)];
  return entities.map((x) => (x.id === id ? ({ ...e, center, w, h } as SketchEntity) : x));
}

export function addStrict(
  entities: SketchEntity[],
  existing: SketchConstraint[],
  added: SketchConstraint[],
  opts: SolveOptions = {},
): { ok: boolean; constraints: SketchConstraint[]; result: SolveResult } {
  const all = [...existing, ...added];
  const r = solveFine(entities, all, opts);
  return r.ok ? { ok: true, constraints: all, result: r } : { ok: false, constraints: existing, result: r };
}

function curveSize(e: SketchEntity): number {
  switch (e.kind) {
    case "line":
      return Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    case "circle":
    case "polygon":
      return e.radius;
    case "arc": {
      // Its length: a nearly full arc has almost no chord but is no crumb; one
      // that sweeps next to nothing is.
      const c = arcFrom3(e.a, e.m, e.b);
      return c ? c.r * Math.abs(c.sweep) : 0;
    }
    case "rect":
      return Math.min(e.w, e.h);
    case "ellipse":
      return Math.min(e.rx, e.ry);
    default:
      return 1;
  }
}

/**
 * Solve, and only call it met if no curve had to shrink to nothing for it
 * (a line of zero length "is" horizontal and vertical at once - that's not a sketch).
 */
export function solveFine(entities: SketchEntity[], constraints: SketchConstraint[], opts: SolveOptions = {}): SolveResult {
  const r = solve(entities, constraints, opts);
  // Against the sketch's size before and after (a curve made huge can crush another).
  const extent = (e: SketchEntity) => (e.kind === "rect" ? Math.max(e.w, e.h) : e.kind === "ellipse" ? Math.max(e.rx, e.ry) : curveSize(e));
  const scale = Math.max(1e-9, ...entities.map(extent), ...r.entities.map(extent));
  // One that was already tiny may stay so, but not shrink further towards nothing.
  const ok = r.ok && r.entities.every((e, i) => curveSize(e) > scale * 1e-6 || curveSize(e) >= curveSize(entities[i]) * 0.99);
  // Nor two rounds given Tangent made one: the same centre and the same size "touch" all the way round. (A hole
  // held concentric in a disc, given Tangent to its rim, grew to the rim's size and lay on it.) Ones that were so
  // already may stay so.
  const same = (es: SketchEntity[], c: SketchConstraint) => {
    const [p, q] = (c.curves ?? []).map((id) => es.find((e) => e.id === id));
    const a = p && roundOf(p);
    const b = q && roundOf(q);
    return !!a && !!b && Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) <= scale * 1e-6 && Math.abs(a.r - b.r) <= scale * 1e-6;
  };
  const one = constraints.some((c) => c.type === "tangent" && same(r.entities, c) && !same(entities, c));
  return { ...r, ok: ok && !one };
}

/** A dimension's new value, strictly: refused (null) if the sketch can't take it. */
/**
 * The curves a size's change has no need to move: all but the ones it is of and the ones tied straight to those.
 * A sketch nothing holds in place (no lock) can meet a new size in endless ways, and the solver's - the least
 * change summed over every point - moved the whole shape a little: a corner's round made 10 for 5 shifted the two
 * 100 mm sides it has nothing to do with. Solved first with these held still (sizeStrict), only the round and
 * the two lines it joins change.
 */
export function farFrom(entities: SketchEntity[], constraints: SketchConstraint[], ids: string[]): Set<string> {
  const near = new Set(ids);
  for (const c of constraints) {
    const refs = refsOf(c);
    if (refs.some((id) => ids.includes(id))) for (const id of refs) near.add(id);
  }
  return new Set(entities.map((e) => e.id).filter((id) => !near.has(id)));
}

/**
 * A corner's round (an arc joined to two lines at its ends, tangent to both) given a new radius: the entities to
 * solve from, with the round already where that radius puts it - each line still on its own line and its far end
 * where it was, only the ends at the round moved along the lines. Left to the solver, the new radius was met by
 * moving all three a little: two lines that nothing told to move slid sideways. Not such a round, or a radius the
 * corner has no room for: the entities as they are.
 */
export function roundAtCorner(entities: SketchEntity[], constraints: SketchConstraint[], arcId: string, r: number): SketchEntity[] {
  const arc = entities.find((e) => e.id === arcId);
  if (!arc || arc.kind !== "arc" || !(r > 0)) return entities;
  type End = { line: Extract<SketchEntity, { kind: "line" }>; at: "a" | "b"; arcEnd: "a" | "b" };
  const ends: End[] = [];
  for (const c of constraints) {
    if (c.type !== "coincident" || c.pts?.length !== 2) continue;
    const mine = c.pts.find((q) => q.e === arcId && (q.p === "a" || q.p === "b"));
    const other = c.pts.find((q) => q.e !== arcId);
    if (!mine || !other || (other.p !== "a" && other.p !== "b")) continue;
    const line = entities.find((e) => e.id === other.e);
    if (line?.kind !== "line") continue;
    // (Tangent to it too: a line that only ends at the arc is not one the round runs into.)
    if (!constraints.some((t) => t.type === "tangent" && t.curves?.includes(arcId) && t.curves.includes(line.id))) continue;
    ends.push({ line, at: other.p, arcEnd: mine.p as "a" | "b" });
  }
  if (ends.length !== 2 || ends[0].arcEnd === ends[1].arcEnd || ends[0].line.id === ends[1].line.id) return entities;
  const far = ends.map((e) => (e.at === "a" ? e.line.b : e.line.a));
  const near = ends.map((e) => (e.at === "a" ? e.line.a : e.line.b));
  // Each line's direction, from its far end to the round.
  const dir = ends.map((_, i) => {
    const d = [near[i][0] - far[i][0], near[i][1] - far[i][1]];
    const l = Math.hypot(d[0], d[1]);
    return l > 1e-12 ? [d[0] / l, d[1] / l] : null;
  });
  if (!dir[0] || !dir[1]) return entities;
  // The corner: where the two lines, carried on, meet.
  const det = dir[0][0] * dir[1][1] - dir[0][1] * dir[1][0];
  if (Math.abs(det) < 1e-9) return entities;
  const dx = far[1][0] - far[0][0];
  const dy = far[1][1] - far[0][1];
  const t0 = (dx * dir[1][1] - dy * dir[1][0]) / det;
  const corner = [far[0][0] + dir[0][0] * t0, far[0][1] + dir[0][1] * t0];
  // From the corner back along each line, and the angle between them.
  const back = far.map((f) => {
    const d = [f[0] - corner[0], f[1] - corner[1]];
    const l = Math.hypot(d[0], d[1]);
    return { v: [d[0] / l, d[1] / l], len: l };
  });
  if (!(back[0].len > 1e-9) || !(back[1].len > 1e-9)) return entities;
  const cos = Math.max(-1, Math.min(1, back[0].v[0] * back[1].v[0] + back[0].v[1] * back[1].v[1]));
  const phi = Math.acos(cos);
  if (phi < 1e-6 || phi > Math.PI - 1e-6) return entities;
  // Only a round that is one now: its ends as far from the corner as each other, its middle on the corner's
  // bisector where a round of that size has it. (An arc that bulges the other way, or one the sketch has left
  // askew, is the solver's to deal with: put straight here, it would jump.)
  const bisNow = [back[0].v[0] + back[1].v[0], back[0].v[1] + back[1].v[1]];
  const bisLen = Math.hypot(bisNow[0], bisNow[1]);
  const d0 = Math.hypot(near[0][0] - corner[0], near[0][1] - corner[1]);
  const d1 = Math.hypot(near[1][0] - corner[0], near[1][1] - corner[1]);
  // (As near as a solved sketch is: its sizes are met to about a ten-thousandth, not exactly - a round of 20 that
  // the solver left 19.9992 from the corner on one line and 19.9993 on the other is a round all the same.)
  const slack = Math.max(d0, d1, 1e-9) * 2e-3;
  const r0 = d0 * Math.tan(phi / 2);
  const reach0 = r0 / Math.sin(phi / 2) - r0;
  const mid0 = [corner[0] + (bisNow[0] / bisLen) * reach0, corner[1] + (bisNow[1] / bisLen) * reach0];
  const onLine = (i: number) => Math.abs((near[i][0] - corner[0]) * back[i].v[0] + (near[i][1] - corner[1]) * back[i].v[1] - (i ? d1 : d0)) < slack;
  if (Math.abs(d0 - d1) > slack || !onLine(0) || !onLine(1) || Math.hypot(arc.m[0] - mid0[0], arc.m[1] - mid0[1]) > slack) return entities;
  const d = r / Math.tan(phi / 2);
  // (No room on a line for a round that big: left to the solver, which says so.)
  if (d >= back[0].len - 1e-9 || d >= back[1].len - 1e-9) return entities;
  const touch = back.map((b) => [corner[0] + b.v[0] * d, corner[1] + b.v[1] * d] as [number, number]);
  const bis = [back[0].v[0] + back[1].v[0], back[0].v[1] + back[1].v[1]];
  const bl = Math.hypot(bis[0], bis[1]);
  const reach = r / Math.sin(phi / 2) - r;
  const mid: [number, number] = [corner[0] + (bis[0] / bl) * reach, corner[1] + (bis[1] / bl) * reach];
  return entities.map((e) => {
    if (e.id === arcId) return { ...e, [ends[0].arcEnd]: touch[0], [ends[1].arcEnd]: touch[1], m: mid } as SketchEntity;
    const i = ends.findIndex((x) => x.line.id === e.id);
    return i < 0 ? e : ({ ...e, [ends[i].at]: touch[i] } as SketchEntity);
  });
}

/** addStrict for a size of `ids`: what is far from them held still if that can be (see farFrom), else free to move. */
export function sizeStrict(entities: SketchEntity[], existing: SketchConstraint[], added: SketchConstraint[], ids: string[], opts: SolveOptions = {}): ReturnType<typeof addStrict> {
  // An offset copy follows its shape, never the other way: the size is taken without the copies first, then the copies
  // follow with their shapes held. (Taken all at once, a size the copy did not pull on moved too: an ellipse's height
  // typed as 15 turned its width of 30 into 30.9.)
  const offsets = existing.filter((c) => c.type === "follow" && c.how?.offset !== undefined && !c.how.mirror);
  if (offsets.length) {
    const first = sizeStrict(entities, existing.filter((c) => !offsets.includes(c)), added, ids, opts);
    const second = first.ok ? addStrict(first.result.entities, existing, added, { ...opts, fixed: new Set([...(opts.fixed ?? []), ...offsets.map((c) => c.curves![0])]) }) : null;
    if (second?.ok) return second;
  }
  const was = entities;
  // A corner's round given a radius: put where that radius has it first, so the lines it joins stay on their lines.
  for (const c of added) if (c.type === "dim" && c.prop === "radius" && c.curves?.length === 1 && typeof c.value === "number") entities = roundAtCorner(entities, [...existing, ...added], c.curves[0], c.value);
  // A size (not an angle) can't be met by a line turned end for end that folds the outline over itself: a round of 12
  // on a corner of a box 10 high "fitted" with the side beside it run backwards past its other end, the round then
  // crossing the top. (A step of an outline turned the other way is a shape like any - the bottom of a stepped
  // profile made narrower than its top - and is taken: only one that makes the curves cross or lie over each other,
  // so the sketch's pieces change, is not.)
  const sizes = added.some((c) => (c.type === "dim" || c.type === "distance") && c.prop !== "angle" && c.prop !== "turn");
  const folded = (after: SketchEntity[]) => turnedRound(was, after) && arrangement(was).regions.length !== arrangement(after).regions.length;
  const unfolded = (r: ReturnType<typeof addStrict>) => (r.ok && sizes && folded(r.result.entities) ? { ...r, ok: false, constraints: existing } : r);
  const far = farFrom(entities, [...existing, ...added], ids);
  if (far.size) {
    const held = unfolded(addStrict(entities, existing, added, { ...opts, fixed: new Set([...(opts.fixed ?? []), ...far]) }));
    if (held.ok) return held;
  }
  return unfolded(addStrict(entities, existing, added, opts));
}

/** Whether a line of `before` lies end for end in `after`: along the same way, its ends the other way round. */
function turnedRound(before: SketchEntity[], after: SketchEntity[]): boolean {
  const now = new Map(after.map((e) => [e.id, e]));
  return before.some((e) => {
    const f = now.get(e.id);
    if (e.kind !== "line" || f?.kind !== "line") return false;
    const u = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
    const v = [f.b[0] - f.a[0], f.b[1] - f.a[1]];
    const lu = Math.hypot(u[0], u[1]);
    const lv = Math.hypot(v[0], v[1]);
    if (!(lu > 1e-9) || !(lv > 1e-9)) return false;
    return u[0] * v[0] + u[1] * v[1] < 0 && Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.02 * lu * lv;
  });
}

export function setValueStrict(entities: SketchEntity[], constraints: SketchConstraint[], id: string, value: number, expr?: string): { constraints: SketchConstraint[]; result: SolveResult } | null {
  const c = constraints.find((x) => x.id === id);
  if (!c) return null;
  let next = { ...c, value, expr };
  // The angle between two lines: the new size is measured the way round the old one was, so 200 after 160 goes
  // on past the straight line (it came back as 160, the nearer way to an angle of that size).
  let sense: Map<string, 1 | -1> | null = null;
  if (c.type === "dim" && c.prop === "angle" && c.curves?.length === 2 && c.value !== undefined) {
    const [e1, e2] = c.curves.map((k) => entities.find((e) => e.id === k));
    const [r1, r2] = [e1 && dirOf(e1), e2 && dirOf(e2)];
    if (r1 && r2) {
      const d1 = c.rev?.[0] ? [-r1[0], -r1[1]] : r1;
      const d2 = c.rev?.[1] ? [-r2[0], -r2[1]] : r2;
      const ang = Math.atan2(d1[0] * d2[1] - d1[1] * d2[0], d1[0] * d2[0] + d1[1] * d2[1]);
      const v0 = (c.value * Math.PI) / 180;
      const [a, b] = [Math.abs(wrap(ang - v0)), Math.abs(wrap(ang + v0))];
      const s: 1 | -1 = Math.abs(a - b) < 1e-6 ? (c.sense ?? 1) : a < b ? 1 : -1;
      next = { ...next, sense: s };
      sense = new Map([[c.id, s]]);
    }
  }
  typedSense = sense;
  let r: ReturnType<typeof sizeStrict>;
  try {
    r = sizeStrict(entities, constraints.filter((x) => x !== c), [next], refsOf(next));
  } finally {
    typedSense = null;
  }
  // (A big change the sketch did not settle to in one go: taken a little at a time, each from where the last left it.)
  if (!r.ok && sense && c.value !== undefined && Math.abs(value - c.value) <= 720) {
    const n = Math.ceil(Math.abs(value - c.value) / 15);
    let at = entities;
    typedSense = sense;
    try {
      for (let i = 1; i <= n && n > 1; i++) {
        r = sizeStrict(at, constraints.filter((x) => x !== c), [{ ...next, value: i === n ? value : c.value + ((value - c.value) * i) / n }], refsOf(next));
        if (!r.ok) break;
        at = r.result.entities;
      }
    } finally {
      typedSense = null;
    }
  }
  if (!r.ok) return null;
  // Keep the constraint where it was in the list.
  return { constraints: constraints.map((x) => (x === c ? next : x)), result: r.result };
}

/**
 * Add constraints without being strict about it: if the new ones contradict
 * existing ones, the existing ones they clash with give way (newest first,
 * as few as possible). Ones that agree stay alongside.
 */
export function addResolving(
  entities: SketchEntity[],
  existing: SketchConstraint[],
  added: SketchConstraint[],
  opts: SolveOptions = {},
): { constraints: SketchConstraint[]; removed: SketchConstraint[]; result: SolveResult } {
  const all = [...existing, ...added];
  const solveOk = (cs: SketchConstraint[]) => solveFine(entities, cs, opts);
  const first = solveOk(all);
  if (first.ok) return { constraints: all, removed: [], result: first };
  // Only ones touching what the new constraint touches can be in its way.
  const refs = new Set(added.flatMap(refsOf));
  const near = existing.filter((c) => refsOf(c).some((r) => refs.has(r))).reverse();
  // One is usually enough: try each alone first.
  for (const c of near) {
    const rest = all.filter((x) => x !== c);
    const r = solveOk(rest);
    if (r.ok) return { constraints: rest, removed: [c], result: r };
  }
  // Else take them away one by one until it works out.
  const removed: SketchConstraint[] = [];
  let rest = all;
  for (const c of near) {
    rest = rest.filter((x) => x !== c);
    removed.push(c);
    const r = solveOk(rest);
    if (r.ok) return { constraints: rest, removed, result: r };
  }
  return { constraints: all, removed: [], result: first };
}

/**
 * Which existing constraints give way first when a new one is asked for: an
 * angle or orientation the new one restates, then sizes, then shape links;
 * joins (coincident) and locks last of all - the user meant to keep those.
 */
function yieldRank(c: SketchConstraint): number {
  if (c.type === "dim" && c.prop === "angle") return 0;
  if (c.type === "horizontal" || c.type === "vertical" || c.type === "parallel" || c.type === "perpendicular" || c.type === "collinear") return 1;
  if (c.type === "dim" || c.type === "distance") return 2;
  if (c.type === "equal" || c.type === "symmetric" || c.type === "midpoint" || c.type === "tangent" || c.type === "smooth" || c.type === "concentric") return 3;
  if (c.type === "coincident") return 4;
  return 5;
}

/**
 * A constraint the user asked for (a button press): it goes in. `first` (the
 * first-picked curve) stays put where that makes sense - only when the new
 * constraints also reach something else to move; a constraint on one curve
 * alone (Horizontal on a line) has to move that curve. If what is already there
 * doesn't allow it, the existing constraints in its way give way (angles and
 * orientations first, then sizes; joins and locks only as a last resort), as
 * few as possible. Refused (ok false) only when even that can't make it work.
 */
export function addForUser(
  entities: SketchEntity[],
  existing: SketchConstraint[],
  added: SketchConstraint[],
  first?: string,
): { ok: boolean; constraints: SketchConstraint[]; removed: SketchConstraint[]; result: SolveResult } {
  const refs = new Set(added.flatMap(refsOf));
  const all = [...existing, ...added];
  const holdFirst = !!first && refs.has(first) && [...refs].some((r) => r !== first) && !added.every((c) => c.type === "fix");
  // What was not picked stays where it is, if the constraint can be met that way: only the picked curves change.
  // (Left to the solver, a line that had nothing to do with it moved: a line and an arc made tangent, and the
  // line at the arc's other end slid along.) Then the first-picked alone held, then nothing.
  const others = entities.map((e) => e.id).filter((id) => !refs.has(id));
  const apart: SolveOptions[] = others.length && others.length < entities.length ? [...(holdFirst ? [{ fixed: new Set([...others, first!]) }] : []), { fixed: new Set(others) }] : [];
  const tries: SolveOptions[] = [...apart, ...(holdFirst ? [{ fixed: new Set([first!]) }, {}] : [{}])];
  // No curve may all but vanish for it (a line squashed to a speck "is" any
  // direction): unless the new constraint sizes that very curve, each keeps
  // a good part of its size.
  const sized = new Set(added.filter((c) => c.type === "dim" || c.type === "equal").flatMap(refsOf));
  const before = new Map(entities.map((e) => [e.id, curveSize(e)]));
  const sane = (r: SolveResult) => r.ok && r.entities.every((e) => sized.has(e.id) || curveSize(e) >= 0.2 * (before.get(e.id) ?? 0));
  // Tangent on two circles: met by moving them, each keeping its size, where that can be (each way of holding things
  // still is tried so first). The least change summed over the two shrank one of two alike circles 8 apart from 10 to
  // 4 as it went out to touch the other.
  const keep: SketchConstraint[] = [];
  for (const c of added) {
    const two = c.type === "tangent" ? (c.curves ?? []).map((id) => entities.find((e) => e.id === id)) : [];
    if (two.length === 2) for (const e of two) if (e?.kind === "circle" && two.every((x) => x?.kind === "circle")) keep.push({ id: `kept-${e.id}`, type: "dim", curves: [e.id], prop: "radius", value: e.radius });
  }
  let last: SolveResult | null = null;
  for (const o of tries) {
    if (keep.length) {
      const k = solveFine(entities, [...all, ...keep], o);
      if (sane(k)) return { ok: true, constraints: all, removed: [], result: k };
    }
    const r = solveFine(entities, all, o);
    if (sane(r)) return { ok: true, constraints: all, removed: [], result: r };
    last = r;
  }
  // What can be in its way: constraints on the curves it touches, then on their neighbours.
  const ring1 = existing.filter((c) => refsOf(c).some((r) => refs.has(r)));
  const near1 = new Set([...refs, ...ring1.flatMap(refsOf)]);
  const ring2 = existing.filter((c) => !ring1.includes(c) && refsOf(c).some((r) => near1.has(r)));
  // Lowest rank first; within a rank, newest first.
  const order = (list: SketchConstraint[]) =>
    list
      .map((c, i) => ({ c, i }))
      .sort((a, b) => yieldRank(a.c) - yieldRank(b.c) || b.i - a.i)
      .map((x) => x.c);
  // Locks stay: the user set them to hold things where they are. (With the sizes a Lock holds: they are part of it
  // while it is there. One whose lock is gone - a copy of a locked circle had its size, a locked circle moved kept it -
  // is a size like any other, as it is listed and drawn.)
  const locked = lockedCentres(existing);
  const cands = [...order(ring1), ...order(ring2)].filter((c) => c.type !== "fix" && !(c.type === "dim" && c.held && locked.has(c.curves?.[0] ?? "")));
  const attempt = (cs: SketchConstraint[]) => {
    for (const o of tries) {
      const r = solveFine(entities, cs, o);
      if (sane(r)) return r;
    }
    return null;
  };
  // One is usually enough: try each alone (the most willing first).
  for (const c of cands) {
    const rest = all.filter((x) => x !== c);
    const r = attempt(rest);
    if (r) return { ok: true, constraints: rest, removed: [c], result: r };
  }
  // Else take them away in that order until it works, then put back any that weren't needed.
  const removed: SketchConstraint[] = [];
  let rest = all;
  for (const c of cands) {
    rest = rest.filter((x) => x !== c);
    removed.push(c);
    let r = attempt(rest);
    if (!r) continue;
    for (const back of [...removed].reverse()) {
      const withBack = all.filter((x) => rest.includes(x) || x === back);
      const rb = attempt(withBack);
      if (rb) {
        rest = withBack;
        removed.splice(removed.indexOf(back), 1);
        r = rb;
      }
    }
    return { ok: true, constraints: rest, removed, result: r };
  }
  return { ok: false, constraints: existing, removed: [], result: last! };
}

/**
 * The constraints, after the lines `swapped` had their two ends exchanged (a becomes b): what names an end names the
 * other one, and an angle that is measured along a line's direction follows - the angle between two lines is measured
 * the other way along the one that was turned (it stays the number that was typed), a line's own angle is half a turn
 * on. `keep`: a constraint left as it is (the one being set anew).
 *
 * Without this an angle already on a line came to mean its opposite when the line was turned end for end for a
 * second angle, and the solver swung the other line over to the far side to make it true.
 */
export function swapLineEnds(constraints: SketchConstraint[], swapped: string[], keep: (c: SketchConstraint) => boolean = () => false): SketchConstraint[] {
  if (!swapped.length) return constraints;
  const sw = new Set(swapped);
  const other = (p: string) => (p === "a" ? "b" : p === "b" ? "a" : p);
  return constraints.map((c) => {
    if (keep(c)) return c;
    let out = c;
    if (c.pts?.some((q) => sw.has(q.e))) out = { ...out, pts: c.pts.map((q) => (sw.has(q.e) ? { ...q, p: other(q.p) } : q)) };
    if (c.type === "dim" && c.prop === "angle" && c.value !== undefined && c.curves?.length) {
      const n = c.curves.filter((id) => sw.has(id)).length;
      if (c.curves.length === 2 && n) out = { ...out, rev: [!!c.rev?.[0] !== sw.has(c.curves[0]), !!c.rev?.[1] !== sw.has(c.curves[1])] };
      else if (c.curves.length === 1 && n === 1) {
        const v = c.value > 0 ? c.value - 180 : c.value + 180;
        out = { ...out, value: v, ...(c.expr ? { expr: `(${c.expr})${c.value > 0 ? "-" : "+"}180` } : {}) };
      }
    }
    return out;
  });
}

/**
 * The curves a lock holds by their centre. A whole circle or ellipse locked: the sizes its Lock holds with it (an
 * ellipse's turn too, `held`) are part of that lock while it is there, and go when it goes.
 */
export function lockedCentres(constraints: SketchConstraint[]): Set<string> {
  const out = new Set<string>();
  for (const c of constraints) if (c.type === "fix") for (const q of c.pts ?? []) if (q.p === "c") out.add(q.e);
  return out;
}

/** Short name of a constraint for messages ("angle dimension", "parallel"). */
export function constraintName(c: SketchConstraint): string {
  if (c.type === "dim") return `${c.prop === "angle" ? "angle" : (c.prop ?? "size")} dimension`;
  if (c.type === "distance" && (c.prop === "x" || c.prop === "y")) return `${c.prop.toUpperCase()} distance`;
  if (c.type === "fix") return "lock";
  if (c.type === "pattern") return "pattern link";
  if (c.type === "follow") return c.how?.mirror ? "mirror link" : "offset link";
  return c.type;
}

/**
 * The constraints a copy of some curves takes with it. `ids`: each curve copied, to its copy; `entities`: the sketch
 * with the copies in it, where they stand now (moved, turned, scaled). A copy had none: its lines were not even
 * joined at their corners, and a shape drawn once and copied to be changed a little fell apart at the first drag
 * (reported).
 * - Only what lies between the curves copied: a constraint that reaches a curve left behind stays the original's.
 * - Each as it holds for the copy where it stands. A line that was horizontal, turned a quarter round, is
 *   vertical; turned by another angle it is neither. A size or a distance that no longer fits - the copy was
 *   scaled - is the copy's own, and follows no variable any more.
 * - Not a lock: it would hold the copy where the original is held - nor the sizes and the turn a Lock holds with it
 *   (a copy of a locked ellipse had them, held by no lock: its chip read Unlock, and it could not be turned). Nor
 *   what ties a curve to the one it was patterned, mirrored or offset from.
 */
export function copiedConstraints(constraints: SketchConstraint[], ids: Map<string, string>, entities: SketchEntity[], newId: () => string): SketchConstraint[] {
  if (!ids.size) return [];
  const m = new Map(entities.map((e) => [e.id, e]));
  const get = (id: string) => m.get(id);
  // (As near as a copy made by moving, turning or scaling comes: a millionth of the sketch's own size.)
  let span = 1;
  for (const e of entities) for (const q of pointsOf(e)) span = Math.max(span, Math.abs(q.at[0]), Math.abs(q.at[1]));
  const tol = 1e-6 * span;
  const met = (c: SketchConstraint) => residuals(c, get).every((v) => Number.isFinite(v) && Math.abs(v) <= tol);
  const P = (r: PointRef) => {
    const e = get(r.e);
    return e ? pointOf(e, r.p) : null;
  };
  /** The size or the distance as it is on the copy (null: none to be had). */
  const measured = (c: SketchConstraint): number | null => {
    if (c.type === "dim") {
      const e = c.curves?.[0] ? get(c.curves[0]) : undefined;
      // (An angle between two lines does not change with a copy: one that does not hold is not this.)
      return e && c.prop && !(c.prop === "angle" && c.curves?.length === 2) ? sizeOf(e, c.prop) : null;
    }
    const [l, k] = (c.curves ?? []).map(get);
    if (c.pts?.length === 1 && l?.kind === "line") {
      const p = P(c.pts[0]);
      return p ? distPointLine(p, l.a, l.b) : null;
    }
    if (!c.pts?.length && l?.kind === "line" && k?.kind === "line") return distPointLine([(k.a[0] + k.b[0]) / 2, (k.a[1] + k.b[1]) / 2], l.a, l.b);
    if (!c.pts?.length && l?.kind === "line" && k) return gapToLine(k, l.a, l.b)?.d ?? null;
    if ((c.prop === "x" || c.prop === "y") && c.pts?.length === 3) {
      const [s0, m] = [P(c.pts[0]), P(c.pts[2])];
      return s0 && m ? Math.abs(m[c.prop === "x" ? 0 : 1] - s0[c.prop === "x" ? 0 : 1]) : null;
    }
    const [a, b] = (c.pts ?? []).map(P);
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : null;
  };
  const out: SketchConstraint[] = [];
  for (const c of constraints) {
    if (c.type === "fix" || (c.type === "dim" && c.held) || c.type === "pattern" || c.type === "follow") continue;
    const on = refsOf(c);
    if (!on.length || !on.every((id) => ids.has(id))) continue;
    const copy: SketchConstraint = {
      ...c,
      id: newId(),
      ...(c.pts ? { pts: c.pts.map((p) => ({ ...p, e: ids.get(p.e)! })) } : {}),
      ...(c.curves ? { curves: c.curves.map((id) => ids.get(id)!) } : {}),
    };
    if (met(copy)) {
      out.push(copy);
      continue;
    }
    if (c.type === "horizontal" || c.type === "vertical") {
      const other: SketchConstraint = { ...copy, type: c.type === "horizontal" ? "vertical" : "horizontal" };
      if (met(other)) out.push(other);
      continue;
    }
    if (c.type === "dim" || c.type === "distance") {
      const value = measured(copy);
      if (value === null || !Number.isFinite(value)) continue;
      const own: SketchConstraint = { ...copy, value };
      delete own.expr;
      if (met(own)) out.push(own);
    }
  }
  return out;
}

/** Largest residual of the constraints on these entities as they are (0 = all met). */
/**
 * The offset copies that can no longer follow the shape they were made from: the shape is now smaller than the copy's
 * distance in (a circle 10 across, its copy 6 in), so there is no such curve and the copy stays as it was.
 */
export function collapsedCopies(entities: SketchEntity[], constraints: SketchConstraint[]): string[] {
  const m = new Map(entities.map((e) => [e.id, e]));
  const out: string[] = [];
  for (const c of constraints) {
    if (c.type !== "follow" || c.how?.offset === undefined || c.how.mirror) continue;
    const [o, k] = (c.curves ?? []).map((id) => m.get(id));
    if (o && k && !offsetEntity(o, c.how.offset)) out.push(k.id);
  }
  return out;
}

/**
 * Whether the offset copies that can't follow (see collapsedCopies) are held back by a bend, not by the shape's size:
 * an ellipse or a spline that bends somewhere tighter than the copy's distance in has no curve that far inside it,
 * though it is far bigger than the distance.
 */
export function collapsedByBend(entities: SketchEntity[], constraints: SketchConstraint[]): boolean {
  const m = new Map(entities.map((e) => [e.id, e]));
  const gone = new Set(collapsedCopies(entities, constraints));
  return constraints.some((c) => {
    if (c.type !== "follow" || c.how?.offset === undefined || c.how.mirror || !gone.has(c.curves?.[1] ?? "")) return false;
    const o = m.get(c.curves![0]);
    // (Narrower across than twice the distance: too small, not a bend - an ellipse 60 x 4 with a copy 3 in was said
    // to bend too tightly.)
    const d = Math.abs(c.how.offset);
    if (o?.kind === "spline") {
      const xs = o.points.map((q) => q[0]);
      const ys = o.points.map((q) => q[1]);
      return Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 > d;
    }
    return o?.kind === "ellipse" && Math.abs(o.rx - o.ry) > 1e-9 * Math.max(o.rx, o.ry) && Math.min(o.rx, o.ry) > d;
  });
}

export function constraintError(entities: SketchEntity[], constraints: SketchConstraint[]): number {
  const m = new Map(entities.map((e) => [e.id, e]));
  const get = (id: string) => m.get(id);
  let worst = 0;
  for (const c of constraints) for (const v of residuals(c, get)) worst = Math.max(worst, Number.isFinite(v) ? Math.abs(v) : Infinity);
  return worst;
}

/**
 * One frame of a drag: carry on from the last good frame (small steps solve
 * fast and keep the shape's way round). Where the constraints can't follow the
 * pointer all the way, it goes as far towards it as they allow.
 */
export function followDrag(
  prev: SketchEntity[],
  constraints: SketchConstraint[],
  drag: { ref: PointRef; to: Vec2 }[],
  prevTo: Vec2[] | null,
): { entities: SketchEntity[]; to: Vec2[]; ok: boolean } {
  const r = solveFine(prev, constraints, { drag, budget: 30 });
  if (r.ok || !prevTo) return { entities: r.ok ? r.entities : prev, to: drag.map((d) => d.to), ok: r.ok };
  // Halfway, and halfway again: the furthest point it can still reach.
  let lo = 0;
  let hi = 1;
  let best: SketchEntity[] = prev;
  let bestTo = prevTo;
  for (let i = 0; i < 3; i++) {
    const t = (lo + hi) / 2;
    const to = drag.map((d, k) => [prevTo[k][0] + (d.to[0] - prevTo[k][0]) * t, prevTo[k][1] + (d.to[1] - prevTo[k][1]) * t] as Vec2);
    const q = solveFine(prev, constraints, { drag: drag.map((d, k) => ({ ref: d.ref, to: to[k] })), budget: 8 });
    if (q.ok) {
      lo = t;
      best = q.entities;
      bestTo = to;
    } else hi = t;
  }
  return { entities: best, to: bestTo, ok: lo > 0 };
}

/**
 * Ends of the given curves that sit on another curve's end but aren't joined
 * (no Coincident links them, directly or through others) - e.g. after the
 * constraints of a shape were deleted. Pairs where at least one side is one of
 * `ids`; centres don't count.
 */
export function touchingEnds(entities: SketchEntity[], constraints: SketchConstraint[], ids: Set<string>): [PointRef, PointRef][] {
  const ends = entities.flatMap((e) => (e.construction && !ids.has(e.id) ? [] : pointsOf(e).filter((q) => q.p !== "c").map((q) => ({ ref: { e: e.id, p: q.p }, at: q.at }))));
  let size = 1;
  for (const q of ends) size = Math.max(size, Math.abs(q.at[0]), Math.abs(q.at[1]));
  const tol = size * 1e-7;
  // Already joined: groups of points linked by Coincident.
  const parent = new Map<string, string>();
  const key = (r: PointRef) => `${r.e}:${r.p}`;
  const find = (k: string): string => {
    let r = k;
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  for (const c of constraints) if (c.type === "coincident" && c.pts?.length === 2 && !c.curves?.length) parent.set(find(key(c.pts[0])), find(key(c.pts[1])));
  const out: [PointRef, PointRef][] = [];
  for (let i = 0; i < ends.length; i++)
    for (let j = i + 1; j < ends.length; j++) {
      const A = ends[i];
      const B = ends[j];
      if (A.ref.e === B.ref.e || (!ids.has(A.ref.e) && !ids.has(B.ref.e))) continue;
      if (Math.hypot(A.at[0] - B.at[0], A.at[1] - B.at[1]) > tol) continue;
      const ka = find(key(A.ref));
      const kb = find(key(B.ref));
      if (ka === kb) continue;
      parent.set(ka, kb);
      out.push([A.ref, B.ref]);
    }
  return out;
}
