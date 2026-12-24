// A face laid out flat - a label round a can, the paper for a lampshade, a sheet rolled into a cone: a flat, round
// (cylinder) or conical face unrolls exactly, with no stretch. Each of its edges is read on the face's own surface
// (where it is in the surface's u, v: so a seam comes twice, once on each side of the sheet) and those surface
// coordinates are laid flat: a cylinder's round goes straight out (r·angle), a cone's round becomes an arc of the
// circle as wide as the cone's side is long (its angle the cone's, shrunk by sin of its half angle).

import { coneFrame, type ConeFrame } from "./coneUnroll";
import { getOC, type Face } from "replicad";
import type { Vec2, Vec3 } from "../doc/types";
import { measureArea } from "./ocFree";

export interface UnrolledEdge {
  /** Points along it, laid flat (mm). */
  pts: Vec2[];
}

export interface Unrolled {
  kind: "plane" | "cylinder" | "cone";
  edges: UnrolledEdge[];
  /** The flat area (it is the face's own: nothing stretches). */
  area: number;
}

/** The face laid flat (null: a face that does not unroll without stretching - a ball, a ring, a free-form face). */
export function unrollFace(face: Face, perEdge = 64): Unrolled | null {
  const oc = getOC();
  const ad = new oc.BRepAdaptor_Surface(face.wrapped, true);
  const gc: { delete(): void }[] = [];
  try {
    const T = oc.GeomAbs_SurfaceType;
    const type = ad.GetType();
    let flat: (u: number, v: number) => Vec2 = (u, v) => [u, v];
    let kind: Unrolled["kind"] = "plane";
    if (type === T.GeomAbs_Plane) {
      kind = "plane";
      flat = (u, v) => [u, v];
    } else if (type === T.GeomAbs_Cylinder || type === T.GeomAbs_Cone) {
      // (The kernel here has no cone of its own to read: what it is, from points on the surface - the two lines
      // along it half a turn apart meet at its point; how wide it is there and how far from the point give its angle.)
      const at = (u: number, v: number): Vec3 => {
        const p = ad.Value(u, v);
        const out: Vec3 = [p.X(), p.Y(), p.Z()];
        p.delete();
        return out;
      };
      const u0 = ad.FirstUParameter();
      const [v0, v1] = [ad.FirstVParameter(), ad.LastVParameter()];
      const a0 = at(u0, v0);
      const a1 = at(u0, v1);
      const b0 = at(u0 + Math.PI, v0);
      const b1 = at(u0 + Math.PI, v1);
      if (type === T.GeomAbs_Cylinder) {
        kind = "cylinder";
        const r = dist(a0, b0) / 2;
        flat = (u, v) => [r * u, v];
      } else {
        kind = "cone";
        const apex = meet(a0, a1, b0, b1);
        if (!apex) return null;
        const k = dist(a0, b0) / 2 / dist(a0, apex);
        flat = (u, v) => {
          const s = dist(at(u, v), apex);
          return [s * Math.cos(u * k), s * Math.sin(u * k)];
        };
      }
    } else return null;
    const edges: UnrolledEdge[] = [];
    const ex = new oc.TopExp_Explorer(face.wrapped, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    gc.push(ex);
    for (; ex.More(); ex.Next()) {
      const e = oc.TopoDS.Edge(ex.Current());
      // (An edge squeezed to a point - a cone's tip: nothing to draw.)
      if (oc.BRep_Tool.Degenerated(e)) continue;
      const c = new oc.BRepAdaptor_Curve2d(e, face.wrapped);
      gc.push(c);
      const t0 = c.FirstParameter();
      const t1 = c.LastParameter();
      const pts: Vec2[] = [];
      for (let i = 0; i <= perEdge; i++) {
        const p = c.Value(t0 + ((t1 - t0) * i) / perEdge);
        pts.push(flat(p.X(), p.Y()));
        p.delete();
      }
      edges.push({ pts });
    }
    // The area, from the surface itself (the flat sheet's is the same).
    return { kind, edges, area: measureArea(face) };
  } finally {
    for (const x of gc) x.delete();
    ad.delete();
  }
}

/** The area inside closed loops of points (the shoelace sum; holes, their loops the other way round, take theirs off). */
export function loopArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    s += x0 * y1 - x1 * y0;
  }
  return s / 2;
}

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Where the line through a0, a1 meets the one through b0, b1 (the middle of their nearest points; null: parallel). */
function meet(a0: Vec3, a1: Vec3, b0: Vec3, b1: Vec3): Vec3 | null {
  const d1: Vec3 = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]];
  const d2: Vec3 = [b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]];
  const r: Vec3 = [a0[0] - b0[0], a0[1] - b0[1], a0[2] - b0[2]];
  const dot = (x: Vec3, y: Vec3) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
  const a = dot(d1, d1);
  const b = dot(d1, d2);
  const c = dot(d2, d2);
  const d = dot(d1, r);
  const e = dot(d2, r);
  const den = a * c - b * b;
  if (Math.abs(den) < 1e-12 * a * c) return null;
  const s = (b * e - c * d) / den;
  const t = (a * e - b * d) / den;
  const p: Vec3 = [a0[0] + d1[0] * s, a0[1] + d1[1] * s, a0[2] + d1[2] * s];
  const q: Vec3 = [b0[0] + d2[0] * t, b0[1] + d2[1] * t, b0[2] + d2[2] * t];
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
}

/** Where a cone's point is along its surface's v (v counts along its side), read from points on it between v0 and
 *  v1 (the face's own range: an unrestricted surface's goes to infinity). Null: no cone. */
export function coneApexV(ad: { Value(u: number, v: number): { X(): number; Y(): number; Z(): number; delete(): void } }, u0: number, v0: number, v1: number): number | null {
  const at = (u: number, v: number): Vec3 => {
    const p = ad.Value(u, v);
    const out: Vec3 = [p.X(), p.Y(), p.Z()];
    p.delete();
    return out;
  };
  if (!(Math.abs(v1 - v0) > 1e-9) || !Number.isFinite(v0) || !Number.isFinite(v1)) return null;
  const a0 = at(u0, v0);
  const a1 = at(u0, v1);
  const apex = meet(a0, a1, at(u0 + Math.PI, v0), at(u0 + Math.PI, v1));
  if (!apex) return null;
  // (v is distance along the side: the point is that far from v0, the way v goes down if v1 is further from it.)
  return dist(a1, apex) > dist(a0, apex) ? v0 - dist(a0, apex) : v0 + dist(a0, apex);
}

/** A round face as a rotary attachment on a laser sees it: along its side (x, mm from its narrow end) and round it
 *  (the angle, radians - times the diameter the rotary is set to, half, it is the mm the laser is told). */
export interface RotaryFace {
  kind: "cylinder" | "cone";
  edges: Vec2[][];
  /** The radius at each end (narrow first), how long its side is, its half angle (degrees; 0 a cylinder). */
  r0: number;
  r1: number;
  side: number;
  half: number;
  /** A cylinder's axis as its face's U and V count (for sketches wrapped round it): the axis's point, its X (U = 0)
   *  and Z (V up it), the radius, U where the face starts, and the least V on it (x = 0). */
  axis?: { loc: Vec3; x: Vec3; y: Vec3; z: Vec3; r: number; u0: number; lo: number };
  /** A cone's frame as its face's U and V count (for sketches wrapped round it), U where the face starts, and the least
   *  distance from the tip on it (x = 0). */
  cone?: { frame: ConeFrame; u0: number; lo: number };
}

export function rotaryFace(face: Face, perEdge = 96): RotaryFace | null {
  const oc = getOC();
  const ad = new oc.BRepAdaptor_Surface(face.wrapped, true);
  const gc: { delete(): void }[] = [];
  try {
    const T = oc.GeomAbs_SurfaceType;
    const type = ad.GetType();
    if (type !== T.GeomAbs_Cylinder && type !== T.GeomAbs_Cone) return null;
    const at = (u: number, v: number): Vec3 => {
      const p = ad.Value(u, v);
      const out: Vec3 = [p.X(), p.Y(), p.Z()];
      p.delete();
      return out;
    };
    const u0 = ad.FirstUParameter();
    const [v0, v1] = [ad.FirstVParameter(), ad.LastVParameter()];
    const raw: Vec2[][] = [];
    const ex = new oc.TopExp_Explorer(face.wrapped, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    gc.push(ex);
    let along: (u: number, v: number) => number;
    let r0: number;
    let r1: number;
    let half = 0;
    if (type === T.GeomAbs_Cylinder) {
      const r = dist(at(u0, v0), at(u0 + Math.PI, v0)) / 2;
      along = (_u, v) => v;
      r0 = r1 = r;
    } else {
      const apex = meet(at(u0, v0), at(u0, v1), at(u0 + Math.PI, v0), at(u0 + Math.PI, v1));
      if (!apex) return null;
      const k = dist(at(u0, v0), at(u0 + Math.PI, v0)) / 2 / dist(at(u0, v0), apex);
      half = (Math.asin(Math.min(1, k)) * 180) / Math.PI;
      along = (u, v) => dist(at(u, v), apex);
      r0 = r1 = 0;
      void k;
    }
    for (; ex.More(); ex.Next()) {
      const e = oc.TopoDS.Edge(ex.Current());
      if (oc.BRep_Tool.Degenerated(e)) continue;
      const c = new oc.BRepAdaptor_Curve2d(e, face.wrapped);
      gc.push(c);
      const t0 = c.FirstParameter();
      const t1 = c.LastParameter();
      const pts: Vec2[] = [];
      for (let i = 0; i <= perEdge; i++) {
        const p = c.Value(t0 + ((t1 - t0) * i) / perEdge);
        pts.push([along(p.X(), p.Y()), p.X() - u0]);
        p.delete();
      }
      raw.push(pts);
    }
    const xs = raw.flat().map((p) => p[0]);
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    if (type === T.GeomAbs_Cone) {
      const k = Math.sin((half * Math.PI) / 180);
      r0 = lo * k;
      r1 = hi * k;
    }
    let axis: RotaryFace["axis"];
    if (type === T.GeomAbs_Cylinder) {
      const cyl = ad.Cylinder();
      const pos = cyl.Position();
      const v3 = (d: { X(): number; Y(): number; Z(): number }): Vec3 => [d.X(), d.Y(), d.Z()];
      // (Y as the surface has it: a left-handed one's U goes round the other way.)
      axis = { loc: v3(pos.Location()), x: v3(pos.XDirection()), y: v3(pos.YDirection()), z: v3(pos.Direction()), r: cyl.Radius(), u0, lo };
      cyl.delete();
    }
    const cone = type === T.GeomAbs_Cone ? { frame: coneFrame(at), u0, lo } : undefined;
    return { kind: type === T.GeomAbs_Cylinder ? "cylinder" : "cone", edges: raw.map((l) => l.map(([x, y]) => [x - lo, y] as Vec2)), r0, r1, side: hi - lo, half, ...(axis ? { axis } : {}), ...(cone ? { cone } : {}) };
  } finally {
    for (const x of gc) x.delete();
    ad.delete();
  }
}
