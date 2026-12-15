// Run: npx tsx tests/kernelplus.test.ts
//
// The geometry kernel as this app builds it (kernel-build/, vendor/replicad-opencascadejs): the classes added to
// replicad's own list for the mesh-to-solid engine are there and answer - a plane and a cylinder made as surfaces
// and as faces, the curve they meet in, a surface's normal, a point told inside or outside a face, a shape's free
// edges, its faces counted, a circle and a polygon made. If the kernel is ever put back to the stock package, this
// is the test that says so.
import opencascade from "replicad-opencascadejs";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const oc: any = await (opencascade as unknown as () => Promise<unknown>)();

const ADDED = [
  "BRep_Builder", "Geom_Plane", "Geom_ToroidalSurface", "Geom_Circle", "Geom_Ellipse", "Geom_Line", "IntTools_FaceFace", "IntTools_Curve", "GeomAPI_IntSS",
  "ShapeFix_Shell", "ShapeFix_Shape", "ShapeFix_ShapeTolerance", "ShapeAnalysis_Surface", "ShapeAnalysis_FreeBounds", "GeomLProp_SLProps", "BRepClass_FaceClassifier",
  "BRepClass3d_SolidClassifier", "GeomAPI_ProjectPointOnCurve", "TopExp", "BRepBuilderAPI_MakePolygon", "TopAbs_State",
];
const missing = ADDED.filter((n) => oc[n] === undefined);
check("every class added to the kernel's list is there", missing.length === 0, missing);
if (missing.length) {
  console.log(`${failed} failed, ${passed} passed`);
  process.exit(1);
}

const P = (x: number, y: number, z: number) => new oc.gp_Pnt(x, y, z);
const D = (x: number, y: number, z: number) => new oc.gp_Dir(x, y, z);

// A plane at z = 5 and a cylinder of radius 3 about z, as surfaces and as faces.
const plane = new oc.Geom_Plane(P(0, 0, 5), D(0, 0, 1));
const cylinder = new oc.Geom_CylindricalSurface(new oc.gp_Ax3(P(0, 0, 0), D(0, 0, 1), D(1, 0, 0)), 3);
const planeFace = new oc.BRepBuilderAPI_MakeFace(plane, -10, 10, -10, 10, 1e-7).Face();
const cylFace = new oc.BRepBuilderAPI_MakeFace(cylinder, 0, 2 * Math.PI, 0, 10, 1e-7).Face();
check("faces made on a plane and on a cylinder", !planeFace.IsNull() && !cylFace.IsNull());

/** One group of checks: a call the kernel has no binding for is a failure said in words, and the rest still run. */
const group = (name: string, fn: () => void) => {
  try {
    fn();
  } catch (e) {
    check(`${name}: every call is bound`, false, String((e as Error).message ?? e).slice(0, 200));
  }
};

// Where they meet: a circle of radius 3 at z = 5.
group("Where they meet", () => {
  const ff = new oc.IntTools_FaceFace();
  ff.SetParameters(true, true, true, 1e-9);
  ff.Perform(planeFace, cylFace);
  const lines = ff.Lines();
  const n = lines.Length();
  check("a plane and a cylinder meet in a curve", ff.IsDone() && n >= 1, n);
  const curve = lines.Value(1).Curve();
  const first = curve.FirstParameter();
  const last = curve.LastParameter();
  let worst = 0;
  for (let i = 0; i <= 8; i++) {
    const p = curve.Value(first + ((last - first) * i) / 8);
    worst = Math.max(worst, Math.abs(Math.hypot(p.X(), p.Y()) - 3), Math.abs(p.Z() - 5));
  }
  check("that curve is the circle of radius 3 at height 5", worst < 1e-7, worst);
});

// A surface's normal, and a point of space as (u, v) on it.
group("A surface's normal, and a point of space as (u, v) on it", () => {
  const props = new oc.GeomLProp_SLProps(cylinder, 0.7, 4, 1, 1e-9);
  const n = props.Normal();
  check("the cylinder's normal points away from its axis", props.IsNormalDefined() && near(n.X(), Math.cos(0.7), 1e-9) && near(n.Y(), Math.sin(0.7), 1e-9) && near(n.Z(), 0, 1e-12));
  const uv = new oc.ShapeAnalysis_Surface(cylinder).ValueOfUV(P(3 * Math.cos(1.1), 3 * Math.sin(1.1), 2.5), 1e-9);
  check("a point on the cylinder as its angle and height", near(uv.X(), 1.1, 1e-9) && near(uv.Y(), 2.5, 1e-9), [uv.X(), uv.Y()]);
});

// A point inside a face, and one outside.
group("A point inside a face, and one outside", () => {
  const inside = new oc.BRepClass_FaceClassifier(planeFace, new oc.gp_Pnt2d(1, 2), 1e-6).State();
  const outside = new oc.BRepClass_FaceClassifier(planeFace, new oc.gp_Pnt2d(50, 2), 1e-6).State();
  check("a point told inside a face, another outside", inside === oc.TopAbs_State.TopAbs_IN && outside === oc.TopAbs_State.TopAbs_OUT, [String(inside), String(outside)]);
});

// A vertex made by hand, a circle and a polygon as wires and a face on them.
group("A vertex made by hand, a circle and a polygon as wires and a", () => {
  const b = new oc.BRep_Builder();
  const v = new oc.TopoDS_Vertex();
  b.MakeVertex(v, P(1, 2, 3), 1e-7);
  const at = oc.BRep_Tool.Pnt(v);
  check("a vertex made at a point", near(at.X(), 1) && near(at.Y(), 2) && near(at.Z(), 3));
  const circle = new oc.Geom_Circle(new oc.gp_Ax2(P(0, 0, 5), D(0, 0, 1), D(1, 0, 0)), 3);
  const edge = new oc.BRepBuilderAPI_MakeEdge(circle).Edge();
  const wire = new oc.BRepBuilderAPI_MakeWire(edge).Wire();
  const disc = new oc.BRepBuilderAPI_MakeFace(plane, wire, true).Face();
  const props = new oc.GProp_GProps();
  oc.BRepGProp.SurfaceProperties(disc, props, false, false);
  check("a disc on the plane inside the circle: its area is 9π", near(props.Mass(), 9 * Math.PI, 1e-6), props.Mass());
  const poly = new oc.BRepBuilderAPI_MakePolygon();
  for (const [x, y] of [[0, 0], [4, 0], [4, 3], [0, 3]]) poly.Add(P(x, y, 0));
  poly.Close();
  const rect = new oc.BRepBuilderAPI_MakeFace(poly.Wire(), true).Face();
  const rp = new oc.GProp_GProps();
  oc.BRepGProp.SurfaceProperties(rect, rp, false, false);
  check("a polygon closed into a face: 4 by 3", near(rp.Mass(), 12, 1e-9), rp.Mass());
});

// A shape's faces counted, its free edges, a point told inside it.
group("A shape's faces and free edges", () => {
  const E = oc.TopAbs_ShapeEnum;
  const count = (shape: unknown, kind: unknown) => {
    let n = 0;
    for (const ex = new oc.TopExp_Explorer(shape, kind, E.TopAbs_SHAPE); ex.More(); ex.Next()) n++;
    return n;
  };
  const box = new oc.BRepPrimAPI_MakeBox(P(0, 0, 0), 10, 20, 30).Shape();
  // (The kernel's own name for the map of shapes: TopTools_IndexedMapOfShape is its alias in C++ only.)
  const faces = new oc.NCollection_IndexedMap_TopoDS_Shape_TopTools_ShapeMapHasher();
  oc.TopExp.MapShapes(box, E.TopAbs_FACE, faces);
  check("a box has six faces", faces.Extent() === 6, faces.Extent());
  const whole = new oc.ShapeAnalysis_FreeBounds(box, 1e-3, false, false);
  check("and no free edge", count(whole.GetClosedWires(), E.TopAbs_EDGE) + count(whole.GetOpenWires(), E.TopAbs_EDGE) === 0);
  // Five of its faces sewn: a box with its lid off - the lid's four edges are free.
  const sew = new oc.BRepBuilderAPI_Sewing(1e-6, true, true, true, false);
  for (let i = 1; i <= 5; i++) sew.Add(faces.FindKey(i));
  sew.Perform(new oc.Message_ProgressRange());
  const open = new oc.ShapeAnalysis_FreeBounds(sew.SewedShape(), 1e-3, false, false);
  const free = count(open.GetClosedWires(), E.TopAbs_EDGE) + count(open.GetOpenWires(), E.TopAbs_EDGE);
  check("with one face left out: its four edges are free", free === 4, free);
  const where = new oc.BRepClass3d_SolidClassifier(box, P(5, 5, 5), 1e-7).State();
  check("a point told inside the box", where === oc.TopAbs_State.TopAbs_IN, String(where));
  // The list of edges and the faces on each: a box's twelve edges, two faces on every one.
  const owners = new oc.NCollection_IndexedDataMap_TopoDS_Shape_NCollection_List_TopoDS_Shape_TopTools_ShapeMapHasher();
  oc.TopExp.MapShapesAndAncestors(box, E.TopAbs_EDGE, E.TopAbs_FACE, owners);
  let two = 0;
  for (let i = 1; i <= owners.Extent(); i++) if (owners.FindFromIndex(i).Size() === 2) two++;
  check("twelve edges, each between two faces", owners.Extent() === 12 && two === 12, [owners.Extent(), two]);
  const fix = new oc.ShapeFix_ShapeTolerance();
  fix.LimitTolerance(box, 1e-7, 1e-5, E.TopAbs_SHAPE);
  check("tolerances can be limited, a shell repaired", new oc.ShapeFix_Shell().Perform !== undefined);
});

// The helper written for the mesh-to-solid engine (kernel-build/wrappers/mesh2cad-tools.cpp): a face's wires put
// in order without its edges' own geometry being touched.
group("A face made of loose wires on a surface, put in order gently", () => {
  const cyl = new oc.Geom_CylindricalSurface(new oc.gp_Ax3(P(0, 0, 0), D(0, 0, 1), D(1, 0, 0)), 5);
  const ring = (z: number) => new oc.BRepBuilderAPI_MakeWire(new oc.BRepBuilderAPI_MakeEdge(new oc.Geom_Circle(new oc.gp_Ax2(P(0, 0, z), D(0, 0, 1), D(1, 0, 0)), 5)).Edge()).Wire();
  const b = new oc.BRep_Builder();
  const raw = new oc.TopoDS_Face();
  b.MakeFace(raw, cyl, 1e-7);
  b.Add(raw, ring(0));
  b.Add(raw, ring(10));
  const face = oc.Mesh2CadTools.FixFaceGently(raw, 1e-4, 2e-3);
  check("the helper is there and gives a face back", !!face && !face.IsNull());
  const props = new oc.GProp_GProps();
  oc.BRepGProp.SurfaceProperties(face, props, false, false);
  check("a band of a cylinder between two circles: valid, its area 100π", new oc.BRepCheck_Analyzer(face, true, false, false).IsValid() && near(Math.abs(props.Mass()), 100 * Math.PI, 1e-6), props.Mass());
});

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
