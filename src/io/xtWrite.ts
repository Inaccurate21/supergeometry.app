// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Bodies to XT (.x_b / .x_t): each solid's faces, edges and vertices with their surfaces and curves (metres), handed
 * to the readers' module (wasm/f3d/sg-cad, xt_write.rs), which writes the nodes. Planes, cylinders, cones, spheres and
 * tori go as they are; B-spline surfaces as B-surfaces; any other surface (of revolution, extrusion, offset...) made a
 * B-spline first. Lines, circles and ellipses go as they are, other curves as B-curves.
 *
 * The file's faces carry no seams: a seam (an edge twice on its face) and a degenerate edge (a point: the tip of a
 * cone, a pole of a ball) are left out, and the face's other edges chained into loops again by the writer.
 */
import { getOC } from "replicad";
import type { Shape3D } from "replicad";

type V3 = [number, number, number];
const MM = 0.001;

export type XtDesc = { bodies: XtBodyDesc[] };
export type XtBodyDesc = {
  colour?: V3;
  vertices: V3[];
  edges: { v: [number, number]; curve: Record<string, unknown> }[];
  faces: { surface: Record<string, unknown>; sense: "+" | "-"; fins: [number, boolean][]; colour?: V3 }[];
  lumps: { shells: number[][] }[];
};

/** The description of `bodies` (each a shape of one or more solids, with its colour as on screen, 0..1). */
export function xtDesc(bodies: { shape: Shape3D; colour?: V3 }[]): XtDesc {
  const oc = getOC();
  const E = oc.TopAbs_ShapeEnum;
  const FWD = oc.TopAbs_Orientation.TopAbs_FORWARD;
  const REV = oc.TopAbs_Orientation.TopAbs_REVERSED;
  const trash: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T): T => (trash.push(x), x);
  const pt = (p: { X(): number; Y(): number; Z(): number }): V3 => [p.X() * MM, p.Y() * MM, p.Z() * MM];
  const dir = (d: { X(): number; Y(): number; Z(): number }): V3 => [d.X(), d.Y(), d.Z()];
  const explore = (s: unknown, kind: unknown) => {
    const out: any[] = [];
    const ex = keep(new oc.TopExp_Explorer(s as never, kind as never, E.TopAbs_SHAPE));
    for (; ex.More(); ex.Next()) out.push(ex.Current());
    return out;
  };
  // The same shape once, by its hash and IsSame.
  const registry = () => {
    const buckets = new Map<number, { s: any; i: number }[]>();
    let n = 0;
    return (s: any): [number, boolean] => {
      const h = oc.ReplicadShapeHasher.HashCode(s, 2147483647);
      const list = buckets.get(h) ?? [];
      const found = list.find((x) => x.s.IsSame(s));
      if (found) return [found.i, false];
      list.push({ s, i: n });
      buckets.set(h, list);
      return [n++, true];
    };
  };
  // (A handle or the thing itself, as the binding gives it.)
  const got = (x: any) => (typeof x?.get === "function" ? x.get() : x);
  let vertexIndex = registry();
  let edgeIndex = registry();
  let desc: XtBodyDesc = { vertices: [], edges: [], faces: [], lumps: [] };
  const out: XtDesc = { bodies: [] };

  const bspline = (bs: any): Record<string, unknown> => {
    const poles: V3[] = [];
    const weights: number[] = [];
    for (let i = 1; i <= bs.NbPoles(); i++) {
      poles.push(pt(bs.Pole(i)));
      weights.push(bs.Weight(i));
    }
    const knots: number[] = [];
    const mults: number[] = [];
    for (let i = 1; i <= bs.NbKnots(); i++) {
      knots.push(bs.Knot(i));
      mults.push(bs.Multiplicity(i));
    }
    return { t: "bspline", degree: bs.Degree(), poles, ...(bs.IsRational() ? { weights } : {}), knots, mults, closed: bs.IsClosed() };
  };
  const curveOf = (edge: any): Record<string, unknown> => {
    const ad = keep(new oc.BRepAdaptor_Curve(edge));
    const T = oc.GeomAbs_CurveType;
    const t = ad.GetType();
    if (t === T.GeomAbs_Line) {
      const l = ad.Line();
      return { t: "line", p: pt(l.Location()), d: dir(l.Direction()) };
    }
    if (t === T.GeomAbs_Circle) {
      const c = ad.Circle();
      const a = c.Position();
      return { t: "circle", c: pt(a.Location()), n: dir(a.Direction()), x: dir(a.XDirection()), r: c.Radius() * MM };
    }
    if (t === T.GeomAbs_Ellipse) {
      const c = ad.Ellipse();
      const a = c.Position();
      return { t: "ellipse", c: pt(a.Location()), n: dir(a.Direction()), x: dir(a.XDirection()), a: c.MajorRadius() * MM, b: c.MinorRadius() * MM };
    }
    let bs: any;
    if (t === T.GeomAbs_BSplineCurve) bs = got(ad.BSpline());
    else {
      // (Any other curve - a Bézier, an offset: its own curve over the edge's span, made a B-curve exactly.)
      const r = oc.BRep_Tool.Curve(edge, 0, 0);
      const trimmed = keep(new oc.Geom_TrimmedCurve(r.returnValue, r.First, r.Last, true, true));
      bs = got(oc.GeomConvert.CurveToBSplineCurve(trimmed, oc.Convert_ParameterisationType.Convert_TgtThetaOver2));
    }
    // (Written unperiodic and clamped - its ends each a knot of full multiplicity, as a reader takes a B-curve's
    // span from its first knot to its last: a copy, the body's own curve left as it is.)
    const ends = bs.Multiplicity(1) === bs.Degree() + 1 && bs.Multiplicity(bs.NbKnots()) === bs.Degree() + 1;
    if (bs.IsPeriodic() || !ends) {
      const [u0, u1] = [bs.FirstParameter(), bs.LastParameter()];
      bs = got(oc.GeomConvert.CurveToBSplineCurve(bs, oc.Convert_ParameterisationType.Convert_TgtThetaOver2));
      if (bs.IsPeriodic()) bs.SetNotPeriodic();
      bs.Segment(u0, u1, 1e-12);
    }
    return bspline(bs);
  };
  const bsplineSurface = (bs: any): Record<string, unknown> => {
    let s = bs;
    // (As with a curve: unperiodic and clamped, a copy.)
    const clamped = (n: number, deg: number, m: (i: number) => number) => m(1) === deg + 1 && m(n) === deg + 1;
    if (s.IsUPeriodic() || s.IsVPeriodic() || !clamped(s.NbUKnots(), s.UDegree(), (i) => s.UMultiplicity(i)) || !clamped(s.NbVKnots(), s.VDegree(), (i) => s.VMultiplicity(i))) {
      s = got(oc.GeomConvert.SurfaceToBSplineSurface(s));
      if (s.IsUPeriodic()) s.SetUNotPeriodic();
      if (s.IsVPeriodic()) s.SetVNotPeriodic();
      const b = s.Bounds(0, 0, 0, 0);
      s.Segment(b.U1, b.U2, b.V1, b.V2, 1e-12, 1e-12);
    }
    const poles: V3[] = [];
    const weights: number[] = [];
    let rational = false;
    for (let i = 1; i <= s.NbUPoles(); i++)
      for (let j = 1; j <= s.NbVPoles(); j++) {
        poles.push(pt(s.Pole(i, j)));
        weights.push(s.Weight(i, j));
        if (Math.abs(s.Weight(i, j) - 1) > 1e-12) rational = true;
      }
    const ks = (n: number, at: (i: number) => number) => Array.from({ length: n }, (_, i) => at(i + 1));
    return {
      t: "bspline", ud: s.UDegree(), vd: s.VDegree(), nu: s.NbUPoles(), nv: s.NbVPoles(), poles, ...(rational ? { weights } : {}),
      uk: ks(s.NbUKnots(), (i) => s.UKnot(i)), um: ks(s.NbUKnots(), (i) => s.UMultiplicity(i)),
      vk: ks(s.NbVKnots(), (i) => s.VKnot(i)), vm: ks(s.NbVKnots(), (i) => s.VMultiplicity(i)),
      uc: s.IsUClosed(), vc: s.IsVClosed(),
    };
  };
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
  /** A face's surface for the file, and its normal at a point there (the file's own way round). */
  const surfaceOf = (face: any): { s: Record<string, unknown>; normal: (p: V3) => V3 } => {
    const ad = keep(new oc.BRepAdaptor_Surface(face, true));
    const T = oc.GeomAbs_SurfaceType;
    const t = ad.GetType();
    const axes = (a: any) => ({ o: pt(a.Location()), z: dir(a.Direction()), x: dir(a.XDirection()) });
    const radial = (o: V3, z: V3) => (p: V3) => { const q = sub(p, o); return sub(q, scale(z, dot(q, z))); };
    if (t === T.GeomAbs_Plane) {
      const { o, z, x } = axes(ad.Plane().Position());
      return { s: { t: "plane", p: o, n: z, x }, normal: () => z };
    }
    if (t === T.GeomAbs_Cylinder) {
      const c = ad.Cylinder();
      const { o, z, x } = axes(c.Position());
      return { s: { t: "cylinder", p: o, a: z, x, r: c.Radius() * MM }, normal: radial(o, z) };
    }
    if (t === T.GeomAbs_Cone) {
      // (The adaptor's own cone and torus are not in the binding: the face's surface, placed.)
      const c = got(oc.BRep_Tool.Surface(face));
      let { o, z, x } = axes(c.Position());
      let semi = c.SemiAngle();
      // (Its half angle made positive: the axis turned round, the same cone.)
      if (semi < 0) { z = scale(z, -1); semi = -semi; }
      const tan = Math.tan(semi);
      return { s: { t: "cone", p: o, a: z, x, r: c.RefRadius() * MM, sin: Math.sin(semi), cos: Math.cos(semi) }, normal: (p) => sub(radial(o, z)(p), scale(z, tan * Math.hypot(...radial(o, z)(p)))) };
    }
    if (t === T.GeomAbs_Sphere) {
      const c = ad.Sphere();
      const { o, z, x } = axes(c.Position());
      return { s: { t: "sphere", c: o, a: z, x, r: c.Radius() * MM }, normal: (p) => sub(p, o) };
    }
    if (t === T.GeomAbs_Torus) {
      const c = got(oc.BRep_Tool.Surface(face));
      const { o, z, x } = axes(c.Position());
      const R = c.MajorRadius() * MM;
      return { s: { t: "torus", c: o, a: z, x, R, r: c.MinorRadius() * MM }, normal: (p) => { const r = radial(o, z)(p); const l = Math.hypot(...r) || 1; return sub(sub(p, o), scale(r, R / l)); } };
    }
    let bs: any;
    if (t === T.GeomAbs_BSplineSurface) bs = got(ad.BSpline());
    else if (t === T.GeomAbs_SurfaceOfExtrusion) {
      // A curve swept straight (an extruded spline): a B-surface of the curve's own poles, two rows of them - the
      // face's span, exactly. (Placed as the face is.)
      const bc = ad.BasisCurve();
      const C = oc.GeomAbs_CurveType;
      const base = bc.GetType() === C.GeomAbs_BSplineCurve ? got(bc.BSpline()) : bc.GetType() === C.GeomAbs_BezierCurve ? got(bc.Bezier()) : null;
      if (base) {
        const [u0, u1, v0, v1] = [ad.FirstUParameter(), ad.LastUParameter(), ad.FirstVParameter(), ad.LastVParameter()];
        const c = got(oc.GeomConvert.CurveToBSplineCurve(keep(new oc.Geom_TrimmedCurve(base, u0, u1, true, true)), oc.Convert_ParameterisationType.Convert_TgtThetaOver2));
        const T3 = ad.Trsf();
        const d = keep(ad.Direction().Transformed(T3));
        const poles: V3[] = [];
        const weights: number[] = [];
        for (let i = 1; i <= c.NbPoles(); i++) {
          const q = pt(keep(c.Pole(i).Transformed(T3)));
          for (const v of [v0, v1]) {
            poles.push([q[0] + d.X() * v * MM, q[1] + d.Y() * v * MM, q[2] + d.Z() * v * MM]);
            weights.push(c.Weight(i));
          }
        }
        const ks = (n: number, at: (i: number) => number) => Array.from({ length: n }, (_, i) => at(i + 1));
        const surf = {
          t: "bspline", ud: c.Degree(), vd: 1, nu: c.NbPoles(), nv: 2, poles, ...(c.IsRational() ? { weights } : {}),
          uk: ks(c.NbKnots(), (i) => c.Knot(i)), um: ks(c.NbKnots(), (i) => c.Multiplicity(i)), vk: [v0, v1], vm: [2, 2],
          uc: c.IsClosed(), vc: false,
        };
        return { s: surf, normal: () => [NaN, NaN, NaN] };
      }
    }
    if (!bs && t !== T.GeomAbs_SurfaceOfExtrusion && t !== T.GeomAbs_OffsetSurface) {
      // (Of revolution, a Bézier: the whole surface made a B-surface, exactly - it is bounded.)
      try {
        bs = got(oc.GeomConvert.SurfaceToBSplineSurface(oc.BRep_Tool.Surface(face)));
      } catch {
        bs = null;
      }
    }
    if (!bs) {
      // Any other surface (an offset one...): a B-surface through a grid of its points over the face's span - near,
      // to a thousandth of a millimetre, not exact. (This kernel's build has no way to make one exactly.)
      const n = 40;
      const [u0, u1, v0, v1] = [ad.FirstUParameter(), ad.LastUParameter(), ad.FirstVParameter(), ad.LastVParameter()];
      const grid = keep(new oc.NCollection_Array2_gp_Pnt(1, n + 1, 1, n + 1));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) grid.SetValue(i + 1, j + 1, ad.Value(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * j) / n));
      bs = got(keep(new oc.GeomAPI_PointsToBSplineSurface(grid, 3, 8, oc.GeomAbs_Shape.GeomAbs_C2, 1e-3)).Surface());
    }
    const s = bsplineSurface(bs);
    // (A B-surface's normal: its own, as the face's surface has it - the same poles and knots.)
    return { s, normal: () => [NaN, NaN, NaN] };
  };

  // A vertex once by where it is, too: a body made by stretching another (a ball made an egg) has its edges' ends
  // as separate vertices at one point, and a face's edges then never closed into a loop. (Within the vertex's
  // tolerance, found in a grid of cells that size.)
  let vertexAt: number[] = [];
  let cells = new Map<string, number[]>();
  const atPoint = (p: V3, tol: number): number => {
    const size = 1e-6;
    const c = p.map((x) => Math.floor(x / size));
    const reach = Math.max(1, Math.ceil(tol / size));
    if (reach <= 2)
      for (let i = -reach; i <= reach; i++)
        for (let j = -reach; j <= reach; j++)
          for (let k = -reach; k <= reach; k++)
            for (const n of cells.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) ?? []) {
              const q = desc.vertices[n];
              if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) <= Math.max(tol, 1e-9)) return n;
            }
    const n = desc.vertices.length;
    desc.vertices.push(p);
    const key = c.join(",");
    cells.set(key, [...(cells.get(key) ?? []), n]);
    return n;
  };
  for (const b of bodies) {
    vertexAt = [];
    cells = new Map();
    vertexIndex = registry();
    edgeIndex = registry();
    desc = { vertices: [], edges: [], faces: [], lumps: [], ...(b.colour ? { colour: b.colour } : {}) };
    out.bodies.push(desc);
    const solids = explore(b.shape.wrapped, E.TopAbs_SOLID);
    if (!solids.length) throw new Error("only solids can go into an XT file - this body is a surface or a mesh");
    for (const solid of solids) {
      const shells = explore(solid, E.TopAbs_SHELL);
      // The outside first: the shell whose box is the largest.
      const size = (sh: any) => {
        const ps = explore(sh, E.TopAbs_VERTEX).map((v) => pt(oc.BRep_Tool.Pnt(oc.TopoDS.Vertex(v))));
        const lo = [0, 1, 2].map((k) => Math.min(...ps.map((p) => p[k])));
        const hi = [0, 1, 2].map((k) => Math.max(...ps.map((p) => p[k])));
        return (hi[0] - lo[0]) ** 2 + (hi[1] - lo[1]) ** 2 + (hi[2] - lo[2]) ** 2;
      };
      shells.sort((a, c) => size(c) - size(a));
      const lump: number[][] = [];
      for (const shell of shells) {
        const list: number[] = [];
        for (const fs of explore(shell, E.TopAbs_FACE)) {
          const face = oc.TopoDS.Face(fs);
          const { s, normal } = surfaceOf(face);
          // Which way the face looks out, against its surface in the file.
          const ad = keep(new oc.BRepAdaptor_Surface(face, true));
          const [u, v] = [(ad.FirstUParameter() + ad.LastUParameter()) / 2, (ad.FirstVParameter() + ad.LastVParameter()) / 2];
          const P = keep(new oc.gp_Pnt(0, 0, 0));
          const du = keep(new oc.gp_Vec(0, 0, 0));
          const dv = keep(new oc.gp_Vec(0, 0, 0));
          ad.D1(u, v, P, du, dv);
          let n0 = cross(dir(du), dir(dv));
          if (face.Orientation() === REV) n0 = scale(n0, -1);
          const nf = normal(pt(P));
          const sense = Number.isNaN(nf[0]) ? (face.Orientation() === REV ? "-" : "+") : dot(nf, n0) >= 0 ? "+" : "-";
          const fins: [number, boolean][] = [];
          for (const es of explore(face, E.TopAbs_EDGE)) {
            const edge = oc.TopoDS.Edge(es);
            if (oc.BRep_Tool.Degenerated(edge) || oc.BRep_Tool.IsClosed(edge, face)) continue;
            const [i, isNew] = edgeIndex(edge);
            if (isNew) {
              const fwd = oc.TopoDS.Edge(edge.Oriented(FWD));
              const ends = [oc.TopExp.FirstVertex(fwd, true), oc.TopExp.LastVertex(fwd, true)].map((vx) => {
                const [k, fresh] = vertexIndex(vx);
                if (fresh) vertexAt[k] = atPoint(pt(oc.BRep_Tool.Pnt(vx)), oc.BRep_Tool.Tolerance(vx) * MM);
                return vertexAt[k];
              }) as [number, number];
              desc.edges.push({ v: ends, curve: curveOf(fwd) });
            }
            fins.push([i, edge.Orientation() === FWD]);
          }
          list.push(desc.faces.length);
          desc.faces.push({ surface: s, sense, fins, ...(b.colour ? { colour: b.colour } : {}) });
        }
        lump.push(list);
      }
      desc.lumps.push({ shells: lump });
    }
  }
  for (const x of trash) { try { x.delete(); } catch { /* already gone */ } }
  return out;
}
