// A mesh made a solid, start to finish: the triangles split into regions that lie on one surface each
// (./segment), the regions made faces on those surfaces and sewn (./brep), and the solid handed back as the
// geometry kernel's own text, with what there is to say of it. Runs in a worker of its own (./worker).

import { buildMesh } from "./mesh";
import { Cancelled, Segmenter, flagUnresolved } from "./segment";
import { Builder } from "./brep";
import { makeFreeform } from "./freeform";
import { cutThread, findThreads, type ThreadCut } from "./thread";
import type { Mesh } from "./mesh";
import type { Region } from "./segment";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OC = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Shape = any;

export interface MeshSolidOptions {
  /**
   * How far the mesh's points may be from the surfaces found, in the mesh's units. Unset: found from the mesh
   * itself, 1e-4 of its size at most - under the bulge of its own strips, or a round face reads as flat strips
   * (which, within a wider tolerance, it is).
   */
  tol?: number;
  /** The stage the work is at (a key), in words, and how far along it all is (0 to 1). */
  progress?: (stage: string, message: string, done: number) => void;
  cancelled?: () => boolean;
  /** Smooth B-spline faces for regions no plane, cylinder, cone, sphere or torus fits (default on); off, they stay flat facets. */
  freeform?: boolean;
  /** Threads found on shanks made plain round faces, to be cut again by the app's Thread step (default on). */
  threads?: boolean;
}

/** A thread found and taken out of the mesh: the round face put in its place, for a Thread step to cut it again. */
export interface MeshThread {
  pitch: number;
  left: boolean;
  /** The standard size it matches ("M10"), if any. */
  spec?: string;
  /** The round face's diameter and length. */
  diameter: number;
  length: number;
  /** The face, as the app refers to a face: its middle, the normal there, its area. */
  face: { center: [number, number, number]; normal: [number, number, number]; area: number };
}

export interface MeshSolidReport {
  triangles: number;
  /** The tolerance used. */
  tol: number;
  /** The mesh's own size (its box's diagonal). */
  size: number;
  /** Faces of the solid by the kind of surface: plane, cylinder, cone, sphere, torus, freeform, other. */
  faces: Record<string, number>;
  /** Regions no true surface could be made a face of: left as their flat triangles (how many regions, how many triangles). */
  facetRegions: number;
  facetTriangles: number;
  /** A closed, valid solid (or several). */
  closed: boolean;
  bodies: number;
  /** The farthest any point of the mesh is from the surface it was put on. */
  maxDeviation: number;
  volume: number;
  meshVolume: number;
  ms: number;
  /** Threads made plain round faces (cut again by Thread steps), and those found but left as they were (why). */
  threads?: MeshThread[];
  threadsLeft?: string[];
}

/** Where each stage starts on the way from 0 to 1 (the split takes most of the time). */
const AT: Record<string, number> = { mesh: 0, threads: 0.02, segment_axes: 0.03, segment_pass1: 0.06, segment_pass2: 0.45, segment_cleanup: 0.62, freeform: 0.66, build_boundaries: 0.7, build_edges: 0.72, build_faces: 0.76, build_sew: 0.9, check: 0.97 };

/** The widest tolerance taken when none is given: 1e-4 of the mesh's size. */
export const widestTolerance = (size: number): number => 1e-4 * size;

/**
 * `tris`: nine numbers a triangle. Gives the solid as text (the kernel's own form of a shape: what an import step
 * of format "brep" holds) and the report. Throws Cancelled if called off, an Error with words if there is no
 * solid to give.
 */
export function meshToSolid(oc: OC, tris: ArrayLike<number>, o: MeshSolidOptions = {}): { brep: string; report: MeshSolidReport } {
  const t0 = Date.now();
  // (A second round of smooth faces and building comes after the first: progress never goes back for it.)
  let reached = 0;
  const say = (stage: string, message: string) => {
    reached = Math.max(reached, AT[stage] ?? 0);
    o.progress?.(stage, message, reached);
  };
  say("mesh", "Reading the mesh");
  const m0 = buildMesh(tris);
  if (m0.F.length < 4) throw new Error("This mesh has too few triangles to make a solid of");
  if (!m0.watertight) throw new Error("This mesh is not closed (it has holes or loose edges): repair it first");
  // Threads taken out first: a plain round shank in their place (put in below), cut again by the app.
  let m: Mesh = m0;
  const cuts: ThreadCut[] = [];
  const threadsLeft: string[] = [];
  if (o.threads !== false) {
    say("threads", "Looking for threads");
    for (const t of findThreads(m0, o.cancelled)) {
      if (o.cancelled?.()) throw new Cancelled();
      const r = cutThread(m, t);
      const next = "why" in r ? null : buildMesh(r.tris);
      if ("why" in r || !next || !next.watertight) {
        threadsLeft.push("why" in r ? r.why : "the cut is not clean");
        continue;
      }
      m = next;
      cuts.push(r.cut);
    }
  }
  const seg = new Segmenter(m, { ...(o.tol && o.tol > 0 ? { tol: o.tol } : {}), progress: say, cancelled: o.cancelled });
  let regions = flagUnresolved(seg, seg.run());
  const ff = o.freeform !== false;
  const smooth = (rs: Region[], extra: Iterable<number> = []): Region[] => {
    say("freeform", "Fitting smooth surfaces to the rest");
    const out = makeFreeform(seg, rs, extra, o.cancelled);
    if (o.cancelled?.()) throw new Cancelled();
    return out === rs ? rs : flagUnresolved(seg, out);
  };
  if (ff) regions = smooth(regions);
  // B-spline faces may carry the edge tolerance they need; if the solid then won't close cleanly, it is built
  // again with the strict rule (those faces fall back to facets instead).
  const build = (rs: Region[]): { b: Builder; shape: Shape } => {
    const b1 = new Builder(oc, m, rs, seg.tol, { progress: say, cancelled: o.cancelled });
    let s1: Shape;
    try {
      s1 = b1.build();
    } catch (e) {
      b1.dispose();
      throw e;
    }
    if (b1.report.solid || !rs.some((r) => r.kind === "bspline")) return { b: b1, shape: s1 };
    const b2 = new Builder(oc, m, rs, seg.tol, { progress: say, cancelled: o.cancelled, relaxed: false });
    let s2: Shape;
    try {
      s2 = b2.build();
    } catch (e) {
      b1.dispose();
      b2.dispose();
      throw e;
    }
    if (b2.report.solid || b2.report.faces_fallback <= b1.report.faces_fallback) {
      b1.dispose();
      return { b: b2, shape: s2 };
    }
    b2.dispose();
    return { b: b1, shape: s1 };
  };
  let { b, shape } = build(regions);
  if (ff && b.report.faces_fallback) {
    // Regions the builder could not make faces of are usually made-up fits on a smooth blend: they (with their
    // tiny neighbours) go to the B-spline fitter, and it is built again.
    const failedRegions = new Set(b.report.fallback_regions.map((r) => r.region));
    const next = smooth(regions, failedRegions);
    if (next !== regions) {
      let second: { b: Builder; shape: Shape } | null = null;
      try {
        second = build(next);
      } catch (e) {
        if (e instanceof Cancelled) {
          b.dispose();
          throw e;
        }
      }
      // A closed solid first, then fewer faces left as facets.
      const key = (x: Builder) => [x.report.solid ? 0 : 1, x.report.faces_fallback];
      if (second) {
        const [k1, k2] = [key(second.b), key(b)];
        if (k1[0] < k2[0] || (k1[0] === k2[0] && k1[1] <= k2[1])) {
          b.dispose();
          ({ b, shape } = second);
          regions = next;
        } else second.b.dispose();
      }
    }
  }
  const threads: MeshThread[] = [];
  if (cuts.length) {
    const made = putShanks(oc, shape, cuts);
    if (!made) {
      // (Could not be put back: made without taking the threads out, then - slower, but a whole solid.)
      b.dispose();
      return meshToSolid(oc, tris, { ...o, threads: false });
    }
    shape = made.shape;
    threads.push(...made.threads);
  }
  try {
    say("check", "Checking the solid");
    if (!shape || shape.IsNull()) throw new Error("No solid could be made of this mesh");
    const E = oc.TopAbs_ShapeEnum;
    const T = oc.GeomAbs_SurfaceType;
    const names: [unknown, string][] = [
      [T.GeomAbs_Plane, "plane"],
      [T.GeomAbs_Cylinder, "cylinder"],
      [T.GeomAbs_Cone, "cone"],
      [T.GeomAbs_Sphere, "sphere"],
      [T.GeomAbs_Torus, "torus"],
      [T.GeomAbs_BSplineSurface, "freeform"],
    ];
    const faces: Record<string, number> = {};
    const ex = new oc.TopExp_Explorer(shape, E.TopAbs_FACE, E.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) {
      const ad = new oc.BRepAdaptor_Surface(oc.TopoDS.Face(ex.Current()), false);
      const t = ad.GetType();
      const name = names.find(([k]) => k === t)?.[1] ?? "other";
      faces[name] = (faces[name] ?? 0) + 1;
      ad.delete();
    }
    ex.delete();
    // The regions left as facets are flat triangles in the solid: counted apart, not as planes found.
    const failed = new Set(b.report.fallback_regions.map((r) => r.region));
    let facetTriangles = 0;
    for (const r of b.report.fallback_regions) facetTriangles += r.tris;
    // How far the mesh's own points are from the surfaces they were put on.
    let maxDeviation = 0;
    b.regions.forEach((reg, ri) => {
      if (failed.has(ri)) return;
      const seen = new Set<number>();
      for (const t of reg.tris ?? [])
        for (const v of m.F[t]) {
          if (seen.has(v)) continue;
          seen.add(v);
          maxDeviation = Math.max(maxDeviation, Math.abs(reg.prim.dist1(m.V[v])));
        }
    });
    const props = new oc.GProp_GProps();
    oc.BRepGProp.VolumeProperties(shape, props, false, false, false);
    const volume = props.Mass();
    props.delete();
    let meshVolume = 0;
    for (const [a, bb, c] of m0.F) {
      const [p, q, r] = [m0.V[a], m0.V[bb], m0.V[c]];
      meshVolume += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    }
    const brep: string = oc.BRepToolsWrapper.Write(shape);
    return {
      brep,
      report: { triangles: m0.F.length, tol: seg.tol, size: m.diag, faces, facetRegions: failed.size, facetTriangles, closed: b.report.solid, bodies: b.report.bodies, maxDeviation, volume, meshVolume: Math.abs(meshVolume), ms: Date.now() - t0, ...(threads.length ? { threads } : {}), ...(threadsLeft.length ? { threadsLeft } : {}) },
    };
  } finally {
    b.dispose();
  }
}

/**
 * The plain round shanks put in the threads' places: each cylinder joined to the solid, and its face found and
 * measured as the app measures faces (to name it in a Thread step). Null if the solid that comes out is not one
 * sound solid.
 */
function putShanks(oc: OC, shape0: Shape, cuts: ThreadCut[]): { shape: Shape; threads: MeshThread[] } | null {
  let shape = shape0;
  try {
    for (const c of cuts) {
      const ax = new oc.gp_Ax2(new oc.gp_Pnt(c.base[0], c.base[1], c.base[2]), new oc.gp_Dir(c.dir[0], c.dir[1], c.dir[2]));
      const cyl = new oc.BRepPrimAPI_MakeCylinder(ax, c.r, c.length).Shape();
      const fuse = new oc.BRepAlgoAPI_Fuse(shape, cyl, new oc.Message_ProgressRange());
      if (!fuse.IsDone()) return null;
      shape = fuse.Shape();
      ax.delete();
    }
    const E = oc.TopAbs_ShapeEnum;
    let solids = 0;
    const ex = new oc.TopExp_Explorer(shape, E.TopAbs_SOLID, E.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) solids++;
    ex.delete();
    const check = new oc.BRepCheck_Analyzer(shape, true, false, false);
    const ok = check.IsValid();
    check.delete();
    if (!ok || solids !== 1) return null;
    // Each shank's face: round, of its radius, its axis the thread's, its middle within the shank.
    const threads: MeshThread[] = [];
    for (const c of cuts) {
      let best: MeshThread["face"] | null = null;
      const fx = new oc.TopExp_Explorer(shape, E.TopAbs_FACE, E.TopAbs_SHAPE);
      for (; fx.More(); fx.Next()) {
        const f = oc.TopoDS.Face(fx.Current());
        const ad = new oc.BRepAdaptor_Surface(f, false);
        let match = false;
        if (ad.GetType() === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder) {
          const cy = ad.Cylinder();
          const pos = cy.Position();
          const d = pos.Direction();
          const l = pos.Location();
          const al = Math.abs(d.X() * c.dir[0] + d.Y() * c.dir[1] + d.Z() * c.dir[2]);
          const w = [l.X() - c.base[0], l.Y() - c.base[1], l.Z() - c.base[2]];
          const along = w[0] * c.dir[0] + w[1] * c.dir[1] + w[2] * c.dir[2];
          const off = Math.hypot(w[0] - along * c.dir[0], w[1] - along * c.dir[1], w[2] - along * c.dir[2]);
          match = al > 0.9999 && off < 1e-4 * c.r + 1e-6 && Math.abs(cy.Radius() - c.r) < 1e-6 * c.r + 1e-7;
          for (const x of [cy, pos, d, l]) x.delete();
        }
        ad.delete();
        if (!match) continue;
        // (As replicad measures a face: its middle by area, its normal at the middle of its (u, v).)
        const props = new oc.GProp_GProps();
        oc.BRepGProp.SurfaceProperties(f, props, 1e-7, true);
        const cm = props.CentreOfMass();
        const area = props.Mass();
        const along = (cm.X() - c.base[0]) * c.dir[0] + (cm.Y() - c.base[1]) * c.dir[1] + (cm.Z() - c.base[2]) * c.dir[2];
        const uv = oc.BRepTools.UVBounds(f, 0, 0, 0, 0);
        const p = new oc.gp_Pnt();
        const n = new oc.gp_Vec();
        new oc.BRepGProp_Face(f, false).Normal((uv.UMin + uv.UMax) / 2, (uv.VMin + uv.VMax) / 2, p, n);
        const nl = Math.hypot(n.X(), n.Y(), n.Z()) || 1;
        const face = { center: [cm.X(), cm.Y(), cm.Z()] as [number, number, number], normal: [n.X() / nl, n.Y() / nl, n.Z() / nl] as [number, number, number], area };
        for (const x of [props, cm, p, n]) x.delete();
        // (The longest such face within the shank: the shank's own.)
        if (along > -1e-6 && along < c.length + 1e-6 && (!best || area > best.area)) best = face;
      }
      fx.delete();
      if (!best) return null;
      const t = c.thread;
      threads.push({ pitch: t.pitch, left: t.left, ...(t.spec ? { spec: t.spec } : {}), diameter: 2 * c.r, length: c.length, face: best });
    }
    return { shape, threads };
  } catch {
    return null;
  }
}
