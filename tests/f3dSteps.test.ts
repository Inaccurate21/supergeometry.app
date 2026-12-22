// Run: npx tsx tests/f3dSteps.test.ts
// An .f3d file's timeline made our steps (src/io/f3dSteps.ts), built by our engine. The timeline is written out
// here as the reader hands it over (cm, radians): a 20 mm square sketch pulled up 20 mm by the user parameter
// "height", its four top edges rounded 2 mm, a circle r 5 mm sketched on the top and cut 5 mm in. Built, the body is
// the file's (the volume the file's own exact body has for the rounded cube - 7934.395 mm³ - less the cut). Steps
// we have nothing the same of (a loft, an extrusion of a body's face) leave the file's exact bodies to come in, and
// say which step.
import { check, done } from "./kit";
import { makeF3dSketches, type F3dSketchJson } from "../src/io/f3dSketch";
import { makeF3dSteps, sameBodies, type F3dStepJson } from "../src/io/f3dSteps";
import { bodyHealth } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";

const pt = (id: string, x: number, y: number, more = {}) => ({ id, xyz: [x, y, 0], ...more });
const square: F3dSketchJson = {
  name: "Sketch1",
  index: 0,
  on: false,
  points: [pt("p0", 0, 0, { isFixed: true, connected: [] }), pt("p1", 0, 0, { connected: ["c0", "c3"] }), pt("p2", 2, 0, { connected: ["c0", "c1"] }), pt("p3", 2, -2, { connected: ["c1", "c2"] }), pt("p4", 0, -2, { connected: ["c2", "c3"] })],
  curves: [
    { id: "c0", type: "SketchLine", startSketchPoint: "p1", endSketchPoint: "p2" },
    { id: "c1", type: "SketchLine", startSketchPoint: "p2", endSketchPoint: "p3" },
    { id: "c2", type: "SketchLine", startSketchPoint: "p3", endSketchPoint: "p4" },
    { id: "c3", type: "SketchLine", startSketchPoint: "p4", endSketchPoint: "p1" },
  ],
  constraints: [{ type: "CoincidentConstraint", refs: { entities: ["p1", "p0"] } }],
};
// On the top, 20 mm up: a circle r 5 at the square's middle.
const top: F3dSketchJson = { name: "Sketch2", index: 4, model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 2], [0, 0, 0, 1]] }, points: [pt("p1", 1, -1, { connected: ["c0"] })], curves: [{ id: "c0", type: "SketchCircle", centerSketchPoint: "p1", radius: 0.5 }] };
const edge = (a: number[], b: number[]) => ({ kind: "edge", objectType: "BRepEdge", length: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), start_point: a, end_point: b, mid_point: a.map((v, i) => (v + b[i]) / 2) });
const extrude = (index: number, name: string, operation: string, sketch: number, ids: string[], distance: { expression: string; value: number }): F3dStepJson => ({
  index,
  name,
  objectType: "ExtrudeFeature",
  detail: {
    operation,
    profile: [{ kind: "profile", sketch: "s", sketch_timeline_index: sketch }],
    extentType: "OneSideFeatureExtentType",
    extentOne: { _type: "DistanceExtentDefinition", distance: { kind: "parameter", name: `d${index}`, unit: "mm", ...distance }, isSymmetric: false },
    hasTwoExtents: false,
    startExtent: { _type: "ProfilePlaneStartDefinition" },
    taperAngleOne: { value: 0 },
    isThinExtrude: false,
    _f3d_profile_loops: [{ children: [], loops: [{ outer: true, curves: ids.map((id) => ({ id })) }] }],
  },
  _f3d: { extrude: { direction: 1, direction_vector: [0, 0, 1] } },
});
const timeline: F3dStepJson[] = [
  { index: 1, name: "Plane1", objectType: "ConstructionPlane", detail: {} },
  extrude(2, "Extrude1", "NewBodyFeatureOperation", 0, ["c0", "c1", "c2", "c3"], { expression: "height", value: 2 }),
  {
    index: 3,
    name: "Fillet1",
    objectType: "FilletFeature",
    detail: { edgeSets: [{ _type: "ConstantRadiusFilletEdgeSet", radius: { name: "d6", expression: "2 mm", value: 0.2 }, edges: [edge([0, 0, 2], [0, -2, 2]), edge([2, 0, 2], [0, 0, 2]), edge([2, -2, 2], [2, 0, 2]), edge([0, -2, 2], [2, -2, 2])] }] },
  },
  extrude(5, "Extrude2", "CutFeatureOperation", 4, ["c0"], { expression: "-5 mm", value: -0.5 }),
];
const parameters = { user: [{ name: "height", expression: "20 mm", value: 2 }], model: [] };

let n = 0;
const newId = (t: string) => `${t}-${++n}`;
const sk = makeF3dSketches([square, top], parameters);
const made = makeF3dSteps(sk.sketches, timeline, parameters, newId);
check("the timeline is steps we have: two sketches, the extrusion, the fillet, the cut (the construction plane, nothing)", !("refused" in made) && made.steps.map((s) => s.type).join() === "sketch,extrude,fillet,sketch,extrude", JSON.stringify("refused" in made ? made : made.steps.map((s) => s.type)));
if ("refused" in made) process.exit(1);
const [s1, e1, f1, s2, e2] = made.steps as (Feature & Record<string, any>)[];
check("the extrusion: a new body from the square, 20 mm, its distance the parameter's formula", e1.mode === "new" && e1.source.sketch === s1.id && e1.source.regions.length === 1 && e1.distance === 20 && e1.exprs?.distance === "height", JSON.stringify(e1));
check("the fillet: 2 mm on the four top edges of that body, where they are (mm)", f1.radius === 2 && f1.edges.length === 4 && f1.edges.every((e: any) => e.body === e1.id && e.mid[2] === 20 && e.length === 20), JSON.stringify(f1.edges[0]));
check("the cut: from the top's circle, 5 mm down", e2.mode === "cut" && e2.source.sketch === s2.id && e2.distance === -5 && !e2.exprs, JSON.stringify(e2));
check("the sketch hidden in the file is hidden", made.hidden.length === 1 && made.hidden[0] === s1.id);
check("the user parameter is a variable", JSON.stringify(made.variables) === JSON.stringify([{ name: "height", expr: "20 mm" }]));

const built = await bodyHealth(made.steps);
const want = 7934.395 - Math.PI * 25 * 5;
check("built: one body, the file's rounded cube less the cut", built.length === 1 && Math.abs((built[0].volume ?? 0) - want) < 0.01, JSON.stringify(built.map((b) => b.volume)));
const box = (b: (typeof built)[number]) => b.box.flat();
check("…the same as the file's (volume and box): the steps come in", sameBodies(built.map((b) => ({ volume: b.volume, box: box(b) })), [{ volume: want, box: [0, -20, 0, 20, 0, 20] }]));
check("…not the same as a body 1 mm³ more, or one moved 0.1 mm: the file's exact bodies would come in", !sameBodies(built.map((b) => ({ volume: b.volume, box: box(b) })), [{ volume: want + 1, box: [0, -20, 0, 20, 0, 20] }]) && !sameBodies(built.map((b) => ({ volume: b.volume, box: box(b) })), [{ volume: want, box: [0.1, -20, 0, 20.1, 0, 20] }]));
check("…nor two bodies for one", !sameBodies([...built, ...built].map((b) => ({ volume: b.volume, box: box(b) })), [{ volume: want, box: [0, -20, 0, 20, 0, 20] }]));

const loft = makeF3dSteps(sk.sketches, [...timeline, { index: 6, name: "Loft1", objectType: "LoftFeature", detail: {} }], parameters, newId);
check("a loft: refused, named", "refused" in loft && /Loft1/.test(loft.refused), JSON.stringify(loft));
const face = extrude(6, "Extrude3", "JoinFeatureOperation", 0, [], { expression: "1 mm", value: 0.1 });
(face.detail as any).profile = [{ kind: "face" }];
const byFace = makeF3dSteps(sk.sketches, [...timeline, face], parameters, newId);
check("an extrusion of a body's face: refused, named", "refused" in byFace && /Extrude3/.test(byFace.refused), JSON.stringify(byFace));
const tapered = extrude(2, "Extrude1", "NewBodyFeatureOperation", 0, ["c0", "c1", "c2", "c3"], { expression: "20 mm", value: 2 });
(tapered.detail as any).taperAngleOne = { value: 0.1 };
const taper = makeF3dSteps(sk.sketches, [tapered], parameters, newId);
check("a taper: refused, said so", "refused" in taper && /taper/.test(taper.refused), JSON.stringify(taper));

done();
