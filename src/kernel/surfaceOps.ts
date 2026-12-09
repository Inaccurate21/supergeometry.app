// Surface tools (doc SurfaceFeature): sew surfaces together, take a body apart into loose faces, copy faces out,
// offset them, the straight-lined surface between two edges, a surface cut by another body.

import { cast, getOC, makeOffset, type AnyShape, type Edge, type Face, type Shape3D } from "replicad";

/** Faces and shells sewn along the edges they share, `tol` apart at most: a solid if they close all round. */
export function stitch(parts: AnyShape[], tol: number): Shape3D {
  const oc = getOC();
  const sew = new oc.BRepBuilderAPI_Sewing(tol, true, true, true, false);
  const progress = new oc.Message_ProgressRange();
  try {
    for (const p of parts) sew.Add(p.wrapped);
    sew.Perform(progress);
    const made = sew.SewedShape();
    // Closed all round: a solid.
    if (made.ShapeType() === oc.TopAbs_ShapeEnum.TopAbs_SHELL && oc.BRep_Tool.IsClosed(made)) {
      const fix = new oc.ShapeFix_Solid();
      try {
        const solid = cast(fix.SolidFromShell(oc.TopoDS.Shell(made))) as Shape3D;
        return solid;
      } finally {
        fix.delete();
      }
    }
    return cast(made) as Shape3D;
  } finally {
    sew.delete();
    progress.delete();
  }
}

/** Faces, each a copy, together as one shape that is not sewn (loose faces: a surface body). */
export function looseFaces(faces: Face[]): Shape3D {
  const oc = getOC();
  const builder = new oc.TopoDS_Builder();
  const compound = new oc.TopoDS_Compound();
  builder.MakeCompound(compound);
  for (const f of faces) builder.Add(compound, f.clone().wrapped);
  builder.delete();
  return cast(compound) as Shape3D;
}

/** Faces moved out along their normals (in for d below 0): sewn first, so faces that meet stay met. */
export function offsetFaces(faces: Face[], d: number, tol: number): Shape3D {
  const sheet = faces.length === 1 ? faces[0].clone() : stitch(faces.map((f) => f.clone()), tol);
  return makeOffset(sheet as unknown as Face, d) as Shape3D;
}

/** The surface of straight lines from one edge to the other (each a curve; they are matched end to end). */
export function ruled(a: Edge, b: Edge): Shape3D {
  const oc = getOC();
  const gc: { delete(): void }[] = [];
  try {
    const b0 = new oc.BRepOffsetAPI_ThruSections(false, true, 1e-6);
    gc.push(b0);
    b0.CheckCompatibility(false);
    for (const e of [a, b]) {
      const mw = new oc.BRepBuilderAPI_MakeWire();
      gc.push(mw);
      mw.Add(e.wrapped);
      b0.AddWire(mw.Wire());
    }
    const progress = new oc.Message_ProgressRange();
    gc.push(progress);
    b0.Build(progress);
    if (!b0.IsDone()) throw new Error("No straight-lined surface goes between these edges");
    return cast(b0.Shape()) as Shape3D;
  } finally {
    for (const x of gc) x.delete();
  }
}
