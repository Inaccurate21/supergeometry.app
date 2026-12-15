// A mesh made a solid, start to finish: the triangles split into regions that lie on one surface each
// (./segment), the regions made faces on those surfaces and sewn (./brep), and the solid handed back as the
// geometry kernel's own text, with what there is to say of it. Runs in a worker of its own (./worker).

import { buildMesh } from "./mesh";
import { Segmenter, flagUnresolved } from "./segment";
import { Builder } from "./brep";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OC = any;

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
}

export interface MeshSolidReport {
  triangles: number;
  /** The tolerance used. */
  tol: number;
  /** The mesh's own size (its box's diagonal). */
  size: number;
  /** Faces of the solid by the kind of surface: plane, cylinder, cone, sphere, torus, other. */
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
}

/** Where each stage starts on the way from 0 to 1 (the split takes most of the time). */
const AT: Record<string, number> = { mesh: 0, segment_axes: 0.03, segment_pass1: 0.06, segment_pass2: 0.45, segment_cleanup: 0.62, build_boundaries: 0.7, build_edges: 0.72, build_faces: 0.76, build_sew: 0.9, check: 0.97 };

/** The widest tolerance taken when none is given: 1e-4 of the mesh's size. */
export const widestTolerance = (size: number): number => 1e-4 * size;

/**
 * `tris`: nine numbers a triangle. Gives the solid as text (the kernel's own form of a shape: what an import step
 * of format "brep" holds) and the report. Throws Cancelled if called off, an Error with words if there is no
 * solid to give.
 */
export function meshToSolid(oc: OC, tris: ArrayLike<number>, o: MeshSolidOptions = {}): { brep: string; report: MeshSolidReport } {
  const t0 = Date.now();
  const say = (stage: string, message: string) => o.progress?.(stage, message, AT[stage] ?? 0);
  say("mesh", "Reading the mesh");
  const m = buildMesh(tris);
  if (m.F.length < 4) throw new Error("This mesh has too few triangles to make a solid of");
  if (!m.watertight) throw new Error("This mesh is not closed (it has holes or loose edges): repair it first");
  const seg = new Segmenter(m, { ...(o.tol && o.tol > 0 ? { tol: o.tol } : {}), progress: say, cancelled: o.cancelled });
  const regions = flagUnresolved(seg, seg.run());
  const b = new Builder(oc, m, regions, seg.tol, { progress: say, cancelled: o.cancelled });
  try {
    const shape = b.build();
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
    for (const [a, bb, c] of m.F) {
      const [p, q, r] = [m.V[a], m.V[bb], m.V[c]];
      meshVolume += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    }
    const brep: string = oc.BRepToolsWrapper.Write(shape);
    return {
      brep,
      report: { triangles: m.F.length, tol: seg.tol, size: m.diag, faces, facetRegions: failed.size, facetTriangles, closed: b.report.solid, bodies: b.report.bodies, maxDeviation, volume, meshVolume: Math.abs(meshVolume), ms: Date.now() - t0 },
    };
  } finally {
    b.dispose();
  }
}
