// Run: F3D_LAMP=/path/to/lamp_cone.f3d npx tsx tests/f3dOffset.test.ts
// An .f3d file's offset face is built exact: a point of it is the offset distance from the face it is offset from,
// to the last digit (not a surface fitted near it). The sample (lamp_cone.f3d: a lofted shade with a 1 mm wall, its
// inner face the loft's offset) is not in the repository - its licence does not allow it - so this test reads it from
// F3D_LAMP when it is there and says so when it is not. A STEP export of the same part had its volume 0.017% over
// ours: measured, the STEP's offset face is the fitted one (1 µm off on average, 5 µm at most); ours is exact.
import { existsSync, readFileSync } from "node:fs";
import { check, done } from "./kit";
import { readF3d } from "../src/kernel/f3dBuild";
const { getOC } = await import("replicad");
const oc = getOC() as any;

const file = process.env.F3D_LAMP;
if (!file || !existsSync(file)) {
  console.log("skipped: set F3D_LAMP to lamp_cone.f3d to run (the sample is not in the repository)");
  done();
}
const got = await readF3d(readFileSync(file!), readFileSync("src/io/f3d/sg_f3d.wasm"));
oc.FS.writeFile("/lamp.brep", got.bodies[0].brep);
const body = new oc.TopoDS_Shape();
oc.BRepTools.Read(body, "/lamp.brep", new oc.BRep_Builder(), new oc.Message_ProgressRange());
const faces: any[] = [];
for (const ex = new oc.TopExp_Explorer(body, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) faces.push(oc.TopoDS.Face(ex.Current()));
const kind = (f: any) => new oc.BRepAdaptor_Surface(f, true).GetType();
const loft = faces.find((f) => kind(f) === oc.GeomAbs_SurfaceType.GeomAbs_BSplineSurface);
const inner = faces.find((f) => kind(f) === oc.GeomAbs_SurfaceType.GeomAbs_OffsetSurface);
check("the shade's inner face is an offset face (not a surface fitted near it)", !!loft && !!inner, faces.map((f) => kind(f).value ?? kind(f)));
if (loft && inner) {
  const base = oc.BRep_Tool.Surface(loft);
  const ad = new oc.BRepAdaptor_Surface(inner, true);
  let worst = 0;
  for (let i = 0; i <= 30; i++)
    for (let j = 0; j <= 30; j++) {
      const p = ad.Value(ad.FirstUParameter() + ((ad.LastUParameter() - ad.FirstUParameter()) * i) / 30, ad.FirstVParameter() + ((ad.LastVParameter() - ad.FirstVParameter()) * j) / 30);
      const pr = new oc.GeomAPI_ProjectPointOnSurf(p, base);
      worst = Math.max(worst, Math.abs(pr.LowerDistance() - 1));
      pr.delete();
    }
  check("every point of it 1 mm from the loft, to 1e-9 mm (961 points)", worst < 1e-9, worst);
}
const v = got.bodies[0].volume;
check("the shade's volume: 33 986.026 mm³ (the STEP's fitted face gives 33 991.778)", Math.abs(v - 33986.0257) < 1e-3, v);
done();
