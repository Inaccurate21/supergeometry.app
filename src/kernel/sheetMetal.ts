// Sheet metal: a flange bent up off a plate's edge (a hem: bent right back on itself) and the part laid flat again.
//
// A flange: the plate's thin side face at the edge is swung round a line along the edge, `radius` above the face the
// edge is on (the inside of the bend), by the angle - the bend - and the end it reaches is pushed straight on by the
// flange's length. Cut short at both ends (inset), the plate gets a notch beside each end (relief) so it can bend.
//
// Flat: from one big flat face of the sheet, the faces of that same side that run on from it smoothly (flat faces and
// the round faces of bends) are laid out one after the other: a bend becomes a strip as long as its line through the
// sheet that neither stretches nor shrinks (angle × (inside radius + K × thickness)), and what comes after it is
// turned back flat about the bend's axis and moved on by that strip. The edges no other face of that side shares make
// the flat outline; where a bend's strip is, a bend line.

import { basicFaceExtrusion, makePolygon, revolution, Vector, type Edge, type Face, type Shape3D } from "replicad";
import type { Vec2, Vec3 } from "../doc/types";
import { add, cross, dot, len, norm, scale, sub } from "../geom";
import { cylinderOf } from "./faceEdit";
import { measureArea, measureVolume, surfaceAt } from "./ocFree";

const tup = (v: { toTuple(): number[] } | Vec3): Vec3 => (Array.isArray(v) ? v : (v.toTuple() as Vec3));

export interface FlangeSpec {
  /** Degrees (180: a hem). */
  angle: number;
  /** Straight on past the bend. */
  length: number;
  /** The inside of the bend. */
  radius: number;
  /** Cut short by this at each end. */
  inset?: number;
  /** The notch beside each end of a flange cut short (its width; 0: none). */
  relief?: number;
  /** Bent the other way (down off the face the edge is on). */
  flip?: boolean;
  /** The leg run on past the edge's start and end by these (a corner closed with the next flange). */
  extend?: [number, number];
}

/** The faces of the body the edge lies between. */
export function facesOfEdge(body: Shape3D, edge: Edge): Face[] {
  return body.faces.filter((f) => f.edges.some((e) => e.wrapped.IsSame(edge.wrapped)));
}

const planeAt = (f: Face) => {
  const s = surfaceAt(f, 0.5, 0.5);
  return { p: s.p as Vec3, n: norm(s.n as Vec3) };
};

/** How thick the plate is at a flat face: to the nearest flat face facing the other way (Infinity: none). */
export function thicknessAt(body: Shape3D, face: Face): number {
  const a = planeAt(face);
  let best = Infinity;
  for (const g of body.faces) {
    if (g.geomType !== "PLANE" || g.wrapped.IsSame(face.wrapped)) continue;
    const b = planeAt(g);
    if (dot(a.n, b.n) > -0.9999) continue;
    const d = dot(sub(a.p, b.p), a.n);
    if (d > 1e-6 && d < best) best = d;
  }
  return best;
}

/** How far a face reaches along a direction (from its edges' points). */
function spread(face: Face, dir: Vec3): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of face.edges)
    for (const k of [0, 0.5, 1]) {
      const d = dot(tup(e.pointAt(k)), dir);
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
  return hi - lo;
}

/**
 * The plate face the edge is on and its thin side there: the pair where the side is as wide as the plate is thick
 * (both ways round on a square bar: the thinner).
 */
export function plateAtEdge(body: Shape3D, edge: Edge): { plate: Face; side: Face; t: number } {
  if (edge.geomType !== "LINE") throw new Error("A flange goes on a straight edge");
  const faces = facesOfEdge(body, edge).filter((f) => f.geomType === "PLANE");
  if (faces.length !== 2) throw new Error("The edge is not between two flat faces of a sheet");
  const [f1, f2] = faces;
  if (Math.abs(dot(planeAt(f1).n, planeAt(f2).n)) > 0.02) throw new Error("A flange goes on a sheet's square edge (its faces at right angles)");
  let best: { plate: Face; side: Face; t: number } | null = null;
  for (const [plate, side] of [
    [f1, f2],
    [f2, f1],
  ]) {
    const t = thicknessAt(body, plate);
    if (!Number.isFinite(t)) continue;
    const w = spread(side, planeAt(plate).n);
    if (Math.abs(w - t) > Math.max(1e-4, t * 1e-3)) continue;
    if (!best || t < best.t) best = { plate, side, t };
  }
  if (!best) throw new Error("The edge is not on a sheet: its side face is not as wide as the sheet is thick");
  return best;
}

/** What a flange on the edge adds to the body, and the relief notches it cuts out of it. */
export function flangeParts(body: Shape3D, edge: Edge, f: FlangeSpec): { add: Shape3D[]; cut: Shape3D[]; t: number } {
  if (!(f.angle > 0 && f.angle <= 180)) throw new Error("The bend's angle must be more than 0° and at most 180°");
  if (!(f.radius > 0)) throw new Error("The bend's radius must be more than 0");
  if (!(f.length >= 0)) throw new Error("The flange's length can't be less than 0");
  const { plate, side, t } = plateAtEdge(body, edge);
  const n = planeAt(plate).n;
  const s = planeAt(side).n;
  const p0 = tup(edge.startPoint);
  const p1 = tup(edge.endPoint);
  const L = len(sub(p1, p0));
  const a = norm(sub(p1, p0));
  const inset = Math.max(0, f.inset ?? 0);
  if (2 * inset >= L - 1e-6) throw new Error("Cut short by that much at both ends, nothing is left of the flange");
  const sg = f.flip ? -1 : 1;
  const up = scale(n, sg);
  // The inside of the bend: the face the edge is on, or (bent the other way) the one opposite.
  const inner = f.flip ? sub(p0, scale(n, t)) : p0;
  const centre = add(inner, scale(up, f.radius));
  const axis = norm(cross(s, up));
  const corner = (u: number, depth: number) => add(add(inner, scale(a, u)), scale(up, -depth));
  const end = makePolygon([corner(inset, 0), corner(L - inset, 0), corner(L - inset, t), corner(inset, t)]);
  const parts: Shape3D[] = [revolution(end, centre, axis, f.angle) as Shape3D];
  if (f.length > 1e-9) {
    const th = (f.angle * Math.PI) / 180;
    const out = add(scale(s, Math.cos(th)), scale(up, Math.sin(th)));
    const [e0, e1] = f.extend ?? [0, 0];
    const legEnd = e0 || e1 ? makePolygon([corner(inset - e0, 0), corner(L - inset + e1, 0), corner(L - inset + e1, t), corner(inset - e0, t)]) : end.clone();
    const tip = legEnd.rotate(f.angle, centre, axis) as Face;
    parts.push(basicFaceExtrusion(tip, new Vector(scale(out, f.length))) as Shape3D);
  }
  const cut: Shape3D[] = [];
  const w = f.relief ?? 0;
  if (inset > 1e-9 && w > 1e-9) {
    // A notch each side, into the plate as deep as the bend reaches (radius and thickness).
    const deep = f.radius + t;
    for (const [u0, u1] of [
      [Math.max(0, inset - w), inset],
      [L - inset, Math.min(L, L - inset + w)],
    ]) {
      if (u1 - u0 < 1e-6) continue;
      const q = (u: number, d: number) => add(add(p0, scale(a, u)), scale(n, -d));
      // (A hair past the side so the notch opens out of it cleanly.)
      const face = makePolygon([q(u0, -0.01), q(u1, -0.01), q(u1, t + 0.01), q(u0, t + 0.01)].map((p) => add(p, scale(s, 0.01))) as Vec3[]);
      cut.push(basicFaceExtrusion(face, new Vector(scale(s, -(deep + 0.01)))) as Shape3D);
    }
  }
  return { add: parts, cut, t };
}

// ---------------------------------------------------------------------------------------------------------------
// The flat pattern.

export interface FlatBend {
  /** Its line across the flat (the middle of the bend's strip). */
  a: Vec2;
  b: Vec2;
  /** Degrees. */
  angle: number;
  /** Inside radius. */
  radius: number;
  /** Bent towards the side seen (up) or away (down). */
  up: boolean;
  /** How long its strip is (bend allowance). */
  allowance: number;
}

export interface FlatPattern {
  /** The outline, and the outlines of holes (each closed: the first point not repeated). */
  loops: Vec2[][];
  /** The same outline edge by edge (points along each: lines, arcs as they are). */
  edges: Vec2[][];
  bends: FlatBend[];
  thickness: number;
  k: number;
  /** Width × height of the flat (its corner at 0, 0). */
  size: [number, number];
  /** Flat area (holes taken off). */
  area: number;
}

/** A turn and a move: p → R p + t. */
interface Rigid {
  R: number[];
  t: Vec3;
}

const ID: Rigid = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] };
const apply = (m: Rigid, p: Vec3): Vec3 => [
  m.R[0] * p[0] + m.R[1] * p[1] + m.R[2] * p[2] + m.t[0],
  m.R[3] * p[0] + m.R[4] * p[1] + m.R[5] * p[2] + m.t[1],
  m.R[6] * p[0] + m.R[7] * p[1] + m.R[8] * p[2] + m.t[2],
];
const turnOnly = (m: Rigid, v: Vec3): Vec3 => sub(apply(m, v), m.t);
/** a after b. */
function then(a: Rigid, b: Rigid): Rigid {
  const R = new Array(9).fill(0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) R[i * 3 + j] += a.R[i * 3 + k] * b.R[k * 3 + j];
  return { R, t: apply(a, b.t) };
}
/** A turn by `angle` (radians, right hand) about the line through c along unit k. */
function turnAbout(c: Vec3, k: Vec3, angle: number): Rigid {
  const [x, y, z] = k;
  const C = Math.cos(angle);
  const S = Math.sin(angle);
  const V = 1 - C;
  const R = [x * x * V + C, x * y * V - z * S, x * z * V + y * S, y * x * V + z * S, y * y * V + C, y * z * V - x * S, z * x * V - y * S, z * y * V + x * S, z * z * V + C];
  const m: Rigid = { R, t: [0, 0, 0] };
  return { R, t: sub(c, turnOnly(m, c)) };
}
const moveBy = (v: Vec3): Rigid => ({ R: ID.R, t: v });

/** How a face's points are laid flat (in the base face's plane, still 3D). */
type Flatten = (p: Vec3) => Vec3;

interface Bend {
  c: Vec3;
  k: Vec3;
  /** From the axis to where the bend starts (the line it shares with the face before it). */
  v1: Vec3;
  /** Which way round the bend goes about k. */
  sense: number;
  /** Laid flat: where the bend starts, the way it goes on, how long a radian of it is. */
  start: Vec3;
  on: Vec3;
  rho: number;
  before: Rigid;
  angle: number;
  innerR: number;
  up: boolean;
}

/** The angle round the bend from its start to p (0 to 2π, the bend's way round). */
function angleOf(b: Bend, p: Vec3): number {
  const w0 = sub(p, b.c);
  const w = sub(w0, scale(b.k, dot(w0, b.k)));
  let phi = Math.atan2(b.sense * dot(b.k, cross(b.v1, w)), dot(b.v1, w));
  if (phi < -1e-6) phi += 2 * Math.PI;
  return Math.max(0, phi);
}

function samplesOf(e: Edge): Vec3[] {
  const n = e.geomType === "LINE" ? 1 : 24;
  const pts: Vec3[] = [];
  for (let i = 0; i <= n; i++) pts.push(tup(e.pointAt(i / n)));
  return pts;
}

/**
 * The sheet body laid flat, `k` its K-factor (where the line through it that keeps its length is: 0 inside, 0.5
 * the middle). `base`: the face that stays put (missing: the biggest flat face).
 */
export function flatPattern(body: Shape3D, k: number, base?: Face): FlatPattern {
  if (!(k >= 0 && k <= 1)) throw new Error("The K-factor must be from 0 to 1");
  const faces = body.faces;
  const areas = faces.map((f) => measureArea(f));
  let i0 = base ? faces.findIndex((f) => f.wrapped.IsSame(base.wrapped)) : -1;
  if (i0 < 0)
    for (let i = 0; i < faces.length; i++) if (faces[i].geomType === "PLANE" && (i0 < 0 || areas[i] > areas[i0] + 1e-9)) i0 = i;
  if (i0 < 0 || faces[i0].geomType !== "PLANE") throw new Error("The sheet has no flat face to lay it out from");
  const t = thicknessAt(body, faces[i0]);
  if (!Number.isFinite(t)) throw new Error("This is not a sheet: no face lies opposite the one it would be laid out from");
  const tol = Math.max(1e-4, t * 1e-3);

  // Which faces share which edges.
  const edgesOf = faces.map((f) => f.edges);
  const shared = (i: number, e: Edge): { j: number; e: Edge }[] => {
    const out: { j: number; e: Edge }[] = [];
    for (let j = 0; j < faces.length; j++) {
      if (j === i) continue;
      for (const g of edgesOf[j]) if (g.wrapped.IsSame(e.wrapped)) out.push({ j, e: g });
    }
    return out;
  };
  // Smooth across the edge: the two faces' outward normals the same at its middle.
  const smooth = (i: number, j: number, e: Edge): boolean => {
    const m = tup(e.pointAt(0.5));
    const ni = faces[i].normalAt(m);
    const nj = faces[j].normalAt(m);
    return dot(norm(tup(ni)), norm(tup(nj))) > 0.999;
  };

  const placed = new Map<number, Rigid>();
  const flatten = new Map<number, Flatten>();
  const bends = new Map<number, Bend>();
  placed.set(i0, ID);
  flatten.set(i0, (p) => p);
  const queue = [i0];
  const n0 = planeAt(faces[i0]).n;
  while (queue.length) {
    const i = queue.shift()!;
    const fi = faces[i];
    for (const e of edgesOf[i]) {
      for (const { j } of shared(i, e)) {
        if (flatten.has(j) || !smooth(i, j, e)) continue;
        const fj = faces[j];
        if (fi.geomType === "PLANE" && fj.geomType === "PLANE") {
          const m = placed.get(i)!;
          placed.set(j, m);
          flatten.set(j, (p) => apply(m, p));
          queue.push(j);
        } else if (fi.geomType === "PLANE" && fj.geomType === "CYLINDRE" && e.geomType === "LINE") {
          const cy = cylinderOf(fj);
          if (!cy) continue;
          const kk = norm(cy.a);
          const m1 = tup(e.pointAt(0.5));
          const w1 = sub(m1, cy.c);
          const v1 = sub(w1, scale(kk, dot(w1, kk)));
          const mid = surfaceAt(fj, 0.5, 0.5).p as Vec3;
          const wm0 = sub(mid, cy.c);
          const wm = sub(wm0, scale(kk, dot(wm0, kk)));
          const sense = Math.sign(dot(kk, cross(v1, wm))) || 1;
          const on = scale(cross(kk, norm(v1)), sense);
          const R = len(v1);
          // Seen from this side, a hollow bend is its inside.
          const inside = cy.s < 0;
          const innerR = inside ? R : R - t;
          const before = placed.get(i)!;
          const b: Bend = { c: cy.c, k: kk, v1, sense, start: m1, on, rho: innerR + k * t, before, angle: 0, innerR, up: inside };
          // Its whole angle: to the furthest of its own edges.
          let th = 0;
          for (const g of edgesOf[j]) for (const p of samplesOf(g)) th = Math.max(th, angleOf(b, p));
          b.angle = th;
          bends.set(j, b);
          flatten.set(j, (p) => {
            const z = dot(sub(p, b.start), b.k);
            return apply(b.before, add(add(b.start, scale(b.k, z)), scale(b.on, angleOf(b, p) * b.rho)));
          });
          queue.push(j);
        } else if (fi.geomType === "CYLINDRE" && fj.geomType === "PLANE" && bends.has(i) && e.geomType === "LINE") {
          const b = bends.get(i)!;
          const phi = angleOf(b, tup(e.pointAt(0.5)));
          const m = then(b.before, then(moveBy(scale(b.on, phi * b.rho)), turnAbout(b.c, b.k, -b.sense * phi)));
          placed.set(j, m);
          flatten.set(j, (p) => apply(m, p));
          queue.push(j);
        }
      }
    }
  }

  // Flat 2D: in the base face's plane, x along its longest straight edge.
  let ex: Vec3 | null = null;
  let longest = 0;
  for (const e of edgesOf[i0])
    if (e.geomType === "LINE") {
      const d = sub(tup(e.endPoint), tup(e.startPoint));
      if (len(d) > longest) (longest = len(d)), (ex = norm(d));
    }
  if (!ex) ex = norm(Math.abs(n0[0]) < 0.9 ? cross(n0, [1, 0, 0]) : cross(n0, [0, 1, 0]));
  const ey = cross(n0, ex);
  const o = planeAt(faces[i0]).p;
  const to2 = (p: Vec3): Vec2 => [dot(sub(p, o), ex!), dot(sub(p, o), ey)];

  // The outline: the edges of the laid-out faces that no other laid-out face shares.
  const segs: Vec2[][] = [];
  for (const [i, fl] of flatten) {
    for (const e of edgesOf[i]) {
      if (shared(i, e).some(({ j }) => flatten.has(j))) continue;
      segs.push(samplesOf(e).map((p) => to2(fl(p))));
    }
  }
  const loops = chain(segs, tol * 10);
  if (!loops.length) throw new Error("The sheet's outline did not close up");

  const bendLines: FlatBend[] = [];
  for (const [j, b] of bends) {
    // The middle of its strip, end to end along the bend.
    let lo = Infinity;
    let hi = -Infinity;
    for (const g of edgesOf[j]) for (const p of samplesOf(g)) {
      const z = dot(sub(p, b.start), b.k);
      lo = Math.min(lo, z);
      hi = Math.max(hi, z);
    }
    const half = (b.angle * b.rho) / 2;
    const at = (z: number) => to2(apply(b.before, add(add(b.start, scale(b.k, z)), scale(b.on, half))));
    bendLines.push({ a: at(lo), b: at(hi), angle: (b.angle * 180) / Math.PI, radius: b.innerR, up: b.up, allowance: b.angle * b.rho });
  }

  // To its corner at 0, 0.
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const l of loops) for (const [x, y] of l) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
  const shift = (p: Vec2): Vec2 => [p[0] - x0, p[1] - y0];
  const out = loops.map((l) => l.map(shift));
  for (const b of bendLines) (b.a = shift(b.a)), (b.b = shift(b.b));
  const signed = out.map(loopArea);
  const big = signed.reduce((m, a, i) => (Math.abs(a) > Math.abs(signed[m]) ? i : m), 0);
  const area = Math.abs(signed[big]) - signed.reduce((s, a, i) => (i === big ? s : s + Math.abs(a)), 0);

  // A sheet of one thickness: its volume is its flat area times that (what the bends gain or lose, a little).
  const vol = Math.abs(measureVolume(body));
  const bendSlack = bendLines.reduce((s, b) => s + Math.abs(0.5 - k) * t * ((b.angle * Math.PI) / 180) * len([b.b[0] - b.a[0], b.b[1] - b.a[1], 0]), 0) * t;
  if (Math.abs(area * t - vol) > vol * 0.03 + bendSlack + 1e-6) throw new Error("This body is not one sheet of the same thickness throughout (or a part of it is joined at a sharp corner, not a bend)");
  return { loops: out, edges: joinStraight(segs.map((r) => r.map(shift)), tol * 10), bends: bendLines, thickness: t, k, size: [x1 - x0, y1 - y0], area };
}

function loopArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}

/** Straight edges that go on in line from one another made one (a face split where a flange joins it). */
function joinStraight(runs: Vec2[][], tol: number): Vec2[][] {
  const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
  // (A bend's end, round in the sheet, is straight laid flat: its points in a line become its two ends.)
  const out = runs.map((r) => {
    if (r.length <= 2) return [...r];
    const a = r[0];
    const b = r[r.length - 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < tol) return [...r];
    const off = Math.max(...r.map((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l));
    return off < tol / 10 ? [a, b] : [...r];
  });
  const dir = (a: Vec2, b: Vec2) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };
  let joined = true;
  while (joined) {
    joined = false;
    outer: for (let i = 0; i < out.length; i++) {
      if (out[i].length !== 2) continue;
      for (let j = i + 1; j < out.length; j++) {
        if (out[j].length !== 2) continue;
        let [a, b] = out[i];
        let [c, d] = out[j];
        // Turned so that b meets c.
        if (near(a, c)) [a, b] = [b, a];
        else if (near(a, d)) ([a, b] = [b, a]), ([c, d] = [d, c]);
        else if (near(b, d)) [c, d] = [d, c];
        else if (!near(b, c)) continue;
        const u = dir(a, b);
        const v = dir(c, d);
        if (u[0] * v[0] + u[1] * v[1] < 1 - 1e-9) continue;
        // (Not where a third edge meets them too.)
        if (out.some((r, k) => k !== i && k !== j && (near(r[0], b) || near(r[r.length - 1], b)))) continue;
        out[i] = [a, d];
        out.splice(j, 1);
        joined = true;
        break outer;
      }
    }
  }
  return out;
}

/** Runs of points joined end to end into closed loops. */
function chain(segs: Vec2[][], tol: number): Vec2[][] {
  const near = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
  const left = segs.filter((s) => s.length > 1 && !(s.length === 2 && near(s[0], s[1])));
  const loops: Vec2[][] = [];
  while (left.length) {
    const run = [...left.shift()!];
    let grew = true;
    while (grew && !near(run[0], run[run.length - 1])) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const s = left[i];
        const end = run[run.length - 1];
        if (near(s[0], end)) run.push(...s.slice(1));
        else if (near(s[s.length - 1], end)) run.push(...[...s].reverse().slice(1));
        else continue;
        left.splice(i, 1);
        grew = true;
        break;
      }
    }
    // (A closed run of one edge - a round hole - is a loop too.)
    if (near(run[0], run[run.length - 1]) && run.length > 2) loops.push(run.slice(0, -1));
  }
  return loops;
}
