// Pure sketch-editing operations (no UI): trim, extend, offset, fillet,
// transforms, projection of 3D edges, and text outlines.

import type { Feature, OutlineOffset, PlaneDef, RegionRef, SketchConstraint, SketchEntity, SketchFeature, Vec2, Vec3 } from "../doc/types";
import { roundSig, toPlane, toWorld } from "../geom";
import type { Arrangement, Region } from "./regions";
import { constraintError, pointOf, pointsOf, refsOf, sizeOf, solve } from "./constraints";
import { fitSpline } from "./freehand";
import { arcFrom3, closestOnPrim, entityCorners, entityPrims, evalPrim, isClosedPrim, primSegments, samplePrim, SPLINE_PER_SPAN, splineHeights, splineHeightSamples, type Prim } from "./curves";

export function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

// ------------------------------------------------------------- transforms

export type Xf = (p: Vec2) => Vec2;

export const translateXf = (dx: number, dy: number): Xf => (p) => [p[0] + dx, p[1] + dy];
export const rotateXf = (c: Vec2, ang: number): Xf => {
  const cs = Math.cos(ang);
  const sn = Math.sin(ang);
  return (p) => [c[0] + (p[0] - c[0]) * cs - (p[1] - c[1]) * sn, c[1] + (p[0] - c[0]) * sn + (p[1] - c[1]) * cs];
};
export const scaleXf = (c: Vec2, k: number): Xf => (p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k];
export const mirrorXf = (a: Vec2, b: Vec2): Xf => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy || 1;
  return (p) => {
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    const fx = a[0] + dx * t;
    const fy = a[1] + dy * t;
    return [2 * fx - p[0], 2 * fy - p[1]];
  };
};

/** Apply a point transform to an entity, keeping its kind where possible. */
const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];

export function transformEntity(e: SketchEntity, xf: Xf, newId = false): SketchEntity {
  const id = newId ? uid() : e.id;
  // (The same curve moved keeps the side of a shape it was, a copy does not: moved along with an edge it follows, a
  // side lost its name, and a round on its block went to another corner.)
  const base = { id, construction: e.construction, ...(newId || e.was === undefined ? {} : { was: e.was }) };
  const o = xf([0, 0]);
  const ux = xf([1, 0]);
  const k = Math.hypot(ux[0] - o[0], ux[1] - o[1]); // uniform scale factor
  const rot = Math.atan2(ux[1] - o[1], ux[0] - o[0]);
  const vy = xf([0, 1]);
  const mirrored = (ux[0] - o[0]) * (vy[1] - o[1]) - (ux[1] - o[1]) * (vy[0] - o[0]) < 0;
  switch (e.kind) {
    case "point":
      return { ...base, kind: "point", at: xf(e.at) };
    case "line":
      return { ...base, kind: "line", a: xf(e.a), b: xf(e.b) };
    case "arc":
      return { ...base, kind: "arc", a: xf(e.a), m: xf(e.m), b: xf(e.b) };
    case "circle":
      return { ...base, kind: "circle", center: xf(e.center), radius: e.radius * k };
    case "ellipse":
      // (Part of an ellipse, mirrored: it runs the other way round from the other side of its axis.)
      return { ...base, kind: "ellipse", center: xf(e.center), rx: e.rx * k, ry: e.ry * k, rotation: mirrored ? rot - e.rotation : e.rotation + rot, ...(e.sweep === undefined ? {} : { a0: mirrored ? -(e.a0 ?? 0) : (e.a0 ?? 0), sweep: mirrored ? -e.sweep : e.sweep }) };
    case "spline":
      // (Moved, turned or mirrored in the plane, its points stay as far off it; scaled, that much nearer or further.)
      return { ...base, kind: "spline", points: e.points.map(xf), closed: e.closed, mode: e.mode, ...(e.z ? { z: e.z.map((v) => v * k) } : {}), ...(e.ends ? { ends: [e.ends[0] && xf(e.ends[0]), e.ends[1] && xf(e.ends[1])] } : {}), ...(e.degree ? { degree: e.degree } : {}), ...(e.handles ? { handles: e.handles.map((h, i) => h && sub(xf([e.points[i][0] + h[0], e.points[i][1] + h[1]]), xf(e.points[i]))) } : {}) };
    case "rect":
      return { ...base, kind: "rect", center: xf(e.center), w: e.w * k, h: e.h * k, rotation: mirrored ? rot - e.rotation : e.rotation + rot };
    case "polygon": {
      const corner = xf(entityCorners(e)[0]);
      const c = xf(e.center);
      return { ...base, kind: "polygon", center: c, radius: e.radius * k, sides: e.sides, angle: Math.atan2(corner[1] - c[1], corner[0] - c[0]) };
    }
    case "polyline":
      return { ...base, kind: "polyline", points: e.points.map(xf), closed: e.closed };
  }
}

/** Characteristic points: endpoints, midpoints, centres (for snapping). */
export function guidePoints(e: SketchEntity): { p: Vec2; kind: "end" | "mid" | "center" }[] {
  const out: { p: Vec2; kind: "end" | "mid" | "center" }[] = [];
  switch (e.kind) {
    case "line":
      out.push({ p: e.a, kind: "end" }, { p: e.b, kind: "end" }, { p: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], kind: "mid" });
      break;
    case "arc": {
      out.push({ p: e.a, kind: "end" }, { p: e.b, kind: "end" });
      const c = arcFrom3(e.a, e.m, e.b);
      if (c) out.push({ p: c.c, kind: "center" });
      break;
    }
    case "circle":
    case "ellipse":
      out.push({ p: e.center, kind: "center" });
      // (Part of an ellipse: its two ends and its middle.)
      for (const p of entityPrims(e)) for (const t of e.kind === "ellipse" && e.sweep !== undefined ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75]) out.push({ p: evalPrim(p, t), kind: "end" });
      break;
    case "spline":
      e.points.forEach((p) => out.push({ p, kind: "end" }));
      break;
    case "rect":
    case "polygon":
    case "polyline": {
      const pts = entityCorners(e);
      pts.forEach((p) => out.push({ p, kind: "end" }));
      for (let i = 0; i < pts.length - (e.kind === "polyline" && !e.closed ? 1 : 0); i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        out.push({ p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], kind: "mid" });
      }
      if (e.kind !== "polyline") out.push({ p: e.center, kind: "center" });
    }
  }
  return out;
}

// -------------------------------------------------------- trim & extend

/** Turn rects/polygons/polylines into separate lines (needed before trimming one side). */
export function explode(e: SketchEntity): SketchEntity[] {
  if (e.kind !== "rect" && e.kind !== "polygon" && e.kind !== "polyline") return [e];
  return entityPrims(e).map((p, i) => ({ id: uid(), kind: "line", a: (p as { a: Vec2 }).a, b: (p as { b: Vec2 }).b, construction: e.construction, was: `${e.id}:${i}` }));
}

/**
 * A rectangle or polygon taken apart into lines that stay joined at the
 * corners (Coincident), so dragging one corner moves just that corner and the
 * two sides meeting there. A rectangle's sides also stay square to each other
 * (Horizontal / Vertical when it isn't turned, else Perpendicular / Parallel),
 * so it stretches as a rectangle; a polygon's corners move freely. The shape's
 * own constraints follow: its corners become the lines' ends, its width and
 * height the lengths of two sides; ones about its centre go.
 */
export function explodeJoined(
  e: SketchEntity,
  constraints: SketchConstraint[],
  newId: () => string,
  regular = false,
): { lines: SketchEntity[]; extra: SketchEntity[]; constraints: SketchConstraint[]; ref: (r: { e: string; p: string }) => { e: string; p: string } | null } | null {
  if (e.kind !== "rect" && e.kind !== "polygon") return null;
  const k = entityCorners(e);
  const n = k.length;
  const lines: SketchEntity[] = k.map((a, i) => ({ id: newId(), kind: "line", a, b: k[(i + 1) % n], was: `${e.id}:${i}`, ...(e.construction ? { construction: true } : {}) }));
  const sid = (i: number) => lines[((i % n) + n) % n].id;
  // `regular`: a polygon's sides stay a regular polygon - its corners on a construction circle round its centre, its
  // sides all the same length; a corner or side dragged turns and sizes the whole polygon, it doesn't bend it.
  // (Without it a corner moves alone.)
  const ring: SketchEntity | null = e.kind === "polygon" && regular ? { id: newId(), kind: "circle", center: [...e.center] as Vec2, radius: e.radius, construction: true } : null;
  const ref = (r: { e: string; p: string }) => {
    if (r.e !== e.id) return r;
    if (ring && r.p === "c") return { e: ring.id, p: "c" };
    const m = /^k(\d+)$/.exec(r.p);
    return m ? { e: sid(Number(m[1])), p: "a" } : null;
  };
  const cs: SketchConstraint[] = [];
  for (const c of constraints) {
    const onShape = c.curves?.includes(e.id);
    if (onShape) {
      if (c.type === "dim" && e.kind === "rect" && (c.prop === "w" || c.prop === "h")) cs.push({ ...c, curves: [sid(c.prop === "w" ? 0 : 1)], prop: "length" });
      // Other sizes and relations of the whole shape no longer have a curve to hold.
      continue;
    }
    if (c.pts?.some((r) => r.e === e.id)) {
      const pts = c.pts.map(ref);
      if (pts.some((r) => !r)) continue;
      cs.push({ ...c, pts: pts as { e: string; p: string }[] });
    } else cs.push(c);
  }
  for (let i = 0; i < n; i++) cs.push({ id: newId(), type: "coincident", pts: [{ e: sid(i), p: "b" }, { e: sid(i + 1), p: "a" }] });
  if (ring) {
    for (let i = 0; i < n; i++) cs.push({ id: newId(), type: "coincident", pts: [{ e: sid(i), p: "a" }], curves: [ring.id] });
    for (let i = 0; i + 1 < n; i++) cs.push({ id: newId(), type: "equal", curves: [sid(i), sid(i + 1)] });
  }
  if (e.kind === "rect") {
    const turn = ((e.rotation % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    if (Math.min(turn, Math.PI / 2 - turn) < 1e-9) {
      const flat = Math.abs(Math.cos(e.rotation)) > 0.5;
      cs.push({ id: newId(), type: flat ? "horizontal" : "vertical", curves: [sid(0)] }, { id: newId(), type: flat ? "horizontal" : "vertical", curves: [sid(2)] });
      cs.push({ id: newId(), type: flat ? "vertical" : "horizontal", curves: [sid(1)] }, { id: newId(), type: flat ? "vertical" : "horizontal", curves: [sid(3)] });
    } else {
      cs.push({ id: newId(), type: "perpendicular", curves: [sid(0), sid(1)] });
      cs.push({ id: newId(), type: "parallel", curves: [sid(0), sid(2)] }, { id: newId(), type: "parallel", curves: [sid(1), sid(3)] });
    }
  }
  return { lines, extra: ring ? [ring] : [], constraints: cs, ref };
}

/** Parameters where other entities cross primitive `p`. */
export function crossings(p: Prim, others: Prim[]): number[] {
  const ts: number[] = [];
  const n = Math.max(primSegments(p), 1) * 4;
  const A = Array.from({ length: n + 1 }, (_, i) => evalPrim(p, i / n));
  for (const q of others) {
    const m = Math.max(primSegments(q), 1) * 4;
    const B = Array.from({ length: m + 1 }, (_, i) => evalPrim(q, i / m));
    const crossed = ts.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        const h = segHit2(A[i], A[i + 1], B[j], B[j + 1]);
        if (!h) continue;
        // The samples only find it roughly: put it exactly on both curves.
        const [t] = refineCrossing(p, q, (i + h[0]) / n, (j + h[1]) / m);
        if (t >= -1e-9 && t <= 1 + 1e-9) ts.push(Math.min(1, Math.max(0, t)));
      }
    }
    // A curve that ends right on p (e.g. an arc left by an earlier trim) counts
    // as a crossing there: its samples may stop just short of p's. (Within a thousandth of a millimetre: a line drawn
    // to touch a circle and made tangent ends a few hundred-thousandths off it, and a tap meant for the circle's piece
    // between two such lines deleted the whole circle.)
    if (!isClosedPrim(q)) {
      const size = Math.max(1, ...A.map((v) => Math.max(Math.abs(v[0]), Math.abs(v[1]))));
      for (const E of [evalPrim(q, 0), evalPrim(q, 1)]) {
        const c = closestOnPrim(p, E);
        // (Past the old hair's breadth, only where q does not cross p by that end: a line crossing at a slant and
        // ending a little past was cut twice, and Trim left a stub a few ten-thousandths long, the line's name on it.)
        const near = (t: number) => { const P = evalPrim(p, t); return Math.hypot(P[0] - E[0], P[1] - E[1]) < 2e-3; };
        if (c.d < size * 1e-7 || (c.d < 1e-3 && !ts.slice(crossed).some(near))) ts.push(c.t);
      }
    }
  }
  return ts.sort((a, b) => a - b);
}

/**
 * Newton on P(t) = Q(s): a crossing found between samples, moved exactly onto
 * both curves (round curves are only approximated by their samples - a cut
 * there would leave a hair-thin gap). Straight pieces are exact already.
 */
function refineCrossing(p: Prim, q: Prim, t: number, s: number): [number, number] {
  const round = (x: Prim) => x.t === "circle" || x.t === "ellipse";
  if (!round(p) && !round(q)) return [t, s];
  const t0 = t;
  const s0 = s;
  const h = 1e-7;
  for (let it = 0; it < 30; it++) {
    const P = evalPrim(p, t);
    const Q = evalPrim(q, s);
    const fx = P[0] - Q[0];
    const fy = P[1] - Q[1];
    const Pt = evalPrim(p, t + h);
    const Qs = evalPrim(q, s + h);
    const a = (Pt[0] - P[0]) / h;
    const c = (Pt[1] - P[1]) / h;
    const b = -(Qs[0] - Q[0]) / h;
    const d = -(Qs[1] - Q[1]) / h;
    const det = a * d - b * c;
    if (Math.abs(det) < 1e-14) break;
    const dt = (d * fx - b * fy) / det;
    const ds = (-c * fx + a * fy) / det;
    t -= dt;
    s -= ds;
    if (Math.abs(dt) < 1e-15 && Math.abs(ds) < 1e-15) break;
  }
  // Wandered off to some other crossing (or nowhere): keep the rough one.
  if (!Number.isFinite(t) || !Number.isFinite(s) || Math.abs(t - t0) > 0.05 || Math.abs(s - s0) > 0.05) return [t0, s0];
  return [t, s];
}

/** Where segments ab and cd cross: fractions along each (null if they don't). */
function segHit2(a: Vec2, b: Vec2, c: Vec2, d: Vec2): [number, number] | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-14) return null;
  const qx = c[0] - a[0];
  const qy = c[1] - a[1];
  const u = (qx * sy - qy * sx) / den;
  const v = (qx * ry - qy * rx) / den;
  return u >= -1e-9 && u <= 1 + 1e-9 && v >= -1e-9 && v <= 1 + 1e-9 ? [u, v] : null;
}

function segHit(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-14) return null;
  const qx = c[0] - a[0];
  const qy = c[1] - a[1];
  const u = (qx * sy - qy * sx) / den;
  const v = (qx * ry - qy * rx) / den;
  return u >= -1e-9 && u <= 1 + 1e-9 && v >= -1e-9 && v <= 1 + 1e-9 ? u : null;
}

/** Remove the piece of `id` under `at` that lies between crossings. Returns the new entity list. */
export function trim(entities: SketchEntity[], id: string, at: Vec2): SketchEntity[] {
  let list = entities;
  let target = list.find((e) => e.id === id);
  if (!target) return entities;
  // Straight-sided shapes: trim the one side that was tapped.
  if (target.kind === "rect" || target.kind === "polygon" || target.kind === "polyline") {
    const parts = explode(target);
    list = list.flatMap((e) => (e.id === id ? parts : [e]));
    target = parts.reduce((best, e) => (closestOnPrim(entityPrims(e)[0], at).d < closestOnPrim(entityPrims(best)[0], at).d ? e : best));
  }
  const prim = entityPrims(target)[0];
  const others = list.filter((e) => e.id !== target!.id && !e.construction).flatMap(entityPrims);
  const ts = crossings(prim, others).filter((t, i, a) => i === 0 || t - a[i - 1] > 1e-6);
  const tap = closestOnPrim(prim, at).t;
  const closed = isClosedPrim(prim);
  // A closed curve's start and end are the same point: a crossing there may be found at both. (A line ending where a
  // circle starts left a piece of no length when the circle was trimmed.)
  if (closed && ts.length > 1 && ts[ts.length - 1] - ts[0] > 1 - 1e-6) ts.pop();
  const keep: [number, number][] = [];
  // Tapped right on a crossing, the pieces both sides of it hold the tap: only the one whose middle is nearest the tap
  // goes (both went, and a line crossed in its middle was removed whole).
  const nearest = (spans: [number, number][]): [number, number] => {
    const off = ([t0, t1]: [number, number]) => {
      const m = (t0 + t1) / 2;
      const q = evalPrim(prim, closed ? m - Math.floor(m) : m);
      return Math.hypot(q[0] - at[0], q[1] - at[1]);
    };
    return spans.reduce((a, b) => (off(b) < off(a) ? b : a));
  };
  const holds = ([t0, t1]: [number, number]) => tap >= t0 - 1e-9 && tap <= t1 + 1e-9;
  if (closed) {
    if (ts.length < 2) return list.filter((e) => e.id !== target!.id);
    // The removed piece is between the crossings around the tap (cyclically).
    const spans: [number, number][] = ts.slice(0, -1).map((t, i) => [t, ts[i + 1]]);
    spans.push([ts[ts.length - 1], ts[0] + 1], [ts[ts.length - 1] - 1, ts[0]]);
    const [lo, hi] = nearest(spans.filter(holds).length ? spans.filter(holds) : [spans[spans.length - 1]]);
    keep.push([hi, lo + 1]);
  } else {
    const cuts = [0, ...ts.filter((t) => t > 1e-6 && t < 1 - 1e-6), 1];
    const spans: [number, number][] = cuts.slice(0, -1).map((t, i) => [t, cuts[i + 1]]);
    const gone = nearest(spans.filter(holds).length ? spans.filter(holds) : spans);
    for (const sp of spans) if (sp !== gone) keep.push(sp);
  }
  const pieces = keep.map(([t0, t1]) => {
    const piece = pieceEntity(prim, t0, t1, target!.construction);
    // An end that wasn't cut stays exactly where it was (not re-evaluated).
    if (!closed && (piece.kind === "line" || piece.kind === "arc") && (target!.kind === "line" || target!.kind === "arc")) {
      if (t0 === 0) piece.a = target!.a;
      if (t1 === 1) piece.b = target!.b;
    }
    return piece;
  });
  // The piece that keeps the start (or the only one left) keeps the curve's id,
  // so what's tied to it stays tied (see carryConstraints).
  if (pieces.length) {
    const i = closed ? 0 : Math.max(0, keep.findIndex(([t0]) => t0 === 0));
    pieces[i] = { ...pieces[i], id: target.id };
  }
  return list.flatMap((e) => (e.id === target!.id ? pieces : [e]));
}

/**
 * Break (as Trim, but nothing goes): the curve under `at` is cut where the curves crossing it nearest the tap on
 * either side cross it, so the piece between them is a curve of its own (a shape: the tapped side first comes off
 * it). Null when nothing crosses it.
 */
export function breakAt(entities: SketchEntity[], id: string, at: Vec2): { entities: SketchEntity[]; parts: string[]; exploded: boolean } | null {
  let list = entities;
  let target = list.find((e) => e.id === id);
  if (!target) return null;
  let exploded = false;
  if (target.kind === "rect" || target.kind === "polygon" || target.kind === "polyline") {
    const parts = explode(target);
    list = list.flatMap((e) => (e.id === id ? parts : [e]));
    target = parts.reduce((best, e) => (closestOnPrim(entityPrims(e)[0], at).d < closestOnPrim(entityPrims(best)[0], at).d ? e : best));
    exploded = true;
  }
  const prim = entityPrims(target)[0];
  if (!prim) return null;
  const others = list.filter((e) => e.id !== target!.id && !e.construction).flatMap(entityPrims);
  const ts = crossings(prim, others).filter((t, i, a) => i === 0 || t - a[i - 1] > 1e-6);
  const tap = closestOnPrim(prim, at).t;
  const closed = isClosedPrim(prim);
  let spans: [number, number][];
  if (closed) {
    if (ts.length < 2) return null;
    let lo = ts[ts.length - 1] - 1;
    let hi = ts[0];
    for (let i = 0; i < ts.length - 1; i++) if (tap >= ts[i] && tap <= ts[i + 1]) ((lo = ts[i]), (hi = ts[i + 1]));
    if (tap > ts[ts.length - 1]) ((lo = ts[ts.length - 1]), (hi = ts[0] + 1));
    spans = [[hi, lo + 1], [lo, hi]];
  } else {
    const inner = ts.filter((t) => t > 1e-6 && t < 1 - 1e-6);
    if (!inner.length) return null;
    const lo = Math.max(0, ...inner.filter((t) => t <= tap));
    const hi = Math.min(1, ...inner.filter((t) => t >= tap));
    spans = [[0, lo], [lo, hi], [hi, 1]].filter(([t0, t1]) => t1 - t0 > 1e-6) as [number, number][];
    if (spans.length < 2) return null;
  }
  const pieces = spans.map(([t0, t1], i) => {
    const piece = pieceEntity(prim, t0, t1, target!.construction);
    if (!closed && (piece.kind === "line" || piece.kind === "arc") && (target!.kind === "line" || target!.kind === "arc")) {
      if (t0 === 0) piece.a = target!.a;
      if (t1 === 1) piece.b = target!.b;
    }
    return i === 0 ? { ...piece, id: target!.id } : piece;
  });
  return { entities: list.flatMap((e) => (e.id === target!.id ? pieces : [e])), parts: pieces.map((x) => x.id), exploded };
}

/** Entity for part [t0, t1] of a primitive (t may exceed 1 for closed curves). */
export function pieceEntity(p: Prim, t0: number, t1: number, construction?: boolean): SketchEntity {
  const at = (t: number) => evalPrim(p, isClosedPrim(p) && p.t !== "spline" ? t : Math.min(1, t > 1 ? t - 1 : t));
  if (p.t === "line") return { id: uid(), kind: "line", a: at(t0), b: at(t1), construction };
  if (p.t === "circle") return { id: uid(), kind: "arc", a: at(t0), m: at((t0 + t1) / 2), b: at(t1), construction };
  // An ellipse: a part of it, exactly. (It was a fit spline through 13 points, 0.1 off a 20 x 4 ellipse.)
  if (p.t === "ellipse") return { id: uid(), kind: "ellipse", center: p.c, rx: p.rx, ry: p.ry, rotation: p.rot, a0: p.a0 + p.sweep * t0, sweep: p.sweep * (t1 - t0), construction };
  // A spline: a fit spline through samples of it - four to each span of the part kept (13 in all, a wavy spline's
  // long piece strayed 1.6 from it).
  const spans = p.t === "spline" ? (p.pts.length - 1) / SPLINE_PER_SPAN : 1;
  const n = Math.max(12, Math.ceil(spans * Math.abs(t1 - t0) * 4));
  const pts = Array.from({ length: n + 1 }, (_, i) => at(t0 + ((t1 - t0) * i) / n));
  return { id: uid(), kind: "spline", points: pts, closed: false, mode: "fit", construction };
}

/**
 * Extend the end of a line or arc nearest `at` to the next curve it would hit:
 * a line straight on, an arc along its own circle.
 */
export function extend(entities: SketchEntity[], id: string, at: Vec2): SketchEntity[] | null {
  const e = entities.find((x) => x.id === id);
  if (!e || (e.kind !== "line" && e.kind !== "arc")) return null;
  const endB = Math.hypot(at[0] - e.b[0], at[1] - e.b[1]) < Math.hypot(at[0] - e.a[0], at[1] - e.a[1]);
  const others = entities.filter((x) => x.id !== id && !x.construction).flatMap(entityPrims);
  let path: Prim;
  if (e.kind === "line") {
    const from = endB ? e.b : e.a;
    const other = endB ? e.a : e.b;
    const dx = from[0] - other[0];
    const dy = from[1] - other[1];
    const L = Math.hypot(dx, dy) || 1;
    // Far enough to pass everything in the sketch (and short enough to refine on).
    let reach = 1;
    for (const x of entities) for (const p of pointsOf(x)) reach = Math.max(reach, Math.hypot(p.at[0] - from[0], p.at[1] - from[1]));
    for (const q of others) for (let i = 0; i <= 8; i++) {
      const p = evalPrim(q, i / 8);
      reach = Math.max(reach, Math.hypot(p[0] - from[0], p[1] - from[1]));
    }
    reach *= 3;
    path = { t: "line", a: from, b: [from[0] + (dx / L) * reach, from[1] + (dy / L) * reach], src: "" };
  } else {
    const c = arcFrom3(e.a, e.m, e.b);
    if (!c) return null;
    // On round its circle from that end, the way the arc runs, up to its other end.
    const dir = endB ? Math.sign(c.sweep) : -Math.sign(c.sweep);
    const start = endB ? c.a0 + c.sweep : c.a0;
    path = { t: "circle", c: c.c, r: c.r, a0: start, sweep: dir * (2 * Math.PI - Math.abs(c.sweep)), src: "" };
  }
  const ts = crossings(path, others).filter((t) => t > 1e-9);
  if (!ts.length) return null;
  const to = evalPrim(path, ts[0]);
  if (e.kind === "line") return entities.map((x) => (x.id === id ? { ...e, ...(endB ? { b: to } : { a: to }) } : x));
  return entities.map((x) => (x.id === id ? moveEnd(e, endB ? "b" : "a", to) : x));
}

/** Which end of an open curve the pick is nearer to ("a" or "b"); null for closed curves. */
export function endNear(e: SketchEntity, at: Vec2): "a" | "b" | null {
  const se = splineEnds(e);
  if (se) return Math.hypot(at[0] - se[0][0], at[1] - se[0][1]) <= Math.hypot(at[0] - se[1][0], at[1] - se[1][1]) ? "a" : "b";
  if (e.kind !== "line" && e.kind !== "arc") return null;
  return Math.hypot(at[0] - e.a[0], at[1] - e.a[1]) <= Math.hypot(at[0] - e.b[0], at[1] - e.b[1]) ? "a" : "b";
}

type Carrier = { kind: "line"; p: Vec2; d: Vec2 } | { kind: "circle"; c: Vec2; r: number };

type Piece = Extract<SketchEntity, { kind: "line" | "arc" | "spline" | "ellipse" }>;
type EllipseE = Extract<SketchEntity, { kind: "ellipse" }>;

/** Where an open spline starts and ends (its real curve ends). */
export function splineEnds(e: SketchEntity): [Vec2, Vec2] | null {
  if (e.kind !== "spline" || e.closed || e.points.length < 2) return null;
  const p = entityPrims(e)[0];
  return [evalPrim(p, 0), evalPrim(p, 1)];
}

/** A point of an ellipse at angle `t` of its own, and the way straight out of it there (of length 1). */
function ellipseAt(e: EllipseE, t: number): { p: Vec2; n: Vec2 } {
  const [c, s] = [Math.cos(e.rotation), Math.sin(e.rotation)];
  const [x, y] = [e.rx * Math.cos(t), e.ry * Math.sin(t)];
  const [nx, ny] = [e.ry * Math.cos(t), e.rx * Math.sin(t)];
  const L = Math.hypot(nx, ny) || 1;
  return { p: [e.center[0] + x * c - y * s, e.center[1] + x * s + y * c], n: [(nx * c - ny * s) / L, (nx * s + ny * c) / L] };
}

/** Where part of an ellipse starts and ends (null: a whole one, or no ellipse). */
export function ellipseEnds(e: SketchEntity): [Vec2, Vec2] | null {
  if (e.kind !== "ellipse" || e.sweep === undefined) return null;
  return [ellipseAt(e, e.a0 ?? 0).p, ellipseAt(e, (e.a0 ?? 0) + e.sweep).p];
}

/** As round as a circle (its two radii the same): its offset is the same with another radius, exactly. */
const roundEllipse = (e: EllipseE) => Math.abs(e.rx - e.ry) <= 1e-9 * Math.max(e.rx, e.ry);

/**
 * The curve a set distance from an ellipse, or from part of one, as a few points along it: each that far out along
 * the ellipse's own normal there (d > 0: away from the centre; a part: from its start to its end, both in). Null:
 * inward by as much as its tightest bend or more - the curve would fold over itself.
 */
function ellipseParallel(e: EllipseE, d: number): Vec2[] | null {
  const part = e.sweep !== undefined;
  const a0 = part ? (e.a0 ?? 0) : 0;
  const sweep = part ? e.sweep! : 2 * Math.PI;
  if (d < 0) {
    const n = Math.max(8, Math.ceil((Math.abs(sweep) / (Math.PI / 2)) * 48));
    for (let i = 0; i <= n; i++) {
      const t = a0 + (sweep * i) / n;
      // (How tightly it bends there: the radius of the circle that fits it.)
      const bend = Math.pow(e.rx * e.rx * Math.sin(t) ** 2 + e.ry * e.ry * Math.cos(t) ** 2, 1.5) / (e.rx * e.ry);
      if (-d >= bend * (1 - 1e-9)) return null;
    }
  }
  // Where along it the points go: evenly by its own angle and by the way its normal turns, half and half. (By its
  // own angle alone a long thin one had too few points round its tips, by the normal alone too few along its
  // sides.) A part: more closely toward its two ends, where the spline has nothing beyond to lean on.
  const turn = (t: number) => t + 0.5 * Math.atan2((e.rx - e.ry) * Math.sin(t) * Math.cos(t), e.ry * Math.cos(t) ** 2 + e.rx * Math.sin(t) ** 2);
  const [y0, y1] = [turn(a0), turn(a0 + sweep)];
  const at = (y: number): number => {
    let [lo, hi] = [a0, a0 + sweep];
    for (let i = 0; i < 52; i++) {
      const m = (lo + hi) / 2;
      if (turn(m) < y === y0 < y1) lo = m;
      else hi = m;
    }
    return (lo + hi) / 2;
  };
  const m = part ? Math.max(6, Math.ceil((Math.abs(y1 - y0) / (Math.PI / 2)) * 12)) : 40;
  const ease = (u: number) => 0.25 * u + 0.75 * (6 * u ** 5 - 15 * u ** 4 + 10 * u ** 3);
  const out: Vec2[] = [];
  for (let i = 0; i <= (part ? m : m - 1); i++) {
    const t = i === 0 ? a0 : part && i === m ? a0 + sweep : at(y0 + (y1 - y0) * (part ? ease(i / m) : i / m));
    const { p, n: out1 } = ellipseAt(e, t);
    out.push([p[0] + out1[0] * d, p[1] + out1[1] * d]);
  }
  return out;
}

/**
 * The control points of the smooth curve (a spline of the "control" kind) that passes through `q`: an open one from
 * the first to the last, its ends exactly on them, or a closed one round them all.
 */
function splineThrough(q: Vec2[], closed: boolean): Vec2[] {
  const n = q.length;
  if (closed) {
    // (C[k-1] + 4 C[k] + C[k+1]) / 6 = Q[k], round and round: each sweep halves what is left of the error.
    let c = q.map((p): Vec2 => [p[0], p[1]]);
    for (let it = 0; it < 70; it++) c = c.map((_, k): Vec2 => [(6 * q[k][0] - c[(k + n - 1) % n][0] - c[(k + 1) % n][0]) / 4, (6 * q[k][1] - c[(k + n - 1) % n][1] - c[(k + 1) % n][1]) / 4]);
    return c;
  }
  if (n < 3) return q.map((p): Vec2 => [p[0], p[1]]);
  // The same, the two end ones the points themselves.
  const b = new Array<number>(n).fill(4);
  const r = q.map((p): Vec2 => [6 * p[0], 6 * p[1]]);
  const lower = (i: number) => (i === n - 1 ? 0 : 1);
  const upper = (i: number) => (i === 0 ? 0 : 1);
  b[0] = b[n - 1] = 1;
  r[0] = [q[0][0], q[0][1]];
  r[n - 1] = [q[n - 1][0], q[n - 1][1]];
  for (let i = 1; i < n; i++) {
    const w = lower(i) / b[i - 1];
    b[i] -= w * upper(i - 1);
    r[i] = [r[i][0] - w * r[i - 1][0], r[i][1] - w * r[i - 1][1]];
  }
  const c = new Array<Vec2>(n);
  c[n - 1] = [r[n - 1][0] / b[n - 1], r[n - 1][1] / b[n - 1]];
  for (let i = n - 2; i >= 0; i--) c[i] = [(r[i][0] - upper(i) * c[i + 1][0]) / b[i], (r[i][1] - upper(i) * c[i + 1][1]) / b[i]];
  return c;
}

/**
 * Where the curve a distance `d` from an ellipse crosses a line or a circle, nearest one end of the part given: the
 * ellipse's own angle there - past the end (the curve carried on along the ellipse) or short of it (cut back).
 * Null: it ends on it already, or does not reach it within a quarter turn.
 */
function ellipseMeets(e: EllipseE, d: number, k: Carrier, end: "a" | "b"): number | null {
  const sweep = e.sweep ?? 0;
  const te = (e.a0 ?? 0) + (end === "b" ? sweep : 0);
  const off = (t: number): number => {
    const { p, n } = ellipseAt(e, t);
    const q: Vec2 = [p[0] + n[0] * d, p[1] + n[1] * d];
    if (k.kind === "circle") return Math.hypot(q[0] - k.c[0], q[1] - k.c[1]) - k.r;
    return ((q[0] - k.p[0]) * k.d[1] - (q[1] - k.p[1]) * k.d[0]) / (Math.hypot(k.d[0], k.d[1]) || 1);
  };
  const g0 = off(te);
  if (Math.abs(g0) < 1e-9 * Math.max(1, e.rx, e.ry)) return null;
  const h = 0.01;
  // Step by step both ways at once, so the nearer crossing is the one found.
  const reach = [Math.PI / 2, Math.min(Math.PI / 2, Math.abs(sweep) * 0.9)];
  const way = [(end === "b" ? 1 : -1) * Math.sign(sweep), (end === "b" ? -1 : 1) * Math.sign(sweep)];
  const last = [g0, g0];
  for (let i = 1; i * h <= Math.PI / 2 + h; i++) {
    for (const s of [0, 1]) {
      if (i * h > reach[s] + h) continue;
      const g = off(te + way[s] * i * h);
      if (g === 0 || g < 0 !== last[s] < 0) {
        let [lo, hi] = [te + way[s] * (i - 1) * h, te + way[s] * i * h];
        for (let it = 0; it < 60; it++) {
          const m = (lo + hi) / 2;
          if (off(m) < 0 === last[s] < 0) lo = m;
          else hi = m;
        }
        return (lo + hi) / 2;
      }
      last[s] = g;
    }
  }
  return null;
}

/** The same curve run the other way. */
function reverseIf(e: SketchEntity, rev: boolean): SketchEntity {
  if (!rev) return e;
  if (e.kind === "line" || e.kind === "arc") return { ...e, a: e.b, b: e.a } as SketchEntity;
  if (e.kind === "spline") return { ...e, points: [...e.points].reverse(), ...(e.z ? { z: [...e.z].reverse() } : {}), ...(e.ends ? { ends: [e.ends[1], e.ends[0]] } : {}) };
  if (e.kind === "ellipse" && e.sweep !== undefined) return { ...e, a0: (e.a0 ?? 0) + e.sweep, sweep: -e.sweep };
  return e;
}

/** Point on a circle in the direction of q. */
function towards(c: Vec2, q: Vec2, r: number): Vec2 {
  const L = Math.hypot(q[0] - c[0], q[1] - c[1]) || 1;
  return [c[0] + ((q[0] - c[0]) / L) * r, c[1] + ((q[1] - c[1]) / L) * r];
}

/** A spline end's tangent as a line carrier (to carry it on straight). */
function splineEndCarrier(e: SketchEntity, end: "a" | "b"): Carrier | null {
  if (e.kind !== "spline") return null;
  const p = entityPrims(e)[0];
  const q = evalPrim(p, end === "a" ? 0 : 1);
  const r = evalPrim(p, end === "a" ? 0.01 : 0.99);
  return { kind: "line", p: q, d: [q[0] - r[0], q[1] - r[1]] };
}

function carrierOf(e: SketchEntity): Carrier | null {
  if (e.kind === "line") return { kind: "line", p: e.a, d: [e.b[0] - e.a[0], e.b[1] - e.a[1]] };
  if (e.kind === "arc") {
    const c = arcFrom3(e.a, e.m, e.b);
    return c ? { kind: "circle", c: c.c, r: c.r } : null;
  }
  return null;
}

/** Where two infinite lines / full circles cross. */
function carrierCrossings(u: Carrier, v: Carrier): Vec2[] {
  if (u.kind === "circle" && v.kind === "line") return carrierCrossings(v, u);
  if (u.kind === "line" && v.kind === "line") {
    const det = u.d[0] * v.d[1] - u.d[1] * v.d[0];
    if (Math.abs(det) < 1e-12 * (Math.hypot(...u.d) * Math.hypot(...v.d) || 1)) return [];
    const t = ((v.p[0] - u.p[0]) * v.d[1] - (v.p[1] - u.p[1]) * v.d[0]) / det;
    return [[u.p[0] + u.d[0] * t, u.p[1] + u.d[1] * t]];
  }
  if (u.kind === "line" && v.kind === "circle") {
    const L = Math.hypot(...u.d) || 1;
    const d: Vec2 = [u.d[0] / L, u.d[1] / L];
    const f: Vec2 = [u.p[0] - v.c[0], u.p[1] - v.c[1]];
    const b = f[0] * d[0] + f[1] * d[1];
    const disc = b * b - (f[0] * f[0] + f[1] * f[1] - v.r * v.r);
    if (disc < -1e-12) return [];
    const s = Math.sqrt(Math.max(0, disc));
    return [-b - s, -b + s].map((t) => [u.p[0] + d[0] * t, u.p[1] + d[1] * t] as Vec2);
  }
  if (u.kind === "circle" && v.kind === "circle") {
    const dx = v.c[0] - u.c[0];
    const dy = v.c[1] - u.c[1];
    const D = Math.hypot(dx, dy);
    if (D < 1e-12 || D > u.r + v.r + 1e-9 || D < Math.abs(u.r - v.r) - 1e-9) return [];
    const a = (u.r * u.r - v.r * v.r + D * D) / (2 * D);
    const h = Math.sqrt(Math.max(0, u.r * u.r - a * a));
    const m: Vec2 = [u.c[0] + (dx * a) / D, u.c[1] + (dy * a) / D];
    return [
      [m[0] - (dy * h) / D, m[1] + (dx * h) / D],
      [m[0] + (dy * h) / D, m[1] - (dx * h) / D],
    ];
  }
  return [];
}

/** Move one end of a line/arc to `to` (an arc keeps its circle and its other end). */
function moveEnd(e: SketchEntity, end: "a" | "b", to: Vec2): SketchEntity {
  if (e.kind === "line") return { ...e, [end]: to };
  if (e.kind === "spline" && !e.closed) {
    // The end fit point moves there.
    const pts = [...e.points];
    const i = end === "a" ? 0 : pts.length - 1;
    const was = pts[i];
    pts[i] = to;
    // (Its heights stay with its points: the spread above keeps them. A lead point there goes along with it.)
    const lead = e.ends?.[end === "a" ? 0 : 1];
    if (!lead || !e.ends) return { ...e, points: pts };
    const moved: Vec2 = [lead[0] + to[0] - was[0], lead[1] + to[1] - was[1]];
    return { ...e, points: pts, ends: end === "a" ? [moved, e.ends[1]] : [e.ends[0], moved] };
  }
  if (e.kind !== "arc") return e;
  const c = arcFrom3(e.a, e.m, e.b);
  if (!c) return e;
  const ang = (q: Vec2) => Math.atan2(q[1] - c.c[1], q[0] - c.c[0]);
  const a = end === "a" ? to : e.a;
  const b = end === "b" ? to : e.b;
  // Keep the arc's turning direction; the new mid point halves the new sweep.
  const dir = Math.sign(c.sweep) || 1;
  let sweep = ang(b) - ang(a);
  while (dir > 0 && sweep <= 1e-9) sweep += 2 * Math.PI;
  while (dir < 0 && sweep >= -1e-9) sweep -= 2 * Math.PI;
  const t = ang(a) + sweep / 2;
  return { ...e, a, b, m: [c.c[0] + c.r * Math.cos(t), c.c[1] + c.r * Math.sin(t)] };
}

/**
 * Extend (or trim) two open curves so the picked ends meet: each pick says
 * which end (the half that was tapped). Lines run along their direction,
 * arcs along their circle. Picking both halves of one arc closes it into a circle.
 */
export function joinEnds(entities: SketchEntity[], first: { id: string; at: Vec2 }, second: { id: string; at: Vec2 }): SketchEntity[] | null {
  const e1 = entities.find((x) => x.id === first.id);
  const e2 = entities.find((x) => x.id === second.id);
  if (!e1 || !e2) return null;
  const end1 = endNear(e1, first.at);
  const end2 = endNear(e2, second.at);
  if (!end1 || !end2) return null;
  if (e1.id === e2.id) {
    if (e1.kind !== "arc" || end1 === end2) return null;
    const c = arcFrom3(e1.a, e1.m, e1.b);
    if (!c) return null;
    const circle: SketchEntity = { id: e1.id, kind: "circle", center: c.c, radius: c.r, construction: e1.construction };
    return entities.map((x) => (x.id === e1.id ? circle : x));
  }
  // A spline end carries on along its end tangent.
  const k1 = carrierOf(e1) ?? splineEndCarrier(e1, end1);
  const k2 = carrierOf(e2) ?? splineEndCarrier(e2, end2);
  if (!k1 || !k2) return null;
  const endPt = (e: SketchEntity, k: "a" | "b"): Vec2 => splineEnds(e)?.[k === "a" ? 0 : 1] ?? (e as Extract<SketchEntity, { kind: "line" | "arc" }>)[k];
  const p1 = endPt(e1, end1);
  const p2 = endPt(e2, end2);
  // A line running into a spline (as it is, or carried on): it stops on the spline itself.
  if ((e1.kind === "spline") !== (e2.kind === "spline")) {
    const [ln, lnEnd, sp] = e1.kind === "spline" ? [e2, end2, e1] : [e1, end1, e2];
    if (ln.kind === "line") {
      const from = ln[lnEnd];
      const other = lnEnd === "a" ? ln.b : ln.a;
      const L = Math.hypot(from[0] - other[0], from[1] - other[1]) || 1;
      const dir: Vec2 = [(from[0] - other[0]) / L, (from[1] - other[1]) / L];
      const A: Vec2 = [other[0] - dir[0] * 1e6, other[1] - dir[1] * 1e6];
      const B: Vec2 = [from[0] + dir[0] * 1e6, from[1] + dir[1] * 1e6];
      const pts = samplePrim(entityPrims(sp)[0], 0, 1);
      let best: Vec2 | null = null;
      let bd = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const u = segHit(A, B, pts[i], pts[i + 1]);
        if (u === null) continue;
        const q: Vec2 = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u];
        const dd = Math.hypot(q[0] - from[0], q[1] - from[1]);
        if (dd < bd) [bd, best] = [dd, q];
      }
      if (best) return entities.map((x) => (x.id === ln.id ? moveEnd(ln, lnEnd, best!) : x));
    }
  }
  const cands = carrierCrossings(k1, k2);
  if (!cands.length) return null;
  // The meeting point nearest both picked ends.
  const cost = (q: Vec2) => Math.hypot(q[0] - p1[0], q[1] - p1[1]) + Math.hypot(q[0] - p2[0], q[1] - p2[1]);
  const to = cands.reduce((m, q) => (cost(q) < cost(m) ? q : m), cands[0]);
  // A spline carries on to the meeting point (it becomes its new end point).
  const reach = (e: SketchEntity, end: "a" | "b"): SketchEntity => {
    // A line whose picked end would run past its other end to get there (the line to reach, tapped on its far half):
    // its other end goes instead. (The line was turned round onto itself, and the corner at its far end came apart.)
    if (e.kind === "line") {
      const p = e[end];
      const o = e[end === "a" ? "b" : "a"];
      const d: Vec2 = [o[0] - p[0], o[1] - p[1]];
      const L2 = d[0] * d[0] + d[1] * d[1];
      if (L2 > 0 && (to[0] - p[0]) * d[0] + (to[1] - p[1]) * d[1] > L2 * (1 + 1e-9)) end = end === "a" ? "b" : "a";
    }
    if (e.kind !== "spline") return moveEnd(e, end, to);
    // (A lead point at that end led away from the old end: dropped.)
    const ends: [Vec2 | null, Vec2 | null] | undefined = e.ends && (end === "a" ? [null, e.ends[1]] : [e.ends[0], null]);
    return { ...e, points: end === "a" ? [to, ...e.points] : [...e.points, to], ...(ends ? { ends } : {}) };
  };
  return entities.map((x) => (x.id === e1.id ? reach(e1, end1) : x.id === e2.id ? reach(e2, end2) : x));
}

/**
 * Cut a line or arc in two: at its midpoint, or at the point nearest `at`.
 * The second piece gets `newId`; returns null for other curves.
 */
export function splitEntity(entities: SketchEntity[], id: string, newId: string, at?: Vec2): SketchEntity[] | null {
  const e = entities.find((x) => x.id === id);
  if (!e) return null;
  if (e.kind === "line") {
    const d: Vec2 = [e.b[0] - e.a[0], e.b[1] - e.a[1]];
    const L2 = d[0] * d[0] + d[1] * d[1];
    let t = 0.5;
    if (at && L2 > 0) t = ((at[0] - e.a[0]) * d[0] + (at[1] - e.a[1]) * d[1]) / L2;
    if (!(t > 1e-6 && t < 1 - 1e-6)) return null;
    const m: Vec2 = [e.a[0] + d[0] * t, e.a[1] + d[1] * t];
    // (The new piece is not the side the first one was.)
    return entities.flatMap((x) => (x.id === id ? [{ ...e, b: m }, { ...e, id: newId, a: m, was: undefined }] : [x]));
  }
  if (e.kind === "arc") {
    const c = arcFrom3(e.a, e.m, e.b);
    if (!c) return null;
    let t = 0.5;
    if (at) {
      const ang = Math.atan2(at[1] - c.c[1], at[0] - c.c[0]);
      let f = (ang - c.a0) / c.sweep;
      // Bring the angle into the arc's own sweep.
      const turn = (2 * Math.PI) / Math.abs(c.sweep);
      while (f < 0) f += turn;
      while (f > 1 && f - turn >= 0) f -= turn;
      t = f;
    }
    if (!(t > 1e-6 && t < 1 - 1e-6)) return null;
    const pt = (u: number): Vec2 => [c.c[0] + c.r * Math.cos(c.a0 + c.sweep * u), c.c[1] + c.r * Math.sin(c.a0 + c.sweep * u)];
    const m = pt(t);
    return entities.flatMap((x) => (x.id === id ? [{ ...e, m: pt(t / 2), b: m }, { ...e, id: newId, a: m, m: pt((1 + t) / 2) }] : [x]));
  }
  return null;
}

/**
 * Where the grid (lines every `step`) crosses curve `e`, nearest to `at`; or
 * simply the curve's point nearest `at` if no grid line crosses it.
 */
export function gridPointOn(e: SketchEntity, at: Vec2, step: number): Vec2 {
  let best: { p: Vec2; d: number } | null = null;
  const consider = (p: Vec2) => {
    const d = Math.hypot(p[0] - at[0], p[1] - at[1]);
    if (!best || d < best.d) best = { p, d };
  };
  for (const prim of entityPrims(e)) {
    const n = Math.max(primSegments(prim), 1) * 4;
    const poly = Array.from({ length: n + 1 }, (_, i) => evalPrim(prim, i / n));
    for (let i = 0; i < n; i++) {
      const [a, b] = [poly[i], poly[i + 1]];
      for (const k of [0, 1] as const) {
        if (Math.abs(b[k] - a[k]) < 1e-12) continue;
        const lo = Math.min(a[k], b[k]);
        const hi = Math.max(a[k], b[k]);
        for (let g = Math.ceil(lo / step) * step; g <= hi; g += step) {
          // Onto the curve itself (not the straight piece between samples): halve the step until it sits on the grid line.
          let t0 = i / n;
          let t1 = (i + 1) / n;
          const f = (t: number) => evalPrim(prim, t)[k] - g;
          let f0 = f(t0);
          for (let it = 0; it < 50; it++) {
            const tm = (t0 + t1) / 2;
            const fm = f(tm);
            if (Math.sign(fm) === Math.sign(f0)) ((t0 = tm), (f0 = fm));
            else t1 = tm;
          }
          consider(evalPrim(prim, (t0 + t1) / 2));
        }
      }
    }
  }
  if (best) return (best as { p: Vec2 }).p;
  const prim = entityPrims(e)[0];
  return prim ? closestOnPrim(prim, at).pt : at;
}

/**
 * A curve split in pieces (`parts`, in its place): the steps that use it as part of a path (a sweep's path, a
 * loft's guide curve) use every piece from now on. They kept the first piece alone: a sweep stopped at the split,
 * or its path no longer joined, with no word. The same list when nothing uses the curve.
 */
export function followSplit<T extends { id: string }>(features: T[], sketch: string, id: string, parts: string[]): T[] {
  let any = false;
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) {
      const out = v.map(walk);
      return out.some((x, i) => x !== v[i]) ? out : v;
    }
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    if (o.kind === "sketch" && o.sketch === sketch && Array.isArray(o.entities) && o.entities.includes(id)) {
      any = true;
      const had = new Set(o.entities as string[]);
      return { ...o, entities: (o.entities as string[]).flatMap((e) => (e === id ? parts.filter((p) => p === id || !had.has(p)) : [e])) };
    }
    let out: Record<string, unknown> | null = null;
    for (const k of Object.keys(o)) {
      const w = walk(o[k]);
      if (w !== o[k]) (out ??= { ...o })[k] = w;
    }
    return out ?? v;
  };
  const next = features.map((f) => (f.id === sketch ? f : (walk(f) as T)));
  return any ? next : features;
}

/**
 * Split any curve where it's tapped. Lines: in half (or right at `at` with
 * `exact`). Straight-sided shapes (rectangle, polygon, outline): they come
 * apart into lines and the tapped side is split in half. Curves (arcs,
 * circles, ellipses, splines): where the grid crosses them, nearest the tap.
 * Returns the new list and the ids of the pieces.
 */
export function splitAny(entities: SketchEntity[], id: string, at: Vec2, step: number, exact: boolean, newId: () => string): { entities: SketchEntity[]; parts: string[]; exploded: boolean } | null {
  const e = entities.find((x) => x.id === id);
  if (!e) return null;
  if (e.kind === "line") {
    const n = newId();
    const out = splitEntity(entities, id, n, exact ? at : undefined);
    return out && { entities: out, parts: [id, n], exploded: false };
  }
  if (e.kind === "rect" || e.kind === "polygon" || e.kind === "polyline") {
    const sides = explode(e);
    const side = sides.reduce((m, x) => (closestOnPrim(entityPrims(x)[0], at).d < closestOnPrim(entityPrims(m)[0], at).d ? x : m));
    const list = entities.flatMap((x) => (x.id === id ? sides : [x]));
    const n = newId();
    const out = splitEntity(list, side.id, n, exact ? at : undefined);
    return out && { entities: out, parts: [...sides.map((x) => x.id), n], exploded: true };
  }
  const P = exact ? closestOnPrim(entityPrims(e)[0], at).pt : gridPointOn(e, at, step);
  if (e.kind === "arc") {
    const n = newId();
    const out = splitEntity(entities, id, n, P);
    return out && { entities: out, parts: [id, n], exploded: false };
  }
  if (e.kind === "circle") {
    // A whole circle: two half circles, meeting at the split point and opposite it.
    const t = Math.atan2(P[1] - e.center[1], P[0] - e.center[0]);
    const pt = (a: number): Vec2 => [e.center[0] + e.radius * Math.cos(a), e.center[1] + e.radius * Math.sin(a)];
    const n = newId();
    const a1: SketchEntity = { id, kind: "arc", a: pt(t), m: pt(t + Math.PI / 2), b: pt(t + Math.PI), construction: e.construction };
    const a2: SketchEntity = { id: n, kind: "arc", a: pt(t + Math.PI), m: pt(t + (3 * Math.PI) / 2), b: pt(t), construction: e.construction };
    return { entities: entities.flatMap((x) => (x.id === id ? [a1, a2] : [x])), parts: [id, n], exploded: true };
  }
  // Part of an ellipse: two parts of it, exactly. A spline of control points: each piece a spline through points on
  // it, as Trim makes them. (They became splines through the ellipse's points, 0.04 off a 20 x 8 one, and the point
  // split at went in among the control points - which the curve does not pass through - and bent it 4 mm off a
  // 40 mm curve.)
  if (!splineHeights(e) && ((e.kind === "ellipse" && e.sweep !== undefined) || (e.kind === "spline" && e.mode === "control"))) {
    const prim = entityPrims(e)[0];
    const T = closestOnPrim(prim, P).t;
    if (e.kind === "spline" && e.closed) {
      const open = { ...pieceEntity(prim, T, T + 1, e.construction), id };
      return { entities: entities.map((x) => (x.id === id ? open : x)), parts: [id], exploded: true };
    }
    if (!(T > 1e-6 && T < 1 - 1e-6)) return null;
    const n = newId();
    const pieces = [{ ...pieceEntity(prim, 0, T, e.construction), id }, { ...pieceEntity(prim, T, 1, e.construction), id: n }];
    return { entities: entities.flatMap((x) => (x.id === id ? pieces : [x])), parts: [id, n], exploded: e.kind === "spline" };
  }
  // A whole ellipse: two halves of it, exactly, meeting at the split point and opposite it, as a circle splits.
  // (It became a spline through 12 of its points, 0.4 off a 40 x 16 one.)
  if (e.kind === "ellipse" && e.sweep === undefined) {
    const prim = entityPrims(e)[0];
    const T = closestOnPrim(prim, P).t;
    const U = T < 0.5 ? T + 0.5 : T - 0.5;
    const n = newId();
    const halves = [{ ...pieceEntity(prim, T, T + 0.5, e.construction), id }, { ...pieceEntity(prim, U, U + 0.5, e.construction), id: n }];
    return { entities: entities.flatMap((x) => (x.id === id ? halves : [x])), parts: [id, n], exploded: true };
  }
  if (e.kind === "ellipse" || e.kind === "spline") {
    // An ellipse becomes a smooth closed spline through 12 of its points first.
    const prim = entityPrims(e)[0];
    let pts: Vec2[];
    let closed: boolean;
    let mode: "fit" | "control" = "fit";
    if (e.kind === "spline") {
      pts = e.points;
      closed = e.closed;
      mode = e.mode;
    } else if (e.sweep !== undefined) {
      // Part of an ellipse: an open spline through 13 of its points.
      pts = Array.from({ length: 13 }, (_, i) => evalPrim(prim, i / 12));
      closed = false;
    } else {
      pts = Array.from({ length: 12 }, (_, i) => evalPrim(prim, i / 12));
      closed = true;
    }
    // The span the point is on (spans run between consecutive points).
    const T = closestOnPrim(prim, P).t;
    const spans = closed ? pts.length : pts.length - 1;
    const s = Math.max(0, Math.min(spans - 1, Math.floor(T * spans + 1e-9)));
    // A spline with points off the plane: each piece keeps its points' heights, and the new end is as high as the
    // curve is there. (The pieces came out flat on the plane.)
    const z = splineHeights(e);
    const high = z ? splineHeightSamples(e) : null;
    const zP = high ? (high[Math.max(0, Math.min(high.length - 1, Math.round(T * (high.length - 1))))] ?? 0) : 0;
    const up = (list: number[]) => (z ? { z: list } : {});
    if (closed) {
      // A closed loop opens up at that point (one piece, both ends there).
      const ring = [...pts.slice(s + 1), ...pts.slice(0, s + 1)];
      const open: SketchEntity = { id, kind: "spline", points: [P, ...ring, P], closed: false, mode, construction: e.construction, ...up(z ? [zP, ...z.slice(s + 1), ...z.slice(0, s + 1), zP] : []) };
      return { entities: entities.map((x) => (x.id === id ? open : x)), parts: [id], exploded: true };
    }
    const n = newId();
    const first: SketchEntity = { id, kind: "spline", points: [...pts.slice(0, s + 1), P], closed: false, mode, construction: e.construction, ...up(z ? [...z.slice(0, s + 1), zP] : []) };
    const second: SketchEntity = { id: n, kind: "spline", points: [P, ...pts.slice(s + 1)], closed: false, mode, construction: e.construction, ...up(z ? [zP, ...z.slice(s + 1)] : []) };
    return { entities: entities.flatMap((x) => (x.id === id ? [first, second] : [x])), parts: [id, n], exploded: false };
  }
  return null;
}

/**
 * Fillet two lines picked by their halves: first they're extended/trimmed to
 * meet (like `joinEnds`), then the corner is rounded with radius `r`.
 */
export function filletEnds(entities: SketchEntity[], first: { id: string; at: Vec2 }, second: { id: string; at: Vec2 }, r: number): SketchEntity[] | null {
  const e1 = entities.find((x) => x.id === first.id);
  const e2 = entities.find((x) => x.id === second.id);
  if (e1?.kind !== "line" || e2?.kind !== "line" || e1.id === e2.id) return null;
  const joined = joinEnds(entities, first, second);
  if (!joined) return null;
  const end = endNear(e1, first.at)!;
  const corner = (joined.find((x) => x.id === e1.id) as Extract<SketchEntity, { kind: "line" }>)[end];
  const size = Math.max(Math.hypot(e1.b[0] - e1.a[0], e1.b[1] - e1.a[1]), Math.hypot(e2.b[0] - e2.a[0], e2.b[1] - e2.a[1]), 1);
  return filletCorner(joined, corner, r, size * 1e-7);
}

/**
 * Turn line `id2` so it makes `deg` degrees with line `id1`, about its end
 * nearest to line 1. Both lines are re-oriented to point away from where they
 * (would) meet, so their a→b directions span exactly that angle; `swapped`
 * lists lines whose ends were exchanged (point refs a/b must follow).
 */
export function angleLines(entities: SketchEntity[], id1: string, id2: string, deg: number): { entities: SketchEntity[]; swapped: string[] } | null {
  const l1 = entities.find((e) => e.id === id1);
  const l2 = entities.find((e) => e.id === id2);
  if (l1?.kind !== "line" || l2?.kind !== "line" || id1 === id2) return null;
  const d1raw: Vec2 = [l1.b[0] - l1.a[0], l1.b[1] - l1.a[1]];
  const L1 = Math.hypot(...d1raw);
  if (L1 < 1e-12) return null;
  // Pivot: the end of line 2 closest to line 1 (its infinite line).
  const off = (q: Vec2) => Math.abs((q[0] - l1.a[0]) * d1raw[1] - (q[1] - l1.a[1]) * d1raw[0]) / L1;
  const pivotIsA = off(l2.a) <= off(l2.b);
  const pivot = pivotIsA ? l2.a : l2.b;
  const far = pivotIsA ? l2.b : l2.a;
  const d2: Vec2 = [far[0] - pivot[0], far[1] - pivot[1]];
  const L2 = Math.hypot(...d2);
  if (L2 < 1e-12) return null;
  // Line 1 points away from the meeting point (its far end from line 2's pivot).
  const da = Math.hypot(l1.a[0] - pivot[0], l1.a[1] - pivot[1]);
  const db = Math.hypot(l1.b[0] - pivot[0], l1.b[1] - pivot[1]);
  const flip1 = db < da;
  const u: Vec2 = flip1 ? [-d1raw[0] / L1, -d1raw[1] / L1] : [d1raw[0] / L1, d1raw[1] / L1];
  // Keep the side line 2 is on now (counter-clockwise or clockwise from line 1).
  const side = u[0] * d2[1] - u[1] * d2[0] >= 0 ? 1 : -1;
  const t = Math.atan2(u[1], u[0]) + side * (deg * Math.PI) / 180;
  const nf: Vec2 = [pivot[0] + Math.cos(t) * L2, pivot[1] + Math.sin(t) * L2];
  const swapped: string[] = [];
  if (flip1) swapped.push(id1);
  if (!pivotIsA) swapped.push(id2);
  return {
    entities: entities.map((e) => (e.id === id1 && flip1 ? { ...l1, a: l1.b, b: l1.a } : e.id === id2 ? { ...l2, a: pivot, b: nf } : e)),
    swapped,
  };
}

/** A curve with open ends (line/arc), walked in the chain's direction. */
export interface ChainLink {
  id: string;
  /** Walked b→a rather than a→b. */
  reversed: boolean;
}

/**
 * Curves joined end to end with `id` (lines and arcs), in order. `closed`
 * when the last one comes back to where the first started.
 */
export function connectedChain(entities: SketchEntity[], id: string): { links: ChainLink[]; closed: boolean } | null {
  // Lines, arcs, open splines and parts of ellipses, by their two ends. (A part of an ellipse was left out: an
  // outline with a fillet's edge seen at a slant in it stopped there, and its pieces were offset each by itself.)
  type Open = { id: string; a: Vec2; b: Vec2 };
  const open: Open[] = entities.flatMap((e) => {
    if (e.construction) return [];
    if (e.kind === "line" || e.kind === "arc") return [{ id: e.id, a: e.a, b: e.b }];
    const ends = splineEnds(e) ?? ellipseEnds(e);
    return ends ? [{ id: e.id, a: ends[0], b: ends[1] }] : [];
  });
  const start = open.find((e) => e.id === id);
  if (!start) return null;
  const size = Math.max(1, ...open.flatMap((e) => [Math.abs(e.a[0]), Math.abs(e.a[1]), Math.abs(e.b[0]), Math.abs(e.b[1])]));
  const tol = size * 1e-7;
  const same = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol;
  const used = new Set([start.id]);
  const walk = (from: Vec2): ChainLink[] => {
    const out: ChainLink[] = [];
    let at = from;
    for (;;) {
      const next = open.find((e) => !used.has(e.id) && (same(e.a, at) || same(e.b, at)));
      if (!next) return out;
      used.add(next.id);
      const reversed = !same(next.a, at);
      out.push({ id: next.id, reversed });
      at = reversed ? next.a : next.b;
    }
  };
  const forward = walk(start.b);
  const last = forward.length ? open.find((e) => e.id === forward[forward.length - 1].id)! : start;
  const lastEnd = forward.length ? (forward[forward.length - 1].reversed ? last.a : last.b) : start.b;
  const closed = forward.length > 0 && same(lastEnd, start.a);
  // Not closed: also walk backwards from the start, then flip that part.
  const backward = closed ? [] : walk(start.a).reverse().map((l) => ({ ...l, reversed: !l.reversed }));
  return { links: [...backward, { id: start.id, reversed: false }, ...forward], closed };
}

/**
 * Offset a whole chain (e.g. a closed outline made of lines and arcs) by `d`:
 * each piece moves sideways and neighbours are trimmed/extended to meet again,
 * so a closed shape stays closed. Positive `d` grows a closed shape outward.
 */
export function offsetChain(entities: SketchEntity[], id: string, d: number, cross = true): SketchEntity[] | null {
  const chain = connectedChain(entities, id);
  if (!chain) return null;
  const byId = new Map(entities.map((e) => [e.id, e]));
  // Walk direction: flip pieces walked backwards so every piece runs along the chain.
  // (Part of an ellipse that is as round as a circle: the arc it is.)
  const asArc = (e: SketchEntity): SketchEntity => (e.kind === "ellipse" && e.sweep !== undefined && roundEllipse(e) ? { id: e.id, kind: "arc", a: ellipseAt(e, e.a0 ?? 0).p, m: ellipseAt(e, (e.a0 ?? 0) + e.sweep / 2).p, b: ellipseAt(e, (e.a0 ?? 0) + e.sweep).p, construction: e.construction } : e);
  const pieces = chain.links.map((l) => reverseIf(asArc(byId.get(l.id)!), l.reversed) as Piece);
  // Outward is to the right of a counter-clockwise loop (offsetEntity goes left).
  let side = 1;
  if (chain.closed) {
    const poly = pieces.flatMap((e) => (e.kind === "arc" ? [e.a, e.m] : e.kind === "spline" || e.kind === "ellipse" ? samplePrim(entityPrims(e)[0], 0, 1).slice(0, -1) : [e.a]));
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      area += p[0] * q[1] - q[0] * p[1];
    }
    side = area > 0 ? -1 : 1;
  }
  // offsetEntity moves lines to their left but arcs always outward: an arc
  // turning left (counter-clockwise) has its left side towards its centre.
  // (Part of an ellipse goes outward too, as an arc does.)
  const leftOf = (e: Piece) => ((e.kind === "arc" ? (arcFrom3(e.a, e.m, e.b)?.sweep ?? 0) : e.kind === "ellipse" ? (e.sweep ?? 0) : 0) > 0 ? -1 : 1);
  const endOf = (e: Piece, k: "a" | "b"): Vec2 => (e.kind === "spline" ? splineEnds(e)![k === "a" ? 0 : 1] : e.kind === "ellipse" ? ellipseEnds(e)![k === "a" ? 0 : 1] : e[k]);
  const lenOf = (e: Piece) => (e.kind === "line" ? Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) : 1);
  let size = 1;
  for (const e of pieces) for (const k of ["a", "b"] as const) size = Math.max(size, Math.abs(endOf(e, k)[0]), Math.abs(endOf(e, k)[1]));
  // Pieces that would shrink past nothing (a fillet offset inward beyond its
  // radius, a side squeezed out between its neighbours) drop out, and their
  // neighbours meet straight away - like a CAD offset, not an inside-out loop.
  let alive = pieces.map((_, i) => i);
  let out: Piece[] = [];
  const allLines = pieces.every((e) => e.kind === "line");
  for (let round = 0; round <= pieces.length; round++) {
    if (alive.length < (chain.closed ? 2 : 1)) return null;
    const moved = alive.map((i) => offsetEntity(pieces[i], leftOf(pieces[i]) * side * d) as Piece | null);
    const gone = alive.filter((_, k) => !moved[k]);
    if (gone.length) {
      alive = alive.filter((i) => !gone.includes(i));
      continue;
    }
    out = moved as Piece[];
    // Re-join neighbours where their offset carriers cross, nearest the original corner.
    const n = out.length;
    // (Part of an ellipse at a corner: its offset carried on along the ellipse, or cut back, to where it meets its
    // neighbour - made again over that much of the ellipse, not its end pulled across.)
    const span = new Map<number, [number, number]>();
    const partOf = (k: number): EllipseE | null => {
      const e = pieces[alive[k]];
      return e.kind === "ellipse" && e.sweep !== undefined && out[k].kind === "spline" ? e : null;
    };
    for (let i = 0; i < (chain.closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      const k1 = carrierOf(out[i]);
      const k2 = carrierOf(out[j]);
      const corner = endOf(pieces[alive[i]], "b");
      let meet: Vec2 | null = null;
      if (k1 && k2) {
        const cands = carrierCrossings(k1, k2);
        if (cands.length) meet = cands.reduce((m, q) => (Math.hypot(q[0] - corner[0], q[1] - corner[1]) < Math.hypot(m[0] - corner[0], m[1] - corner[1]) ? q : m), cands[0]);
      } else if (k1 || k2) {
        // A spline next to a line/arc: the spline's offset end, brought onto the other's carrier.
        const k = (k1 ?? k2)!;
        const q = k1 ? endOf(out[j], "a") : endOf(out[i], "b");
        const [at, end] = k1 ? ([j, "a"] as const) : ([i, "b"] as const);
        const el = partOf(at);
        const by = el ? leftOf(el) * side * d : 0;
        const t = el ? ellipseMeets(el, by, k, end) : null;
        if (el && t !== null) {
          const was = span.get(at) ?? [el.a0 ?? 0, (el.a0 ?? 0) + el.sweep!];
          span.set(at, end === "a" ? [t, was[1]] : [was[0], t]);
          const w = ellipseAt(el, t);
          meet = [w.p[0] + w.n[0] * by, w.p[1] + w.n[1] * by];
        } else meet = k.kind === "line" ? projectOnLine(q, k.p, [k.p[0] + k.d[0], k.p[1] + k.d[1]]) : towards(k.c, q, k.r);
      } else {
        // Two splines: where their offsets cross, nearest the corner - else halfway between their offset ends. (Joined
        // halfway when they crossed - a heart's outline offset out at its notch - the two ran past each other and
        // back, a small loop of their own, and a rim made from it would not build.)
        const p = endOf(out[i], "b");
        const q = endOf(out[j], "a");
        const x = cross ? splinesCross(out[i], out[j], corner) : null;
        if (x) [out[i], out[j]] = [x[0] as Piece, x[1] as Piece];
        // (Apart, with a gap between their ends - a heart's offset in at its notch: each carried on the way it goes to
        // where they meet, as lines are. Joined halfway, each end was pulled 0.7 mm aside, a hook the wall made from it
        // could not be rounded on at any size.)
        meet = x ? endOf(out[i], "b") : (cross && splinesCarriedOn(out[i], out[j], Math.abs(d))) || [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      }
      // Neighbours that no longer meet (parallel after a piece between them went): no outline.
      if (!meet && alive[j] !== (alive[i] + 1) % pieces.length) return null;
      // Tangent neighbours (e.g. line into a fillet) already meet: keep the offset end.
      if (!meet) meet = endOf(out[i], "b");
      out[i] = moveEnd(out[i], "b", meet) as (typeof out)[number];
      out[j] = moveEnd(out[j], "a", meet) as (typeof out)[number];
    }
    for (const [k, [t0, t1]] of span) {
      const el = partOf(k);
      if (!el || Math.sign(t1 - t0) !== Math.sign(el.sweep!)) continue;
      const again = offsetEntity({ ...el, a0: t0, sweep: t1 - t0 }, leftOf(el) * side * d);
      if (again) out[k] = { ...again, id: out[k].id } as Piece;
    }
    // All straight: no piece is dropped here - the offset is cut where it crosses
    // itself instead, and what turned round or runs too near the outline goes
    // (cleanLineOffset). Dropping pieces one by one lost whole lobes of a shape
    // past a narrow notch.
    if (allLines) break;
    // Turned round or squeezed to nothing: that piece goes, and again.
    const flipped = alive.filter((src, k) => {
      const o = out[k];
      const e = pieces[src];
      if (o.kind === "line" && e.kind === "line") {
        const dot = (o.b[0] - o.a[0]) * (e.b[0] - e.a[0]) + (o.b[1] - o.a[1]) * (e.b[1] - e.a[1]);
        return dot <= 0 || lenOf(o) < size * 1e-9;
      }
      if (o.kind === "arc" && e.kind === "arc") {
        const c0 = arcFrom3(e.a, e.m, e.b);
        const c1 = arcFrom3(o.a, o.m, o.b);
        return !c0 || !c1 || Math.sign(c0.sweep) !== Math.sign(c1.sweep) || Math.abs(c1.sweep) > Math.abs(c0.sweep) + Math.PI / 2 || Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) < size * 1e-9;
      }
      return false;
    });
    if (!flipped.length) break;
    alive = alive.filter((i) => !flipped.includes(i));
  }
  // Straight pieces: what still runs closer to the outline than the distance
  // (across a narrow spike or neck it swung past the far side) is cut away -
  // the offset never crosses the original.
  if (out.every((e) => e.kind === "line") && pieces.every((e) => e.kind === "line")) {
    const clean = cleanLineOffset(pieces as Extract<SketchEntity, { kind: "line" }>[], out as Extract<SketchEntity, { kind: "line" }>[], d, chain.closed);
    if (!clean) return null;
    // A closed outline offset inward by exactly half its width: squeezed flat, nothing inside it. (It came out as
    // two lines on top of each other, one there and one back: a 40 x 20 rectangle offset 10 in.)
    if (chain.closed) {
      let area = 0;
      for (const e of clean) area += e.a[0] * e.b[1] - e.b[0] * e.a[1];
      if (Math.abs(area) < size * size * 1e-9) return null;
    }
    return [...entities, ...clean.map((e) => ({ ...e, id: uid() }))];
  }
  return [...entities, ...out.map((e) => ({ ...e, id: uid() }))];
}

/**
 * Two offset splines with a gap between the end of `first` and the start of `second`: where they meet when each is
 * carried on straight the way it goes at that end. Null: they do not meet ahead of both, or only further on than four
 * times the distance `d`.
 */
function splinesCarriedOn(first: SketchEntity, second: SketchEntity, d: number): Vec2 | null {
  const p1 = entityPrims(first)[0];
  const p2 = entityPrims(second)[0];
  if (!p1 || !p2) return null;
  const [p, p0] = [evalPrim(p1, 1), evalPrim(p1, 1 - 1e-4)];
  const [q, q1] = [evalPrim(p2, 0), evalPrim(p2, 1e-4)];
  const u = [p[0] - p0[0], p[1] - p0[1]];
  const v = [q1[0] - q[0], q1[1] - q[1]];
  const den = u[0] * v[1] - u[1] * v[0];
  if (!(Math.abs(den) > 1e-12 * Math.hypot(...u) * Math.hypot(...v))) return null;
  // p + s u = q + r v, s ahead of the first's end, r behind the second's start.
  const w = [q[0] - p[0], q[1] - p[1]];
  const s = (w[0] * v[1] - w[1] * v[0]) / den;
  const r = (w[0] * u[1] - w[1] * u[0]) / den;
  const at: Vec2 = [p[0] + s * u[0], p[1] + s * u[1]];
  if (!(s > 0 && r < 0)) return null;
  if (Math.hypot(at[0] - p[0], at[1] - p[1]) > 4 * d || Math.hypot(at[0] - q[0], at[1] - q[1]) > 4 * d) return null;
  return at;
}

/**
 * Two offset splines that cross, `first` running into the corner and `second` out of it: the first up to their crossing
 * nearest the corner, the second from it. Null: they do not cross.
 */
function splinesCross(first: SketchEntity, second: SketchEntity, corner: Vec2): [SketchEntity, SketchEntity] | null {
  const p1 = entityPrims(first)[0];
  const p2 = entityPrims(second)[0];
  if (!p1 || !p2) return null;
  const ts = crossings(p1, [p2]).filter((t) => t > 1e-6 && t < 1 - 1e-6);
  if (!ts.length) return null;
  const far = (t: number) => {
    const q = evalPrim(p1, t);
    return Math.hypot(q[0] - corner[0], q[1] - corner[1]);
  };
  const t1 = ts.reduce((a, b) => (far(b) < far(a) ? b : a));
  const t2 = closestOnPrim(p2, evalPrim(p1, t1)).t;
  if (!(t2 > 1e-6 && t2 < 1 - 1e-6)) return null;
  // Each cut at the crossing by its own fit points: those past it left out, the end put on it. (Made again through
  // samples of the part kept, four to a span, they were curves of hundreds of points, a little off the offset, and the
  // wall made from them could not be rounded at any size.)
  const x = evalPrim(p1, t1);
  const cut = (e: SketchEntity, t: number, end: "a" | "b"): SketchEntity => {
    if (e.kind !== "spline" || e.closed || e.mode !== "fit") return pieceEntity(end === "b" ? p1 : p2, end === "b" ? 0 : t, end === "b" ? t : 1, e.construction);
    const n = e.points.length;
    const span = 1 / (n - 1);
    const keep = e.points.filter((_, k) => (end === "b" ? k * span < t - span * 0.25 : k * span > t + span * 0.25));
    return { ...e, points: end === "b" ? [...keep, x] : [x, ...keep] };
  };
  const a = cut(first, t1, "b");
  const b = cut(second, t2, "a");
  if ((a.kind === "spline" && a.points.length < 2) || (b.kind === "spline" && b.points.length < 2)) return null;
  return [{ ...a, id: first.id }, { ...b, id: second.id }];
}

/**
 * Several curves offset together by `d`, the first the way it would go alone. Those that join end to end go as one
 * run - trimmed or carried on to meet again at their corners, as a whole outline's are (offsetChain) - and a run
 * apart from the first goes to the same side of the lot as the first did (towards the middle of them all, or away
 * from it). What would collapse is left out. `ownWay`: a closed shape apart from a first closed one grows or shrinks
 * as the first did (false: by the middle of them all, as outline offsets saved before this did).
 */
export function offsetSeveral(picked: SketchEntity[], d: number, ownWay = true, cross = true): SketchEntity[] {
  const list = picked.filter((e, i) => picked.findIndex((x) => x.id === e.id) === i);
  if (!list.length) return [];
  // (Dashed ones join runs like the others: whether what comes out is dashed is the caller's to say.)
  const plain = list.map((e) => (e.construction ? { ...e, construction: undefined } : e));
  const mid = (es: SketchEntity[]): Vec2 | null => {
    const ps = es.flatMap((e) => entityPrims(e).map((p) => evalPrim(p, 0.5)));
    return ps.length ? [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length] : null;
  };
  // The runs: each curve with the ones joined to it end to end, the first curve's run first.
  const left = new Map(plain.map((e) => [e.id, e]));
  const runs: SketchEntity[][] = [];
  for (const e of plain) {
    if (!left.has(e.id)) continue;
    const ids = connectedChain([...left.values()], e.id)?.links.map((l) => l.id) ?? [e.id];
    runs.push(ids.map((id) => left.get(id)!));
    for (const id of ids) left.delete(id);
  }
  const make = (run: SketchEntity[], seed: string, by: number): SketchEntity[] => {
    if (run.length === 1) {
      const o = offsetEntity(run[0], by);
      return o ? [o] : [];
    }
    return offsetChain(run, seed, by, cross)?.slice(run.length) ?? [];
  };
  const gap = (es: SketchEntity[], q: Vec2) => Math.min(Infinity, ...es.flatMap((e) => entityPrims(e).map((p) => closestOnPrim(p, q).d)));
  // The first run: the way that puts its first curve where it would go alone.
  const [first, ...rest] = runs;
  let out = make(first, first[0].id, d);
  if (first.length > 1) {
    const alone = offsetEntity(first[0], d);
    const want = alone && mid([alone]);
    const other = make(first, first[0].id, -d);
    if (want && other.length && (!out.length || gap(other, want) < gap(out, want))) out = other;
  }
  // The others: to the same side of them all - towards their middle, or away from it - as the first went.
  const centre = mid(plain);
  const away = (run: SketchEntity[], made: SketchEntity[]): number => {
    const [a, b] = [mid(run), mid(made)];
    if (!centre || !a || !b) return 0;
    const dd = Math.hypot(b[0] - centre[0], b[1] - centre[1]) - Math.hypot(a[0] - centre[0], a[1] - centre[1]);
    return Math.abs(dd) < Math.abs(d) * 1e-6 ? 0 : Math.sign(dd);
  };
  const lead = away(first, out);
  // A closed shape on its own (a circle, a rectangle) apart from a first one that is too: it grows or shrinks as the
  // first did. (Told by the middle of them all, two circles side by side, offset 2, were one 2 bigger and the other
  // 2 smaller.)
  const shut = (es: SketchEntity[]) => es.length === 1 && isShut(es[0]);
  const size = (es: SketchEntity[]) => Math.abs(signedArea(entityPrims(es[0]).flatMap((p) => samplePrim(p, 0, 1).slice(0, -1))));
  const grows = ownWay && shut(first) && out.length === 1 && shut(out) ? Math.sign(size(out) - size(first)) : 0;
  for (const run of rest) {
    const [a, b] = [make(run, run[0].id, d), make(run, run[0].id, -d)];
    if (grows && shut(run)) {
      const way = (m: SketchEntity[]) => (m.length === 1 && shut(m) ? Math.sign(size(m) - size(run)) : 0);
      out = [...out, ...(way(a) === grows ? a : way(b) === grows ? b : [])];
      continue;
    }
    out = [...out, ...(lead && b.length && away(run, b) === lead && away(run, a) !== lead ? b : a.length ? a : b)];
  }
  return out;
}

/**
 * The offset of straight pieces, cut where it crosses itself, keeping only the
 * parts at least the distance from the original (and, for a closed outline, on
 * the side it was offset to) - joined up again into one or more outlines.
 * `grow` > 0: a closed outline grows (the offset is outside it).
 */
function cleanLineOffset(orig: LineE[], off: LineE[], grow: number, closed: boolean): LineE[] | null {
  const d = Math.abs(grow);
  let size = 1;
  for (const e of [...orig, ...off]) for (const q of [e.a, e.b]) size = Math.max(size, Math.abs(q[0]), Math.abs(q[1]));
  const eps = size * 1e-9;
  const distSeg = (q: Vec2, a: Vec2, b: Vec2) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a[0] + dx * t - q[0], a[1] + dy * t - q[1]);
  };
  const distOrig = (q: Vec2) => Math.min(...orig.map((o) => distSeg(q, o.a, o.b)));
  const poly = orig.map((o) => o.a);
  const inside = (q: Vec2) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  // Where each offset piece crosses the others (and the original, which it must not run past).
  const cuts: number[][] = off.map(() => [0, 1]);
  const cross = (a: Vec2, b: Vec2, c: Vec2, e: Vec2): [number, number] | null => {
    const r: Vec2 = [b[0] - a[0], b[1] - a[1]];
    const s: Vec2 = [e[0] - c[0], e[1] - c[1]];
    const den = r[0] * s[1] - r[1] * s[0];
    if (Math.abs(den) < 1e-15 * (Math.hypot(...r) * Math.hypot(...s) || 1)) return null;
    const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
    const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
    return t > 1e-12 && t < 1 - 1e-12 && u >= -1e-12 && u <= 1 + 1e-12 ? [t, u] : null;
  };
  for (let i = 0; i < off.length; i++) {
    for (let j = 0; j < off.length; j++) {
      if (i === j) continue;
      const x = cross(off[i].a, off[i].b, off[j].a, off[j].b);
      if (x) cuts[i].push(x[0]);
    }
    for (const o of orig) {
      const x = cross(off[i].a, off[i].b, o.a, o.b);
      if (x) cuts[i].push(x[0]);
    }
  }
  const at = (e: LineE, t: number): Vec2 => [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t];
  // The parts that are far enough (and on the right side), each with its piece's index.
  const kept: { a: Vec2; b: Vec2; src: number }[] = [];
  off.forEach((e, i) => {
    const ts = [...new Set(cuts[i])].sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k++) {
      const p = at(e, ts[k]);
      const q = at(e, ts[k + 1]);
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < eps * 10) continue;
      const mid = at(e, (ts[k] + ts[k + 1]) / 2);
      if (distOrig(mid) < d * (1 - 1e-6)) continue;
      if (closed && inside(mid) !== grow < 0) continue;
      // A piece turned round (squeezed past nothing between its neighbours).
      const o = orig[i];
      if (o && (e.b[0] - e.a[0]) * (o.b[0] - o.a[0]) + (e.b[1] - e.a[1]) * (o.b[1] - o.a[1]) <= 0) continue;
      kept.push({ a: p, b: q, src: i });
    }
  });
  if (!kept.length) return null;
  // Nothing was cut away: as it was.
  if (kept.length === off.length && kept.every((k, i) => k.src === i)) return off;
  // Join the parts end to end again (in the offset's own direction), and merge
  // the parts of one piece that follow each other straight on.
  const tol = Math.max(eps * 1e3, d * 1e-7);
  const same = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol;
  const used = new Set<number>();
  const out: LineE[] = [];
  for (let s = 0; s < kept.length; s++) {
    if (used.has(s)) continue;
    const path: (typeof kept)[number][] = [];
    let cur = s;
    while (cur >= 0 && !used.has(cur)) {
      used.add(cur);
      const k = kept[cur];
      const last = path[path.length - 1];
      if (last && last.src === k.src && same(last.b, k.a)) last.b = k.b;
      else path.push({ ...k });
      // Back at the start: the loop is closed (where offsets crossed, two
      // parts start at the same point - going on there lost the loop).
      if (path.length > 1 && same(kept[s].a, k.b)) break;
      cur = kept.findIndex((x, j) => !used.has(j) && same(x.a, k.b));
    }
    // A loop's first and last parts of the same piece: one line.
    if (path.length > 1 && path[0].src === path[path.length - 1].src && same(path[path.length - 1].b, path[0].a)) {
      path[0].a = path[path.length - 1].a;
      path.pop();
    }
    // Scraps that don't join into an outline (a closed offset is loops only).
    if (closed && !(path.length >= 2 && same(path[path.length - 1].b, path[0].a))) continue;
    for (const k of path) out.push({ ...off[k.src], a: k.a, b: k.b });
  }
  return out.length ? out : null;
}

// --------------------------------------------------------------- offset

/**
 * The offset distance to start with for a curve: a tenth of its size (a line's
 * length, an arc's, a circle's diameter, a box's smaller side), rounded - so it
 * shows on a sketch of any size (a fixed 2 mm was invisible on a 10 m one).
 */
export function defaultOffset(e: SketchEntity): number {
  let size = 0;
  switch (e.kind) {
    case "line":
      size = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      break;
    case "arc": {
      const c = arcFrom3(e.a, e.m, e.b);
      size = c ? c.r * Math.abs(c.sweep) : Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
      break;
    }
    case "circle":
    case "polygon":
      size = 2 * e.radius;
      break;
    case "ellipse":
      size = 2 * Math.min(e.rx, e.ry);
      break;
    case "rect":
      size = Math.min(e.w, e.h);
      break;
    case "spline":
    case "polyline": {
      const pts = e.kind === "spline" ? samplePrim(entityPrims(e)[0], 0, 1) : e.points;
      for (let i = 1; i < pts.length; i++) size += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      break;
    }
  }
  return size > 0 ? roundSig(size * 0.1) : 1;
}

/** Offset copy of an entity (outward for closed shapes, to the left for open ones). */
export function offsetEntity(e: SketchEntity, d: number): SketchEntity | null {
  const base = { id: uid(), construction: e.construction };
  switch (e.kind) {
    case "point":
      return null;
    case "circle":
      return e.radius + d > 0 ? { ...base, kind: "circle", center: e.center, radius: e.radius + d } : null;
    case "ellipse": {
      // As round as a circle: the same with another radius.
      if (roundEllipse(e)) return e.rx + d > 0 ? { ...base, kind: "ellipse", center: e.center, rx: e.rx + d, ry: e.ry + d, rotation: e.rotation, ...(e.sweep === undefined ? {} : { a0: e.a0 ?? 0, sweep: e.sweep }) } : null;
      // The curve that distance from it everywhere. It is not an ellipse: one with both radii made larger or
      // smaller by d is that far away only where its axes cross it, and the two ends of a part of one did not
      // land on the offsets of the curves it joined. (A fillet's edge seen at a slant, offset with the lines either
      // side of it: an outline that looked closed and was open by 7 mm at each end - reported.) A spline along
      // it, its ends exactly the ellipse's ends moved out, and between them within a few ten-thousandths of
      // its size of the true curve.
      const run = ellipseParallel(e, d);
      if (!run) return null;
      const whole = e.sweep === undefined;
      return { ...base, kind: "spline", points: splineThrough(run, whole), closed: whole, mode: "control" };
    }
    case "rect":
      return e.w + 2 * d > 0 && e.h + 2 * d > 0 ? { ...base, kind: "rect", center: e.center, w: e.w + 2 * d, h: e.h + 2 * d, rotation: e.rotation } : null;
    case "polygon": {
      const r = e.radius + d / Math.cos(Math.PI / e.sides);
      return r > 0 ? { ...base, kind: "polygon", center: e.center, radius: r, sides: e.sides, angle: e.angle } : null;
    }
    case "line": {
      const dx = e.b[0] - e.a[0];
      const dy = e.b[1] - e.a[1];
      const L = Math.hypot(dx, dy) || 1;
      const nx = (-dy / L) * d;
      const ny = (dx / L) * d;
      return { ...base, kind: "line", a: [e.a[0] + nx, e.a[1] + ny], b: [e.b[0] + nx, e.b[1] + ny] };
    }
    case "arc": {
      const c = arcFrom3(e.a, e.m, e.b);
      if (!c) return null;
      const k = (c.r + d) / c.r;
      if (k <= 0) return null;
      const s = scaleXf(c.c, k);
      return { ...base, kind: "arc", a: s(e.a), m: s(e.m), b: s(e.b) };
    }
    case "polyline":
      return offsetPolyline(e, d, base);
    case "spline": {
      const closed = e.closed;
      // The curve's fine pieces moved over as a polyline's sides are: where it bends tighter than the distance, the
      // pieces that would turn round are left out. (Each point was moved square to the curve: moved into a tight
      // bend, the curve looped over itself there, and the shape came out with small extra shapes at its ends.)
      const moved = offsetPolyline({ id: e.id, kind: "polyline", points: samplePrim(entityPrims(e)[0], 0, 1), closed }, d, base);
      if (moved?.kind !== "polyline") return null;
      const out = moved.points;
      // As few fit points as follow the curve closely (within a five-thousandth of its size): it was four per span of
      // the original, so the offset of a curve projected from an edge - 24 points, out of sight - came out a row of 97 dots.
      const xs = out.map((q) => q[0]);
      const ys = out.map((q) => q[1]);
      const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      return { ...base, kind: "spline", points: fitSpline(out, closed, Math.max(size * 2e-4, 1e-9)), closed, mode: "fit" };
    }
  }
}

/**
 * A polyline moved sideways by `d` (out of a closed one, as the other curves go; an open one to the left of the way
 * it runs): each side moved and the sides meeting again at sharp corners. (It was moved point by point along the
 * line from the point before to the one after - right for a curve sampled finely, but every corner of an outline
 * came out skewed, and of a closed one whose first point is not repeated at its end the first and last were moved
 * the wrong way.) Null when a side would turn round: moved in that far, the shape is gone.
 */
function offsetPolyline(e: Extract<SketchEntity, { kind: "polyline" }>, d: number, base: { id: string; construction?: boolean }): SketchEntity | null {
  const same = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-12 * Math.max(1, Math.hypot(p[0], p[1]));
  let pts = e.points.filter((p, i) => i === 0 || !same(p, e.points[i - 1]));
  const closed = e.closed;
  if (closed && pts.length > 2 && same(pts[0], pts[pts.length - 1])) pts = pts.slice(0, -1);
  const n = pts.length;
  if (n < 2 || (closed && n < 3)) return null;
  const sign = closed ? (signedArea(pts) < 0 ? -1 : 1) : -1;
  // Each side, moved: a point on it and its direction.
  type Side = { p: Vec2; t: Vec2 };
  let sides: Side[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const t: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    sides.push({ p: [a[0] + t[1] * sign * d, a[1] - t[0] * sign * d], t });
  }
  /** Where two sides meet (side by side in one line: where the second starts). */
  const meet = (s1: Side, s2: Side, at: Vec2): Vec2 => {
    const den = s1.t[0] * s2.t[1] - s1.t[1] * s2.t[0];
    if (Math.abs(den) < 1e-9) return [at[0] + (s2.p[0] - at[0]) - s2.t[0] * ((s2.p[0] - at[0]) * s2.t[0] + (s2.p[1] - at[1]) * s2.t[1]), at[1] + (s2.p[1] - at[1]) - s2.t[1] * ((s2.p[0] - at[0]) * s2.t[0] + (s2.p[1] - at[1]) * s2.t[1])];
    const s = ((s2.p[0] - s1.p[0]) * s2.t[1] - (s2.p[1] - s1.p[1]) * s2.t[0]) / den;
    return [s1.p[0] + s1.t[0] * s, s1.p[1] + s1.t[1] * s];
  };
  // The original corner each pair of sides meets at (kept with the sides, for sides side by side in one line).
  let at: Vec2[] = sides.map((_, i) => pts[i]);
  // A short side moved in so far that it turns round is left out, its neighbours meeting instead (a jag in a
  // freehand outline); the shape gone when too few are left.
  for (let round = 0; round <= n; round++) {
    const m = sides.length;
    const out: Vec2[] = [];
    if (closed) for (let i = 0; i < m; i++) out.push(meet(sides[(i - 1 + m) % m], sides[i], at[i]));
    else {
      const first = pts[0];
      const last = pts[n - 1];
      out.push([sides[0].p[0], sides[0].p[1]]);
      for (let i = 1; i < m; i++) out.push(meet(sides[i - 1], sides[i], at[i]));
      const t = sides[m - 1].t;
      const k = (last[0] - sides[m - 1].p[0]) * t[0] + (last[1] - sides[m - 1].p[1]) * t[1];
      out.push([sides[m - 1].p[0] + t[0] * k, sides[m - 1].p[1] + t[1] * k]);
      void first;
    }
    const bad = sides.findIndex((side, i) => {
      const a = out[i];
      const b = out[closed ? (i + 1) % m : i + 1];
      return (b[0] - a[0]) * side.t[0] + (b[1] - a[1]) * side.t[1] <= 0;
    });
    if (bad < 0) {
      // What is left must still be the shape moved by `d`: no point of it nearer the original than that. (An L with
      // arms 4 wide moved in 2.5 has nothing left - with its turned sides left out one by one, what remained was
      // four points that crossed over each other, one of them on the original outline.)
      const near = (q: Vec2): number => {
        let best = Infinity;
        for (let i = 0; i < (closed ? n : n - 1); i++) {
          const [a, b] = [pts[i], pts[(i + 1) % n]];
          const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
          const k = Math.max(0, Math.min(1, ((q[0] - a[0]) * ux + (q[1] - a[1]) * uy) / (ux * ux + uy * uy || 1)));
          best = Math.min(best, Math.hypot(q[0] - a[0] - ux * k, q[1] - a[1] - uy * k));
        }
        return best;
      };
      if (out.some((q) => near(q) < Math.abs(d) * (1 - 1e-6))) return null;
      return { ...base, kind: "polyline", points: out, closed };
    }
    if (!closed && (bad === 0 || bad === m - 1)) return null;
    sides = sides.filter((_, i) => i !== bad);
    at = at.filter((_, i) => i !== bad);
    if (sides.length < (closed ? 3 : 1)) return null;
  }
  return null;
}

/** A curve that closes on itself, whole (a circle, a rectangle, a closed spline). */
const isShut = (e: SketchEntity): boolean =>
  e.kind === "circle" || e.kind === "rect" || e.kind === "polygon" || (e.kind === "ellipse" && e.sweep === undefined) || ((e.kind === "polyline" || e.kind === "spline") && !!e.closed);

function signedArea(p: Vec2[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  return -a / 2;
}

function thin(pts: Vec2[], n: number): Vec2[] {
  if (pts.length <= n) return pts;
  const step = (pts.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => pts[Math.round(i * step)]);
}

// --------------------------------------------------------------- fillet

/** Of the lines ending at a corner, the two to round or cut: drawn ones before construction ones. */
function cornerPair<T extends { e: { construction?: boolean } }>(ends: T[]): T[] {
  const drawn = ends.filter((x) => !x.e.construction);
  return drawn.length >= 2 ? drawn : ends;
}

/** A drawn arc ends at the corner. */
function drawnArcAt(list: SketchEntity[], at: Vec2, tol: number): boolean {
  return list.some((e) => e.kind === "arc" && !e.construction && [e.a, e.b].some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < tol));
}

/**
 * Round the corner nearest `at` where two lines meet. Rects/polygons are
 * turned into lines first. Returns null if no corner is near.
 */
export function filletCorner(entities: SketchEntity[], at: Vec2, radius: number, tol: number): SketchEntity[] | null {
  let list = entities.flatMap((e) => (e.kind === "rect" || e.kind === "polygon" || e.kind === "polyline" ? cornerNear(e, at, tol) ? explode(e) : [e] : [e]));
  const lines = list.filter((e): e is Extract<SketchEntity, { kind: "line" }> => e.kind === "line");
  const ends: { e: (typeof lines)[number]; end: "a" | "b" }[] = [];
  for (const e of lines) for (const end of ["a", "b"] as const) if (Math.hypot(e[end][0] - at[0], e[end][1] - at[1]) < tol) ends.push({ e, end });
  // (One drawn line and a drawn arc, with a construction line ending there too: the line and the arc are the corner.
  // The round went between the construction line and the line, and the outline was left open.)
  if (ends.length < 2 || (ends.filter((x) => !x.e.construction).length < 2 && drawnArcAt(list, at, tol))) return roundCorner(list, at, radius, tol);
  if (!(radius > 0)) return null;
  // The outline's two lines, not a construction line that ends at the corner too (a rectangle's diagonal drawn before
  // it: the round was put between the diagonal and one side, and the outline left open).
  const [p, q] = cornerPair(ends);
  const corner = p.e[p.end];
  const farP = p.e[p.end === "a" ? "b" : "a"];
  const farQ = q.e[q.end === "a" ? "b" : "a"];
  const u = unit(sub2(farP, corner));
  const v = unit(sub2(farQ, corner));
  const cos = u[0] * v[0] + u[1] * v[1];
  const half = Math.acos(Math.max(-1, Math.min(1, cos))) / 2;
  if (half < 1e-3 || Math.PI / 2 - half < 1e-3) return null;
  const dist = radius / Math.tan(half);
  const [lenP, lenQ] = [Math.hypot(...sub2(farP, corner)), Math.hypot(...sub2(farQ, corner))];
  // (A rounding that takes a line's whole length - both corners of a side rounded by half of it: the line goes,
  // the round runs on from the next one. More than its length: no room.)
  const fits = (l: number) => dist <= l * (1 + 1e-9);
  if (!fits(lenP) || !fits(lenQ)) return null;
  const whole = (l: number) => Math.abs(dist - l) <= l * 1e-9;
  const tp: Vec2 = whole(lenP) ? farP : [corner[0] + u[0] * dist, corner[1] + u[1] * dist];
  const tq: Vec2 = whole(lenQ) ? farQ : [corner[0] + v[0] * dist, corner[1] + v[1] * dist];
  const bis = unit([u[0] + v[0], u[1] + v[1]]);
  const cdist = radius / Math.sin(half);
  const c: Vec2 = [corner[0] + bis[0] * cdist, corner[1] + bis[1] * cdist];
  const mid: Vec2 = [c[0] - bis[0] * radius, c[1] - bis[1] * radius];
  list = list.map((e) => (e === p.e ? { ...p.e, [p.end]: tp } : e === q.e ? { ...q.e, [q.end]: tq } : e));
  list = list.filter((e) => !(e.kind === "line" && (e.id === p.e.id || e.id === q.e.id) && Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) <= 1e-9 * Math.max(1, dist)));
  list.push({ id: uid(), kind: "arc", a: tp, m: mid, b: tq, construction: p.e.construction });
  return list;
}

/**
 * Fillet where a line meets an arc, or two arcs meet: the rounding circle sits
 * at `radius` from both (offset carriers crossing), on the side where it
 * touches both curves on their own length, nearest the corner.
 */
function roundCorner(list: SketchEntity[], at: Vec2, radius: number, tol: number): SketchEntity[] | null {
  type End = { e: Extract<SketchEntity, { kind: "line" | "arc" }>; end: "a" | "b" };
  const ends: End[] = [];
  for (const e of list) if (e.kind === "line" || e.kind === "arc") for (const end of ["a", "b"] as const) if (Math.hypot(e[end][0] - at[0], e[end][1] - at[1]) < tol) ends.push({ e, end });
  const [P, Q] = cornerPair(ends);
  if (!P || !Q || P.e === Q.e || !(radius > 0)) return null;
  const corner = P.e[P.end];
  const k1 = carrierOf(P.e);
  const k2 = carrierOf(Q.e);
  if (!k1 || !k2) return null;
  const shifted = (k: Carrier): Carrier[] => {
    if (k.kind === "line") {
      const L = Math.hypot(...k.d) || 1;
      const n: Vec2 = [(-k.d[1] / L) * radius, (k.d[0] / L) * radius];
      return [{ kind: "line", p: [k.p[0] + n[0], k.p[1] + n[1]], d: k.d }, { kind: "line", p: [k.p[0] - n[0], k.p[1] - n[1]], d: k.d }];
    }
    return [{ kind: "circle", c: k.c, r: k.r + radius }, ...(k.r - radius > 1e-12 ? [{ kind: "circle" as const, c: k.c, r: k.r - radius }] : [])];
  };
  const touch = (k: Carrier, c: Vec2): Vec2 => (k.kind === "line" ? projectOnLine(c, k.p, [k.p[0] + k.d[0], k.p[1] + k.d[1]]) : towards(k.c, c, k.r));
  // Where on the curve a point is, from the corner end (0) to the far end (1); outside → out of range.
  const along = (x: End, q: Vec2): number => {
    const e = x.e;
    if (e.kind === "line") {
      const from = e[x.end];
      const to = x.end === "a" ? e.b : e.a;
      const d: Vec2 = [to[0] - from[0], to[1] - from[1]];
      return ((q[0] - from[0]) * d[0] + (q[1] - from[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1);
    }
    const c = arcFrom3(e.a, e.m, e.b)!;
    const ang = Math.atan2(q[1] - c.c[1], q[0] - c.c[0]);
    let f = (ang - c.a0) / c.sweep;
    const turn = (2 * Math.PI) / Math.abs(c.sweep);
    while (f < -1e-9) f += turn;
    while (f > 1 + 1e-9 && f - turn >= -1e-9) f -= turn;
    return x.end === "a" ? f : 1 - f;
  };
  /** Direction of travel along a curve at q: towards its corner end ("in") or away from it ("out"). */
  const dirAt = (x: End, q: Vec2, way: "in" | "out"): Vec2 => {
    const e = x.e;
    let d: Vec2;
    if (e.kind === "line") d = unit(x.end === "b" ? [e.b[0] - e.a[0], e.b[1] - e.a[1]] : [e.a[0] - e.b[0], e.a[1] - e.b[1]]);
    else {
      const k = arcFrom3(e.a, e.m, e.b)!;
      const s = Math.sign(k.sweep) * (x.end === "b" ? 1 : -1);
      d = unit([-(q[1] - k.c[1]) * s, (q[0] - k.c[0]) * s]);
    }
    return way === "in" ? d : [-d[0], -d[1]];
  };
  let best: { c: Vec2; tp: Vec2; tq: Vec2; d: number } | null = null;
  for (const u of shifted(k1))
    for (const v of shifted(k2))
      for (const c of carrierCrossings(u, v)) {
        const tp = touch(k1, c);
        const tq = touch(k2, c);
        const fp = along(P, tp);
        const fq = along(Q, tq);
        if (!(fp > 1e-9 && fp < 1 - 1e-9 && fq > 1e-9 && fq < 1 - 1e-9)) continue;
        // It must carry on smoothly: running along P into the corner, the
        // rounding takes over in the same direction and hands over to Q the same way.
        const mid = towards(c, corner, radius);
        const f = arcFrom3(tp, mid, tq);
        if (!f || Math.abs(f.sweep) >= Math.PI) continue;
        const spin = Math.sign(f.sweep);
        const tan = (q: Vec2): Vec2 => unit([-(q[1] - c[1]) * spin, (q[0] - c[0]) * spin]);
        const inP = dirAt(P, tp, "in");
        const outQ = dirAt(Q, tq, "out");
        const tp1 = tan(tp);
        const tq1 = tan(tq);
        if (inP[0] * tp1[0] + inP[1] * tp1[1] < 0.999 || outQ[0] * tq1[0] + outQ[1] * tq1[1] < 0.999) continue;
        const d = Math.hypot(c[0] - corner[0], c[1] - corner[1]);
        if (!best || d < best.d) best = { c, tp, tq, d };
      }
  if (!best) return null;
  const { c, tp, tq } = best;
  // The rounding's middle: the point of its circle nearest the old corner.
  const mid = towards(c, corner, radius);
  const arc: SketchEntity = { id: uid(), kind: "arc", a: tp, m: mid, b: tq, construction: P.e.construction };
  if (!arcFrom3(tp, mid, tq)) return null;
  return [...list.map((e) => (e === P.e ? moveEnd(P.e, P.end, tp) : e === Q.e ? moveEnd(Q.e, Q.end, tq) : e)), arc];
}

function cornerNear(e: Extract<SketchEntity, { kind: "rect" | "polygon" | "polyline" }>, at: Vec2, tol: number): boolean {
  return entityCorners(e).some((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) < tol);
}

const sub2 = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
const unit = (a: Vec2): Vec2 => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};

// --------------------------------------------------- projection of edges

/**
 * A 3D polyline (e.g. a body edge) flattened onto the sketch plane, as the
 * simplest matching entity: line, circle, arc or spline.
 */
/**
 * (A curved edge that is no circle is a spline through 24 of its points: as
 * close to the edge as that gets. A curve that follows its edge keeps that -
 * only its two ends show (`pointsOf`). `lean`: a free copy, which is the
 * user's to shape - a whole ellipse as an ellipse, anything else with as few
 * points as hold it within a two-thousandth of its size, not a row of 24 dots
 * to drag one by one. And a round edge seen at a slant - part of a circle or
 * of an ellipse - is part of an ellipse, exactly, with its two ends: `conic`
 * false keeps the spline, for a curve of an older project made as one, which
 * may have sizes tied to its points.)
 */
export function projectPolyline(pts3: Vec3[], plane: PlaneDef, type: string, lean = false, conic = true): SketchEntity | null {
  const pts = dedupe(pts3.map((p) => toPlane(plane, p)));
  if (pts.length < 2) return null;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const closed = Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6 * (1 + span(pts));
  if (type === "LINE" || pts.length === 2) return { id: uid(), kind: "line", a, b };
  // A round (or any flat curve) seen edge on: the line it covers. (It came out as a curve running along itself and
  // back, which nothing could be made from. `conic` false: a curve of an older project stays the curve it was.)
  if (conic) {
    const line = flatRun(pts);
    if (line) return { id: uid(), kind: "line", a: line[0], b: line[1] };
  }
  if (type === "CIRCLE") {
    const m = pts[Math.floor(pts.length / 2)];
    const q = pts[Math.floor(pts.length / 3)];
    const c = arcFrom3(pts[0], q, m);
    if (c) {
      // Only a true circle if the projection didn't squash it (plane parallel to the edge's circle).
      const ok = pts.every((p) => Math.abs(Math.hypot(p[0] - c.c[0], p[1] - c.c[1]) - c.r) < c.r * 1e-3);
      if (ok) return closed ? { id: uid(), kind: "circle", center: c.c, radius: c.r } : { id: uid(), kind: "arc", a, m, b };
    }
  }
  const run = closed ? pts.slice(0, -1) : pts;
  if (conic && !closed && (type === "CIRCLE" || type === "ELLIPSE") && run.length >= 7) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const el = fitEllipse(run);
    // (Only when every point is on it: a short, nearly straight piece can be fitted by ellipses that are nothing like it.)
    if (el && run.every((p) => offEllipse(p, el) < size * 1e-6) && Math.max(el.rx, el.ry) < size * 50) {
      const at = (p: Vec2) => {
        const dx = p[0] - el.c[0];
        const dy = p[1] - el.c[1];
        return Math.atan2((-dx * Math.sin(el.rot) + dy * Math.cos(el.rot)) / el.ry, (dx * Math.cos(el.rot) + dy * Math.sin(el.rot)) / el.rx);
      };
      // Which way round it goes: the way that passes its middle point.
      const turn = (from: number, to: number) => ((((to - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      const a0 = at(a);
      const toMid = turn(a0, at(run[Math.floor(run.length / 2)]));
      const toEnd = turn(a0, at(b));
      const sweep = toMid <= toEnd ? toEnd : toEnd - 2 * Math.PI;
      if (Math.abs(sweep) > 1e-6) return { id: uid(), kind: "ellipse", center: el.c, rx: el.rx, ry: el.ry, rotation: el.rot, a0, sweep };
    }
  }
  if (lean) {
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    // A circle seen at a slant, an ellipse: the ellipse itself.
    if (closed && run.length >= 6) {
      const el = fitEllipse(run);
      if (el && run.every((p) => offEllipse(p, el) < size * 1e-5)) return { id: uid(), kind: "ellipse", center: el.c, rx: el.rx, ry: el.ry, rotation: el.rot };
    }
    // Within a two-thousandth of its size of the edge (0.025 on a curve 50 long).
    const tol = Math.max(size * 5e-4, 1e-9);
    const ctrl = closed ? null : fitControl(run, tol);
    if (ctrl) return { id: uid(), kind: "spline", points: ctrl, closed: false, mode: "control" };
    return { id: uid(), kind: "spline", points: fitSpline(run, closed, tol), closed, mode: "fit" };
  }
  return { id: uid(), kind: "spline", points: thin(run, 24), closed, mode: "fit" };
}

/** A spline with only the points it needs (one that followed an edge and was unlinked: its 24 become the user's to shape). */
export function leanSpline<E extends SketchEntity>(e: E): E {
  if (e.kind !== "spline" || e.mode !== "fit" || e.points.length < 7) return e;
  const xs = e.points.map((p) => p[0]);
  const ys = e.points.map((p) => p[1]);
  const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  return { ...e, points: fitSpline(e.points, e.closed, Math.max(size * 5e-4, 1e-9)) };
}

/** Solve m (n rows of n + 1: the last column the right side) in place; null when it has no one answer. */
function solveRows(m: number[][]): number[] | null {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[best][i])) best = r;
    if (Math.abs(m[best][i]) < 1e-12) return null;
    [m[i], m[best]] = [m[best], m[i]];
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = m[r][i] / m[i][i];
      for (let j = i; j <= n; j++) m[r][j] -= f * m[i][j];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/**
 * The fewest control points of an open spline (the sketch's own kind: a
 * uniform cubic B-spline that starts and ends on its first and last point)
 * that keep it within `tol` of the points: its two ends where the curve's
 * are, the handles between fitted (least squares, each point's place along
 * the curve put right and fitted again). Null when even twelve don't hold it.
 */
function fitControl(run: Vec2[], tol: number): Vec2[] | null {
  const n = run.length;
  if (n < 4) return null;
  const A = run[0];
  const Z = run[n - 1];
  // Where each point is along the curve, 0 to 1, by the way gone.
  const way = [0];
  for (let i = 1; i < n; i++) way.push(way[i - 1] + Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]));
  if (!(way[n - 1] > 0)) return null;
  const start = way.map((w) => w / way[n - 1]);
  /** How much of each control point a place along the curve is made of (the mirrored ones past the ends folded in). */
  const weights = (m: number, at: number): number[] => {
    const spans = m - 1;
    const s = Math.min(spans - 1e-12, Math.max(0, at * spans));
    const k = Math.min(spans - 1, Math.floor(s));
    const u = s - k;
    const u2 = u * u;
    const u3 = u2 * u;
    const b = [(1 - 3 * u + 3 * u2 - u3) / 6, (4 - 6 * u2 + 3 * u3) / 6, (1 + 3 * u + 3 * u2 - 3 * u3) / 6, u3 / 6];
    const w = new Array<number>(m).fill(0);
    for (let j = 0; j < 4; j++) {
      const i = k - 1 + j;
      if (i < 0) (w[0] += 2 * b[j]), (w[1] -= b[j]);
      else if (i > m - 1) (w[m - 1] += 2 * b[j]), (w[m - 2] -= b[j]);
      else w[i] += b[j];
    }
    return w;
  };
  const at = (P: Vec2[], x: number): Vec2 => {
    const w = weights(P.length, x);
    return [w.reduce((s, c, i) => s + c * P[i][0], 0), w.reduce((s, c, i) => s + c * P[i][1], 0)];
  };
  for (let m = 3; m <= 12 && m < n; m++) {
    let ts = start.slice();
    let P: Vec2[] | null = null;
    for (let round = 0; round < 4; round++) {
      // The handles (all but the two ends), least squares.
      const q = m - 2;
      const mx = Array.from({ length: q }, () => new Array<number>(q + 1).fill(0));
      const my = Array.from({ length: q }, () => new Array<number>(q + 1).fill(0));
      for (let j = 0; j < n; j++) {
        const w = weights(m, ts[j]);
        const rx = run[j][0] - w[0] * A[0] - w[m - 1] * Z[0];
        const ry = run[j][1] - w[0] * A[1] - w[m - 1] * Z[1];
        for (let a = 0; a < q; a++) {
          for (let b = 0; b < q; b++) {
            mx[a][b] += w[a + 1] * w[b + 1];
            my[a][b] += w[a + 1] * w[b + 1];
          }
          mx[a][q] += w[a + 1] * rx;
          my[a][q] += w[a + 1] * ry;
        }
      }
      const xs = solveRows(mx);
      const ys = solveRows(my);
      if (!xs || !ys) break;
      P = [A, ...xs.map((x, i): Vec2 => [x, ys[i]]), Z];
      // Each point's place along this curve, put right: the nearest of a fine walk along it, near where it was.
      const fine = 24 * (m - 1);
      const walk = Array.from({ length: fine + 1 }, (_, i) => at(P!, i / fine));
      let worst = 0;
      const next = ts.slice();
      for (let j = 1; j < n - 1; j++) {
        const mid = Math.round(ts[j] * fine);
        let best = Infinity;
        let where = ts[j];
        for (let i = Math.max(1, mid - 24); i <= Math.min(fine, mid + 24); i++) {
          // (To the piece of the walk, not just its corners.)
          const a = walk[i - 1];
          const b = walk[i];
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const f = Math.max(0, Math.min(1, ((run[j][0] - a[0]) * dx + (run[j][1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
          const d = Math.hypot(run[j][0] - a[0] - f * dx, run[j][1] - a[1] - f * dy);
          if (d < best) (best = d), (where = (i - 1 + f) / fine);
        }
        next[j] = where;
        worst = Math.max(worst, best);
      }
      if (worst <= tol) return P;
      ts = next;
    }
  }
  return null;
}

/** The ellipse through these points (a conic fitted to them, least squares), or null when they are not on one. */
function fitEllipse(pts: Vec2[]): { c: Vec2; rx: number; ry: number; rot: number } | null {
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n;
  const my = pts.reduce((s, p) => s + p[1], 0) / n;
  const k = Math.max(...pts.map((p) => Math.hypot(p[0] - mx, p[1] - my))) || 1;
  // A x² + B xy + C y² + D x + E y = 1, about their middle and at their own size (so the numbers stay tame).
  const m = Array.from({ length: 5 }, () => new Array<number>(6).fill(0));
  for (const p of pts) {
    const x = (p[0] - mx) / k;
    const y = (p[1] - my) / k;
    const row = [x * x, x * y, y * y, x, y];
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 5; j++) m[i][j] += row[i] * row[j];
      m[i][5] += row[i];
    }
  }
  const sol = solveRows(m);
  if (!sol) return null;
  const [A, B, C, D, E] = sol;
  const det = 4 * A * C - B * B;
  if (!(det > 1e-12)) return null;
  const cx = (B * E - 2 * C * D) / det;
  const cy = (B * D - 2 * A * E) / det;
  const f = A * cx * cx + B * cx * cy + C * cy * cy + D * cx + E * cy - 1;
  const rot = 0.5 * Math.atan2(B, A - C);
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const along = A * cos * cos + B * cos * sin + C * sin * sin;
  const across = A * sin * sin - B * cos * sin + C * cos * cos;
  if (!(-f / along > 0) || !(-f / across > 0)) return null;
  return { c: [mx + cx * k, my + cy * k], rx: Math.sqrt(-f / along) * k, ry: Math.sqrt(-f / across) * k, rot };
}

/** About how far a point is from an ellipse (exact on it, near enough close by). */
function offEllipse(p: Vec2, el: { c: Vec2; rx: number; ry: number; rot: number }): number {
  const dx = p[0] - el.c[0];
  const dy = p[1] - el.c[1];
  const x = dx * Math.cos(el.rot) + dy * Math.sin(el.rot);
  const y = -dx * Math.sin(el.rot) + dy * Math.cos(el.rot);
  const r = Math.hypot(x / el.rx, y / el.ry);
  return Math.abs(r - 1) * Math.min(el.rx, el.ry);
}

/** The two ends of a run of points that all lie on one straight line (null: they do not). */
function flatRun(pts: Vec2[]): [Vec2, Vec2] | null {
  let far = pts[0];
  const d = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  for (const p of pts) if (d(p, pts[0]) > d(far, pts[0])) far = p;
  const size = d(far, pts[0]);
  if (!(size > 1e-9)) return null;
  const u: Vec2 = [(far[0] - pts[0][0]) / size, (far[1] - pts[0][1]) / size];
  let [lo, hi] = [pts[0], pts[0]];
  const along = (p: Vec2) => (p[0] - pts[0][0]) * u[0] + (p[1] - pts[0][1]) * u[1];
  for (const p of pts) {
    if (Math.abs((p[0] - pts[0][0]) * u[1] - (p[1] - pts[0][1]) * u[0]) > size * 1e-6) return null;
    if (along(p) < along(lo)) lo = p;
    if (along(p) > along(hi)) hi = p;
  }
  return [lo, hi];
}

function dedupe(pts: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9) out.push(p);
  }
  return out;
}

function span(pts: Vec2[]): number {
  let m = 0;
  for (const p of pts) m = Math.max(m, Math.abs(p[0]), Math.abs(p[1]));
  return m;
}

/**
 * After a fillet: the lines no longer meet at the old corner, so the
 * Coincident that joined them there would pull them back. Replace it with
 * Coincident + Tangent between each line and the new arc.
 */
export function filletConstraints(entities: SketchEntity[], constraints: SketchConstraint[], before: Set<string>): SketchConstraint[] {
  const arcs = entities.filter((e): e is Extract<SketchEntity, { kind: "arc" }> => e.kind === "arc" && !before.has(e.id));
  let cs = constraints;
  const cut = new Set<string>();
  for (const arc of arcs) {
    const touching: { e: string; p: "a" | "b"; arcEnd: "a" | "b" }[] = [];
    for (const l of entities)
      if ((l.kind === "line" || l.kind === "arc") && l.id !== arc.id)
        for (const p of ["a", "b"] as const)
          for (const arcEnd of ["a", "b"] as const) if (Math.hypot(l[p][0] - arc[arcEnd][0], l[p][1] - arc[arcEnd][1]) < 1e-9) touching.push({ e: l.id, p, arcEnd });
    if (touching.length < 2) continue;
    for (const t of touching) cut.add(t.e);
    const ends = new Set(touching.map((t) => `${t.e}:${t.p}`));
    // Drop constraints that tie these moved ends to each other.
    cs = cs.filter((c) => !(c.type === "coincident" && c.pts?.length === 2 && c.pts.every((q) => ends.has(`${q.e}:${q.p}`))));
    for (const t of touching) {
      cs = [...cs, { id: uid(), type: "coincident", pts: [{ e: t.e, p: t.p }, { e: arc.id, p: t.arcEnd }] }];
      // Tangent only where it is: a round as big as a whole side runs on from the next line at a corner. (Held
      // tangent there, the next drag pulled the shape out of place.)
      const tan: SketchConstraint = { id: uid(), type: "tangent", curves: [t.e, arc.id] };
      if (constraintError(entities, [tan]) <= 1e-6 * Math.max(1, ...arc.a.map(Math.abs), ...arc.b.map(Math.abs))) cs = [...cs, tan];
    }
    // The fillet keeps the radius it was made with (else it floats whenever
    // anything else changes, and a big change can fold the corner over).
    const c = arcFrom3(arc.a, arc.m, arc.b);
    if (c) cs = [...cs, { id: uid(), type: "dim", curves: [arc.id], prop: "radius", value: c.r }];
  }
  return heldStill(entities, cs, constraints, cut);
}

/**
 * After a round or a bevel: what was on the lines it cut back and no longer holds goes. (A side's length, kept, was
 * put back at the next drag: the shape grew by the cut, a bevel folded flat.)
 */
function heldStill(entities: SketchEntity[], cs: SketchConstraint[], old: SketchConstraint[], cut: Set<string>): SketchConstraint[] {
  if (!cut.size) return cs;
  const had = new Set(old.map((c) => c.id));
  let size = 1;
  for (const e of entities) for (const p of pointsOf(e)) size = Math.max(size, Math.abs(p.at[0]), Math.abs(p.at[1]));
  return cs.filter((c) => !had.has(c.id) || !refsOf(c).some((id) => cut.has(id)) || constraintError(entities, [c]) <= size * 1e-6);
}

// ------------------------------------------------------------ align / join

type LineE = Extract<SketchEntity, { kind: "line" }>;

const near2 = (p: Vec2, q: Vec2, tol: number) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol;

/** Where the infinite line p + t·d meets the infinite line through a, b (null if parallel). */
function meetLines(p: Vec2, d: Vec2, a: Vec2, b: Vec2): Vec2 | null {
  const e: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const den = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(den) < 1e-12 * Math.hypot(...d) * Math.hypot(...e)) return null;
  const t = ((a[0] - p[0]) * e[1] - (a[1] - p[1]) * e[0]) / den;
  return [p[0] + d[0] * t, p[1] + d[1] * t];
}

function projectOnLine(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const d: Vec2 = [b[0] - a[0], b[1] - a[1]];
  const l2 = d[0] * d[0] + d[1] * d[1] || 1;
  const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2;
  return [a[0] + d[0] * t, a[1] + d[1] * t];
}

/**
 * Align: line `id` moves onto the infinite line of `target` (it ends up lying
 * on it). Lines joined to its ends keep their direction and stretch to follow,
 * like the neighbouring faces of a replaced face.
 */
export function alignLine(entities: SketchEntity[], id: string, target: SketchEntity): SketchEntity[] | null {
  const ln = entities.find((e) => e.id === id);
  if (ln?.kind !== "line" || target.kind !== "line" || target.id === id) return null;
  const [ta, tb] = [target.a, target.b];
  const size = Math.hypot(ln.b[0] - ln.a[0], ln.b[1] - ln.a[1]) + Math.hypot(tb[0] - ta[0], tb[1] - ta[1]);
  const tol = size * 1e-6 + 1e-9;
  const moved = new Map<string, LineE>();
  const ends: Record<"a" | "b", Vec2> = { a: ln.a, b: ln.b };
  for (const k of ["a", "b"] as const) {
    const p = ln[k];
    // A line joined here (not the target itself) slides its end along its own direction.
    const nb = entities.find((e): e is LineE => e.kind === "line" && e.id !== id && e.id !== target.id && !e.construction && (near2(e.a, p, tol) || near2(e.b, p, tol)));
    let q: Vec2 | null = null;
    if (nb) {
      const end = near2(nb.a, p, tol) ? "a" : "b";
      const other = end === "a" ? nb.b : nb.a;
      q = meetLines(other, [p[0] - other[0], p[1] - other[1]], ta, tb);
      if (q) moved.set(nb.id, { ...(moved.get(nb.id) ?? nb), [end]: q });
    }
    ends[k] = q ?? projectOnLine(p, ta, tb);
  }
  if (near2(ends.a, ends.b, tol)) return null;
  return entities.map((e) => (e.id === id ? { ...ln, a: ends.a, b: ends.b } : moved.get(e.id) ?? e));
}

/**
 * Align, as the tool does it: line `id` moves onto `target`'s axis (lines
 * joined to it slide along), and only it - the target and the rest stay put
 * when the sketch's constraints are solved again. Constraints the move breaks
 * (an old angle, a size) go; joins stay.
 */
export function alignOne(entities: SketchEntity[], constraints: SketchConstraint[], id: string, target: LineE): { entities: SketchEntity[]; constraints: SketchConstraint[] } | null {
  const next = alignLine(entities, id, target);
  if (!next) return null;
  return settleMoved(next, constraints, new Set(next.filter((x, i) => x !== entities[i]).map((x) => x.id)), target.id);
}

/**
 * Align a whole shape: turned (the short way) and slid so its `edge` lies on
 * `target`'s axis; it moves as one, nothing else does.
 */
export function alignShape(entities: SketchEntity[], constraints: SketchConstraint[], shape: Set<string>, edge: LineE, target: LineE): { entities: SketchEntity[]; constraints: SketchConstraint[] } | null {
  const de: Vec2 = [edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]];
  const dt: Vec2 = [target.b[0] - target.a[0], target.b[1] - target.a[1]];
  const le = Math.hypot(...de);
  const lt = Math.hypot(...dt);
  if (le < 1e-12 || lt < 1e-12 || shape.has(target.id)) return null;
  let ang = Math.atan2(dt[1], dt[0]) - Math.atan2(de[1], de[0]);
  // The short way round: a line has no direction.
  while (ang > Math.PI / 2) ang -= Math.PI;
  while (ang <= -Math.PI / 2) ang += Math.PI;
  const mid: Vec2 = [(edge.a[0] + edge.b[0]) / 2, (edge.a[1] + edge.b[1]) / 2];
  const turn = rotateXf(mid, ang);
  const on = projectOnLine(mid, target.a, target.b);
  const xf: Xf = (p) => {
    const q = turn(p);
    return [q[0] + on[0] - mid[0], q[1] + on[1] - mid[1]];
  };
  const next = entities.map((e) => (shape.has(e.id) ? transformEntity(e, xf) : e));
  return settleMoved(next, constraints, shape, target.id);
}

/**
 * After an align: keep the constraints still met (and joins, which the solve
 * restores), drop the rest, and solve with the target held still.
 */
function settleMoved(next: SketchEntity[], constraints: SketchConstraint[], moved: Set<string>, target: string): { entities: SketchEntity[]; constraints: SketchConstraint[] } {
  let size = 1;
  for (const e of next) for (const q of pointsOf(e)) size = Math.max(size, Math.abs(q.at[0]), Math.abs(q.at[1]));
  // What the move broke (a join to something that stayed, an old angle) would
  // pull it back: only the constraints still met stay.
  const kept = constraints.filter((c) => !refsOf(c).some((r) => moved.has(r)) || constraintError(next, [c]) < size * 1e-7);
  const r = solve(next, kept, { fixed: new Set([target]) });
  if (r.ok) return { entities: r.entities, constraints: kept };
  // Couldn't settle: the constraints on what moved go (it stays where it was put).
  const rest = kept.filter((c) => !refsOf(c).some((x) => moved.has(x)));
  return { entities: next, constraints: rest };
}

/**
 * Join: line `id` and a line on the same axis that shares one of its ends
 * become a single line. Returns the new entities and the id that was merged away.
 */
export function joinCollinear(entities: SketchEntity[], id: string, prefer?: Vec2): { entities: SketchEntity[]; removed: string } | null {
  const ln = entities.find((e) => e.id === id);
  if (ln?.kind !== "line") return null;
  const len = Math.hypot(ln.b[0] - ln.a[0], ln.b[1] - ln.a[1]);
  const tol = len * 1e-6 + 1e-9;
  const d: Vec2 = [(ln.b[0] - ln.a[0]) / len, (ln.b[1] - ln.a[1]) / len];
  const onAxis = (p: Vec2) => Math.abs((p[0] - ln.a[0]) * d[1] - (p[1] - ln.a[1]) * d[0]) < tol * 10;
  const cands = entities.filter(
    (e): e is LineE => e.kind === "line" && e.id !== id && !!e.construction === !!ln.construction && onAxis(e.a) && onAxis(e.b) && [e.a, e.b].some((p) => near2(p, ln.a, tol) || near2(p, ln.b, tol)),
  );
  if (!cands.length) return null;
  // Two candidates (one at each end): the one on the side that was tapped.
  const along = (p: Vec2) => (p[0] - ln.a[0]) * d[0] + (p[1] - ln.a[1]) * d[1];
  const pick = prefer && cands.length > 1 ? cands.reduce((x, y) => (Math.abs(along(mid(x)) - along(prefer)) < Math.abs(along(mid(y)) - along(prefer)) ? x : y)) : cands[0];
  const pts = [ln.a, ln.b, pick.a, pick.b].sort((p, q) => along(p) - along(q));
  const joined: LineE = { ...ln, a: pts[0], b: pts[3] };
  return { entities: entities.filter((e) => e.id !== pick.id).map((e) => (e.id === id ? joined : e)), removed: pick.id };
}

/**
 * Join (as a CAD program's JOIN): the tapped line with the one it continues on the same axis, or the tapped arc with
 * one on the same circle that meets it end to end - one arc from then on (the whole circle when they close it).
 */
export function joinCurves(entities: SketchEntity[], id: string, prefer?: Vec2): { entities: SketchEntity[]; removed: string } | null {
  const e = entities.find((x) => x.id === id);
  if (e?.kind === "line") return joinCollinear(entities, id, prefer);
  if (e?.kind !== "arc") return null;
  const C = arcFrom3(e.a, e.m, e.b);
  if (!C) return null;
  const tol = C.r * 1e-5 + 1e-9;
  const ang = (p: Vec2) => Math.atan2(p[1] - C.c[1], p[0] - C.c[0]);
  const TAU = Math.PI * 2;
  /** An arc's start angle and its sweep (signed: the way it goes from a through m to b). */
  const span = (x: { a: Vec2; m: Vec2; b: Vec2 }) => {
    const a0 = ang(x.a);
    const norm = (v: number) => ((v % TAU) + TAU) % TAU;
    const toM = norm(ang(x.m) - a0);
    const toB = norm(ang(x.b) - a0);
    const ccw = toM < toB;
    return { a0, sweep: ccw ? toB : -(TAU - toB) };
  };
  const same = (o: SketchEntity): o is SketchEntity & { kind: "arc"; a: Vec2; m: Vec2; b: Vec2 } => {
    if (o.kind !== "arc" || o.id === id || !!o.construction !== !!e.construction) return false;
    const k = arcFrom3(o.a, o.m, o.b);
    return !!k && Math.hypot(k.c[0] - C.c[0], k.c[1] - C.c[1]) < tol * 10 && Math.abs(k.r - C.r) < tol * 10 && [o.a, o.b].some((p) => near2(p, e.a, tol * 10) || near2(p, e.b, tol * 10));
  };
  const cands = entities.filter(same);
  if (!cands.length) return null;
  const pick = prefer && cands.length > 1 ? cands.reduce((x, y) => (Math.hypot(x.m[0] - prefer[0], x.m[1] - prefer[1]) < Math.hypot(y.m[0] - prefer[0], y.m[1] - prefer[1]) ? x : y)) : cands[0];
  // Both the same way round: the second turned if it runs the other way.
  const s1 = span(e);
  let o = pick;
  if (Math.sign(span(o).sweep) !== Math.sign(s1.sweep)) o = { ...o, a: o.b, b: o.a };
  const s2 = span(o);
  const sweep = Math.abs(s1.sweep) + Math.abs(s2.sweep);
  const at = (t: number): Vec2 => [C.c[0] + C.r * Math.cos(t), C.c[1] + C.r * Math.sin(t)];
  let joined: SketchEntity;
  if (sweep >= TAU - 1e-6) joined = { id, kind: "circle", center: C.c, radius: C.r, construction: e.construction } as SketchEntity;
  else {
    // From the start of whichever comes first, round the two.
    const start = near2(e.b, o.a, tol * 10) ? s1.a0 : s2.a0;
    const dir = Math.sign(s1.sweep);
    joined = { ...e, a: at(start), m: at(start + (dir * sweep) / 2), b: at(start + dir * sweep) };
  }
  return { entities: entities.filter((x) => x.id !== pick.id).map((x) => (x.id === id ? joined : x)), removed: pick.id };
}

function mid(l: LineE): Vec2 {
  return [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2];
}

// ------------------------------------------------- constraints after edits

/**
 * Constraints after an edit changed curves (trim, extend, …): ones on points
 * that are still there follow them (to whichever piece now has that point),
 * ones on a curve that was cut go to the pieces of it, and any that no longer
 * hold are dropped - an old length would pull an extended line back, a join
 * to a trimmed-away end would drag it out again.
 */
export function carryConstraints(before: SketchEntity[], after: SketchEntity[], cs: SketchConstraint[]): SketchConstraint[] {
  const old = new Map(before.map((e) => [e.id, e]));
  const now = new Map(after.map((e) => [e.id, e]));
  let size = 1;
  for (const e of after) for (const p of pointsOf(e)) size = Math.max(size, Math.abs(p.at[0]), Math.abs(p.at[1]));
  const tol = size * 1e-7;
  const changed = after.filter((e) => old.get(e.id) !== e);
  const same = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < tol;
  /** Curves (new or changed) that lie on the old curve `id`: its pieces. */
  const piecesOf = (id: string): SketchEntity[] => {
    const o = old.get(id);
    if (!o) return [];
    const prims = entityPrims(o);
    return changed.filter((e) => {
      const m = entityPrims(e)[0];
      if (!m) return false;
      const mid = evalPrim(m, 0.5);
      return prims.some((pr) => closestOnPrim(pr, mid).d < tol * 10);
    });
  };
  const out: SketchConstraint[] = [];
  for (const c of cs) {
    // A copy that follows its original (an offset, a mirror image), one of the two cut or reshaped here: it is its
    // own curve from now on - held to being the copy, a trimmed offset would be pulled back to its whole length.
    if (c.type === "follow" && (c.curves ?? []).some((id) => old.get(id) !== now.get(id))) continue;
    let ok = true;
    const pts = c.pts?.map((r) => {
      const was = old.get(r.e);
      const q = was && pointOf(was, r.p);
      const e = now.get(r.e);
      const at = e && pointOf(e, r.p);
      if (at && q && same(at, q)) return r;
      if (!q) return r;
      // That point now belongs to a piece of the curve.
      for (const piece of [...(e ? [e] : []), ...piecesOf(r.e)])
        for (const p of pointsOf(piece)) if (same(p.at, q)) return { e: piece.id, p: p.p };
      ok = false;
      return r;
    });
    const curves = c.curves?.map((id) => {
      if (now.has(id)) return id;
      const ps = piecesOf(id);
      if (!ps.length) ok = false;
      return ps[0]?.id ?? id;
    });
    if (!ok) continue;
    let next: SketchConstraint = { ...c, ...(pts ? { pts } : {}), ...(curves ? { curves } : {}) };
    if (!refsOf(next).every((id) => now.has(id))) continue;
    // A size of a shape that came apart into lines (a rectangle's width, a polygon's radius) measures nothing on a
    // line: it showed in the list and held nothing. A width or height goes to a side still whole; others go.
    const on = next.type === "dim" && next.prop && next.curves?.length === 1 ? now.get(next.curves[0]) : undefined;
    if (on && sizeOf(on, next.prop!) === null) {
      const was = old.get(c.curves![0]);
      const v = was && sizeOf(was, next.prop!);
      const turn = was?.kind === "rect" ? was.rotation + (next.prop === "h" ? Math.PI / 2 : 0) : 0;
      const side =
        was?.kind === "rect" && v !== null && v !== undefined
          ? piecesOf(was.id).find((e) => e.kind === "line" && Math.abs(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) - v) <= tol * 10 && Math.abs((e.b[0] - e.a[0]) * Math.sin(turn) - (e.b[1] - e.a[1]) * Math.cos(turn)) <= tol * 10)
          : undefined;
      if (!side) continue;
      next = { ...next, curves: [side.id], prop: "length" };
    }
    // Two refs that became the very same point hold nothing.
    if (next.pts?.length === 2 && next.pts[0].e === next.pts[1].e && next.pts[0].p === next.pts[1].p) continue;
    // Only what still holds stays.
    if (constraintError(after, [next]) > tol * 10) continue;
    out.push(next);
  }
  return out;
}

/**
 * After a trim: each end the trim made (of a piece cut from a curve) joined to the end of another curve that meets it
 * there, as an end drawn onto an end is joined. A line that touches the trimmed circle there (a tangent) and the arc
 * left both end exactly at the touching point, worked out from the line and the centre. (The arc's ends were only on
 * the lines, about a ten-thousandth of a mm off the touching points, and not tied to them: a radius typed afterwards
 * pulled the outline open, and its extrude failed.)
 */
export function joinCutEnds(before: SketchEntity[], after: SketchEntity[], cs: SketchConstraint[]): { entities: SketchEntity[]; constraints: SketchConstraint[] } {
  const old = new Map(before.map((e) => [e.id, e]));
  let size = 1;
  for (const e of after) for (const p of pointsOf(e)) size = Math.max(size, Math.abs(p.at[0]), Math.abs(p.at[1]));
  const tol = size * 1e-7;
  const ends = (e: SketchEntity): ("a" | "b")[] => (!e.construction && (e.kind === "line" || e.kind === "arc") ? ["a", "b"] : []);
  const list = after.slice();
  const out = cs.slice();
  const joined = (x: { e: string; p: string }, y: { e: string; p: string }) =>
    out.some((c) => c.type === "coincident" && !c.curves?.length && c.pts?.length === 2 && c.pts.some((r) => r.e === x.e && r.p === x.p) && c.pts.some((r) => r.e === y.e && r.p === y.p));
  for (let i = 0; i < list.length; i++) {
    for (const pe of ends(list[i])) {
      const e = list[i] as Extract<SketchEntity, { kind: "line" | "arc" }>;
      const was = old.get(e.id);
      // (An end the trim did not make: as it was.)
      if (was && was.kind === e.kind && was === after[i]) continue;
      if (was && was.kind === e.kind && (was as typeof e)[pe] && Math.hypot(e[pe][0] - (was as typeof e)[pe][0], e[pe][1] - (was as typeof e)[pe][1]) < tol) continue;
      for (let j = 0; j < list.length; j++) {
        if (j === i) continue;
        for (const qe of ends(list[j])) {
          const q = list[j] as Extract<SketchEntity, { kind: "line" | "arc" }>;
          const at = e[pe];
          if (Math.hypot(q[qe][0] - at[0], q[qe][1] - at[1]) >= tol) continue;
          // A line touching the arc's circle there: both ends on the touching point.
          const [ln, lnEnd, arc, arcEnd, li, ai] = e.kind === "arc" && q.kind === "line" ? [q, qe, e, pe, j, i] : e.kind === "line" && q.kind === "arc" ? [e, pe, q, qe, i, j] : [null, null, null, null, -1, -1];
          if (ln && arc && lnEnd && arcEnd) {
            const c = arcFrom3(arc.a, arc.m, arc.b);
            const dx = ln.b[0] - ln.a[0];
            const dy = ln.b[1] - ln.a[1];
            const L = Math.hypot(dx, dy);
            if (c && L > 0) {
              const t = ((c.c[0] - ln.a[0]) * dx + (c.c[1] - ln.a[1]) * dy) / (L * L);
              const foot: Vec2 = [ln.a[0] + dx * t, ln.a[1] + dy * t];
              const d = Math.hypot(foot[0] - c.c[0], foot[1] - c.c[1]);
              if (Math.abs(d - c.r) < Math.max(tol, c.r * 1e-6) && Math.hypot(foot[0] - at[0], foot[1] - at[1]) < Math.max(tol, c.r * 1e-3)) {
                list[li] = { ...ln, [lnEnd]: foot };
                list[ai] = { ...arc, [arcEnd]: foot };
              }
            }
          }
          const x = { e: e.id, p: pe };
          const y = { e: q.id, p: qe };
          if (joined(x, y)) continue;
          // (The end held on the other curve is now held to its end.)
          for (let k = out.length - 1; k >= 0; k--) {
            const c = out[k];
            if (c.type === "coincident" && c.curves?.length === 1 && c.pts?.length === 1 && ((c.curves[0] === e.id && c.pts[0].e === y.e && c.pts[0].p === y.p) || (c.curves[0] === q.id && c.pts[0].e === x.e && c.pts[0].p === x.p))) out.splice(k, 1);
          }
          out.push({ id: uid(), type: "coincident", pts: [x, y] });
        }
      }
    }
  }
  return { entities: list, constraints: out };
}

// ------------------------------------------------------ more shapes

/**
 * Arc by its centre: from `start` round to the direction of `toward`, the
 * short way - or anticlockwise (angles typed: 90° to 270° is the left half,
 * where the short way can't tell a half circle's sides apart).
 */
export function centreArc(id: string, c: Vec2, start: Vec2, toward: Vec2, anticlockwise = false): SketchEntity | null {
  const r = Math.hypot(start[0] - c[0], start[1] - c[1]);
  if (r < 1e-9) return null;
  const t0 = Math.atan2(start[1] - c[1], start[0] - c[0]);
  let sw = Math.atan2(toward[1] - c[1], toward[0] - c[0]) - t0;
  if (anticlockwise) {
    while (sw <= 1e-9) sw += 2 * Math.PI;
    while (sw > 2 * Math.PI) sw -= 2 * Math.PI;
  }
  while (!anticlockwise && sw > Math.PI) sw -= 2 * Math.PI;
  while (!anticlockwise && sw < -Math.PI) sw += 2 * Math.PI;
  if (Math.abs(sw) < 1e-6) return null;
  // Angles typed all the way round (0 to 360, or an end the same as the start): the whole circle. It made an arc
  // whose two ends were one point, a curve of no length that drew nothing and made no shape.
  if (anticlockwise && sw > 2 * Math.PI - 1e-9) return { id, kind: "circle", center: [c[0], c[1]], radius: r };
  const at = (t: number): Vec2 => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  return { id, kind: "arc", a: start, m: at(t0 + sw / 2), b: at(t0 + sw) };
}

/**
 * Chamfer the corner nearest `at` where two lines meet: both are cut back by
 * `dist` and a straight line joins the cuts. Null if a line is too short.
 */
export function chamferCorner(entities: SketchEntity[], at: Vec2, dist: number, tol: number): SketchEntity[] | null {
  const list = entities.flatMap((e) => (e.kind === "rect" || e.kind === "polygon" || e.kind === "polyline" ? (cornerNear(e, at, tol) ? explode(e) : [e]) : [e]));
  const ends: { e: LineE; end: "a" | "b" }[] = [];
  for (const e of list) if (e.kind === "line") for (const end of ["a", "b"] as const) if (Math.hypot(e[end][0] - at[0], e[end][1] - at[1]) < tol) ends.push({ e, end });
  if (ends.length < 2 || !(dist > 0)) return null;
  // (One drawn line meeting a drawn arc: no straight cut is made there, not one between the line and a construction line.)
  if (ends.filter((x) => !x.e.construction).length < 2 && drawnArcAt(list, at, tol)) return null;
  // (The outline's two lines first, as for a round.)
  const [p, q] = cornerPair(ends);
  const corner = p.e[p.end];
  const cut = (x: { e: LineE; end: "a" | "b" }): Vec2 | null => {
    const far = x.e[x.end === "a" ? "b" : "a"];
    const L = Math.hypot(far[0] - corner[0], far[1] - corner[1]);
    if (dist >= L - 1e-9) return null;
    return [corner[0] + ((far[0] - corner[0]) / L) * dist, corner[1] + ((far[1] - corner[1]) / L) * dist];
  };
  const tp = cut(p);
  const tq = cut(q);
  if (!tp || !tq) return null;
  // Lines that carry straight on (no corner): nothing to cut.
  const u = unit(sub2(p.e[p.end === "a" ? "b" : "a"], corner));
  const v = unit(sub2(q.e[q.end === "a" ? "b" : "a"], corner));
  if (Math.abs(u[0] * v[1] - u[1] * v[0]) < 1e-6) return null;
  const chamfer: SketchEntity = { id: uid(), kind: "line", a: tp, b: tq, construction: p.e.construction };
  return [...list.map((e) => (e === p.e ? { ...p.e, [p.end]: tp } : e === q.e ? { ...q.e, [q.end]: tq } : e)), chamfer];
}

/** Two lines picked by their halves: extended/trimmed to meet, then that corner chamfered. */
export function chamferEnds(entities: SketchEntity[], first: { id: string; at: Vec2 }, second: { id: string; at: Vec2 }, dist: number): SketchEntity[] | null {
  const e1 = entities.find((x) => x.id === first.id);
  const e2 = entities.find((x) => x.id === second.id);
  if (e1?.kind !== "line" || e2?.kind !== "line" || e1.id === e2.id) return null;
  const joined = joinEnds(entities, first, second);
  if (!joined) return null;
  const end = endNear(e1, first.at)!;
  const corner = (joined.find((x) => x.id === e1.id) as LineE)[end];
  const size = Math.max(Math.hypot(e1.b[0] - e1.a[0], e1.b[1] - e1.a[1]), Math.hypot(e2.b[0] - e2.a[0], e2.b[1] - e2.a[1]), 1);
  return chamferCorner(joined, corner, dist, size * 1e-7);
}

/** After a chamfer: the cut line is joined to both lines (the old corner's join goes). */
export function chamferConstraints(entities: SketchEntity[], constraints: SketchConstraint[], before: Set<string>): SketchConstraint[] {
  let cs = constraints;
  const cut = new Set<string>();
  for (const c of entities) {
    if (c.kind !== "line" || before.has(c.id)) continue;
    const touching: { e: string; p: "a" | "b"; mine: "a" | "b" }[] = [];
    for (const l of entities)
      if (l.kind === "line" && l.id !== c.id)
        for (const p of ["a", "b"] as const) for (const mine of ["a", "b"] as const) if (near2(l[p], c[mine], 1e-9)) touching.push({ e: l.id, p, mine });
    if (touching.length < 2) continue;
    for (const t of touching) cut.add(t.e);
    const ends = new Set(touching.map((t) => `${t.e}:${t.p}`));
    cs = cs.filter((k) => !(k.type === "coincident" && k.pts?.length === 2 && k.pts.every((q) => ends.has(`${q.e}:${q.p}`))));
    for (const t of touching) cs = [...cs, { id: uid(), type: "coincident", pts: [{ e: t.e, p: t.p }, { e: c.id, p: t.mine }] }];
  }
  return heldStill(entities, cs, constraints, cut);
}

/** Where the (infinite) lines of two line curves meet. */
export function lineMeet(p: LineE, q: LineE): Vec2 | null {
  return meetLines(p.a, [p.b[0] - p.a[0], p.b[1] - p.a[1]], q.a, q.b);
}

/**
 * The curves of a sketch's linked offsets of its face outline (see
 * SketchFeature.outlineOffsets), made from the outline as it is now. Each
 * offsets the loop of the outline nearest where it was tapped.
 */
export function outlineOffsetCurves(boundary: SketchEntity[], links: OutlineOffset[] | undefined, cross = true): SketchEntity[] {
  const out: SketchEntity[] = [];
  const nearest = (at: Vec2): SketchEntity | null => {
    let seed: SketchEntity | null = null;
    let best = Infinity;
    for (const e of boundary) {
      for (const p of entityPrims(e)) {
        const d = closestOnPrim(p, at).d;
        if (d < best) [best, seed] = [d, e];
      }
    }
    return seed;
  };
  for (const o of links ?? []) {
    const seed = nearest(o.at);
    if (!seed) continue;
    let made: SketchEntity[] = [];
    // (Several edges picked one by one: together, the ones that join as one run.)
    if (o.single && o.also?.length) made = offsetSeveral([seed, ...o.also.map(nearest).filter((e): e is SketchEntity => !!e)], o.distance, !!o.ownWay, cross);
    else if (!o.single && (seed.kind === "line" || seed.kind === "arc" || (seed.kind === "spline" && !seed.closed) || (seed.kind === "ellipse" && seed.sweep !== undefined))) made = offsetChain(boundary, seed.id, o.distance, cross)?.slice(boundary.length) ?? [];
    else {
      const one = offsetEntity(seed, o.distance);
      if (one) made = [one];
    }
    made.forEach((e, k) => out.push({ ...e, id: `lnk-${o.id}-${k}` }));
  }
  return out;
}

/**
 * A sketch on a face taken off it (moved or copied to another plane): the face's outline and its offsets, made from
 * the face on every rebuild, become curves of the sketch's own where they are now (`boundary`, as the last rebuild
 * made them), under new ids, its constraints to them kept. (They were dropped: an extrude of a shape made with the
 * outline said its profile no longer exists, and a copy of such a shape came out empty.) `rename` is old id to new.
 */
export function bakeOutline(s: SketchFeature, boundary: SketchEntity[] | undefined): { sketch: SketchFeature; rename: Map<string, string> } {
  const rename = new Map<string, string>();
  const own = (boundary ?? []).filter((e) => e.id.startsWith("bnd-") || e.id.startsWith("lnk-"));
  const taken = new Set(s.entities.map((e) => e.id));
  for (const e of own) {
    let id = `fo-${e.id}`;
    while (taken.has(id)) id += "_";
    taken.add(id);
    rename.set(e.id, id);
  }
  // (Plain curves: no longer the body edge each was made from.)
  const plain = own.map((e) => {
    const c = { ...structuredClone(e), id: rename.get(e.id)! } as SketchEntity & { edge?: unknown };
    delete c.edge;
    return c as SketchEntity;
  });
  const sketch: SketchFeature = { ...s, entities: [...s.entities, ...plain] };
  delete sketch.attachedTo;
  delete sketch.outlineOffsets;
  if (s.constraints?.length && rename.size) sketch.constraints = JSON.parse(JSON.stringify(s.constraints).replace(/"((?:bnd|lnk)-[^"]*)"/g, (m, id: string) => (rename.has(id) ? `"${rename.get(id)}"` : m)));
  return { sketch, rename };
}

/** Shapes of sketch `sketch` that steps use, named by their curves: those curves renamed (see bakeOutline). */
export function renameRegionCurves(features: Feature[], sketch: string, rename: Map<string, string>): boolean {
  let changed = false;
  if (!rename.size) return changed;
  const walk = (o: unknown): void => {
    if (!o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach(walk);
    const r = o as { kind?: unknown; sketch?: unknown; regions?: unknown };
    if (r.kind === "profile" && r.sketch === sketch && Array.isArray(r.regions)) {
      for (const g of r.regions as RegionRef[]) {
        if (!g.k?.some((id) => rename.has(id))) continue;
        // Sorted as before (the places along each curve go with it).
        const pairs = g.k.map((id, i) => ({ id: rename.get(id) ?? id, s: g.s?.[i], i: g.i?.[i] }));
        pairs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        g.k = pairs.map((p) => p.id);
        if (g.s?.length === pairs.length) g.s = pairs.map((p) => p.s!);
        if (g.i?.length === pairs.length) g.i = pairs.map((p) => p.i!);
        changed = true;
      }
    }
    for (const v of Object.values(o)) walk(v);
  };
  walk(features);
  return changed;
}

/**
 * A sketch's shapes onto another plane, square to it: each outline (and hole)
 * of the regions, a run of one curve at a time (a whole circle stays a circle,
 * one squashed by the slant becomes a spline).
 */
export function projectRegions(arr: Arrangement, regions: Region[], from: PlaneDef, to: PlaneDef): SketchEntity[] {
  const kind = (prim: number) => ({ line: "LINE", circle: "CIRCLE" })[arr.prims[prim].t as "line" | "circle"] ?? "SPLINE";
  const out: SketchEntity[] = [];
  const seen = new Set<number>();
  for (const r of regions)
    for (const loop of [r.outer, ...r.holes]) {
      // Runs of pieces of one curve, the run started where the curve changes.
      const ps = loop.pieces;
      let start = ps.findIndex((x, i) => arr.pieces[x.piece].prim !== arr.pieces[ps[(i + ps.length - 1) % ps.length].piece].prim);
      if (start < 0) start = 0;
      let run: { prim: number; pts: Vec2[]; pieces: number[] } | null = null;
      const flush = () => {
        // A piece two regions share (a line between them) is drawn once.
        if (run && !run.pieces.every((k) => seen.has(k))) {
          run.pieces.forEach((k) => seen.add(k));
          const e = projectPolyline(run.pts.map((q) => toWorld(from, q)), to, kind(run.prim));
          if (e) out.push(e);
        }
        run = null;
      };
      for (let i = 0; i < ps.length; i++) {
        const ref = ps[(start + i) % ps.length];
        const pc = arr.pieces[ref.piece];
        const poly = ref.reversed ? pc.poly.slice().reverse() : pc.poly;
        if (run && (run as { prim: number }).prim === pc.prim && kind(pc.prim) !== "LINE") {
          (run as { pts: Vec2[] }).pts.push(...poly.slice(1));
          (run as { pieces: number[] }).pieces.push(ref.piece);
        } else {
          flush();
          run = { prim: pc.prim, pts: poly.slice(), pieces: [ref.piece] };
        }
      }
      flush();
    }
  return out;
}

/**
 * Dog-bone the corner nearest `at` where two lines meet, for a cutter of radius `r` (a mill, a router bit: it can't
 * cut a sharp inside corner): both lines cut back, and an arc of the cutter's radius through the old corner joins the
 * cuts - the round hole a cutter leaves when it reaches into the corner, so a square part fits all the way in.
 */
export function dogboneCorner(entities: SketchEntity[], at: Vec2, r: number, tol: number): SketchEntity[] | null {
  const list = entities.flatMap((e) => (e.kind === "rect" || e.kind === "polygon" || e.kind === "polyline" ? (cornerNear(e, at, tol) ? explode(e) : [e]) : [e]));
  const ends: { e: LineE; end: "a" | "b" }[] = [];
  for (const e of list) if (e.kind === "line") for (const end of ["a", "b"] as const) if (Math.hypot(e[end][0] - at[0], e[end][1] - at[1]) < tol) ends.push({ e, end });
  if (ends.length < 2 || !(r > 0)) return null;
  const [p, q] = cornerPair(ends);
  const corner = p.e[p.end];
  const u = unit(sub2(p.e[p.end === "a" ? "b" : "a"], corner));
  const v = unit(sub2(q.e[q.end === "a" ? "b" : "a"], corner));
  if (Math.abs(u[0] * v[1] - u[1] * v[0]) < 1e-6) return null;
  // The cutter's centre a radius from the corner along the line halfway between the two: the circle passes through
  // the corner and crosses each line this far from it.
  const half = unit([u[0] + v[0], u[1] + v[1]]);
  const t = 2 * r * (u[0] * half[0] + u[1] * half[1]);
  const lenOf = (x: { e: LineE; end: "a" | "b" }) => {
    const far = x.e[x.end === "a" ? "b" : "a"];
    return Math.hypot(far[0] - corner[0], far[1] - corner[1]);
  };
  if (t >= lenOf(p) - 1e-9 || t >= lenOf(q) - 1e-9) return null;
  const tp: Vec2 = [corner[0] + u[0] * t, corner[1] + u[1] * t];
  const tq: Vec2 = [corner[0] + v[0] * t, corner[1] + v[1] * t];
  const arc: SketchEntity = { id: uid(), kind: "arc", a: tp, m: [corner[0], corner[1]], b: tq, construction: p.e.construction };
  return [...list.map((e) => (e === p.e ? { ...p.e, [p.end]: tp } : e === q.e ? { ...q.e, [q.end]: tq } : e)), arc];
}

/** Two lines picked by their halves: extended/trimmed to meet, then that corner dog-boned. */
export function dogboneEnds(entities: SketchEntity[], first: { id: string; at: Vec2 }, second: { id: string; at: Vec2 }, r: number): SketchEntity[] | null {
  const e1 = entities.find((x) => x.id === first.id);
  const e2 = entities.find((x) => x.id === second.id);
  if (e1?.kind !== "line" || e2?.kind !== "line" || e1.id === e2.id) return null;
  const joined = joinEnds(entities, first, second);
  if (!joined) return null;
  const end = endNear(e1, first.at)!;
  const corner = (joined.find((x) => x.id === e1.id) as LineE)[end];
  const size = Math.max(Math.hypot(e1.b[0] - e1.a[0], e1.b[1] - e1.a[1]), Math.hypot(e2.b[0] - e2.a[0], e2.b[1] - e2.a[1]), 1);
  return dogboneCorner(joined, corner, r, size * 1e-7);
}

/** After a dog-bone: its arc's ends joined to the two lines (the old corner's join goes). */
export function dogboneConstraints(entities: SketchEntity[], constraints: SketchConstraint[], before: Set<string>): SketchConstraint[] {
  let cs = constraints;
  const cut = new Set<string>();
  for (const c of entities) {
    if (c.kind !== "arc" || before.has(c.id)) continue;
    const touching: { e: string; p: "a" | "b"; mine: "a" | "b" }[] = [];
    for (const l of entities)
      if (l.kind === "line")
        for (const p of ["a", "b"] as const) for (const mine of ["a", "b"] as const) if (near2(l[p], c[mine], 1e-9)) touching.push({ e: l.id, p, mine });
    if (touching.length < 2) continue;
    for (const t of touching) cut.add(t.e);
    const ends = new Set(touching.map((t) => `${t.e}:${t.p}`));
    cs = cs.filter((k) => !(k.type === "coincident" && k.pts?.length === 2 && k.pts.every((q) => ends.has(`${q.e}:${q.p}`))));
    for (const t of touching) cs = [...cs, { id: uid(), type: "coincident", pts: [{ e: t.e, p: t.p }, { e: c.id, p: t.mine }] }];
  }
  return heldStill(entities, cs, constraints, cut);
}
