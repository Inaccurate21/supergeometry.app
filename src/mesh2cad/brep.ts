// Port of mesh2cad (MIT, © 2026 gregfranco) – see THIRD-PARTY-NOTICES.md
//
// The regions of a split mesh made into a B-rep solid (the original's brep.py).
//
// Every pair of neighbouring regions shares one boundary curve. Its mesh vertices lie exactly on both surfaces, so
// the curve is fitted through them: a line, a circle, or (rarely) an interpolating B-spline. One edge is built per
// curve and reused by both faces, each face is made on its true analytic surface bounded by those edges, and the
// faces are sewn into a solid. Regions whose face cannot be built cleanly fall back to their flat facets, so the
// solid still closes.
//
// It runs on the app's own build of the geometry kernel (kernel-build/): `oc` is the kernel as its JavaScript
// bindings give it. Where the original wrote the solid to a STEP file and read it back to judge it, here the solid
// in memory is judged (valid, closed, a solid) - it becomes a body of the app, not a file.

import { cross, dot, norm, perpBasis, solve, sub, unit, type V3 } from "./linalg";
import { Cone, Cylinder, Plane, Sphere, Torus } from "./fit";
import { BSplineSurf, toOcc } from "./freeform";
import type { Mesh } from "./mesh";
import { Cancelled, type Region } from "./segment";
import { boundaryChains, fitChain, type Chain, type ChainShape, type ChainUse } from "./boundary";
import { coupleRevolutionSupports, type CoupleReport } from "./couple";
import { MeshDistance } from "./distance";
import { closedCylinderEdge } from "./intersections";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OC = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Shape = any;

const TAU = Math.PI * 2;
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  const n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN;
};

/** The frame a surface of revolution (or a sphere) is set in: (u, v) of a point are worked out from it. */
interface Frame {
  O: V3;
  Z: V3;
  X: V3;
  Y: V3;
  ang?: number;
  R?: number;
}

export interface BuildReport {
  faces_ok: number;
  faces_fallback: number;
  fallback_regions: { region: number; kind: string; why: string; tris: number }[];
  coupled: CoupleReport;
  /** How many boundary curves came out as each kind (line, circle, spline, poly). */
  edges: Record<string, number>;
  polyline_chains: number;
  edge_failures: number;
  rect_faces: number;
  natural_closed_support_faces: number;
  /** Curves two cylinders meet in, taken from the kernel's own intersection. */
  shared_cylinder_edges: number;
  seam_rounds: number;
  shells: number;
  bodies: number;
  /** A valid closed solid (or several). */
  solid: boolean;
  sew_tol: number;
  free_edges: number;
  faces_after_merge?: number;
  /** Faces whose fitted edges crossed in their own (u, v): those edges were made again from the mesh, on the face's true surface. */
  trim_boundary_repairs?: { region: number; kind: string; chains: number[] }[];
  /** Mesh corners moved onto that surface for it (each within the allowance a fitted curve's ends already have). */
  trim_vertex_projections?: { region: number; vertex: number; displacement_mm: number; allowed_mm: number }[];
  /** Shared edges so made, their two faces' (u, v) curves brought into step. */
  trim_parameter_repairs?: { chain: number; before_tolerance_mm: number; after_tolerance_mm: number; allowed_tolerance_mm: number }[];
}

export interface BuildOptions {
  /** Told what stage the work is at, in words. */
  progress?: (stage: string, message: string) => void;
  /** Asked now and then: true calls the work off (Cancelled is thrown). */
  cancelled?: () => boolean;
  /**
   * B-spline faces may carry the edge tolerance their outline needs (default). Off: the strict rule for every
   * face - a B-spline face that would need more falls back to its facets.
   */
  relaxed?: boolean;
}

export class Builder {
  readonly oc: OC;
  readonly m: Mesh;
  regions: Region[];
  readonly tol: number;
  /** The vertices built from (the mesh's own, some moved a hair onto exact intersections: see couple.ts). */
  V: V3[];
  readonly F: [number, number, number][];
  readonly TC: V3[];
  readonly AF: Float64Array;
  readonly FN: V3[];
  readonly report: BuildReport;
  private readonly o: BuildOptions;
  private readonly B: Shape;

  ctol = 0;
  vtol = 0;
  sewSteps: [number, number] | null = null;
  chains: Chain[] = [];
  loops = new Map<number, ChainUse[][]>();
  private vtx = new Map<number, Shape>();
  private edges = new Map<number, Shape | null>();
  private edgeKind = new Map<number, string>();
  private segEdges = new Map<string, Shape | null>();
  private polyChains = new Set<number>();
  private surfaces = new Map<number, { surf: Shape; fr: Frame | null }>();
  private sagCache = new Map<number, number>();
  private geoSnap: { e: Shape; g: EdgeGeo | null }[] = [];
  private tree: MeshDistance | null = null;
  /** The vertices as they were before any was moved onto a repaired edge's surface: what faces are checked against. */
  private V0: V3[] = [];
  /** Chains whose edges crossed in a face's (u, v): made polylines next round, on that face's surface. */
  private trimRequests = new Set<number>();
  /** Which region's surface each such chain is laid on. */
  private trimSupportOf = new Map<number, number>();
  /** Mesh segments ("lo,hi") made as straight lines in (u, v) of a region's surface, not as plain 3D lines. */
  private trimSupportEdges = new Map<string, number>();
  /** Where each moved vertex started (the allowance is counted from there). */
  private trimOrigins = new Map<number, V3>();
  private trimParamDone = new Set<number>();
  private vertexFaces: number[][] | null = null;
  /** Let B-spline faces carry the edge tolerance they need (see BuildOptions.relaxed). */
  private readonly relaxed: boolean;
  /** B-spline faces built only thanks to that looser rule, with the tolerance they took. */
  private relaxedUsed = new Map<number, number>();
  private bsGapCache = new Map<number, number>();
  /** Kernel objects made along the way, freed by dispose() (the solid built is not among them). */
  private garbage: Shape[] = [];

  constructor(oc: OC, mesh: Mesh, regions: Region[], tol: number, o: BuildOptions = {}) {
    this.oc = oc;
    this.m = mesh;
    this.tol = tol;
    this.o = o;
    this.relaxed = o.relaxed ?? true;
    this.F = mesh.F;
    this.TC = mesh.centers;
    this.AF = mesh.areas;
    this.FN = mesh.normals;
    this.B = new oc.BRep_Builder();
    const coupled = coupleRevolutionSupports(mesh, regions, tol);
    this.regions = coupled.regions;
    this.V = coupled.V;
    this.report = {
      faces_ok: 0,
      faces_fallback: 0,
      fallback_regions: [],
      coupled: coupled.report,
      edges: {},
      polyline_chains: 0,
      edge_failures: 0,
      rect_faces: 0,
      natural_closed_support_faces: 0,
      shared_cylinder_edges: 0,
      seam_rounds: 0,
      shells: 0,
      bodies: 0,
      solid: false,
      sew_tol: 0,
      free_edges: -1,
    };
  }

  /** The kernel objects made while building are let go (what build() gave back stays). */
  dispose(): void {
    for (const x of this.garbage) {
      try {
        x.delete();
      } catch {
        // (Already gone with its owner.)
      }
    }
    this.garbage = [];
  }
  private g<T>(x: T): T {
    this.garbage.push(x);
    return x;
  }
  private check(): void {
    if (this.o.cancelled?.()) throw new Cancelled();
  }
  private P(x: V3): Shape {
    return this.g(new this.oc.gp_Pnt(x[0], x[1], x[2]));
  }
  private D(x: V3): Shape {
    return this.g(new this.oc.gp_Dir(x[0], x[1], x[2]));
  }
  private pts(ids: ArrayLike<number>): V3[] {
    const out: V3[] = new Array(ids.length);
    for (let i = 0; i < ids.length; i++) out[i] = this.V[ids[i]];
    return out;
  }
  private regionVerts(reg: Region): number[] {
    const s = new Set<number>();
    for (const t of reg.tris ?? []) for (const v of this.F[t]) s.add(v);
    return [...s].sort((a, b) => a - b);
  }
  private count(shape: Shape, kind: Shape): number {
    let n = 0;
    const ex = this.g(new this.oc.TopExp_Explorer(shape, kind, this.oc.TopAbs_ShapeEnum.TopAbs_SHAPE));
    for (; ex.More(); ex.Next()) n++;
    return n;
  }
  private each(shape: Shape, kind: Shape, fn: (s: Shape) => void): void {
    const ex = this.g(new this.oc.TopExp_Explorer(shape, kind, this.oc.TopAbs_ShapeEnum.TopAbs_SHAPE));
    for (; ex.More(); ex.Next()) fn(ex.Current());
  }
  private valid(shape: Shape): boolean {
    const an = this.g(new this.oc.BRepCheck_Analyzer(shape, true, false, false));
    return an.IsValid();
  }
  private hash(shape: Shape): number {
    return this.oc.ReplicadShapeHasher.HashCode(shape, 2147483647);
  }

  // ---------------- vertices & edges
  private vertex(vid: number): Shape {
    let v = this.vtx.get(vid);
    if (!v) {
      v = new this.oc.TopoDS_Vertex();
      this.B.MakeVertex(v, this.P(this.V[vid]), this.vtol);
      this.vtx.set(vid, v);
    }
    return v;
  }

  /** A straight edge between two mesh vertices, shared by everyone who asks (in the direction a → b). */
  private segEdge(a: number, b: number): Shape | null {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const key = `${lo},${hi}`;
    let e = this.segEdges.get(key);
    if (e === undefined) {
      const support = this.trimSupportEdges.get(key);
      if (support === undefined) {
        const mk = this.g(new this.oc.BRepBuilderAPI_MakeEdge(this.vertex(lo), this.vertex(hi)));
        e = mk.IsDone() ? mk.Edge() : null;
      } else e = this.sourceUvEdge(lo, hi, support);
      this.segEdges.set(key, e);
    }
    if (!e) return null;
    return a === lo ? e : this.oc.TopoDS.Edge(e.Reversed());
  }

  /** The largest chord bulge of a region's facets against its own surface. */
  private sag(ri: number): number {
    let v = this.sagCache.get(ri);
    if (v === undefined) {
      const reg = this.regions[ri];
      v = 0;
      if (reg.prim instanceof BSplineSurf) v = reg.prim.err;
      else if (reg.kind !== "plane") for (const t of reg.tris ?? []) v = Math.max(v, Math.abs(reg.prim.dist1(this.TC[t])));
      this.sagCache.set(ri, v);
    }
    return v;
  }

  /**
   * Points added on the true intersection of the two neighbouring surfaces between the mesh vertices, so that a
   * curve through them follows the real edge and does not wander between sparse points.
   */
  private densify(q: V3[], regs: [number, number], closed: boolean, k = 6): V3[] {
    const [a, b] = regs;
    if (a < 0 || b < 0) return q;
    const pa = this.regions[a].prim;
    const pb = this.regions[b].prim;
    const bsA = pa instanceof BSplineSurf;
    const bsB = pb instanceof BSplineSurf;
    if (bsA && bsB) return q;
    if (bsA || bsB) {
      // One side analytic: the extra points are put on it (the B-spline is within its own tolerance anyway).
      const an = bsA ? pb : pa;
      const pts = closed ? [...q, q[0]] : [...q];
      const out: V3[] = [pts[0]];
      for (let i = 0; i + 1 < pts.length; i++) {
        for (let s = 1; s < k; s++) {
          let x = lerp3(pts[i], pts[i + 1], s / k);
          for (let it = 0; it < 6; it++) x = add3(x, mul3(an.normal1(x), -an.dist1(x)));
          out.push(x);
        }
        out.push(pts[i + 1]);
      }
      if (closed) out.pop();
      return out;
    }
    // The true edge can't stand off a mesh edge by more than the facets bulge.
    const sag = 3 * Math.max(this.sag(a), this.sag(b)) + 10 * this.ctol;
    const pts = closed ? [...q, q[0]] : [...q];
    const out: V3[] = [pts[0]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const bound = Math.min(0.25 * norm(sub(p1, p0)), sag);
      for (let s = 1; s < k; s++) {
        const start = lerp3(p0, p1, s / k);
        let x = start;
        for (let it = 0; it < 8; it++) {
          const r = [pa.dist1(x), pb.dist1(x)];
          if (Math.max(Math.abs(r[0]), Math.abs(r[1])) < 1e-9) break;
          const ja = pa.normal1(x);
          const jb = pb.normal1(x);
          const G = [
            [dot(ja, ja), dot(ja, jb)],
            [dot(ja, jb), dot(jb, jb)],
          ];
          if (Math.abs(G[0][0] * G[1][1] - G[0][1] * G[1][0]) < 1e-6) {
            // Nearly tangent surfaces: projected on one.
            x = add3(x, mul3(ja, -r[0]));
          } else {
            const w = solve(G, r);
            if (!w) break;
            x = [x[0] - ja[0] * w[0] - jb[0] * w[1], x[1] - ja[1] * w[0] - jb[1] * w[1], x[2] - ja[2] * w[0] - jb[2] * w[1]];
          }
        }
        if (norm(sub(x, start)) < bound) out.push(x);
      }
      out.push(p1);
    }
    if (closed) out.pop();
    return out;
  }

  /** How far points are from a circle (its centre c, its axis n, its radius R), at most. */
  private offCircle(q: V3[], c: V3, n: V3, R: number): number {
    let worst = 0;
    for (const p of q) {
      const rel = sub(p, c);
      const h = dot(rel, n);
      worst = Math.max(worst, Math.hypot(norm([rel[0] - h * n[0], rel[1] - h * n[1], rel[2] - h * n[2]]) - R, h));
    }
    return worst;
  }

  /**
   * A line, a circle or a spline for a boundary chain.
   *
   * A few exact points always lie on some circle (any three do), so a circle is only taken when points on the true
   * intersection of the two neighbouring surfaces agree with it, or when the chain has many vertices of its own.
   */
  private chainKind(ch: Chain, pts: V3[], closed: boolean): ChainShape {
    const q = closed ? pts.slice(0, -1) : pts;
    if (!closed && q.length === 2) return { kind: "line" };
    let length = 0;
    for (let i = 0; i + 1 < pts.length; i++) length += norm(sub(pts[i + 1], pts[i]));
    if (length < 50 * this.ctol) {
      // Below the tolerance's own size: no shape to speak of.
      return fitChain(q, false, 10 * this.ctol).kind === "line" ? { kind: "line" } : { kind: "spline" };
    }
    const k = fitChain(q, closed, this.ctol);
    if (k.kind !== "circle") return k;
    const [a, b] = ch.regions;
    for (const circle of this.report.coupled.circles) {
      const [x, y] = circle.regions;
      if (!((x === a && y === b) || (x === b && y === a))) continue;
      if (this.offCircle(q, circle.center, circle.axis, circle.radius) <= this.tol) return { kind: "circle", c: circle.center, n: circle.axis, R: circle.radius };
    }
    if (Math.min(a, b) >= 0 && this.report.coupled.applied) {
      let plane = this.regions[a].prim;
      let rev = this.regions[b].prim;
      if (!(plane instanceof Plane)) [plane, rev] = [rev, plane];
      if (plane instanceof Plane && (rev instanceof Cylinder || rev instanceof Cone) && norm(cross(plane.n, rev.a)) <= 1e-12) {
        const height = dot(sub(plane.o, rev.o), plane.n) / dot(rev.a, plane.n);
        const center = add3(rev.o, mul3(rev.a, height));
        const radius = rev instanceof Cylinder ? rev.R : (height - rev.z0) * Math.tan(rev.alpha);
        if (radius > 0 && this.offCircle(q, center, rev.a, radius) <= this.tol) return { kind: "circle", c: center, n: rev.a, R: radius };
      }
    }
    if (this.analyticPair(a, b) && !this.tangent(a, b, q)) {
      const qd = this.densify(q, [a, b], closed);
      if (qd.length > q.length) return this.offCircle(qd, k.c, unit(k.n), k.R) <= 3 * this.ctol ? k : { kind: "spline" };
      return q.length >= 4 ? k : { kind: "spline" };
    }
    return q.length >= 6 ? k : { kind: "spline" };
  }

  /**
   * Do the two surfaces meet (nearly) tangentially along these points? There the intersection is ill-conditioned
   * and points worked out on it say little.
   */
  private tangent(a: number, b: number, q: V3[], deg = 8): boolean {
    const c = q.map((p) => Math.abs(dot(this.regions[a].prim.normal1(p), this.regions[b].prim.normal1(p))));
    return median(c) > Math.cos((deg * Math.PI) / 180);
  }
  private analyticPair(a: number, b: number): boolean {
    return a >= 0 && b >= 0 && this.regions[a].kind !== "bspline" && this.regions[b].kind !== "bspline";
  }

  /** The edges of a boundary chain, in the direction asked for. */
  private chainEdges(cid: number, fwd: boolean): Shape[] | null {
    if (this.polyChains.has(cid)) {
      const vids = fwd ? this.chains[cid].verts : [...this.chains[cid].verts].reverse();
      const out: Shape[] = [];
      for (let i = 0; i + 1 < vids.length; i++) {
        const e = this.segEdge(vids[i], vids[i + 1]);
        if (!e) return null;
        out.push(e);
      }
      return out;
    }
    const e = this.edge(cid);
    if (!e) {
      // No curve fits this chain: it is a polyline now.
      if (this.polyChains.has(cid)) return this.chainEdges(cid, fwd);
      return null;
    }
    return [fwd ? e : this.oc.TopoDS.Edge(e.Reversed())];
  }

  private edge(cid: number): Shape | null {
    if (this.edges.has(cid)) return this.edges.get(cid)!;
    const ch = this.chains[cid];
    const vids = ch.verts;
    const pts = this.pts(vids);
    // (A loop through one corner is closed too.)
    const closed = ch.closed || (vids.length > 3 && vids[0] === vids[vids.length - 1]);
    const kind = this.chainKind(ch, pts, closed);
    // If the curve preferred can't be built: a curve through the points themselves.
    const tries: (ChainShape | { kind: "spline_raw" })[] = [kind];
    if (kind.kind === "circle") tries.push({ kind: "spline" });
    if (kind.kind !== "line") tries.push({ kind: "spline_raw" });
    let e: Shape | null = null;
    let used: string = kind.kind;
    let nbsag = 0;
    for (const r of ch.regions) if (r >= 0) nbsag = Math.max(nbsag, this.sag(r));
    const allowed = 3 * nbsag + 10 * this.ctol;
    const [ra, rb] = ch.regions;
    if (kind.kind === "spline" && Math.min(ra, rb) >= 0 && this.regions[ra].prim instanceof Cylinder && this.regions[rb].prim instanceof Cylinder) {
      // Two cylinders: the kernel's own intersection curve, with its place on both surfaces. (A loop through a
      // shared corner is not a free closed chain - its vertex may belong to a third surface - so only ch.closed.)
      const shared = closedCylinderEdge(this.oc, this.surface(ra).surf, this.surface(rb).surf, [(this.regions[ra].prim as Cylinder).a, (this.regions[rb].prim as Cylinder).a], pts, { closed: ch.closed, fitBudget: this.tol, chordBudget: allowed });
      if (shared.edge) {
        this.report.shared_cylinder_edges++;
        this.edges.set(cid, shared.edge);
        this.edgeKind.set(cid, "spline");
        return shared.edge;
      }
    }
    for (const k of tries) {
      try {
        e = this.makeCurveEdge(k, ch, vids, pts, closed);
      } catch {
        e = null;
      }
      // The true edge runs along the mesh boundary, off it by no more than the facets bulge: a curve that wanders
      // further (a spline that overshoots, the wrong arc) is not it.
      if (e && k.kind !== "line" && this.offPolyline(e, pts) > allowed) e = null;
      if (e) {
        used = k.kind;
        break;
      }
    }
    if (!e) {
      this.report.edge_failures++;
      if (vids.length >= 2) {
        // The boundary polyline itself, then.
        this.polyChains.add(cid);
        used = "poly";
      }
    }
    this.edges.set(cid, e);
    this.edgeKind.set(cid, used.replace("_raw", ""));
    return e;
  }

  /** The largest distance from points along an edge to the polyline through pts. */
  private offPolyline(e: Shape, pts: V3[], n = 32): number {
    const c = this.g(new this.oc.BRepAdaptor_Curve(e));
    const u0 = c.FirstParameter();
    const u1 = c.LastParameter();
    let worst = 0;
    for (let i = 0; i < n; i++) {
      const p = c.Value(u0 + ((u1 - u0) * i) / (n - 1));
      const Q: V3 = [p.X(), p.Y(), p.Z()];
      p.delete();
      let best = Infinity;
      for (let j = 0; j + 1 < pts.length; j++) {
        const A = pts[j];
        const d = sub(pts[j + 1], A);
        const L2 = Math.max(dot(d, d), 1e-30);
        const t = Math.min(1, Math.max(0, dot(sub(Q, A), d) / L2));
        best = Math.min(best, norm(sub(Q, add3(A, mul3(d, t)))));
      }
      worst = Math.max(worst, best);
    }
    return worst;
  }

  private makeCurveEdge(kind: ChainShape | { kind: "spline_raw" }, ch: Chain, vids: number[], pts: V3[], closed: boolean): Shape | null {
    const oc = this.oc;
    let v1 = this.vertex(vids[0]);
    let v2 = this.vertex(vids[vids.length - 1]);
    let mk: Shape;
    if (kind.kind === "line") mk = this.g(new oc.BRepBuilderAPI_MakeEdge(v1, v2));
    else if (kind.kind === "circle") {
      const c = kind.c;
      let n = unit(kind.n);
      const R = kind.R;
      // The circle is turned so that the chain runs with its parameter rising (by the turning summed up, which
      // holds for a full loop too, where the start and the middle point are opposite each other).
      let turning = 0;
      for (let i = 0; i + 1 < pts.length; i++) turning += dot(cross(sub(pts[i], c), sub(pts[i + 1], c)), n);
      if (turning < 0) n = mul3(n, -1);
      let xdir: V3;
      if (ch.closed) {
        // A free full circle: its vertex goes on the standard seam of its axis, where full-ring faces about the
        // same axis put theirs, so that everything lines up.
        xdir = this.seamX(n);
        v1 = v2 = new oc.TopoDS_Vertex();
        this.B.MakeVertex(v1, this.P(add3(c, mul3(xdir, R))), this.vtol);
      } else {
        const r0 = sub(pts[0], c);
        xdir = unit([r0[0] - dot(r0, n) * n[0], r0[1] - dot(r0, n) * n[1], r0[2] - dot(r0, n) * n[2]]);
        // The end vertices sit on the circle only as closely as the fit does.
        for (const [vid, vx] of [
          [vids[0], v1],
          [vids[vids.length - 1], v2],
        ] as [number, Shape][]) {
          const d = this.offCircle([this.V[vid]], c, n, R);
          if (d > 10 * this.ctol) return null;
          if (d > 0.5 * oc.BRep_Tool.Tolerance(vx)) this.B.UpdateVertex(vx, 2 * d);
        }
      }
      const circ = this.g(new oc.Geom_Circle(this.g(new oc.gp_Ax2(this.P(c), this.D(n), this.D(xdir))), R));
      mk = this.g(new oc.BRepBuilderAPI_MakeEdge(circ, v1, v2));
    } else {
      let q = closed ? pts.slice(0, -1) : pts;
      if (kind.kind === "spline") q = this.densify(q, ch.regions, closed);
      // Points closer together than the vertex tolerance are dropped (they upset the interpolation).
      const keep = [0];
      for (let i = 1; i < q.length; i++) if (norm(sub(q[i], q[keep[keep.length - 1]])) > 4 * this.vtol) keep.push(i);
      if (!closed && keep[keep.length - 1] !== q.length - 1) keep[keep.length - 1] = q.length - 1;
      q = keep.map((i) => q[i]);
      if (q.length < (closed ? 3 : 2)) return null;
      const arr = this.g(new oc.NCollection_Array1_gp_Pnt(1, q.length));
      q.forEach((p, i) => arr.SetValue(i + 1, this.P(p)));
      const harr = this.g(new oc.NCollection_HArray1_gp_Pnt(arr));
      const itp = this.g(new oc.GeomAPI_Interpolate(harr, closed, 1e-7));
      itp.Perform();
      if (!itp.IsDone()) return null;
      mk = this.g(new oc.BRepBuilderAPI_MakeEdge(itp.Curve(), v1, v2));
    }
    return mk.IsDone() ? mk.Edge() : null;
  }

  // ---------------- surfaces
  /** The kernel's surface of a region and the frame it was set in (one for the whole build: shared by its faces). */
  private surface(ri: number): { surf: Shape; fr: Frame | null } {
    let s = this.surfaces.get(ri);
    if (!s) this.surfaces.set(ri, (s = this.newSurface(ri)));
    return s;
  }

  private newSurface(ri: number): { surf: Shape; fr: Frame | null } {
    const oc = this.oc;
    const reg = this.regions[ri];
    const pr = reg.prim;
    if (pr instanceof BSplineSurf) return { surf: this.g(toOcc(oc, pr)), fr: null };
    const pts = this.pts(this.regionVerts(reg));
    if (pr instanceof Plane) return { surf: new oc.Geom_Plane(this.P(pr.o), this.D(pr.n)), fr: null };
    if (pr instanceof Sphere) {
      const m: V3 = [0, 0, 0];
      for (const p of pts) for (let k = 0; k < 3; k++) m[k] += (p[k] - pr.c[k]) / pts.length;
      const meanN: V3 = norm(m) > 1e-9 ? unit(m) : [0, 0, 1];
      const circ = this.capAxis(ri, meanN, true);
      let ax: V3;
      // A cap or a zone: the axis through the circle that bounds it. Most of a sphere: through its middle. A small
      // patch: the poles away from it.
      if (circ) ax = circ;
      else if (this.coversMostOfSphere(pr, reg)) ax = meanN;
      else ax = perpBasis(meanN)[0];
      const xd = Math.abs(dot(meanN, ax)) < 0.999 ? mul3(unit(cross(ax, cross(meanN, ax))), -1) : this.seamX(ax);
      const fr = this.frame(pr.c, ax, xd);
      return { surf: new oc.Geom_SphericalSurface(this.g(new oc.gp_Ax3(this.P(pr.c), this.D(ax), this.D(fr.X))), pr.r), fr };
    }
    // Surfaces of revolution: the seam on the far side of a partial region; for full rings one seam per axis, so
    // that neighbouring rings line up when sewn.
    const rev = pr as Cylinder | Cone | Torus;
    const a = rev.a;
    const [e1, e2] = perpBasis(a);
    const md: V3 = [0, 0, 0];
    const ang: number[] = [];
    let radMax = 0;
    for (const p of pts) {
      const rel = sub(p, rev.o);
      const z = dot(rel, a);
      const rad: V3 = [rel[0] - z * a[0], rel[1] - z * a[1], rel[2] - z * a[2]];
      for (let k = 0; k < 3; k++) {
        md[k] += rad[k] / pts.length;
        radMax = Math.max(radMax, Math.abs(rad[k]));
      }
      ang.push(Math.atan2(dot(rad, e2), dot(rad, e1)));
    }
    const pin = this.pinnedVertex(ri);
    const full = this.boundaryWindsAxis(ri, rev.o, a) || this.arcRange(ang)[2];
    let xd: V3;
    if (full && pin !== null) {
      // The seam through the corner the loop is pinned at.
      const q = sub(this.V[pin], rev.o);
      xd = unit([q[0] - dot(q, a) * a[0], q[1] - dot(q, a) * a[1], q[2] - dot(q, a) * a[2]]);
    } else if (full) xd = this.seamX(a);
    else xd = norm(md) > 1e-9 * Math.max(1, radMax) ? mul3(unit(md), -1) : e1;
    if (rev instanceof Cylinder) return { surf: new oc.Geom_CylindricalSurface(this.g(new oc.gp_Ax3(this.P(rev.o), this.D(a), this.D(xd))), rev.R), fr: this.frame(rev.o, a, xd) };
    if (rev instanceof Cone) {
      let zref = 0;
      for (const p of pts) zref += dot(sub(p, rev.o), a) / pts.length;
      let rref = (zref - rev.z0) * Math.tan(rev.alpha);
      if (rref <= 1e-6) {
        zref = rev.z0 + 1;
        rref = Math.tan(rev.alpha);
      }
      const O = add3(rev.o, mul3(a, zref));
      const fr = this.frame(O, a, xd);
      fr.ang = rev.alpha;
      return { surf: new oc.Geom_ConicalSurface(this.g(new oc.gp_Ax3(this.P(O), this.D(a), this.D(xd))), rev.alpha, rref), fr };
    }
    let R = rev.R;
    // A horn torus fitted a hair inside-out: snapped (or it reads as a surface of revolution).
    if (R < rev.r && rev.r - R < Math.max(10 * this.ctol, 1e-4 * rev.r)) R = rev.r;
    const fr = this.frame(rev.center, a, xd);
    fr.R = R;
    return { surf: new oc.Geom_ToroidalSurface(this.g(new oc.gp_Ax3(this.P(rev.center), this.D(a), this.D(xd))), R, rev.r), fr };
  }

  private pinnedVertex(ri: number): number | null {
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        const v = this.chains[cid].verts;
        if (!this.chains[cid].closed && v.length > 3 && v[0] === v[v.length - 1]) return v[0];
      }
    return null;
  }

  private capAxis(ri: number, meanN: V3, closedOnly = false): V3 | null {
    let best: V3 | null = null;
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        const ch = this.chains[cid];
        if (closedOnly && !ch.closed) continue;
        const k = fitChain(this.pts(ch.closed ? ch.verts.slice(0, -1) : ch.verts), ch.closed, this.ctol);
        if (k.kind !== "circle") continue;
        let n = unit(k.n);
        if (dot(n, meanN) < 0) n = mul3(n, -1);
        if (!best || dot(n, meanN) > dot(best, meanN)) best = n;
      }
    if (closedOnly) return best;
    return best ?? meanN;
  }

  /** Does the face actually cover the region (and not the rest of the surface)? */
  private insideOk(face: Shape, reg: Region, n = 5): boolean {
    const oc = this.oc;
    const surf = oc.BRep_Tool.Surface(face);
    const byArea = Array.from(reg.tris ?? []).sort((x, y) => this.AF[y] - this.AF[x]);
    const top = byArea.slice(0, Math.max(n * 3, 15));
    // (A few of the biggest triangles, spread evenly through them.)
    const want = Math.min(n, top.length);
    const pick = Array.from({ length: want }, (_, i) => top[Math.floor((i * top.length) / want)]);
    let good = 0;
    for (const t of pick) {
      const proj = this.g(new oc.GeomAPI_ProjectPointOnSurf(this.P(this.TC[t]), surf));
      if (proj.NbPoints() === 0) continue;
      const uv = proj.LowerDistanceParameters();
      const st = this.g(new oc.BRepClass_FaceClassifier(face, this.g(new oc.gp_Pnt2d(uv.U, uv.V)), 1e-6)).State();
      if (st === oc.TopAbs_State.TopAbs_IN || st === oc.TopAbs_State.TopAbs_ON) good++;
    }
    return good >= Math.max(1, Math.floor((pick.length + 1) / 2));
  }

  /** The seam of free rings: along the stock's own cross direction where one is known, else by the axis alone. */
  private seamX(a0: V3): V3 {
    const a = unit(a0);
    const basis = this.report.coupled.stockSeamBasis;
    if (basis) {
      const [primary, secondary] = basis;
      for (const [family, transverse] of [
        [primary, secondary],
        [secondary, primary],
      ])
        if (norm(cross(a, family)) <= 1e-12) return unit([transverse[0] - dot(transverse, a) * a[0], transverse[1] - dot(transverse, a) * a[1], transverse[2] - dot(transverse, a) * a[2]]);
    }
    return Builder.canonX(a);
  }
  /** A seam direction that depends on the axis line only, not on which way along it. */
  static canonX(a0: V3): V3 {
    let a = unit(a0);
    let k = 0;
    if (Math.abs(a[1]) > Math.abs(a[k])) k = 1;
    if (Math.abs(a[2]) > Math.abs(a[k])) k = 2;
    if (a[k] < 0) a = mul3(a, -1);
    return perpBasis(a)[0];
  }
  private frame(O: V3, Z0: V3, X0: V3): Frame {
    const Z = unit(Z0);
    const X = unit([X0[0] - dot(X0, Z) * Z[0], X0[1] - dot(X0, Z) * Z[1], X0[2] - dot(X0, Z) * Z[2]]);
    return { O: [O[0], O[1], O[2]], Z, X, Y: cross(Z, X) };
  }
  private uv(kind: string, fr: Frame, p: V3): [number, number, number] {
    const rel = sub(p, fr.O);
    const x = dot(rel, fr.X);
    const y = dot(rel, fr.Y);
    const z = dot(rel, fr.Z);
    const mod = (v: number) => ((v % TAU) + TAU) % TAU;
    const u = mod(Math.atan2(y, x));
    const rho = Math.hypot(x, y);
    let v: number;
    if (kind === "cylinder") v = z;
    else if (kind === "cone") v = z / Math.cos(fr.ang ?? 0);
    else if (kind === "sphere") v = Math.atan2(z, rho);
    else v = mod(Math.atan2(z, rho - (fr.R ?? 0)));
    return [u, v, rho];
  }

  /** The smallest arc that covers the angles: [start, end, the full turn?] - the end may be over 2π. */
  private arcRange(ang: number[]): [number, number, boolean] {
    let a = ang.map((v) => ((v % TAU) + TAU) % TAU).sort((x, y) => x - y);
    if (a.length > 1) {
      // Angles the same but for rounding are one.
      a = a.filter((v, i) => i === 0 || v - a[i - 1] > 1e-6);
      if (a.length > 1 && a[a.length - 1] - a[0] > TAU - 1e-6) a = a.slice(0, -1);
    }
    if (a.length < 2) return [a[0], a[0], false];
    const gaps = a.map((v, i) => (i + 1 < a.length ? a[i + 1] : a[0] + TAU) - v);
    let k = 0;
    for (let i = 1; i < gaps.length; i++) if (gaps[i] > gaps[k]) k = i;
    if (gaps[k] < 2.5 * median(gaps)) return [0, TAU, true];
    const start = a[(k + 1) % a.length];
    let end = a[k] + (k + 1 < a.length && a[k] < start ? TAU : 0);
    if (end < start) end += TAU;
    return [start, end, false];
  }

  /**
   * A closed boundary of the source that winds round the axis proves the full turn. How densely the vertices sit is
   * not coverage: a full circle sampled unevenly can have a largest gap far over the median one.
   */
  private boundaryWindsAxis(ri: number, origin: V3, axis: V3): boolean {
    const [x, y] = perpBasis(axis);
    for (const loop of this.loops.get(ri) ?? []) {
      const points = this.loopPoints(loop).map((p) => sub(p, origin));
      if (points.length < 3) continue;
      const radial = points.map((p): [number, number] => [dot(p, x), dot(p, y)]);
      // (A pole does not establish going round.)
      if (radial.some((r) => Math.hypot(r[0], r[1]) < 1e-9)) continue;
      const dir = radial.map((r): [number, number] => {
        const l = Math.hypot(r[0], r[1]);
        return [r[0] / l, r[1] / l];
      });
      let turns = 0;
      for (let i = 0; i < dir.length; i++) {
        const f = dir[(i + 1) % dir.length];
        turns += Math.atan2(dir[i][0] * f[1] - dir[i][1] * f[0], dir[i][0] * f[0] + dir[i][1] * f[1]);
      }
      if (Math.abs(turns) > 1.5 * Math.PI) return true;
    }
    return false;
  }

  /** Faces that are rectangles in (u, v) - bands, fillet patches, caps - made from the range of the parameters. */
  private rectFace(ri: number, reg: Region, surf: Shape, fr: Frame): Shape | null {
    const kind = reg.kind;
    const uvs = this.regionVerts(reg).map((v) => this.uv(kind, fr, this.V[v]));
    const periodicV = kind === "torus";
    let v0: number;
    let v1: number;
    if (periodicV) {
      const r = this.arcRange(uvs.map((x) => x[1]));
      if (r[2]) return null;
      [v0, v1] = [r[0], r[1]];
    } else {
      v0 = Math.min(...uvs.map((x) => x[1]));
      v1 = Math.max(...uvs.map((x) => x[1]));
    }
    let [u0, u1, ufull] = this.arcRange(uvs.map((x) => x[0]));
    if (this.boundaryWindsAxis(ri, fr.O, fr.Z)) [u0, u1, ufull] = [0, TAU, true];
    // Every boundary vertex must sit on one of the four lines of constant u or v.
    const bverts = new Set<number>();
    for (const loop of this.loops.get(ri) ?? []) for (const [cid] of loop) for (const v of this.chains[cid].verts) bverts.add(v);
    if (!bverts.size) return null;
    const b = [...bverts].sort((x, y) => x - y).map((v) => this.uv(kind, fr, this.V[v]));
    const tol = 20 * this.ctol;
    const r = reg.prim instanceof Sphere || reg.prim instanceof Torus ? reg.prim.r : 1;
    if (kind === "sphere") {
      // A ring near a pole may be a real opening, not a pole sampled thinly: only an end with no boundary of the
      // source at that latitude is carried on to the pole.
      const lowerRing = b.some((x) => Math.abs(x[1] - v0) * r < tol && x[2] > tol);
      const upperRing = b.some((x) => Math.abs(x[1] - v1) * r < tol && x[2] > tol);
      if (ufull && v1 > Math.PI / 2 - 0.35 && !upperRing) v1 = Math.PI / 2;
      if (ufull && v0 < -Math.PI / 2 + 0.35 && !lowerRing) v0 = -Math.PI / 2;
    }
    const wrap = (d: number) => Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    for (const [bu, bv, brho] of b) {
      const onU = ufull ? false : Math.min(wrap(bu - u0), wrap(bu - u1)) * Math.max(brho, 1e-9) < tol;
      const dv = periodicV ? Math.min(wrap(bv - v0), wrap(bv - v1)) : Math.min(Math.abs(bv - v0), Math.abs(bv - v1));
      const onV = dv * (periodicV || kind === "sphere" ? r : 1) < tol;
      if (!onU && !onV) return null;
    }
    if (periodicV && v1 < v0) v1 += TAU;
    const mf = this.g(new this.oc.BRepBuilderAPI_MakeFace(surf, u0, u1, v0, v1, 1e-7));
    return mf.IsDone() ? mf.Face() : null;
  }

  private wireList(ri: number): Shape[] | null {
    const wires: Shape[] = [];
    for (const loop of this.loops.get(ri) ?? []) {
      const mw = this.g(new this.oc.BRepBuilderAPI_MakeWire());
      for (const [cid, fwd] of loop) {
        const es = this.chainEdges(cid, fwd);
        if (!es) return null;
        for (const e of es) mw.Add(e);
      }
      if (!mw.IsDone()) return null;
      wires.push(mw.Wire());
    }
    return wires;
  }

  /** Rectangle faces can't share these very edges: polyline chains, and loops pinned at a corner. */
  private touchesPoly(ri: number): boolean {
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        const v = this.chains[cid].verts;
        if (this.polyChains.has(cid) || (!this.chains[cid].closed && v[0] === v[v.length - 1])) return true;
      }
    return false;
  }

  private wireFace(surf: Shape, wires: Shape[], prec0?: number): Shape | null {
    const prec = prec0 || this.ctol;
    let face = new this.oc.TopoDS_Face();
    this.B.MakeFace(face, surf, 1e-7);
    for (const w of wires) this.B.Add(face, w);
    // (Wire fixing that leaves the shared edges' 3D geometry and topology alone: see kernel-build/wrappers.)
    face = this.oc.Mesh2CadTools.FixFaceGently(face, prec, 20 * prec);
    if (face.IsNull()) return null;
    // (A general shape fixer would "fix" it by trimming and stretching edges the neighbours share.)
    if (!this.valid(face)) return null;
    return face;
  }

  private coversMostOfSphere(pr: Sphere, reg: Region): boolean {
    // By area: vertices crowd near the poles.
    const m: V3 = [0, 0, 0];
    let w = 0;
    for (const t of reg.tris ?? []) {
      const d = unit(sub(this.TC[t], pr.c));
      for (let k = 0; k < 3; k++) m[k] += d[k] * this.AF[t];
      w += this.AF[t];
    }
    // The directions spread widely: a cap or more.
    return norm(m) / Math.max(w, 1e-300) < 0.6;
  }

  // ---------------- faces
  private regionArea(reg: Region): number {
    let s = 0;
    for (const t of reg.tris ?? []) s += this.AF[t];
    return s;
  }
  private faceArea(f: Shape): number {
    const g = this.g(new this.oc.GProp_GProps());
    this.oc.BRepGProp.SurfaceProperties(f, g, false, false);
    return g.Mass();
  }

  /** The face turned over if its normal disagrees with the mesh. */
  private orient(face: Shape, reg: Region): Shape {
    const oc = this.oc;
    const surf = oc.BRep_Tool.Surface(face);
    let tri = -1;
    for (const t of reg.tris ?? []) if (tri < 0 || this.AF[t] > this.AF[tri]) tri = t;
    if (tri < 0) return face;
    const proj = this.g(new oc.GeomAPI_ProjectPointOnSurf(this.P(this.TC[tri]), surf));
    if (proj.NbPoints() === 0) return face;
    const uv = proj.LowerDistanceParameters();
    const props = this.g(new oc.GeomLProp_SLProps(surf, uv.U, uv.V, 1, 1e-9));
    if (!props.IsNormalDefined()) return face;
    const n = props.Normal();
    let nn: V3 = [n.X(), n.Y(), n.Z()];
    if (face.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED) nn = mul3(nn, -1);
    return dot(nn, this.FN[tri]) < 0 ? oc.TopoDS.Face(face.Reversed()) : face;
  }

  private loopPoints(loop: ChainUse[]): V3[] {
    const out: V3[] = [];
    for (const [cid, fwd] of loop) {
      const v = fwd ? this.chains[cid].verts : [...this.chains[cid].verts].reverse();
      for (let i = 0; i + 1 < v.length; i++) out.push(this.V[v[i]]);
    }
    return out;
  }

  /** A planar face, its outline chosen by area (which holds for holes that touch the outline too). */
  private planeFace(ri: number, reg: Region, surf: Shape): Shape | null {
    const oc = this.oc;
    const loops = this.loops.get(ri) ?? [];
    const wires = this.wireList(ri);
    if (!wires || !wires.length || wires.length !== loops.length) return null;
    const [e1, e2] = perpBasis((reg.prim as Plane).n);
    const areas = loops.map((loop) => {
      const q = this.loopPoints(loop).map((p): [number, number] => [dot(p, e1), dot(p, e2)]);
      let s = 0;
      for (let i = 0; i < q.length; i++) {
        const j = (i + 1) % q.length;
        s += q[i][0] * q[j][1] - q[i][1] * q[j][0];
      }
      return 0.5 * s;
    });
    let k = 0;
    for (let i = 1; i < areas.length; i++) if (Math.abs(areas[i]) > Math.abs(areas[k])) k = i;
    // The outline anticlockwise about the plane's normal, the holes clockwise.
    const oriented = (i: number, ccw: boolean) => (areas[i] > 0 === ccw ? wires[i] : oc.TopoDS.Wire(wires[i].Reversed()));
    const mf = this.g(new oc.BRepBuilderAPI_MakeFace(surf, oriented(k, true), true));
    if (!mf.IsDone()) return null;
    for (let i = 0; i < wires.length; i++) if (i !== k) mf.Add(oriented(i, false));
    if (!mf.IsDone()) return null;
    let f = mf.Face();
    if (!this.valid(f)) {
      f = oc.Mesh2CadTools.FixFaceGently(f, this.ctol, 20 * this.ctol);
      if (f.IsNull() || !this.valid(f)) return null;
    }
    return f;
  }

  /** The face built is sampled and checked to lie on the region's own triangles. */
  private geomOk(face: Shape, ri: number): boolean {
    const oc = this.oc;
    const reg0 = this.regions[ri];
    let base: number;
    if (reg0.prim instanceof BSplineSurf) {
      base = Math.max(5 * reg0.prim.err, 0.02);
      if (this.relaxed) base = Math.max(base, 1.5 * this.bsGap(ri));
    } else base = Math.max(3 * this.sag(ri) + 5 * this.ctol, 0.01);
    // The face's edges are true curves: near them it may stand off the mesh's polygon by the facet bulge of the
    // curved faces beside it.
    let nbSag = 0;
    for (const loop of this.loops.get(ri) ?? []) for (const [cid] of loop) for (const rj of this.chains[cid].regions) if (rj >= 0 && rj !== ri) nbSag = Math.max(nbSag, this.sag(rj));
    base += 1.5 * nbSag;
    // The face's own sampling error is allowed on top.
    const defl = 0.25 * base;
    const thr = base + defl;
    this.g(new oc.BRepMesh_IncrementalMesh(face, defl, false, 0.2, true));
    const loc = this.g(new oc.TopLoc_Location());
    const tri = oc.BRep_Tool.Triangulation(face, loc, 0);
    if (!tri || tri.IsNull?.() || tri.NbTriangles() === 0) {
      // A face can be sound to the checker and still have edges that cross in its own (u, v): it cannot be
      // meshed, so it is not taken. Those edges are made again from the mesh, on this face's true surface, for
      // both faces that share them; if that fails too, the face falls back to its facets.
      const crossings = this.crossingTrimChains(face, ri);
      if (crossings.size) {
        for (const cid of crossings) {
          this.trimRequests.add(cid);
          this.trimSupportOf.set(cid, ri);
        }
        (this.report.trim_boundary_repairs ??= []).push({ region: ri, kind: this.regions[ri].kind, chains: [...crossings].sort((x, y) => x - y) });
      }
      return false;
    }
    const node = (j: number): V3 => {
      const q = tri.Node(j);
      const p: V3 = [q.X(), q.Y(), q.Z()];
      q.delete();
      return p;
    };
    const pts: V3[] = [];
    const nn = tri.NbNodes();
    for (let j = 1; j <= nn; j += Math.max(1, Math.floor(nn / 300))) pts.push(node(j));
    const nt = tri.NbTriangles();
    for (let j = 1; j <= nt; j += Math.max(1, Math.floor(nt / 300))) {
      const t = tri.Triangle(j);
      const [a, b, c] = [node(t.Value(1)), node(t.Value(2)), node(t.Value(3))];
      pts.push([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
    }
    // (One tree for the whole mesh.)
    // (Against the mesh as it came: corners moved onto a repaired edge's surface do not move the reference.)
    this.tree ??= new MeshDistance(this.V0, this.F);
    let worst = 0;
    for (const p of pts) worst = Math.max(worst, this.tree.squared(p));
    return Math.sqrt(worst) <= thr;
  }

  /** The fitted edges of a face's loops that cross another of them in (u, v) - anywhere but at a shared end. */
  private crossingTrimChains(face: Shape, ri: number): Set<number> {
    const oc = this.oc;
    const cands: { cid: number; c: Shape; ends: Shape[] }[] = [];
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        if (this.polyChains.has(cid)) continue;
        const edge = this.edges.get(cid);
        if (!edge) continue;
        try {
          const r = oc.BRep_Tool.CurveOnSurface(edge, face, 0, 0, false);
          const curve = r.returnValue;
          if (!curve || curve.IsNull?.()) continue;
          const t = this.g(new oc.Geom2d_TrimmedCurve(curve, r.First, r.Last, true, true));
          cands.push({ cid, c: t, ends: [this.g(t.Value(r.First)), this.g(t.Value(r.Last))] });
        } catch {
          continue;
        }
      }
    const out = new Set<number>();
    const tol = 1e-7;
    for (let i = 0; i < cands.length; i++)
      for (let j = 0; j < i; j++) {
        const a = cands[i];
        const b = cands[j];
        if (a.cid === b.cid) continue;
        try {
          const hits = this.g(new oc.Geom2dAPI_InterCurveCurve(a.c, b.c, tol));
          let crossed = hits.NbSegments() > 0;
          for (let k = 1; k <= hits.NbPoints() && !crossed; k++) {
            const p = this.g(hits.Point(k));
            const atEnd = (ends: Shape[]) => Math.min(...ends.map((q) => p.Distance(q))) <= tol;
            if (!(atEnd(a.ends) && atEnd(b.ends))) crossed = true;
          }
          if (crossed) {
            out.add(a.cid);
            out.add(b.cid);
          }
        } catch {
          continue;
        }
      }
    return out;
  }

  /**
   * The corners of chains about to be laid on a face's surface are moved onto it - each no farther than the
   * allowance a fitted curve's ends already have (10 × the curve tolerance). A chain that would need more is left a
   * plain polyline.
   */
  private prepareTrimSupport(chains: Set<number>): void {
    const oc = this.oc;
    const budget = 10 * this.ctol;
    for (const cid of [...chains].sort((x, y) => x - y)) {
      const ri = this.trimSupportOf.get(cid);
      if (ri === undefined) continue;
      const { surf } = this.surface(ri);
      const vids = [...new Set(this.chains[cid].verts)];
      const moved: [number, V3][] = [];
      let ok = true;
      for (const vid of vids) {
        const origin = this.trimOrigins.get(vid) ?? this.V[vid];
        const proj = this.g(new oc.GeomAPI_ProjectPointOnSurf(this.P(this.V[vid]), surf));
        if (proj.NbPoints() === 0) {
          ok = false;
          break;
        }
        const uv = proj.LowerDistanceParameters();
        const q = this.g(surf.Value(uv.U, uv.V));
        const after: V3 = [q.X(), q.Y(), q.Z()];
        const move = Math.hypot(after[0] - origin[0], after[1] - origin[1], after[2] - origin[2]);
        if (move > budget + 1e-9) {
          ok = false;
          break;
        }
        moved.push([vid, after]);
      }
      if (!ok) continue;
      for (const [vid, after] of moved) {
        const origin = this.trimOrigins.get(vid) ?? [...this.V[vid]] as V3;
        this.trimOrigins.set(vid, origin);
        const move = Math.hypot(after[0] - origin[0], after[1] - origin[1], after[2] - origin[2]);
        this.V[vid] = after;
        const v = this.vtx.get(vid);
        if (v) this.B.UpdateVertex(v, this.P(after), Math.max(oc.BRep_Tool.Tolerance(v), 2 * move));
        (this.report.trim_vertex_projections ??= []).push({ region: ri, vertex: vid, displacement_mm: move, allowed_mm: budget });
      }
      const v = this.chains[cid].verts;
      for (let i = 0; i + 1 < v.length; i++) {
        const key = `${Math.min(v[i], v[i + 1])},${Math.max(v[i], v[i + 1])}`;
        this.trimSupportEdges.set(key, ri);
        this.segEdges.delete(key);
      }
    }
  }

  /** A mesh segment as a straight line in (u, v) of a region's surface: it cannot overshoot, and lies on the surface. */
  private sourceUvEdge(lo: number, hi: number, ri: number): Shape | null {
    const oc = this.oc;
    const { surf } = this.surface(ri);
    const uv: [number, number][] = [];
    for (const vid of [lo, hi]) {
      const proj = this.g(new oc.GeomAPI_ProjectPointOnSurf(this.P(this.V[vid]), surf));
      if (proj.NbPoints() === 0) return null;
      const p = proj.LowerDistanceParameters();
      uv.push([p.U, p.V]);
    }
    // (Across a periodic seam: the short way round.)
    if (surf.IsUPeriodic()) {
      const T = surf.UPeriod();
      uv[1][0] -= Math.round((uv[1][0] - uv[0][0]) / T) * T;
    }
    if (surf.IsVPeriodic()) {
      const T = surf.VPeriod();
      uv[1][1] -= Math.round((uv[1][1] - uv[0][1]) / T) * T;
    }
    const d = Math.hypot(uv[1][0] - uv[0][0], uv[1][1] - uv[0][1]);
    if (d < 1e-12) return null;
    try {
      const line = this.g(new oc.Geom2d_Line(this.g(new oc.gp_Pnt2d(uv[0][0], uv[0][1])), this.g(new oc.gp_Dir2d(uv[1][0] - uv[0][0], uv[1][1] - uv[0][1]))));
      const seg = this.g(new oc.Geom2d_TrimmedCurve(line, 0, d, true, true));
      const mk = this.g(new oc.BRepBuilderAPI_MakeEdge(seg, surf, this.vertex(lo), this.vertex(hi)));
      if (!mk.IsDone()) return null;
      const e = mk.Edge();
      if (!oc.BRepLib.BuildCurve3d(e, 1e-9)) return null;
      return e;
    } catch {
      return null;
    }
  }

  /** Repaired shared edges, once both faces own them: their two (u, v) curves brought into step with the 3D one. */
  private repairTrimParameters(): void {
    const oc = this.oc;
    const chains = new Set((this.report.trim_boundary_repairs ?? []).flatMap((r) => r.chains));
    for (const cid of [...chains].sort((x, y) => x - y)) {
      if (!this.polyChains.has(cid)) continue;
      const owners = this.chains[cid].regions.filter((r) => r >= 0);
      if (!owners.length) continue;
      const budget = Math.min(...owners.map((r) => Math.max(20 * this.ctol, 2 * this.sag(r) + 10 * this.ctol)));
      for (const edge of this.chainEdges(cid, true) ?? []) {
        const key = this.hash(edge);
        if (this.trimParamDone.has(key)) continue;
        this.trimParamDone.add(key);
        const before = oc.BRep_Tool.Tolerance(edge);
        try {
          this.B.SameParameter(edge, false);
          oc.BRepLib.SameParameter(edge, 1e-7);
        } catch {
          continue;
        }
        const after = oc.BRep_Tool.Tolerance(edge);
        // (Over the allowance: sewing finds the gap and the face falls back to its facets, as any other.)
        (this.report.trim_parameter_repairs ??= []).push({ chain: cid, before_tolerance_mm: before, after_tolerance_mm: after, allowed_tolerance_mm: budget });
      }
    }
  }

  /** An edge's 3D curve, its range and three points on it: enough to notice an edit made in place, and undo it. */
  private edgeGeo(e: Shape): EdgeGeo | null {
    try {
      const got = this.oc.BRep_Tool.Curve(e, 0, 0);
      const c = got.returnValue;
      if (!c || c.IsNull?.()) return null;
      const f = got.First;
      const l = got.Last;
      const at = (u: number): V3 => {
        const p = c.Value(u);
        const q: V3 = [p.X(), p.Y(), p.Z()];
        p.delete();
        return q;
      };
      return { c, f, l, pts: [at(f), at(0.5 * (f + l)), at(l)] };
    } catch {
      return null;
    }
  }

  /** The shared edges whose 3D geometry was edited in place since the snapshot. */
  private geoChanged(): { e: Shape; g: EdgeGeo }[] {
    const out: { e: Shape; g: EdgeGeo }[] = [];
    for (const { e, g } of this.geoSnap) {
      if (!g) continue;
      const now = this.edgeGeo(e);
      if (!now) {
        out.push({ e, g });
        continue;
      }
      let moved = 0;
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) moved = Math.max(moved, Math.abs(now.pts[i][k] - g.pts[i][k]));
      if (moved <= 1e-9) continue;
      // The same curve given new parameters does no harm: the same ends, the old middle still on it.
      const endsSame = Math.max(norm(sub(now.pts[0], g.pts[0])), norm(sub(now.pts[2], g.pts[2]))) <= 1e-7;
      let midOn = false;
      if (endsSame) {
        const pr = this.g(new this.oc.GeomAPI_ProjectPointOnCurve(this.P(g.pts[1]), now.c, now.f, now.l));
        midOn = pr.NbPoints() > 0 && pr.LowerDistance() <= 1e-7;
      }
      if (!(endsSame && midOn)) out.push({ e, g });
    }
    return out;
  }
  private restoreGeo(changed: { e: Shape; g: EdgeGeo }[]): void {
    for (const { e, g } of changed) {
      this.B.UpdateEdge(e, g.c, this.oc.BRep_Tool.Tolerance(e));
      this.B.Range(e, g.f, g.l, false);
    }
  }

  /** The tolerances of the shared vertices and edges an attempt may touch (face fixing inflates them in place). */
  private snapshotTol(ri: number): { s: Shape; tol: number; kind: Shape }[] {
    const E = this.oc.TopAbs_ShapeEnum;
    const snap: { s: Shape; tol: number; kind: Shape }[] = [];
    this.geoSnap = [];
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        const es: (Shape | null | undefined)[] = [];
        if (!this.polyChains.has(cid)) es.push(this.edges.get(cid));
        else {
          const v = this.chains[cid].verts;
          for (let i = 0; i + 1 < v.length; i++) es.push(this.segEdges.get(`${Math.min(v[i], v[i + 1])},${Math.max(v[i], v[i + 1])}`));
        }
        for (const e of es) {
          if (!e) continue;
          snap.push({ s: e, tol: this.oc.BRep_Tool.Tolerance(e), kind: E.TopAbs_EDGE });
          this.geoSnap.push({ e, g: this.edgeGeo(e) });
          this.each(e, E.TopAbs_VERTEX, (s) => {
            const v = this.oc.TopoDS.Vertex(s);
            snap.push({ s: v, tol: this.oc.BRep_Tool.Tolerance(v), kind: E.TopAbs_VERTEX });
          });
        }
      }
    return snap;
  }
  private restoreTol(snap: { s: Shape; tol: number; kind: Shape }[]): void {
    const st = this.g(new this.oc.ShapeFix_ShapeTolerance());
    for (const { s, tol, kind } of snap) st.SetTolerance(s, tol, kind);
  }

  private makeFace(ri: number): [Shape | null, string] {
    const reg = this.regions[ri];
    // The shared edges are there before the snapshot is taken.
    for (const loop of this.loops.get(ri) ?? []) for (const [cid, fwd] of loop) this.chainEdges(cid, fwd);
    const snap = this.snapshotTol(ri);
    let [f, why] = this.makeFaceInner(ri, reg);
    const changed = this.geoChanged();
    if (changed.length) {
      // Building this face bent edges its neighbours share: that is undone, and the face counts as failed.
      this.restoreGeo(changed);
      f = null;
      why = `edited ${changed.length} shared edge(s)`;
    }
    if (f) {
      // A face that only holds together by fattening its (shared) vertices and edges would spoil its neighbours
      // too: it counts as failed.
      const strict = Math.max(20 * this.ctol, 2 * this.sag(ri) + 10 * this.ctol);
      let lim = strict;
      if (reg.kind === "bspline" && this.relaxed)
        // A fitted patch and its neighbours' boundary curves really are apart by up to the neighbouring facets'
        // bulge: the edges need that much tolerance, within reason.
        lim = Math.max(lim, Math.min(Math.max(0.05, 1e-3 * this.m.diag), 1.5 * this.bsGap(ri) + 5 * this.ctol));
      const before = new Map<number, number>();
      for (const { s, tol } of snap) before.set(this.hash(s), tol);
      const mt = this.maxTol(f, before);
      if (strict < mt && mt <= lim) this.relaxedUsed.set(ri, mt);
      else this.relaxedUsed.delete(ri);
      if (mt > lim) {
        f = null;
        why = `tolerance ${mt.toExponential(1)}`;
      }
    }
    // A failed attempt must not leave tolerances inflated.
    if (!f) this.restoreTol(snap);
    return [f, why];
  }

  /** The largest vertex or edge tolerance of a shape, shared ones this face did not change left out. */
  private maxTol(shape: Shape, before: Map<number, number>): number {
    const E = this.oc.TopAbs_ShapeEnum;
    let t = 0;
    for (const [kind, cast] of [
      [E.TopAbs_VERTEX, this.oc.TopoDS.Vertex],
      [E.TopAbs_EDGE, this.oc.TopoDS.Edge],
    ] as [Shape, (s: Shape) => Shape][])
      this.each(shape, kind, (raw) => {
        const s = cast(raw);
        const x = this.oc.BRep_Tool.Tolerance(s);
        const o = before.get(this.hash(s));
        if (o !== undefined && x <= o * 1.0001) return;
        t = Math.max(t, x);
      });
    return t;
  }

  /** The largest distance from a B-spline region's boundary curves to its fitted surface. */
  private bsGap(ri: number): number {
    let gap = this.bsGapCache.get(ri);
    if (gap !== undefined) return gap;
    const oc = this.oc;
    const sas = this.g(new oc.ShapeAnalysis_Surface(this.surface(ri).surf));
    gap = 0;
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        let pts: V3[];
        if (this.polyChains.has(cid)) {
          const vs = this.chains[cid].verts;
          pts = [];
          for (let i = 0; i + 1 < vs.length; i++) for (const t of [0.25, 0.5, 0.75]) pts.push(lerp3(this.V[vs[i]], this.V[vs[i + 1]], t));
        } else {
          const e = this.edges.get(cid);
          if (!e) continue;
          const c = this.g(new oc.BRepAdaptor_Curve(e));
          const a = c.FirstParameter();
          const b = c.LastParameter();
          pts = [];
          for (let i = 0; i < 16; i++) {
            const q = c.Value(a + ((b - a) * i) / 15);
            pts.push([q.X(), q.Y(), q.Z()]);
            q.delete();
          }
        }
        for (const p of pts) {
          const P = this.P(p);
          const uv = sas.ValueOfUV(P, 1e-7);
          uv.delete();
          gap = Math.max(gap, sas.Gap());
        }
      }
    this.bsGapCache.set(ri, gap);
    return gap;
  }

  /** A B-spline region's area on its own surface: its triangles mapped through their corners' (u, v), subdivided. */
  private bsplineArea(reg: Region, pr: BSplineSurf, k = 3): number {
    if (!pr.uv || !pr.vids) return this.regionArea(reg);
    const pos = new Map<number, number>();
    pr.vids.forEach((v, i) => pos.set(v, i));
    const bary: [number, number][] = [];
    const idx = new Map<string, number>();
    for (let i = 0; i <= k; i++)
      for (let j = 0; j <= k - i; j++) {
        idx.set(`${i},${j}`, bary.length);
        bary.push([i / k, j / k]);
      }
    const tri: [number, number, number][] = [];
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k - i; j++) {
        tri.push([idx.get(`${i},${j}`)!, idx.get(`${i + 1},${j}`)!, idx.get(`${i},${j + 1}`)!]);
        if (i + j < k - 1) tri.push([idx.get(`${i + 1},${j}`)!, idx.get(`${i + 1},${j + 1}`)!, idx.get(`${i},${j + 1}`)!]);
      }
    let out = 0;
    for (const t of reg.tris ?? []) {
      const c = this.F[t].map((v) => pos.get(v));
      if (c.some((x) => x === undefined)) return this.regionArea(reg);
      const [a, b, d] = c.map((x) => pr.uv![x!]);
      const X = bary.map(([u, v]) => pr.eval(a[0] * (1 - u - v) + b[0] * u + d[0] * v, a[1] * (1 - u - v) + b[1] * u + d[1] * v));
      for (const [x, y, z] of tri) out += 0.5 * norm(cross(sub(X[y], X[x]), sub(X[z], X[x])));
    }
    return out;
  }

  /**
   * The area the region's outline encloses on its own surface: the facets, finely subdivided and projected onto
   * the surface (a coarse fillet's facets are noticeably smaller than the fillet).
   */
  private trueArea(reg: Region): number {
    if (reg.kind === "plane") return this.regionArea(reg);
    if (reg.prim instanceof BSplineSurf) return this.bsplineArea(reg, reg.prim);
    const k = 4;
    const pr = reg.prim;
    const bary: [number, number][] = [];
    const idx = new Map<string, number>();
    for (let i = 0; i <= k; i++)
      for (let j = 0; j <= k - i; j++) {
        idx.set(`${i},${j}`, bary.length);
        bary.push([i / k, j / k]);
      }
    const tri: [number, number, number][] = [];
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k - i; j++) {
        tri.push([idx.get(`${i},${j}`)!, idx.get(`${i + 1},${j}`)!, idx.get(`${i},${j + 1}`)!]);
        if (i + j < k - 1) tri.push([idx.get(`${i + 1},${j}`)!, idx.get(`${i + 1},${j + 1}`)!, idx.get(`${i},${j + 1}`)!]);
      }
    let out = 0;
    for (const t of reg.tris ?? []) {
      const [a, b, c] = this.F[t].map((v) => this.V[v]);
      const Q = bary.map(([u, v]): V3 => {
        let q: V3 = [a[0] * (1 - u - v) + b[0] * u + c[0] * v, a[1] * (1 - u - v) + b[1] * u + c[1] * v, a[2] * (1 - u - v) + b[2] * u + c[2] * v];
        for (let it = 0; it < 2; it++) q = add3(q, mul3(pr.normal1(q), -pr.dist1(q)));
        return q;
      });
      for (const [x, y, z] of tri) out += 0.5 * norm(cross(sub(Q[y], Q[x]), sub(Q[z], Q[x])));
    }
    return out;
  }

  /** Null if the face built is a faithful version of the region; else what is wrong with it. */
  private faceProblem(f: Shape | null, ri: number, ra: number): string | null {
    if (!f) return "none";
    const reg = this.regions[ri];
    const fa = this.faceArea(f);
    // Boundary curves against their chords: a band along the outline is allowed, and a few per cent.
    const slack = this.edgeSlack(ri);
    if (!(0.95 * ra - slack < fa && fa < 1.05 * ra + slack + 1e-6)) return `area ${fa.toFixed(3)} vs ${ra.toFixed(3)}`;
    if (!this.insideOk(f, reg)) return "inside";
    if (!this.geomOk(f, ri)) return "geom";
    return null;
  }

  /** The area of a thin band along the region's outline (where curve and chord differ). */
  private edgeSlack(ri: number): number {
    let per = 0;
    let sag = 0;
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        const v = this.chains[cid].verts;
        for (let i = 0; i + 1 < v.length; i++) per += norm(sub(this.V[v[i + 1]], this.V[v[i]]));
        for (const rj of this.chains[cid].regions) if (rj >= 0) sag = Math.max(sag, this.sag(rj));
      }
    return per * (2 * sag + 10 * this.ctol);
  }

  /** Narrower than the tolerance: no face to speak of (sewing closes the gap it leaves). */
  private isSliver(ri: number, reg: Region): boolean {
    let per = 0;
    for (const loop of this.loops.get(ri) ?? [])
      for (const [cid] of loop) {
        const v = this.chains[cid].verts;
        for (let i = 0; i + 1 < v.length; i++) per += norm(sub(this.V[v[i + 1]], this.V[v[i]]));
      }
    return per > 0 && (2 * this.regionArea(reg)) / per < 2 * this.ctol;
  }

  private makeFaceInner(ri: number, reg: Region): [Shape | null, string] {
    const oc = this.oc;
    // A closed sphere or torus has no wire between regions: its whole surface is the face, when the region is a
    // closed shell of triangles itself.
    if ((reg.kind === "sphere" || reg.kind === "torus") && !(this.loops.get(ri) ?? []).length) {
      const uses = new Map<string, number>();
      for (const t of reg.tris ?? []) {
        const f = this.F[t];
        for (let k = 0; k < 3; k++) {
          const a = f[k];
          const b = f[(k + 1) % 3];
          const key = a < b ? `${a},${b}` : `${b},${a}`;
          uses.set(key, (uses.get(key) ?? 0) + 1);
        }
      }
      if (uses.size && [...uses.values()].every((n) => n === 2)) {
        const natural = this.g(new oc.BRepBuilderAPI_MakeFace(this.surface(ri).surf, this.ctol));
        if (natural.IsDone()) {
          const face = natural.Face();
          if (this.faceProblem(face, ri, this.trueArea(reg)) === null && this.valid(face)) {
            this.report.natural_closed_support_faces++;
            return [this.orient(face, reg), "ok"];
          }
        }
      }
    }
    if (this.isSliver(ri, reg)) return [null, "sliver"];
    const { surf, fr } = this.surface(ri);
    const ra = this.trueArea(reg);
    const why: string[] = [];
    if (fr && !this.touchesPoly(ri)) {
      let f: Shape | null = null;
      try {
        f = this.rectFace(ri, reg, surf, fr);
      } catch {
        f = null;
      }
      if (f) {
        const p = this.faceProblem(f, ri, ra);
        if (p === null && this.valid(f)) {
          this.report.rect_faces++;
          return [this.orient(f, reg), "ok"];
        }
        why.push(`rect:${p ?? "invalid"}`);
      }
    }
    if (reg.kind === "plane") {
      let f: Shape | null = null;
      try {
        f = this.planeFace(ri, reg, surf);
      } catch {
        f = null;
      }
      const p = this.faceProblem(f, ri, ra);
      if (p === null) return [this.orient(f, reg), "ok"];
      why.push(`plane:${p}`);
    }
    const wires = this.wireList(ri);
    if (!wires || !wires.length) return [null, [...why, "wire"].join(" ")];
    const prec = reg.prim instanceof BSplineSurf ? Math.max(this.ctol, 2 * reg.prim.err) : undefined;
    let f = this.wireFace(surf, wires, prec);
    const p = this.faceProblem(f, ri, ra);
    if (p !== null) {
      // The wires may describe the other side of the surface: turned round and tried again.
      const f2 = this.wireFace(
        surf,
        wires.map((w) => oc.TopoDS.Wire(w.Reversed())),
        prec,
      );
      const p2 = this.faceProblem(f2, ri, ra);
      if (p2 === null) f = f2;
      else return [null, [...why, `wire:${p}`, `flip:${p2}`].join(" ")];
    }
    return [this.orient(f, reg), "ok"];
  }

  /** The fallback: one flat face per triangle, every edge shared, so the solid still closes. */
  private facetFaces(reg: Region): Shape[] {
    const oc = this.oc;
    const out: Shape[] = [];
    for (const t of reg.tris ?? []) {
      const [a, b, c] = this.F[t];
      const es = [this.segEdge(a, b), this.segEdge(b, c), this.segEdge(c, a)];
      if (es.some((e) => !e)) continue;
      const mw = this.g(new oc.BRepBuilderAPI_MakeWire());
      for (const e of es) mw.Add(e);
      if (!mw.IsDone()) continue;
      // An explicit plane from the mesh's own outward normal (needle triangles fool the face maker).
      const [pa, pb, pc] = [this.V[a], this.V[b], this.V[c]];
      let n = cross(sub(pb, pa), sub(pc, pa));
      const ed = [sub(pb, pa), sub(pc, pb), sub(pa, pc)];
      let k = 0;
      for (let i = 1; i < 3; i++) if (norm(ed[i]) > norm(ed[k])) k = i;
      const longest = norm(ed[k]);
      const height = norm(n) / Math.max(longest, 1e-30);
      // Thinner than the tolerance: the sewing closes it.
      if (height < 2 * this.ctol) continue;
      const needle = height < 10 * this.ctol;
      if (needle) {
        // Its own normal is noise: the surrounding facets' normal is taken, square to the long edge.
        this.vertexFaces ??= this.buildVertexFaces();
        let nn: V3 = [0, 0, 0];
        for (const v of [a, b, c]) for (const f of this.vertexFaces[v]) nn = add3(nn, mul3(this.FN[f], this.AF[f]));
        const dd = unit(ed[k]);
        nn = [nn[0] - dot(nn, dd) * dd[0], nn[1] - dot(nn, dd) * dd[1], nn[2] - dot(nn, dd) * dd[2]];
        if (norm(nn) < 1e-12) continue;
        // The side the wire's own winding gives is kept, or the face comes out inside-out.
        n = dot(nn, n) >= 0 ? unit(nn) : mul3(unit(nn), -1);
      } else n = unit(n);
      const mid: V3 = [(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3];
      const pln = this.g(new oc.gp_Pln(this.g(new oc.gp_Ax3(this.P(mid), this.D(n), this.D(unit(ed[k]))))));
      const mf = this.g(new oc.BRepBuilderAPI_MakeFace(pln, mw.Wire(), true));
      if (!mf.IsDone()) continue;
      let f = mf.Face();
      if (needle && !this.valid(f)) {
        const sff = this.g(new oc.ShapeFix_Face(f));
        sff.SetPrecision(Math.max(2 * height, this.ctol));
        sff.SetMaxTolerance(Math.max(4 * height, 20 * this.ctol));
        sff.Perform();
        f = sff.Face();
        if (f.IsNull()) continue;
        // The fix collapsed it: the sliver is left to the sewing.
        if (this.count(f, oc.TopAbs_ShapeEnum.TopAbs_EDGE) < 3) continue;
      }
      out.push(f);
    }
    return out;
  }
  private buildVertexFaces(): number[][] {
    const vf: number[][] = this.V.map(() => []);
    this.F.forEach((f, t) => {
      for (const v of f) vf[v].push(t);
    });
    return vf;
  }

  // ---------------- main
  /** The solid (or the best shape that could be made: see report.solid). */
  build(): Shape {
    const emit = this.o.progress ?? (() => {});
    emit("build_boundaries", "Extracting shared boundary chains");
    const diag = this.m.diag;
    this.ctol = Math.max(this.tol, 1e-6 * diag);
    this.vtol = Math.max(1e-5, 1e-6 * diag);
    this.sewSteps ??= [10 * this.ctol, 40 * this.ctol];
    const triRegion = new Int32Array(this.F.length).fill(-1);
    this.regions.forEach((r, i) => {
      for (const t of r.tris ?? []) triRegion[t] = i;
    });
    const b = boundaryChains(this.F, triRegion, this.V.length);
    this.chains = b.chains;
    this.loops = b.loops;
    this.vtx = new Map();
    this.edges = new Map();
    this.edgeKind = new Map();
    this.segEdges = new Map();
    this.polyChains = new Set();
    this.V0 = this.V.map((p) => [...p] as V3);
    this.tree = null;
    this.trimRequests = new Set();
    this.trimSupportOf = new Map();
    this.trimSupportEdges = new Map();
    this.trimOrigins = new Map();
    this.trimParamDone = new Set();
    const chainsOf = new Map<number, Set<number>>();
    for (const [ri, loops] of this.loops) for (const loop of loops) for (const [cid] of loop) (chainsOf.get(ri) ?? chainsOf.set(ri, new Set()).get(ri)!).add(cid);
    const regionsOfChain = new Map<number, Set<number>>();
    for (const [ri, cs] of chainsOf) for (const cid of cs) (regionsOfChain.get(cid) ?? regionsOfChain.set(cid, new Set()).get(cid)!).add(ri);
    const built = new Map<number, Shape>();
    const failed = new Set<number>();
    const whyFailed = new Map<number, string>();
    const facetCache = new Map<number, Shape[]>();

    /** Faces built for `todo`; a failure turns its chains into shared polylines, and the neighbours are built again. */
    const settle = (todo0: number[]): void => {
      let todo = todo0;
      for (let round = 0; round < 8; round++) {
        for (const ri of todo) {
          if (failed.has(ri)) continue;
          this.check();
          const [f, why] = this.makeFace(ri);
          if (!f) {
            // (Its edges crossed in its own (u, v) and are being made again on its surface: tried again, not given up.)
            const asked = [...(chainsOf.get(ri) ?? [])].some((cid) => this.trimRequests.has(cid));
            if (!asked) {
              failed.add(ri);
              whyFailed.set(ri, why);
            }
            built.delete(ri);
          } else built.set(ri, f);
        }
        const newPoly = new Set<number>();
        for (const ri of failed) for (const cid of chainsOf.get(ri) ?? []) if (!this.polyChains.has(cid)) newPoly.add(cid);
        for (const cid of this.trimRequests) if (!this.polyChains.has(cid)) newPoly.add(cid);
        this.trimRequests.clear();
        if (!newPoly.size) return;
        this.prepareTrimSupport(newPoly);
        const next = new Set<number>();
        for (const cid of newPoly) {
          this.polyChains.add(cid);
          this.edges.delete(cid);
          for (const rj of regionsOfChain.get(cid) ?? []) if (!failed.has(rj)) next.add(rj);
          // (A region whose own crossing asked for it is built again too.)
          const own = this.trimSupportOf.get(cid);
          if (own !== undefined && !failed.has(own)) next.add(own);
        }
        todo = [...next].sort((x, y) => x - y);
      }
      // (Rounds used up with a face still waiting on a repair: it falls back to its facets.)
      this.regions.forEach((_, ri) => {
        if (!built.has(ri) && !failed.has(ri)) {
          failed.add(ri);
          whyFailed.set(ri, "trim repair");
        }
      });
    };

    emit("build_edges", `Constructing ${this.chains.length} shared boundary curves`);
    // Every boundary curve (or polyline) is decided up front.
    for (let cid = 0; cid < this.chains.length; cid++) this.edge(cid);
    emit("build_faces", `Constructing ${this.regions.length} BRep faces`);
    settle(this.regions.map((_, i) => i));
    // Assembled; faces that still own open edges after sewing fall back to facets, and it is tried again.
    let shape: Shape = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      this.check();
      this.repairTrimParameters();
      emit("build_sew", `Assembling and sewing BRep, pass ${attempt + 1}`);
      const faces: Shape[] = [];
      const owners: number[] = [];
      this.regions.forEach((reg, ri) => {
        let fs: Shape[];
        if (failed.has(ri)) {
          if (!facetCache.has(ri)) facetCache.set(ri, this.facetFaces(reg));
          fs = facetCache.get(ri)!;
        } else fs = [built.get(ri)];
        for (const f of fs) {
          // Faces smaller than the sewing tolerance only confuse it; it closes their gap.
          if (this.faceArea(f) <= (2 * this.ctol) ** 2) continue;
          faces.push(f);
          owners.push(ri);
        }
      });
      const [result, todo] = this.assemble(faces, owners);
      shape = result;
      const newly = new Set<number>();
      // The region preferred first; ones that are facets already are passed over.
      for (const cands of todo)
        for (const r of cands)
          if (!failed.has(r)) {
            newly.add(r);
            break;
          }
      this.report.seam_rounds = attempt;
      if (!newly.size && this.report.solid === false) {
        // Nothing left to point at: the loosely toleranced B-spline faces are the usual suspects - the loosest
        // half of them made facets, and it is tried again.
        const loose = [...this.relaxedUsed.keys()].filter((r) => !failed.has(r)).sort((x, y) => this.relaxedUsed.get(y)! - this.relaxedUsed.get(x)!);
        for (const r of loose.slice(0, Math.max(1, Math.ceil(loose.length / 2)))) newly.add(r);
      }
      if (!newly.size) break;
      for (const r of newly) {
        failed.add(r);
        whyFailed.set(r, "seam");
        built.delete(r);
      }
      settle([]);
    }
    this.regions.forEach((reg, ri) => {
      if (failed.has(ri)) {
        this.report.faces_fallback++;
        this.report.fallback_regions.push({ region: ri, kind: reg.kind, why: whyFailed.get(ri) ?? "", tris: reg.tris?.length ?? 0 });
      } else this.report.faces_ok++;
    });
    this.report.polyline_chains = this.polyChains.size;
    this.report.edges = {};
    for (const k of this.edgeKind.values()) this.report.edges[k] = (this.report.edges[k] ?? 0) + 1;
    return shape;
  }

  private freeEdges(shape: Shape): number {
    const E = this.oc.TopAbs_ShapeEnum;
    const fb = this.g(new this.oc.ShapeAnalysis_FreeBounds(shape, 1e-3, false, false));
    return this.count(fb.GetClosedWires(), E.TopAbs_EDGE) + this.count(fb.GetOpenWires(), E.TopAbs_EDGE);
  }

  /** Neighbouring faces on the same surface (flat fallback facets, say) made one; kept only if still valid. */
  private unify(solid: Shape): Shape {
    const oc = this.oc;
    const E = oc.TopAbs_ShapeEnum;
    let res: Shape;
    try {
      const u = this.g(new oc.ShapeUpgrade_UnifySameDomain(solid, true, true, false));
      u.SetLinearTolerance(this.ctol);
      u.Build();
      res = u.Shape();
    } catch {
      return solid;
    }
    if (res.IsNull() || !this.valid(res) || this.freeEdges(res) !== 0) return solid;
    this.report.faces_after_merge = this.count(res, E.TopAbs_FACE);
    if (!this.count(res, E.TopAbs_SHELL)) return solid;
    let out: Shape = solid;
    let first = true;
    this.each(res, E.TopAbs_SOLID, (s) => {
      if (first) out = oc.TopoDS.Solid(s);
      first = false;
    });
    return out;
  }

  private ownersMap(sew: Shape, shape: Shape, faces: Shape[], owners: number[]): { fidx: Shape; regOf: Map<number, number> } {
    const oc = this.oc;
    const fidx = this.g(new oc.NCollection_IndexedMap_TopoDS_Shape_TopTools_ShapeMapHasher());
    oc.TopExp.MapShapes(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, fidx);
    const regOf = new Map<number, number>();
    faces.forEach((f, i) => {
      const g = sew.IsModified(f) ? sew.Modified(f) : f;
      const k = fidx.FindIndex(g);
      if (k) regOf.set(k, owners[i]);
    });
    return { fidx, regOf };
  }

  /**
   * The regions to demote for the open edges left after sewing.
   *
   * An open edge has a partner across the gap (usually an open edge of the neighbouring face); of the two faces
   * only the smaller is demoted, so a big face is not thrown away for a tiny neighbour's sake. Edges with no
   * partner demote their own face.
   */
  private openOwners(sew: Shape, shape: Shape, faces: Shape[], owners: number[]): number[][] {
    const oc = this.oc;
    const E = oc.TopAbs_ShapeEnum;
    const { fidx, regOf } = this.ownersMap(sew, shape, faces, owners);
    const emap = this.g(new oc.NCollection_IndexedDataMap_TopoDS_Shape_NCollection_List_TopoDS_Shape_TopTools_ShapeMapHasher());
    oc.TopExp.MapShapesAndAncestors(shape, E.TopAbs_EDGE, E.TopAbs_FACE, emap);
    const open: { r: number; pts: V3[] }[] = [];
    for (let i = 1; i <= emap.Extent(); i++) {
      const fl = emap.FindFromIndex(i);
      const e = oc.TopoDS.Edge(emap.FindKey(i));
      if (fl.Size() !== 1 || oc.BRep_Tool.Degenerated(e)) continue;
      const r = regOf.get(fidx.FindIndex(fl.First()));
      if (r === undefined) continue;
      const c = this.g(new oc.BRepAdaptor_Curve(e));
      const u0 = c.FirstParameter();
      const u1 = c.LastParameter();
      const pts: V3[] = [];
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const p = c.Value(u0 + t * (u1 - u0));
        pts.push([p.X(), p.Y(), p.Z()]);
        p.delete();
      }
      open.push({ r, pts });
    }
    if (!open.length) return [];
    const area = new Map<number, number>();
    for (const { r } of open) if (!area.has(r)) area.set(r, this.regionArea(this.regions[r]));
    const out = new Map<string, number[]>();
    for (const { r, pts } of open) {
      // The nearest sample of another region's open edge, for each of this edge's samples.
      const votes = new Map<number, number>();
      for (const q of pts) for (const other of open) if (other.r !== r) for (const p of other.pts) if (norm(sub(p, q)) <= 0.25) votes.set(other.r, (votes.get(other.r) ?? 0) + 1);
      let pair: number[];
      if (!votes.size) pair = [r];
      else {
        let rj = -1;
        for (const [k, n] of votes) if (rj < 0 || n > votes.get(rj)!) rj = k;
        pair = area.get(r)! <= area.get(rj)! ? [r, rj] : [rj, r];
      }
      out.set(pair.join(","), pair);
    }
    return [...out.values()];
  }

  /** The regions whose (sewn) faces the validity checker objects to. */
  private badOwners(sew: Shape, shape: Shape, faces: Shape[], owners: number[]): number[][] {
    const { fidx, regOf } = this.ownersMap(sew, shape, faces, owners);
    const an = this.g(new this.oc.BRepCheck_Analyzer(shape, true, false, false));
    const out: number[][] = [];
    for (let k = 1; k <= fidx.Extent(); k++) {
      if (an.IsValid(fidx.FindKey(k))) continue;
      const r = regOf.get(k);
      if (r !== undefined) out.push([r]);
    }
    return out;
  }

  private sew(faces: Shape[], tol: number): { sew: Shape; shape: Shape; free: number } {
    const sew = this.g(new this.oc.BRepBuilderAPI_Sewing(tol, true, true, true, false));
    for (const f of faces) sew.Add(f);
    sew.Perform();
    const shape = sew.SewedShape();
    return { sew, shape, free: this.freeEdges(shape) };
  }

  /**
   * The faces sewn into solids: the shape, and the regions to demote to facets before it is tried again.
   *
   * Faces share their edges, so sewing only has to close gaps the size of the fit. A tight sewing is tried first,
   * then a somewhat looser one; a result is taken only if it closes into valid solids. Otherwise the faces with
   * open edges (or that the checker rejects) are handed back, for the caller to replace by facets - a wide sewing
   * tolerance would mangle small features.
   */
  private assemble(faces: Shape[], owners: number[]): [Shape, number[][]] {
    const oc = this.oc;
    const comp = new oc.TopoDS_Compound();
    this.B.MakeCompound(comp);
    for (const f of faces) this.B.Add(comp, f);
    const diag = this.m.diag;
    const cap = Math.max(0.02, 2e-4 * diag);
    this.g(new oc.ShapeFix_ShapeTolerance()).LimitTolerance(comp, 1e-7, cap, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    const tols = [...new Set(this.sewSteps!.map((t) => Math.min(t, cap)))].sort((a, b) => a - b);
    let first: { sew: Shape; shape: Shape; free: number; tol: number } | null = null;
    let closed: { result: Shape; tol: number } | null = null;
    const todo: number[][] = [];
    for (const tol of tols) {
      const s = this.sew(faces, tol);
      first ??= { ...s, tol };
      if (s.free !== 0) continue;
      // (A shell that is nearly closed can still come out right: the shell fixer has the last word.)
      const [result, ok] = this.solidify(s.shape, 0, owners, diag);
      if (ok) {
        this.report.sew_tol = tol;
        this.report.free_edges = 0;
        return [result, []];
      }
      try {
        todo.push(...this.badOwners(s.sew, result, faces, owners));
      } catch {
        // (The bad faces could not be traced back to regions.)
      }
      closed = { result, tol };
    }
    const f = first!;
    if (f.free) {
      try {
        todo.push(...this.openOwners(f.sew, f.shape, faces, owners));
      } catch {
        // (The open edges could not be traced back to regions.)
      }
    }
    if (f.free && closed) {
      // Closed (with a few bad faces) beats open: handed back if nothing else works out.
      this.report.sew_tol = closed.tol;
      this.report.free_edges = 0;
      return [closed.result, todo];
    }
    this.report.sew_tol = f.tol;
    this.report.free_edges = f.free;
    const [result] = this.solidify(f.shape, f.free, owners, diag);
    return [result, todo];
  }

  /** Shells made solids (a compound when there are several bodies): the shape, and whether it is valid and closed. */
  private solidify(shape: Shape, free: number, owners: number[], diag: number): [Shape, boolean] {
    const oc = this.oc;
    const E = oc.TopAbs_ShapeEnum;
    const shells: Shape[] = [];
    this.each(shape, E.TopAbs_SHELL, (raw) => {
      const sh = oc.TopoDS.Shell(raw);
      // Scraps of no area that the sewing leaves behind are dropped.
      if (Math.abs(this.faceArea(sh)) > 1e-6 * diag * diag) shells.push(sh);
    });
    // The sewing may give back a single closed face as it is, with no shell round it: only faces with no free
    // boundary are wrapped; ordinary open faces cannot be made a solid of this way.
    if (!shells.length && this.report.natural_closed_support_faces)
      this.each(shape, E.TopAbs_FACE, (raw) => {
        const face = oc.TopoDS.Face(raw);
        if (this.freeEdges(face) !== 0) return;
        const shell = new oc.TopoDS_Shell();
        this.B.MakeShell(shell);
        this.B.Add(shell, face);
        shell.Closed(true);
        shells.push(shell);
      });
    this.report.shells = shells.length;
    if (!shells.length) {
      this.report.solid = false;
      return [shape, false];
    }
    let solids: Shape[] = [];
    for (const sh of shells) {
      const sfs = this.g(new oc.ShapeFix_Shell(sh));
      sfs.Perform();
      const ms = this.g(new oc.BRepBuilderAPI_MakeSolid(sfs.Shell()));
      if (!ms.IsDone()) {
        this.report.solid = false;
        return [shape, false];
      }
      const sol = this.g(new oc.ShapeFix_Solid(ms.Solid()));
      sol.Perform();
      let solid = sol.Solid();
      if (solid.IsNull()) solid = ms.Solid();
      const g = this.g(new oc.GProp_GProps());
      oc.BRepGProp.VolumeProperties(solid, g, false, false, false);
      if (g.Mass() < 0) solid = solid.Reversed();
      solids.push(solid);
    }
    const multiFacets = new Set(owners).size < owners.length;
    if (free === 0 && multiFacets) solids = solids.map((s) => this.unify(s));
    let result: Shape;
    if (solids.length === 1) result = solids[0];
    else {
      // Several separate bodies (parts printed in place, say).
      result = new oc.TopoDS_Compound();
      this.B.MakeCompound(result);
      for (const s of solids) this.B.Add(result, s);
    }
    this.report.bodies = solids.length;
    const ok = free === 0 && this.valid(result);
    this.report.solid = ok;
    return [result, ok];
  }
}

interface EdgeGeo {
  c: Shape;
  f: number;
  l: number;
  pts: [V3, V3, V3];
}
