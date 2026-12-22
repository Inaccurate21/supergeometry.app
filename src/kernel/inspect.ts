// Analysis of the bodies the steps made (Inspect › …), worked out on the solids themselves:
// - radii: each curved face's tightest bend, hollow (a mill's corner can't be smaller than its cutter) or domed;
// - continuity: each edge between two faces - a crease (G0), tangent (G1) or with the bend running on too (G2);
// - holes: round holes in line through several bodies (a bolt's way through the parts), their sizes;
// - check: what the kernel finds wrong in a body - bad faces or edges, gaps, edges shared by more than two faces,
//   edges too short to cut, loose tolerances, turned inside out;
// - iso: lines along each face's own u and v (how the surface is laid out).
// Faces and edges by their index in body.faces / body.edges (as the view's meshes and the selection count them).

import { getOC, type Edge, type Face, type Shape3D } from "replicad";
import type { Vec3 } from "../doc/types";
import { edgeFaces, openEdges, pinchedEdges, validNow } from "./health";
import { measureVolume } from "./ocFree";

type Bodies = Map<string, Shape3D>;
/* eslint-disable @typescript-eslint/no-explicit-any */

const isSolidLike = (s: Shape3D): boolean => Array.isArray((s as { faces?: Face[] }).faces);

/** Where on a face (0..1 of its uv box), the face's point, its normal facing out of the body, its two curvatures
 * (1/mm, positive where it bends towards the outside - a hollow), and the directions they bend in. */
interface Spot {
  p: Vec3;
  n: Vec3;
  k1: number;
  k2: number;
  d1: Vec3;
  d2: Vec3;
}

/** Reads a face's surface at (u, v) in its own parameters; null where the bend is not defined there. */
function spotAt(oc: any, surf: any, face: Face, u: number, v: number): Spot | null {
  const props = new oc.GeomLProp_SLProps(surf, u, v, 2, 1e-7);
  const d1 = new oc.gp_Dir();
  const d2 = new oc.gp_Dir();
  try {
    if (!props.IsNormalDefined()) return null;
    const P = props.Value();
    const N = props.Normal();
    const flip = face.orientation === "backward" ? -1 : 1;
    const n: Vec3 = [N.X() * flip, N.Y() * flip, N.Z() * flip];
    const p: Vec3 = [P.X(), P.Y(), P.Z()];
    if (!props.IsCurvatureDefined()) return { p, n, k1: 0, k2: 0, d1: [1, 0, 0], d2: [0, 1, 0] };
    props.CurvatureDirections(d1, d2);
    // (The kernel's curvature is positive bending towards its own normal; turned round with the face.)
    return { p, n, k1: props.MaxCurvature() * flip, k2: props.MinCurvature() * flip, d1: [d1.X(), d1.Y(), d1.Z()], d2: [d2.X(), d2.Y(), d2.Z()] };
  } catch {
    return null;
  } finally {
    d1.delete();
    d2.delete();
    props.delete();
  }
}

/** Whether a point of the face's uv box is on the face (not cut away by its outline). */
function onFace(oc: any, face: Face, u: number, v: number): boolean {
  const p = new oc.gp_Pnt2d(u, v);
  const c = new oc.BRepClass_FaceClassifier(face.wrapped, p, 1e-7, false, 0.1);
  try {
    const s = c.State();
    return s === oc.TopAbs_State.TopAbs_IN || s === oc.TopAbs_State.TopAbs_ON;
  } finally {
    c.delete();
    p.delete();
  }
}

export interface FaceRadius {
  body: string;
  face: number;
  /** The tightest hollow bend's radius (mm); null: none hollow. */
  concave: number | null;
  /** The tightest domed bend's radius (mm); null: none domed. */
  convex: number | null;
  kind: string;
}

const TYPES: Record<number, string> = {};
function typeName(oc: any, t: unknown): string {
  if (!Object.keys(TYPES).length) {
    const T = oc.GeomAbs_SurfaceType;
    for (const k of ["Plane", "Cylinder", "Cone", "Sphere", "Torus", "BezierSurface", "BSplineSurface", "SurfaceOfRevolution", "SurfaceOfExtrusion", "OffsetSurface", "OtherSurface"]) {
      const v = T[`GeomAbs_${k}`];
      if (v !== undefined) TYPES[typeof v === "object" ? v.value : v] = k;
    }
  }
  return TYPES[typeof t === "object" && t ? (t as { value: number }).value : (t as number)] ?? "Other";
}

/**
 * Each curved face's tightest bends (flat faces left out): sampled over the face (n × n points on it), and exactly
 * where the surface is a cylinder, sphere or torus. `only`: those bodies.
 */
export function faceRadii(bodies: Bodies, only?: string[], n = 7): FaceRadius[] {
  const oc = getOC();
  const out: FaceRadius[] = [];
  for (const [id, body] of bodies) {
    if (only?.length && !only.includes(id)) continue;
    if (!isSolidLike(body)) continue;
    body.faces.forEach((face, fi) => {
      const ad = new oc.BRepAdaptor_Surface(face.wrapped, true);
      let surf: any = null;
      try {
        const kind = typeName(oc, ad.GetType());
        if (kind === "Plane") return;
        surf = oc.BRep_Tool.Surface(face.wrapped);
        const { uMin, uMax, vMin, vMax } = face.UVBounds;
        let hollow = 0;
        let domed = 0;
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const u = uMin + ((uMax - uMin) * (i + 0.5)) / n;
            const v = vMin + ((vMax - vMin) * (j + 0.5)) / n;
            if (!onFace(oc, face, u, v)) continue;
            const s = spotAt(oc, surf, face, u, v);
            if (!s) continue;
            hollow = Math.max(hollow, s.k1, s.k2);
            domed = Math.min(domed, s.k1, s.k2);
          }
        const r = (k: number) => (Math.abs(k) > 1e-9 ? 1 / Math.abs(k) : null);
        out.push({ body: id, face: fi, concave: hollow > 1e-9 ? r(hollow) : null, convex: domed < -1e-9 ? r(domed) : null, kind });
      } finally {
        surf?.delete?.();
        ad.delete();
      }
    });
  }
  return out;
}

export type Continuity = "G0" | "G1" | "G2";
export interface EdgeContinuity {
  body: string;
  edge: number;
  kind: Continuity;
  /** The greatest angle between the two faces along it (degrees). */
  angle: number;
  /** Points along it (for drawing it in its colour). */
  points: Vec3[];
}

/** A face's uv where one of its edges is, at s (0..1 along the edge); null if the edge has no curve on it. */
function uvOnEdge(oc: any, face: Face, edge: Edge, s: number): [number, number] | null {
  let c: any = null;
  try {
    c = new oc.BRepAdaptor_Curve2d(edge.wrapped, face.wrapped);
    const t0 = c.FirstParameter();
    const uv = c.Value(t0 + (c.LastParameter() - t0) * s);
    const out: [number, number] = [uv.X(), uv.Y()];
    uv.delete();
    return out;
  } catch {
    return null;
  } finally {
    c?.delete();
  }
}

const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** How much the surface bends going along d (normal curvature, from the two principal ones). */
const bendAlong = (s: Spot, d: Vec3) => {
  const c = dot3(unit(d), s.d1);
  return s.k1 * c * c + s.k2 * (1 - c * c);
};

/**
 * Each edge between two faces: a crease (G0: the faces meet at an angle over `angleTol` degrees somewhere along
 * it), tangent (G1: no angle, but the bend across the edge jumps - a flat face into a round), or curvature-
 * continuous (G2: the bend across it runs on). Seams and edges of one face only are left out.
 */
export function edgeContinuity(bodies: Bodies, only?: string[], angleTol = 0.5, bendTol = 0.05): EdgeContinuity[] {
  const oc = getOC();
  const out: EdgeContinuity[] = [];
  const S = [0.15, 0.5, 0.85];
  for (const [id, body] of bodies) {
    if (only?.length && !only.includes(id)) continue;
    if (!isSolidLike(body)) continue;
    const { uses, degenerated } = edgeFaces(body);
    const faces = body.faces;
    const surfs = new Map<number, any>();
    const surfOf = (k: number) => {
      if (!surfs.has(k)) surfs.set(k, oc.BRep_Tool.Surface(faces[k].wrapped));
      return surfs.get(k);
    };
    try {
      body.edges.forEach((edge, ei) => {
        if (degenerated[ei]) return;
        const list = uses[ei];
        const ks = [...new Set(list.map((u) => u.face))];
        if (ks.length !== 2 || list.some((u) => u.closed)) return;
        const [fa, fb] = ks.map((k) => faces[k]);
        let angle = 0;
        let jump = 0;
        let scale = 0;
        let read = 0;
        for (const s of S) {
          const ua = uvOnEdge(oc, fa, edge, s);
          const ub = uvOnEdge(oc, fb, edge, s);
          if (!ua || !ub) continue;
          const A = spotAt(oc, surfOf(ks[0]), fa, ua[0], ua[1]);
          const B = spotAt(oc, surfOf(ks[1]), fb, ub[0], ub[1]);
          if (!A || !B) continue;
          read++;
          angle = Math.max(angle, (Math.acos(Math.max(-1, Math.min(1, dot3(unit(A.n), unit(B.n))))) * 180) / Math.PI);
          // Across the edge: square to it, in the face.
          const p0 = edge.pointAt(Math.max(0, s - 0.01)).toTuple() as Vec3;
          const p1 = edge.pointAt(Math.min(1, s + 0.01)).toTuple() as Vec3;
          const t = unit([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
          const across = cross3(unit(A.n), t);
          const ka = bendAlong(A, across);
          const kb = bendAlong(B, across);
          jump = Math.max(jump, Math.abs(ka - kb));
          scale = Math.max(scale, Math.abs(ka), Math.abs(kb));
        }
        if (!read) return;
        const kind: Continuity = angle > angleTol ? "G0" : jump > Math.max(bendTol * scale, 1e-4) ? "G1" : "G2";
        const m = 24;
        const points = Array.from({ length: m + 1 }, (_, i) => edge.pointAt(i / m).toTuple() as Vec3);
        out.push({ body: id, edge: ei, kind, angle, points });
      });
    } finally {
      for (const s of surfs.values()) s?.delete?.();
    }
  }
  return out;
}

export interface Hole {
  body: string;
  faces: number[];
  diameter: number;
  /** Along the stack's axis, from its point (mm). */
  from: number;
  to: number;
}
export interface HoleStack {
  point: Vec3;
  dir: Vec3;
  holes: Hole[];
  /** Not all the same diameter (more than 0.01 mm apart). */
  mixed: boolean;
}

/**
 * Round holes in line through more than one body (`all`: also those in one body only): each body's hollow
 * cylinders, the faces of one hole taken together, gathered by their axis (parallel within half a degree, within
 * `tol` mm of each other).
 */
export function holeStacks(bodies: Bodies, only?: string[], tol = 0.05, all = false): HoleStack[] {
  const oc = getOC();
  type Raw = { body: string; face: number; o: Vec3; d: Vec3; r: number; from: number; to: number };
  const raws: Raw[] = [];
  for (const [id, body] of bodies) {
    if (only?.length && !only.includes(id)) continue;
    if (!isSolidLike(body)) continue;
    body.faces.forEach((face, fi) => {
      const ad = new oc.BRepAdaptor_Surface(face.wrapped, true);
      try {
        if (typeName(oc, ad.GetType()) !== "Cylinder") return;
        const cyl = ad.Cylinder();
        const ax = cyl.Axis();
        const L = ax.Location();
        const D = ax.Direction();
        const o: Vec3 = [L.X(), L.Y(), L.Z()];
        let d: Vec3 = unit([D.X(), D.Y(), D.Z()]);
        const r = cyl.Radius();
        [cyl, ax, L, D].forEach((x: any) => x.delete?.());
        // Hollow: the face looks towards its axis.
        const { uMin, uMax, vMin, vMax } = face.UVBounds;
        const surf = oc.BRep_Tool.Surface(face.wrapped);
        const s = spotAt(oc, surf, face, (uMin + uMax) / 2, (vMin + vMax) / 2);
        surf?.delete?.();
        if (!s) return;
        const rel: Vec3 = [s.p[0] - o[0], s.p[1] - o[1], s.p[2] - o[2]];
        const along = dot3(rel, d);
        const radial: Vec3 = [rel[0] - d[0] * along, rel[1] - d[1] * along, rel[2] - d[2] * along];
        if (dot3(s.n, radial) >= 0) return;
        // One way for all (the largest of x, y, z positive).
        const big = [0, 1, 2].reduce((a, k) => (Math.abs(d[k]) > Math.abs(d[a]) ? k : a), 0);
        if (d[big] < 0) d = [-d[0], -d[1], -d[2]];
        const ts = face.edges.flatMap((e) => [0, 0.5, 1].map((k) => dot3(sub3(e.pointAt(k).toTuple() as Vec3, o), d)));
        raws.push({ body: id, face: fi, o, d, r, from: Math.min(...ts), to: Math.max(...ts) });
      } finally {
        ad.delete();
      }
    });
  }
  // Gathered by axis.
  const lineDist = (a: Raw, p: Vec3) => {
    const rel = sub3(p, a.o);
    const t = dot3(rel, a.d);
    return Math.hypot(rel[0] - a.d[0] * t, rel[1] - a.d[1] * t, rel[2] - a.d[2] * t);
  };
  const groups: Raw[][] = [];
  for (const h of raws) {
    const g = groups.find((g) => Math.abs(dot3(g[0].d, h.d)) > Math.cos((0.5 * Math.PI) / 180) && lineDist(g[0], h.o) < tol);
    if (g) g.push(h);
    else groups.push([h]);
  }
  const out: HoleStack[] = [];
  for (const g of groups) {
    const base = g[0];
    // The faces of one hole in one body (a hole's two halves, its pieces along it) as one, by diameter.
    const holes: Hole[] = [];
    for (const h of g) {
      const shift = dot3(sub3(h.o, base.o), base.d);
      const from = h.from + shift;
      const to = h.to + shift;
      const same = holes.find((x) => x.body === h.body && Math.abs(x.diameter - 2 * h.r) < 0.01 && from <= x.to + 1e-6 && to >= x.from - 1e-6);
      if (same) {
        same.faces.push(h.face);
        same.from = Math.min(same.from, from);
        same.to = Math.max(same.to, to);
      } else holes.push({ body: h.body, faces: [h.face], diameter: 2 * h.r, from, to });
    }
    const nBodies = new Set(holes.map((h) => h.body)).size;
    if (nBodies < 2 && !all) continue;
    holes.sort((a, b) => a.from - b.from);
    const ds = holes.map((h) => h.diameter);
    out.push({ point: base.o, dir: base.d, holes, mixed: Math.max(...ds) - Math.min(...ds) > 0.01 });
  }
  return out;
}
const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export interface GeometryCheck {
  body: string;
  /** The kernel's check of the whole body. */
  valid: boolean;
  solids: number;
  /** Faces / edges the kernel finds wrong on their own. */
  badFaces: number[];
  badEdges: number[];
  /** Edges with a face on one side only (a gap). */
  open: number[];
  /** Edges with more than two faces round them. */
  pinched: number;
  /** Edges shorter than `short` mm. */
  short: number[];
  /** The loosest tolerance on an edge or corner (mm). */
  tolerance: number;
  /** Its volume comes out below zero: turned inside out. */
  inverted: boolean;
}

/** What the kernel finds wrong in each body (`only`: those). */
export function checkGeometry(bodies: Bodies, only?: string[], short = 0.01): GeometryCheck[] {
  const oc = getOC();
  const out: GeometryCheck[] = [];
  for (const [id, body] of bodies) {
    if (only?.length && !only.includes(id)) continue;
    if (!isSolidLike(body)) continue;
    const valid = validNow(body.wrapped);
    const badFaces: number[] = [];
    const badEdges: number[] = [];
    // (Faces and edges one by one only when the whole is wrong: on a sound body nothing more to find.)
    if (!valid) {
      body.faces.forEach((f, i) => !validNow(f.wrapped) && badFaces.push(i));
      body.edges.forEach((e, i) => !validNow(e.wrapped) && badEdges.push(i));
    }
    const shortOnes: number[] = [];
    let tolerance = 0;
    body.edges.forEach((e, i) => {
      try {
        if (!oc.BRep_Tool.Degenerated(e.wrapped) && e.length < short) shortOnes.push(i);
      } catch {
        /* no length to read */
      }
    });
    try {
      const E = oc.TopAbs_ShapeEnum;
      tolerance = Math.max(oc.BRep_Tool.MaxTolerance(body.wrapped, E.TopAbs_EDGE), oc.BRep_Tool.MaxTolerance(body.wrapped, E.TopAbs_VERTEX));
    } catch {
      tolerance = 0;
    }
    let inverted = false;
    try {
      inverted = measureVolume(body) < -1e-9;
    } catch {
      inverted = false;
    }
    let solids = 0;
    const ex = new oc.TopExp_Explorer(body.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) solids++;
    ex.delete();
    out.push({ body: id, valid, solids, badFaces, badEdges, open: openEdges(body), pinched: pinchedEdges(body), short: shortOnes, tolerance, inverted });
  }
  return out;
}

/**
 * Lines along each face's own parameters: `n` at even steps of u and of v, each cut to the face (what lies outside
 * its outline left out). Pairs of points (line segments). Flat faces only if `flat`.
 */
export function isoCurves(bodies: Bodies, only?: string[], n = 5, flat = false, samples = 32): Vec3[][] {
  const oc = getOC();
  const out: Vec3[][] = [];
  for (const [id, body] of bodies) {
    if (only?.length && !only.includes(id)) continue;
    if (!isSolidLike(body)) continue;
    for (const face of body.faces) {
      const ad = new oc.BRepAdaptor_Surface(face.wrapped, true);
      try {
        if (!flat && typeName(oc, ad.GetType()) === "Plane") continue;
        const { uMin, uMax, vMin, vMax } = face.UVBounds;
        const run = (at: (k: number) => [number, number]) => {
          let line: Vec3[] = [];
          for (let k = 0; k <= samples; k++) {
            const [u, v] = at(k / samples);
            if (onFace(oc, face, u, v)) {
              const p = ad.Value(u, v);
              line.push([p.X(), p.Y(), p.Z()]);
              p.delete();
            } else if (line.length) {
              if (line.length > 1) out.push(line);
              line = [];
            }
          }
          if (line.length > 1) out.push(line);
        };
        for (let i = 1; i <= n; i++) {
          const u = uMin + ((uMax - uMin) * i) / (n + 1);
          const v = vMin + ((vMax - vMin) * i) / (n + 1);
          run((k) => [u, vMin + (vMax - vMin) * k]);
          run((k) => [uMin + (uMax - uMin) * k, v]);
        }
      } finally {
        ad.delete();
      }
    }
  }
  return out;
}

/**
 * The two iso curves of one face through a point on it (its u line and its v line), each as runs of points along the
 * face (broken where the face is trimmed away). For drawing a face's own lines into a sketch (Project › Face curves).
 */
export function isoAt(bodies: Bodies, bodyId: string, faceIndex: number, at: Vec3, samples = 64): { u: Vec3[][]; v: Vec3[][] } | null {
  const oc = getOC();
  const body = bodies.get(bodyId);
  if (!body || !isSolidLike(body)) return null;
  const face = body.faces[faceIndex];
  if (!face) return null;
  const [u0, v0] = face.uvCoordinates(at) as [number, number];
  const ad = new oc.BRepAdaptor_Surface(face.wrapped, true);
  try {
    const { uMin, uMax, vMin, vMax } = face.UVBounds;
    const run = (pt: (k: number) => [number, number]) => {
      const out: Vec3[][] = [];
      let line: Vec3[] = [];
      for (let k = 0; k <= samples; k++) {
        const [u, v] = pt(k / samples);
        if (onFace(oc, face, u, v)) {
          const p = ad.Value(u, v);
          line.push([p.X(), p.Y(), p.Z()]);
          p.delete();
        } else if (line.length) {
          if (line.length > 1) out.push(line);
          line = [];
        }
      }
      if (line.length > 1) out.push(line);
      return out;
    };
    return { u: run((k) => [u0, vMin + (vMax - vMin) * k]), v: run((k) => [uMin + (uMax - uMin) * k, v0]) };
  } finally {
    ad.delete();
  }
}
