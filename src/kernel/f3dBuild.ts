// The bodies of an .f3d file made solids in the geometry kernel: io/f3dRead.ts reads them (as plain arrays: each
// curve and surface a kind and its numbers, then vertices, edges, faces, loops, shells), this makes them shapes.
//
// Each edge is made once, on its curve between its two vertices, and each face on its surface from its loops; the
// kernel's healing then adds the curves of the edges on the faces, closes seams and orients the faces, the faces are
// sewn and a closed shell becomes a solid. A face on a surface this can't make (or a procedural blend with no
// approximation stored) is filled across its edges, so the body stays closed: told in the notes.

import type { RvtForm } from "../io/rvtForms";
import { cast, getOC, makeVertex, type Face, type Shape3D } from "replicad";
import { areaProperties } from "./ocFree";
import { stretchShape } from "./stretch";
import type { FlatBody, FlatGeometry } from "../io/f3dRead";

const CURVE = { line: 0, ellipse: 1, bspline: 2, interpolated: 3, onSurface: 4, unknown: 5 } as const;
const SURFACE = { plane: 0, cone: 1, sphere: 2, torus: 3, bspline: 4, extrusion: 5, revolution: 6, ruled: 7, arcSweep: 8, rollingBall: 9, offset: 10, unknown: 11, vertexBlend: 12 } as const;

/** One body made: its shape (a solid, or the sewn faces when they don't close), and what could not be made exactly. */
export interface BuiltBody {
  shape: unknown;
  solid: boolean;
  notes: string[];
}

/** Reads a curve's or surface's numbers in order, as the reader wrote them (ints and reals each a stream). */
class Reader {
  constructor(
    private ints: Int32Array,
    private reals: Float64Array,
    private ii: number,
    private ri: number,
  ) {}
  int(): number {
    return this.ints[this.ii++];
  }
  real(): number {
    return this.reals[this.ri++];
  }
  xyz(): [number, number, number] {
    return [this.real(), this.real(), this.real()];
  }
}

export function buildF3dBody(body: FlatBody): BuiltBody {
  const oc = getOC() as any;
  const trash: any[] = [];
  const k = <T>(x: T): T => (trash.push(x), x);
  const notes: string[] = [];
  const pnt = (p: number[]) => k(new oc.gp_Pnt(p[0], p[1], p[2]));
  const dir = (p: number[]) => k(new oc.gp_Dir(p[0], p[1], p[2]));
  const reader = (g: FlatGeometry) => new Reader(body.ints, body.reals, g.intOffset, g.realOffset);
  const size = (() => {
    const v = body.vertices;
    let lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 3 < v.length + 1; i += 4) for (let a = 0; a < 3; a++) ((lo[a] = Math.min(lo[a], v[i + a])), (hi[a] = Math.max(hi[a], v[i + a])));
    const d = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    return Number.isFinite(d) && d > 0 ? d : 100;
  })();

  const arr1 = (n: number, f: (i: number) => number, kind: "double" | "int") => {
    const a = k(kind === "double" ? new oc.NCollection_Array1_double(1, n) : new oc.NCollection_Array1_int(1, n));
    for (let i = 0; i < n; i++) a.SetValue(i + 1, f(i));
    return a;
  };

  // ---- curves
  const curve = (r: Reader, kind: number): any => {
    switch (kind) {
      case CURVE.line:
        return k(new oc.Geom_Line(pnt(r.xyz()), dir(r.xyz())));
      case CURVE.ellipse: {
        const c = r.xyz(),
          n = r.xyz(),
          x = r.xyz();
        const major = r.real(),
          minor = r.real();
        const ax = k(new oc.gp_Ax2(pnt(c), dir(n), dir(x)));
        return Math.abs(major - minor) <= 1e-12 * Math.abs(major) ? k(new oc.Geom_Circle(ax, major)) : k(new oc.Geom_Ellipse(ax, major, minor));
      }
      case CURVE.bspline: {
        const degree = r.int(),
          nk = r.int(),
          np = r.int(),
          rational = r.int() !== 0,
          periodic = r.int() !== 0;
        const mults = Array.from({ length: nk }, () => r.int());
        const knots = Array.from({ length: nk }, () => r.real());
        const poles = k(new oc.NCollection_Array1_gp_Pnt(1, np));
        for (let i = 1; i <= np; i++) poles.SetValue(i, pnt(r.xyz()));
        const K = arr1(nk, (i) => knots[i], "double");
        const M = arr1(nk, (i) => mults[i], "int");
        const c = rational ? k(new oc.Geom_BSplineCurve(poles, arr1(np, () => r.real(), "double"), K, M, degree, false)) : k(new oc.Geom_BSplineCurve(poles, K, M, degree, false));
        if (periodic && c.IsClosed()) c.SetPeriodic();
        return c;
      }
      case CURVE.interpolated: {
        const n = r.int();
        if (n < 2) throw new Error("an interpolated curve needs two points");
        const params = k(new oc.NCollection_HArray1_double(1, n));
        for (let i = 1; i <= n; i++) params.SetValue(i, r.real());
        const pts = k(new oc.NCollection_HArray1_gp_Pnt(1, n));
        for (let i = 1; i <= n; i++) pts.SetValue(i, pnt(r.xyz()));
        const it = k(new oc.GeomAPI_Interpolate(pts, params, false, 1e-9));
        it.Perform();
        if (!it.IsDone()) throw new Error("curve interpolation failed");
        return it.Curve();
      }
      case CURVE.onSurface: {
        // A curve given in a surface's parameters: made an edge on the surface, its 3D curve worked out from that.
        const s = surface(r, r.int());
        const degree = r.int(),
          nk = r.int(),
          np = r.int(),
          rational = r.int() !== 0;
        const mults = Array.from({ length: nk }, () => r.int());
        const knots = Array.from({ length: nk }, () => r.real());
        const poles = k(new oc.NCollection_Array1_gp_Pnt2d(1, np));
        for (let i = 1; i <= np; i++) poles.SetValue(i, k(new oc.gp_Pnt2d(r.real(), r.real())));
        const K = arr1(nk, (i) => knots[i], "double");
        const M = arr1(nk, (i) => mults[i], "int");
        const pc = rational ? k(new oc.Geom2d_BSplineCurve(poles, arr1(np, () => r.real(), "double"), K, M, degree, false)) : k(new oc.Geom2d_BSplineCurve(poles, K, M, degree, false));
        const e = k(new oc.BRepBuilderAPI_MakeEdge(pc, s)).Edge();
        oc.BRepLib.BuildCurve3d(e, 1e-7, oc.GeomAbs_Shape.GeomAbs_C1, 14, 64);
        const got = oc.BRep_Tool.Curve(e, 0, 0).returnValue;
        if (!got) throw new Error("a curve on a surface couldn't be made");
        return got;
      }
      default:
        throw new Error(`curve of kind ${kind}`);
    }
  };

  // ---- surfaces
  /** A face of the surface over a big enough patch (for surfaces made from another shape). */
  const patch = (s: any) => k(new oc.BRepBuilderAPI_MakeFace(s, -size * 4, size * 4, -size * 4, size * 4, 1e-7)).Face();
  const surfaceOf = (shape: any) => {
    const ex = k(new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE));
    if (!ex.More()) throw new Error("no face made");
    const h = oc.BRep_Tool.Surface(oc.TopoDS.Face(ex.Current()));
    return h;
  };
  const bsplineSurface = (r: Reader) => {
    const ud = r.int(),
      vd = r.int(),
      nuk = r.int(),
      nvk = r.int(),
      nu = r.int(),
      nv = r.int(),
      rational = r.int() !== 0,
      up = r.int() !== 0,
      vp = r.int() !== 0;
    const um = Array.from({ length: nuk }, () => r.int());
    const vm = Array.from({ length: nvk }, () => r.int());
    const uk = Array.from({ length: nuk }, () => r.real());
    const vk = Array.from({ length: nvk }, () => r.real());
    const poles = k(new oc.NCollection_Array2_gp_Pnt(1, nu, 1, nv));
    for (let i = 1; i <= nu; i++) for (let j = 1; j <= nv; j++) poles.SetValue(i, j, pnt(r.xyz()));
    const U = arr1(nuk, (i) => uk[i], "double"),
      V = arr1(nvk, (i) => vk[i], "double");
    const UM = arr1(nuk, (i) => um[i], "int"),
      VM = arr1(nvk, (i) => vm[i], "int");
    let s: any;
    if (rational) {
      const w = k(new oc.NCollection_Array2_double(1, nu, 1, nv));
      for (let i = 1; i <= nu; i++) for (let j = 1; j <= nv; j++) w.SetValue(i, j, r.real());
      s = k(new oc.Geom_BSplineSurface(poles, w, U, V, UM, VM, ud, vd, false, false));
    } else s = k(new oc.Geom_BSplineSurface(poles, U, V, UM, VM, ud, vd, false, false));
    if (up && s.IsUClosed()) s.SetUPeriodic();
    if (vp && s.IsVClosed()) s.SetVPeriodic();
    return s;
  };
  /** Two or more compatible polynomial B-spline curves as the rows of a surface (ruled: two, linear between). */
  const rowsSurface = (cs: any[], weights: number[] | null) => {
    const bs = cs.map((c) => {
      return oc.GeomConvert.CurveToBSplineCurve(c, oc.Convert_ParameterisationType.Convert_TgtThetaOver2);
    });
    const a = bs[0];
    const np = a.NbPoles(),
      nk = a.NbKnots();
    for (const b of bs) if (b.NbPoles() !== np || b.NbKnots() !== nk || b.Degree() !== a.Degree() || b.IsRational()) throw new Error("the sections are not compatible B-splines");
    const n = bs.length;
    const poles = k(new oc.NCollection_Array2_gp_Pnt(1, n, 1, np));
    const w = k(new oc.NCollection_Array2_double(1, n, 1, np));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= np; j++) (poles.SetValue(i, j, bs[i - 1].Pole(j)), w.SetValue(i, j, weights ? weights[i - 1] : 1));
    const V = arr1(nk, (i) => a.Knot(i + 1), "double");
    const VM = arr1(nk, (i) => a.Multiplicity(i + 1), "int");
    if (!weights) return k(new oc.Geom_BSplineSurface(poles, arr1(2, (i) => i, "double"), V, arr1(2, () => 2, "int"), VM, 1, a.Degree(), false, false));
    const arcs = (n - 1) / 2;
    const U = arr1(arcs + 1, (i) => i / arcs, "double");
    const UM = arr1(arcs + 1, (i) => (i === 0 || i === arcs ? 3 : 2), "int");
    return k(new oc.Geom_BSplineSurface(poles, w, U, V, UM, VM, 2, a.Degree(), false, false));
  };

  const surface = (r: Reader, kind: number): any => {
    switch (kind) {
      case SURFACE.plane: {
        const o = r.xyz(),
          n = r.xyz(),
          u = r.xyz();
        return k(new oc.Geom_Plane(k(new oc.gp_Ax3(pnt(o), dir(n), dir(u)))));
      }
      case SURFACE.cone: {
        const o = r.xyz(),
          a = r.xyz(),
          x = r.xyz();
        const radius = r.real(),
          half = r.real();
        const ax = k(new oc.gp_Ax3(pnt(o), dir(a), dir(x)));
        return Math.abs(half) <= 1e-12 ? k(new oc.Geom_CylindricalSurface(ax, radius)) : k(new oc.Geom_ConicalSurface(ax, half, radius));
      }
      case SURFACE.sphere: {
        const c = r.xyz(),
          a = r.xyz(),
          x = r.xyz();
        return k(new oc.Geom_SphericalSurface(k(new oc.gp_Ax3(pnt(c), dir(a), dir(x))), r.real()));
      }
      case SURFACE.torus: {
        const c = r.xyz(),
          a = r.xyz(),
          x = r.xyz();
        const major = r.real(),
          minor = r.real();
        return k(new oc.Geom_ToroidalSurface(k(new oc.gp_Ax3(pnt(c), dir(a), dir(x))), major, minor));
      }
      case SURFACE.bspline:
        return bsplineSurface(r);
      case SURFACE.extrusion: {
        // (No extrusion surface of its own in this kernel's build: the curve's edge swept, and its face's surface.)
        const d = r.xyz();
        const c = curve(r, r.int());
        // (A bounded curve - a spline - edged over its own span: OCCT refuses one past its ends, and the face then
        // came in filled, slowly and not exact. An endless one - a line, a circle - over a span past the body.)
        const g = c.get ? c.get() : c;
        const [c0, c1] = [g.FirstParameter(), g.LastParameter()];
        const own = Number.isFinite(c0) && Number.isFinite(c1) && Math.abs(c0) < 1e50 && Math.abs(c1) < 1e50 && !g.IsPeriodic();
        const e = k(own ? new oc.BRepBuilderAPI_MakeEdge(c, c0, c1) : new oc.BRepBuilderAPI_MakeEdge(c, -size * 4, size * 4)).Edge();
        const moved = k(new oc.BRepBuilderAPI_Transform(e, (() => {
          const t = k(new oc.gp_Trsf());
          t.SetTranslation(k(new oc.gp_Vec(-d[0] * size * 4, -d[1] * size * 4, -d[2] * size * 4)));
          return t;
        })(), true)).Shape();
        const pr = k(new oc.BRepPrimAPI_MakePrism(moved, k(new oc.gp_Vec(d[0] * size * 8, d[1] * size * 8, d[2] * size * 8)), true, true));
        return surfaceOf(pr.Shape());
      }
      case SURFACE.revolution: {
        const o = r.xyz(),
          a = r.xyz();
        const c = curve(r, r.int());
        const z = dir(a);
        const any = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        const x = [any[1] * a[2] - any[2] * a[1], any[2] * a[0] - any[0] * a[2], any[0] * a[1] - any[1] * a[0]];
        const rev = k(new oc.BRepPrimAPI_MakeRevolution(k(new oc.gp_Ax2(pnt(o), z, dir(x))), c));
        return surfaceOf(rev.Shape());
      }
      case SURFACE.ruled: {
        const a = curve(r, r.int());
        const b = curve(r, r.int());
        return rowsSurface([a, b], null);
      }
      case SURFACE.arcSweep: {
        const n = r.int();
        const weights = Array.from({ length: n }, () => r.real());
        const sections = Array.from({ length: n }, () => curve(r, r.int()));
        if (n < 3 || n % 2 === 0) throw new Error("an arc sweep needs an odd number of sections");
        return rowsSurface(sections, weights);
      }
      case SURFACE.rollingBall: {
        // The blend's stored approximation, when it has one (walking the ball itself is not done here).
        r.real();
        r.real();
        r.real();
        r.real();
        r.real();
        for (let s = 0; s < 2; s++) {
          const isCurve = r.int() !== 0;
          const sk = r.int();
          if (isCurve) curve(r, sk);
          else surface(r, sk);
        }
        curve(r, r.int());
        if (r.int() !== 0) return surface(r, r.int());
        throw new Error("a rolling-ball blend with no approximation stored");
      }
      case SURFACE.offset: {
        const d = r.real();
        const basis = surface(r, r.int());
        const off = k(new oc.BRepOffsetAPI_MakeOffsetShape());
        off.PerformBySimple(patch(basis), d);
        return surfaceOf(off.Shape());
      }
      default:
        throw new Error(`surface of kind ${kind}`);
    }
  };

  // ---- topology
  const builder = k(new oc.BRep_Builder());
  const vertices: any[] = [];
  for (let i = 0; i * 4 < body.vertices.length; i++) vertices.push(k(new oc.BRepBuilderAPI_MakeVertex(pnt([body.vertices[4 * i], body.vertices[4 * i + 1], body.vertices[4 * i + 2]]))).Vertex());
  const curves: (any | null)[] = body.curves.map((g, i) => {
    try {
      return g.kind === CURVE.unknown ? null : curve(reader(g), g.kind);
    } catch (e) {
      notes.push(`curve ${i}: ${(e as Error).message}`);
      return null;
    }
  });
  const edges: (any | null)[] = body.edges.map((e, i) => {
    const c = curves[e.curve];
    if (!c) return null;
    try {
      const m = k(new oc.BRepBuilderAPI_MakeEdge(c, vertices[e.v0], vertices[e.v1], e.t0, e.t1));
      if (!m.IsDone()) {
        // (Its ends a little off the curve: made between the parameters, the vertices put on it.)
        const m2 = k(new oc.BRepBuilderAPI_MakeEdge(c, e.t0, e.t1));
        return m2.IsDone() ? m2.Edge() : null;
      }
      return m.Edge();
    } catch (err) {
      notes.push(`edge ${i}: ${(err as Error).message}`);
      return null;
    }
  });
  const wireOf = (l: { firstCoedge: number; coedgeCount: number }, flip: boolean) => {
    const w = k(new oc.TopoDS_Wire());
    builder.MakeWire(w);
    let ok = true;
    const ces = body.coedges.slice(l.firstCoedge, l.firstCoedge + l.coedgeCount);
    for (const ce of flip ? [...ces].reverse() : ces) {
      const e = edges[ce.edge];
      if (!e) {
        ok = false;
        continue;
      }
      builder.Add(w, ce.forward !== flip ? e : e.Reversed());
    }
    return ok ? w : null;
  };
  const faces: any[] = [];
  let filled = 0;
  body.faces.forEach((f, fi) => {
    const g = body.surfaces[f.surface];
    let s: any = null;
    try {
      if (g.kind !== SURFACE.unknown && g.kind !== SURFACE.vertexBlend) s = surface(reader(g), g.kind);
    } catch (e) {
      notes.push(`face ${fi}: ${(e as Error).message}`);
    }
    const loops = body.loops.slice(f.firstLoop, f.firstLoop + f.loopCount);
    if (s) {
      try {
        if (!loops.length) {
          // A face with no loops is its whole surface (a ball, a torus): made within its own bounds, seams and poles
          // and all. (Given no wire, it was a face with nothing round it - a body of no volume.)
          const whole = k(new oc.BRepBuilderAPI_MakeFace(s, 1e-7)).Face();
          faces.push(f.reversed ? whole.Reversed() : whole);
          return;
        }
        const face = k(new oc.TopoDS_Face());
        builder.MakeFace(face, s, 1e-7);
        // (Loops as the file has them run round the face's own side; on a face turned against its surface, the
        // other way round: they go in reversed, and the face is turned.)
        let all = true;
        for (const l of loops) {
          const w = wireOf(l, f.reversed);
          if (w) builder.Add(face, w);
          else all = false;
        }
        if (!all) notes.push(`face ${fi}: an edge of it couldn't be made`);
        const fix = k(new oc.ShapeFix_Face(f.reversed ? oc.TopoDS.Face(face.Reversed()) : face));
        fix.SetPrecision(1e-6);
        fix.Perform();
        faces.push(fix.Face());
        return;
      } catch (e) {
        notes.push(`face ${fi}: ${(e as Error).message}`);
      }
    }
    // Filled across its edges: the body keeps its shape and stays closed, the face is not exact.
    try {
      const fill = k(new oc.BRepOffsetAPI_MakeFilling(3, 15, 2, false, 1e-5, 1e-4, 0.01, 0.1, 8, 9));
      let n = 0;
      for (const l of loops.slice(0, 1))
        for (const ce of body.coedges.slice(l.firstCoedge, l.firstCoedge + l.coedgeCount)) {
          const e = edges[ce.edge];
          if (e) (fill.Add(e, oc.GeomAbs_Shape.GeomAbs_C0, true), n++);
        }
      if (!n) throw new Error("no edges");
      fill.Build(k(new oc.Message_ProgressRange()));
      faces.push(fill.Shape());
      filled++;
    } catch {
      notes.push(`face ${fi}: left out`);
    }
  });
  if (filled) notes.push(`${filled} face${filled > 1 ? "s" : ""} filled across ${filled > 1 ? "their" : "its"} edges (not exact)`);

  // ---- sewn, closed, a solid
  const sew = k(new oc.BRepBuilderAPI_Sewing(Math.max(size * 1e-6, 1e-5), true, true, true, false));
  for (const f of faces) sew.Add(f);
  sew.Perform(k(new oc.Message_ProgressRange()));
  let shape = sew.SewedShape();
  let solid = false;
  const shells: any[] = [];
  for (const ex = k(new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE)); ex.More(); ex.Next()) shells.push(oc.TopoDS.Shell(ex.Current()));
  if (!shells.length && faces.length === 1 && body.shells.length === 1 && body.shells[0].closed) {
    // (A body of one face closed on itself - a ball, a torus: sewing leaves it a face, made a shell of here.)
    const one = k(new oc.TopoDS_Shell());
    builder.MakeShell(one);
    builder.Add(one, faces[0]);
    shells.push(one);
  }
  if (shells.length && body.shells.every((s) => s.closed)) {
    try {
      const fs = k(new oc.ShapeFix_Solid());
      const made = shells.map((sh) => {
        const fsh = k(new oc.ShapeFix_Shell(sh));
        fsh.Perform(k(new oc.Message_ProgressRange()));
        const one = oc.TopoDS.Shell(firstOf(oc, fsh.Shape(), "SHELL") ?? sh);
        return fs.SolidFromShell(one);
      });
      if (made.length === 1) shape = made[0];
      else {
        // Several shells: one solid of them all, put right - one inside another a cavity in it, turned inwards,
        // apart from each other solids of their own. (Each made a solid by itself, a cavity came out as a second
        // solid filling it: a hollow block read as the full one.)
        const all = k(new oc.TopoDS_Solid());
        builder.MakeSolid(all);
        for (const m of made) for (const ex = k(new oc.TopExp_Explorer(m, oc.TopAbs_ShapeEnum.TopAbs_SHELL, oc.TopAbs_ShapeEnum.TopAbs_SHAPE)); ex.More(); ex.Next()) builder.Add(all, ex.Current());
        const put = k(new oc.ShapeFix_Solid());
        put.Init(all);
        put.Perform(k(new oc.Message_ProgressRange()));
        shape = put.Solid();
      }
      const fix = k(new oc.ShapeFix_Shape(shape));
      fix.Perform(k(new oc.Message_ProgressRange()));
      shape = fix.Shape();
      solid = true;
    } catch (e) {
      notes.push(`not made a solid: ${(e as Error).message}`);
    }
  }
  // (The shapes made are kept; the helpers that made them go.)
  for (const t of trash.reverse()) {
    try {
      t?.delete?.();
    } catch {
      /* already gone with its owner */
    }
  }
  return { shape, solid, notes };
}

function firstOf(oc: any, shape: any, what: "SHELL"): any | null {
  const ex = new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum[`TopAbs_${what}`], oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const got = ex.More() ? ex.Current() : null;
  ex.delete();
  return got;
}

/**
 * A placed body's name, from its path in the file ("Arm/Pin/Body1"): a component's body - its components' names,
 * then its own ("Arm / Pin / Body1"); the design's own body - its own name where the file gave it one ("Filament"),
 * none (named after the file) where it is a plain "Body1".
 */
export function f3dBodyLabel(path: string): string {
  const parts = path.split("/").filter(Boolean);
  if (path.includes("/")) return parts.join(" / ");
  return parts.length && !/^body\s*\d*$/i.test(parts[0].trim()) ? parts[0] : "";
}

/** The file refused, in words for the person: not the engine's fault, so not logged as one. */
export class F3dRefused extends Error {}

/** One body of the file, ready for an import step: its shape as BRep text. */
export interface F3dBody {
  brep: string;
  solid: boolean;
  /** Its box (min x y z, max x y z) and volume (0 when it is not closed), mm. */
  box: number[];
  volume: number;
  /** The design it is from, in an .f3z package (its name without ".f3d"). */
  design?: string;
  /** A component's body: its components' names, then its own ("Arm / Body1"). */
  path?: string;
  /** Hidden in the file (its light bulb off, or a component's it is in): it comes in hidden, where it stands. */
  hidden?: boolean;
  /** Its colour as the file shows it (its appearance's, else its material's), "#rrggbb". */
  colour?: string;
  /** Its faces the file gives a look of their own: each face (as a face is told apart: middle, normal, area) and colour. */
  faceColours?: { center: [number, number, number]; normal: [number, number, number]; area: number; colour: string }[];
}

type Paint = { colour?: string | null; faces?: { colour: string; at: number[]; n: number[] }[] } | null;

/**
 * The faces of a placed body that the file paints apart: each found by its point (moved where the body stands) lying
 * on it, its normal there the file's; told apart as the app tells faces apart (middle, normal, area).
 */
export function paintedFaces(shape: unknown, paint: Paint, m: number[]): NonNullable<F3dBody["faceColours"]> {
  const out: NonNullable<F3dBody["faceColours"]> = [];
  if (!paint?.faces?.length) return out;
  const oc = getOC();
  const faces = (shape as { faces: Face[] }).faces;
  const at = (p: number[]) => [0, 1, 2].map((r) => m[r * 4] * p[0] + m[r * 4 + 1] * p[1] + m[r * 4 + 2] * p[2] + m[r * 4 + 3]);
  const turn = (n: number[]) => { const v = [0, 1, 2].map((r) => m[r * 4] * n[0] + m[r * 4 + 1] * n[1] + m[r * 4 + 2] * n[2]); const l = Math.hypot(v[0], v[1], v[2]) || 1; return v.map((x) => x / l); };
  const seen = new Set<number>();
  for (const f of paint.faces) {
    const p = at(f.at), n = turn(f.n);
    const v = makeVertex(p as [number, number, number]);
    let best: { i: number; d: number } | null = null;
    faces.forEach((face, i) => {
      if (seen.has(i)) return;
      const ds = new oc.BRepExtrema_DistShapeShape(v.wrapped, face.wrapped);
      try {
        if (ds.IsDone() && ds.Value() < 1e-2 && (!best || ds.Value() < best.d)) {
          // (Of faces the point touches - at an edge, two - the one facing as the file's normal says.)
          let fn: number[] = n;
          try { fn = face.normalAt(p as never).toTuple(); } catch { /* the face's own normal unknown here: taken as given */ }
          if (fn[0] * n[0] + fn[1] * n[1] + fn[2] * n[2] > 0.9) best = { i, d: ds.Value() };
        }
      } finally {
        ds.delete();
      }
    });
    v.delete();
    if (!best) continue;
    const i = (best as { i: number }).i;
    seen.add(i);
    const face = faces[i];
    const { area, center } = areaProperties(face);
    const fn = face.normalAt().toTuple();
    const l = Math.hypot(fn[0], fn[1], fn[2]) || 1;
    out.push({ center: center as [number, number, number], normal: [fn[0] / l, fn[1] / l, fn[2] / l], area, colour: f.colour });
  }
  return out;
}

/** A row-major 4 x 4 (mm) applied to a shape: a moved copy (the identity: the shape itself; null: it would not stretch). */
export function placedCopy(shape: unknown, m: number[]): unknown {
  if (m.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-12)) return shape;
  // (A turn and a move, mirrored or not, at one size or scaled the same way every way: the transform, exact. One
  // that stretches some ways more than others - a block placed so: see stretchedCopy.)
  const col = (j: number) => Math.hypot(m[j], m[4 + j], m[8 + j]);
  const dot = (a: number, b: number) => m[a] * m[b] + m[4 + a] * m[4 + b] + m[8 + a] * m[8 + b];
  const size = col(0);
  const similar = size > 1e-12 && [1, 2].every((j) => Math.abs(col(j) - size) < 1e-9 * Math.max(1, size)) && [dot(0, 1), dot(0, 2), dot(1, 2)].every((d) => Math.abs(d) < 1e-9 * size * size);
  if (!similar) return stretchedCopy(shape, m);
  return exactly(shape, m);
}

/** The shape moved by a turn and a move (mirrored or not, at one size): exact. */
function exactly(shape: unknown, m: number[]): unknown {
  const oc = getOC() as any;
  const t = new oc.gp_Trsf();
  t.SetValues(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11]);
  const mk = new oc.BRepBuilderAPI_Transform(shape, t, true);
  const out = mk.Shape();
  mk.delete();
  t.delete();
  return out;
}

/**
 * A 3 x 3 (row-major) as a turn, a stretch along the three axes and another turn: L = U · diag(k) · Vᵀ (V a proper
 * turn; U mirrored where L is). From the eigenvectors of Lᵀ·L (Jacobi). null: flat (a size of nothing one way).
 */
export function turnsAndStretch(L: number[]): { U: number[]; k: [number, number, number]; V: number[] } | null {
  const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => L[i] * L[j] + L[3 + i] * L[3 + j] + L[6 + i] * L[6 + j]));
  const V = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let sweep = 0; sweep < 60; sweep++) {
    const off = Math.abs(A[0][1]) + Math.abs(A[0][2]) + Math.abs(A[1][2]);
    if (off < 1e-15 * (Math.abs(A[0][0]) + Math.abs(A[1][1]) + Math.abs(A[2][2]))) break;
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), sn = t * c;
      for (let r = 0; r < 3; r++) {
        const arp = A[r][p], arq = A[r][q];
        A[r][p] = c * arp - sn * arq;
        A[r][q] = sn * arp + c * arq;
      }
      for (let r = 0; r < 3; r++) {
        const apr = A[p][r], aqr = A[q][r];
        A[p][r] = c * apr - sn * aqr;
        A[q][r] = sn * apr + c * aqr;
      }
      for (let r = 0; r < 3; r++) {
        const vrp = V[r][p], vrq = V[r][q];
        V[r][p] = c * vrp - sn * vrq;
        V[r][q] = sn * vrp + c * vrq;
      }
    }
  }
  const k = [0, 1, 2].map((i) => Math.sqrt(Math.max(0, A[i][i]))) as [number, number, number];
  if (Math.min(...k) < 1e-12 * Math.max(...k, 1e-300)) return null;
  // (V a proper turn: one of its columns turned round if not - U's then follows.)
  const det = V[0][0] * (V[1][1] * V[2][2] - V[1][2] * V[2][1]) - V[0][1] * (V[1][0] * V[2][2] - V[1][2] * V[2][0]) + V[0][2] * (V[1][0] * V[2][1] - V[1][1] * V[2][0]);
  if (det < 0) for (let r = 0; r < 3; r++) V[r][2] = -V[r][2];
  // U's columns: L · v / k.
  const U = new Array(9).fill(0);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) U[i * 3 + j] = (L[i * 3] * V[0][j] + L[i * 3 + 1] * V[1][j] + L[i * 3 + 2] * V[2][j]) / k[j];
  return { U, k, V: [V[0][0], V[0][1], V[0][2], V[1][0], V[1][1], V[1][2], V[2][0], V[2][1], V[2][2]] };
}

/**
 * Placed stretched more one way than another (a block so inserted): turned so the stretch's own directions lie
 * along X, Y and Z (exact), stretched there (rebuilt face by face, kernel/stretch.ts: curved faces fitted again),
 * then turned and moved into place (exact). null: it would not stretch, or flat.
 */
function stretchedCopy(shape: unknown, m: number[]): unknown {
  const d = turnsAndStretch([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);
  if (!d) return null;
  const { U, k, V } = d;
  // Vᵀ first (rows of Vᵀ = columns of V), then the stretch about the origin, then U and the move.
  const vt = [V[0], V[3], V[6], 0, V[1], V[4], V[7], 0, V[2], V[5], V[8], 0];
  const u = [U[0], U[1], U[2], m[3], U[3], U[4], U[5], m[7], U[6], U[7], U[8], m[11]];
  try {
    const turned = cast(exactly(shape, vt) as never) as unknown as Shape3D;
    const stretched = stretchShape(turned, [0, 0, 0], k, true);
    return exactly(stretched.wrapped, u);
  } catch {
    return null;
  }
}

/**
 * An .f3d file's bodies on show, each as BRep text, where the design puts them. The design (read by the module)
 * says which bodies are on show (light bulbs of bodies, components' Bodies folders and occurrences) and where each
 * component's occurrences stand - a component seen twice gives its bodies twice; an .f3z package's design brought
 * in by another, where that one puts it. A file whose design can't be read: its history blobs' bodies, those the
 * display meshes saved with it show told apart by their boxes. `check`: how many of the bodies' boxes agree with
 * the display meshes' (where the file has them; they are in each component's own space, so this checks the bodies,
 * not where they stand). `missing`: occurrences of designs that are not in the file (left out).
 */
export async function readF3d(bytes: Uint8Array, wasm?: Uint8Array): Promise<{ bodies: F3dBody[]; notes: string[]; hidden: number; hiddenIn: number; missing: number; check: { shown: number; matched: number }; sketches: unknown[]; parameters: unknown; steps: unknown[]; atHome: boolean }> {
  const { readF3dBodies } = await import("../io/f3dRead");
  const { measureVolume } = await import("replicad");
  const got = await readF3dBodies(bytes, wasm);
  if (got.notes.some((n) => n.startsWith("not an .f3d file"))) throw new F3dRefused("it isn't an .f3d file, or it is damaged");
  const notes = got.notes.filter((n) => !n.startsWith("package:"));
  const built = got.bodies.map((b) => {
    const r = buildF3dBody(b);
    notes.push(...r.notes);
    return { shape: r.shape, solid: r.solid, design: /^(.+)\.f3d\//i.exec(b.name)?.[1] };
  });
  // (A row with no body: an occurrence of a design that is not in the file.)
  const missing = got.placed.filter((p) => p.body >= got.bodies.length).length;
  // (Each body's paint as the file shows it: see wasm/f3d paint_of.)
  const paints = Array.isArray(got.extra.paint) ? (got.extra.paint as unknown[]) : [];
  // (The colour an occurrence a placed body is in gives it, over its own: per row of the placed, and on each hidden one.)
  const overs = Array.isArray(got.extra.over) ? (got.extra.over as (string | null)[]) : [];
  const place = (p: { body: number; path: string; matrix: number[]; over?: string | null }, hidden: boolean, over?: string | null) => {
    const b = built[p.body];
    // (An occurrence's placement is a turn and a move: never null here.)
    const shape = cast((placedCopy(b.shape, p.matrix) ?? b.shape) as never) as unknown as { boundingBox: { bounds: [number[], number[]] }; serialize(): string };
    const [lo, hi] = shape.boundingBox.bounds;
    const path = f3dBodyLabel(p.path);
    const paint = (paints[p.body] ?? null) as Paint;
    // (A look given to the occurrence: the whole body in it, faces painted apart too, as the file shows it.)
    const faceColours = over ? [] : paintedFaces(shape, paint, p.matrix);
    return { shape, solid: b.solid, box: [...lo, ...hi], design: b.design, path, hidden, colour: over ?? paint?.colour ?? undefined, faceColours };
  };
  let made = got.placed.map((p, i) => ({ p, over: overs[i] ?? null })).filter(({ p }) => p.body < got.bodies.length).map(({ p, over }) => place(p, false, over));
  // The bodies the file hides: made too, where they stand, to come in hidden (the whole design there to show).
  const hiddenMade = (got.hiddenPlaced ?? []).filter((p) => p.body < got.bodies.length).map((p) => place(p, true, p.over));
  // Every occurrence where its component was made (not moved) and each body seen once: the timeline's steps, built
  // where they were drawn, give the bodies where they stand (io/insert.ts builds them then).
  const identity = (m: number[]) => m.every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < 1e-9);
  const atHome = !hiddenMade.length && got.placed.every((p) => identity(p.matrix)) && new Set(got.placed.map((p) => p.body)).size === got.placed.length;
  const sketched = got.sketches.length > 0;
  if (!made.length && missing && !sketched) throw new F3dRefused("its components are other designs, not in the file - save it as an .f3z package with them");
  if (!made.length && !sketched) throw new F3dRefused("it has no bodies in it that can be read");
  const near = (a: number[], b: number[]) => {
    const d = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    return a.every((v, i) => Math.abs(v - b[i]) <= Math.max(0.05, d * 0.01));
  };
  const matching = (list: typeof made) => {
    const picked = new Set<number>();
    for (const s of got.shown) {
      const i = list.findIndex((m, j) => !picked.has(j) && near(m.box, s.box));
      if (i >= 0) picked.add(i);
    }
    return picked;
  };
  const all = made.length;
  if (!got.designRead && got.shown.length && got.shown.length < made.length) {
    const picked = matching(made);
    if (picked.size === got.shown.length) made = made.filter((_, i) => picked.has(i));
  }
  const check = { shown: got.shown.length, matched: got.shown.length ? matching(made).size : 0 };
  return {
    bodies: [...made, ...hiddenMade].map((m) => ({ brep: m.shape.serialize(), solid: m.solid, box: m.box, volume: m.solid ? measureVolume(m.shape as never) : 0, ...(m.design ? { design: m.design } : {}), ...(m.path ? { path: m.path } : {}), ...(m.hidden ? { hidden: true } : {}), ...(m.colour ? { colour: m.colour } : {}), ...(m.faceColours.length ? { faceColours: m.faceColours } : {}) })),
    notes,
    hidden: all - made.length,
    hiddenIn: hiddenMade.length,
    missing,
    check,
    sketches: got.sketches,
    parameters: got.parameters,
    steps: got.steps,
    atHome,
  };
}

/** One body of another CAD file, ready for an import step. */
export interface CadBody extends F3dBody {
  /** Its colour as the file gives it (#rrggbb). */
  colour?: string;
}

/**
 * Another CAD file's bodies (io/f3dRead.ts readCadBodies): each placed body as BRep text, where its assembly or
 * block puts it, with its colour; meshes (a .3dm's, or a face that would not convert) as triangles, each copy placed.
 */
export async function readCad(bytes: Uint8Array, name: string, wasm?: Uint8Array): Promise<{ bodies: CadBody[]; meshes: { name: string; colour?: string; triangles: Float32Array; form?: number; whole?: boolean }[]; notes: string[]; counts: Record<string, number>; unit: string | null; main: string | null; forms?: RvtForm[] }> {
  const { readCadBodies } = await import("../io/f3dRead");
  const { measureVolume } = await import("replicad");
  const got = await readCadBodies(bytes, name, wasm);
  const notes = [...got.notes];
  const hex = (c: unknown) => (Array.isArray(c) && c.length === 3 ? "#" + c.map((v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("") : undefined);
  const colours = Array.isArray(got.extra.colours) ? (got.extra.colours as unknown[]) : [];
  const built = got.bodies.map((b) => {
    const r = buildF3dBody(b);
    notes.push(...r.notes);
    return r;
  });
  const bodies: CadBody[] = [];
  let stretched = 0;
  for (const p of got.placed) {
    const b = built[p.body];
    if (!b?.shape) continue;
    const moved = placedCopy(b.shape, p.matrix);
    if (!moved) {
      stretched++;
      continue;
    }
    const shape = cast(moved as never) as unknown as { boundingBox: { bounds: [number[], number[]] }; serialize(): string };
    const [lo, hi] = shape.boundingBox.bounds;
    const path = p.path.split("/").filter(Boolean).join(" / ");
    const colour = hex(colours[p.body]);
    bodies.push({ brep: shape.serialize(), solid: b.solid, box: [...lo, ...hi], volume: b.solid ? measureVolume(shape as never) : 0, ...(path ? { path } : {}), ...(colour ? { colour } : {}) });
  }
  if (stretched) notes.push(`placed stretched more one way than another, left out: ${stretched}`);
  const list = Array.isArray(got.extra.meshes) ? (got.extra.meshes as { name: string; colour: unknown; at: number[][]; form?: number | null; whole?: boolean }[]) : [];
  const meshes = list.map((m, k) => {
    const src = got.meshes[k] ?? new Float32Array();
    const out = new Float32Array(src.length * Math.max(1, m.at.length));
    m.at.forEach((t, c) => {
      for (let i = 0; i < src.length; i += 3) {
        const [x, y, z] = [src[i], src[i + 1], src[i + 2]];
        for (let a = 0; a < 3; a++) out[c * src.length + i + a] = t[a * 4] * x + t[a * 4 + 1] * y + t[a * 4 + 2] * z + t[a * 4 + 3];
      }
    });
    return { name: m.name, ...(hex(m.colour) ? { colour: hex(m.colour) } : {}), triangles: out, ...(typeof m.form === "number" ? { form: m.form } : {}), ...(m.whole ? { whole: true } : {}) };
  });
  // (A family's forms, to be made steps: io/rvtForms.ts.)
  const forms = Array.isArray(got.extra.forms) ? (got.extra.forms as (Omit<RvtForm, "colour"> & { colour: unknown })[]).map((f): RvtForm => ({ ...f, colour: hex(f.colour) })) : [];
  return { bodies, meshes, ...(forms.length ? { forms } : {}), notes: [...new Set(notes)], counts: (got.extra.counts as Record<string, number>) ?? {}, unit: (got.extra.unit as string) ?? null, main: (got.extra.main as string) ?? null };
}
