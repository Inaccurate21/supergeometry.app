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
import { bodyHealth, query } from "../src/kernel/engine";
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
const facesAt = (f: Feature[], spots: { at: number[]; normal: number[] }[]) => query(f, "facesAt", { spots }) as Promise<any>;
const made = await makeF3dSteps(sk.sketches, timeline, parameters, newId, facesAt);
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

const loft = await makeF3dSteps(sk.sketches, [...timeline, { index: 6, name: "Sweep1", objectType: "SweepFeature", detail: {} }], parameters, newId);
check("a sweep: refused, named", "refused" in loft && /Sweep1/.test(loft.refused), JSON.stringify(loft));
const face = extrude(6, "Extrude3", "JoinFeatureOperation", 0, [], { expression: "1 mm", value: 0.1 });
(face.detail as any).profile = [{ kind: "face" }];
const byFace = await makeF3dSteps(sk.sketches, [...timeline, face], parameters, newId);
check("an extrusion of a body's face the file gives no point of: refused, named", "refused" in byFace && /Extrude3/.test(byFace.refused), JSON.stringify(byFace));
const tapered = extrude(2, "Extrude1", "NewBodyFeatureOperation", 0, ["c0", "c1", "c2", "c3"], { expression: "20 mm", value: 2 });
(tapered.detail as any).taperAngleOne = { value: 0.1 };
(tapered.detail as any).extentOne = { _type: "AllExtentDefinition" };
// (Refused before; ours now: up to where the last body in its way ends.)
const widening = structuredClone(tapered);
(widening.detail as any).operation = "CutFeatureOperation";
widening.index = 6;
widening.name = "Extrude3";
widening._f3d = { extrude: { direction: -1, direction_vector: [0, 0, 1] } };
const plate = extrude(2, "Extrude1", "NewBodyFeatureOperation", 0, ["c0", "c1", "c2", "c3"], { expression: "20 mm", value: 2 });
(widening.detail as any).profile = [{ kind: "profile", sketch: "s", sketch_timeline_index: 4 }];
(widening.detail as any)._f3d_profile_loops = [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }];
const taper = await makeF3dSteps(sk.sketches, [plate, widening], parameters, newId);
const cone = "refused" in taper ? [] : await bodyHealth(taper.steps);
// (r 5 on the top, growing out by tan 0.1 all the way through 20 mm.)
const r2 = 5 + 20 * Math.tan(0.1);
check("a taper through everything: a hole widening from r 5 through the block", cone.length === 1 && Math.abs((cone[0].volume ?? 0) - (8000 - (Math.PI * 20 * (25 + 5 * r2 + r2 * r2)) / 3)) < 0.5, JSON.stringify("refused" in taper ? taper : cone.map((b) => b.volume)));
(tapered.detail as any).extentOne = { _type: "DistanceExtentDefinition", distance: { value: 2 } };
(tapered.detail as any).extentType = "SymmetricFeatureExtentType";
const symTaper = await makeF3dSteps(sk.sketches, [tapered], parameters, newId);
check("a taper both ways (symmetric): our draft on a symmetric extrusion", !("refused" in symTaper) && (symTaper.steps[1] as any).symmetric && Math.abs((symTaper.steps[1] as any).draft + (0.1 * 180) / Math.PI) < 1e-9, JSON.stringify(symTaper));


// Part 2: a body's face pulled, a body moved, a shell, a revolve, a loft; steps after the marker left out.
const tl2: F3dStepJson[] = [
  extrude(2, "Extrude1", "NewBodyFeatureOperation", 0, ["c0", "c1", "c2", "c3"], { expression: "height", value: 2 }),
  // The top face (a point on it, its way: cm) pulled up 10 mm, joined.
  { ...extrude(3, "Extrude2", "JoinFeatureOperation", 0, [], { expression: "10 mm", value: 1 }), detail: { ...extrude(3, "", "JoinFeatureOperation", 0, [], { expression: "10 mm", value: 1 }).detail, profile: [{ kind: "face", point_on_face: [0.5, -0.5, 2], normal_at_point: [0, 0, 1] }], _f3d_profile_loops: undefined } },
  // Hollowed 1 mm, its top opened (now at 30 mm).
  { index: 4, name: "Shell1", objectType: "ShellFeature", detail: { shellType: "SharpOffsetShellType", insideThickness: { expression: "1 mm", value: 0.1 }, inputEntities: [{ kind: "face", point_on_face: [1, -1, 3], normal_at_point: [0, 0, 1] }] } },
  // Moved 50 mm along X and turned a quarter about Z (the body made by step 2).
  { index: 5, name: "Move1", objectType: "MoveFeature", detail: { transform: [[0, -1, 0, 5], [1, 0, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], inputEntities: [{ kind: "body", _f3d: { producer: 2, body_index: 0 } }] } },
  { index: 9, name: "Fillet9", objectType: "FilletFeature", isRolledBack: true, detail: {} } as F3dStepJson,
];
let n2 = 0;
const m2 = await makeF3dSteps(makeF3dSketches([square], parameters).sketches, tl2, parameters, (t) => `${t}-${++n2}`, facesAt);
check("face pulled, shell, move: steps we have (the step after the marker left out, counted)", !("refused" in m2) && m2.steps.map((s) => s.type).join() === "sketch,extrude,extrude,shell,transform" && m2.later === 1, JSON.stringify("refused" in m2 ? m2 : m2.steps.map((s) => s.type)));
if (!("refused" in m2)) {
  const [, b1, up, sh, mv] = m2.steps as (Feature & Record<string, any>)[];
  check("…the face: the top of the first body, pulled 10 mm out", up.source.kind === "face" && up.source.face.body === b1.id && Math.abs(up.source.face.center[2] - 20) < 1e-6 && up.distance === 10 && up.mode === "join", JSON.stringify(up.source));
  check("…the shell: 1 mm, its top opened (the face at 30 mm)", sh.body === b1.id && sh.thickness === 1 && sh.faces.length === 1 && Math.abs(sh.faces[0].center[2] - 30) < 1e-6, JSON.stringify(sh));
  check("…the move: that body, 50 mm along X, a quarter turn about Z", mv.bodies.join() === b1.id && mv.op.translate.join() === "50,0,0" && Math.abs(mv.op.rotate.angle - 90) < 1e-9 && Math.abs(mv.op.rotate.axis[2] - 1) < 1e-9, JSON.stringify(mv.op));
  const h = await bodyHealth(m2.steps);
  const v = 20 * 20 * 30 - 18 * 18 * 29;
  check("built: a 20×20×30 box 1 mm thick, open at the top, turned and moved", h.length === 1 && Math.abs((h[0].volume ?? 0) - v) < 0.01 && h[0].box.flat().map((x) => Math.round(x * 1000) / 1000).join() === "50,0,0,70,20,30", JSON.stringify(h.map((b) => [b.volume, b.box])));
}
const ring: F3dSketchJson = { name: "Sketch3", index: 0, model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]] }, points: [pt("p1", 3, 0, { connected: ["c0"] }), pt("q0", 0, 0, { connected: ["c1"] }), pt("q1", 0, 1, { connected: ["c1"] })], curves: [{ id: "c0", type: "SketchCircle", centerSketchPoint: "p1", radius: 1 }, { id: "c1", type: "SketchLine", startSketchPoint: "q0", endSketchPoint: "q1" }] };
const rk = makeF3dSketches([ring], parameters).sketches;
const rev = await makeF3dSteps(rk, [{ index: 1, name: "Revolve1", objectType: "RevolveFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, extentDefinition: { _type: "AngleExtentDefinition", angle: { expression: "360 deg", value: 2 * Math.PI }, isSymmetric: false }, axis: { kind: "sketch_entity", sketch_timeline_index: 0, id: "c1" }, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }] } }], parameters, newId, facesAt);
check("a revolve: the circle about the sketch's line, a whole turn (its axis followed)", !("refused" in rev) && rev.steps[1]?.type === "revolve" && (rev.steps[1] as any).angle === 360 && (rev.steps[1] as any).axis.ref?.entity === "c1", JSON.stringify(rev));
if (!("refused" in rev)) {
  const h = await bodyHealth(rev.steps);
  const torus = 2 * Math.PI ** 2 * 30 * 10 * 10;
  check("…built: a ring, R 30 r 10 (2π²Rr²)", h.length === 1 && Math.abs((h[0].volume ?? 0) - torus) < torus * 1e-4, JSON.stringify(h.map((b) => b.volume)));
}
const sq = (name: string, index: number, z: number, half: number): F3dSketchJson => ({ name, index, model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, z], [0, 0, 0, 1]] }, points: [pt("a", -half, -half), pt("b", half, -half), pt("c", half, half), pt("d", -half, half)], curves: ["ab", "bc", "cd", "da"].map((k, i) => ({ id: `c${i}`, type: "SketchLine", startSketchPoint: k[0], endSketchPoint: k[1] })) });
const lk = makeF3dSketches([sq("Base", 0, 0, 2), sq("Top", 1, 3, 1)], parameters).sketches;
const sec = (index: number, sketch: number) => ({ _type: "LoftSection", index, endCondition: { _type: "LoftFreeEndCondition" }, entity: { kind: "profile", sketch_timeline_index: sketch }, _f3d_profile_loops: [{ loops: [{ outer: true, curves: ["c0", "c1", "c2", "c3"].map((id) => ({ id })) }] }] });
const lo = await makeF3dSteps(lk, [{ index: 2, name: "Loft1", objectType: "LoftFeature", detail: { operation: "NewBodyFeatureOperation", centerLineOrRails: [], loftSections: [sec(0, 0), sec(1, 1)] } }], parameters, newId, facesAt);
check("a loft: from the 40 mm square to the 20 mm one 30 mm up", !("refused" in lo) && lo.steps[2]?.type === "loft" && (lo.steps[2] as any).sections.length === 2, JSON.stringify(lo));
if (!("refused" in lo)) {
  const h = await bodyHealth(lo.steps);
  const frustum = (30 / 3) * (1600 + 400 + Math.sqrt(1600 * 400));
  check("…built: the frustum of a pyramid (h/3 (A + a + √Aa))", h.length === 1 && Math.abs((h[0].volume ?? 0) - frustum) < 0.01, JSON.stringify(h.map((b) => b.volume)));
}
const mirrored = await makeF3dSteps(makeF3dSketches([square], parameters).sketches, [tl2[0], { index: 5, name: "Move2", objectType: "MoveFeature", detail: { transform: [[-1, 0, 0, 0], [0, 2, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], inputEntities: [{ kind: "body", _f3d: { producer: 2 } }] } }], parameters, newId, facesAt);
// (A mirror alone, and an even scale, come in since 25.12: see f3dMore.)
check("a move that stretches one way: refused, said so", "refused" in mirrored && /stretch/.test(mirrored.refused), JSON.stringify(mirrored));

// Part 3: an extrusion's taper, second side, offset start and thin wall; split, remove, combine; patterns, mirror.
// (Which way the file's taper leans and which side its thin wall's "Side1" is are taken as our draft out and inside;
// a file the other way builds other bodies than its own, and its exact bodies come in.)
const sk3 = makeF3dSketches([square], parameters).sketches;
const one = async (step: F3dStepJson, more: F3dStepJson[] = []) => {
  let k = 0;
  return makeF3dSteps(sk3, [step, ...more], parameters, (t) => `${t}-${++k}`, facesAt);
};
const vol = async (r: Awaited<ReturnType<typeof one>>) => ("refused" in r ? [] : (await bodyHealth(r.steps)).map((b) => b.volume ?? NaN));
const base = (patch: Record<string, unknown>) => {
  const e = extrude(2, "Extrude1", "NewBodyFeatureOperation", 0, ["c0", "c1", "c2", "c3"], { expression: "20 mm", value: 2 });
  return { ...e, detail: { ...e.detail, ...patch } } as F3dStepJson;
};
{
  const r = await one(base({ hasTwoExtents: true, extentType: "TwoSidesFeatureExtentType", extentTwo: { _type: "DistanceExtentDefinition", distance: { expression: "5 mm", value: 0.5 } } }));
  const f = !("refused" in r) ? (r.steps[1] as any) : null;
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("two sides, 20 mm up and 5 mm down: from 5 mm below the sketch, 25 mm", f?.start === -5 && f?.distance === 25 && Math.abs((h[0]?.volume ?? 0) - 400 * 25) < 0.01 && Math.abs(h[0]?.box.flat()[2] + 5) < 1e-6, JSON.stringify([f, h.map((b) => b.box)]));
}
{
  const r = await one(base({ startExtent: { _type: "OffsetStartDefinition", offset: { expression: "3 mm", value: 0.3 } } }));
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("an offset start, 3 mm: 20 mm from 3 mm above the sketch", !("refused" in r) && (r.steps[1] as any).start === 3 && Math.abs(h[0]?.box.flat()[2] - 3) < 1e-6 && Math.abs(h[0]?.box.flat()[5] - 23) < 1e-6, JSON.stringify(h.map((b) => b.box)));
}
{
  const r = await one(base({ taperAngleOne: { expression: "-5 deg", value: (-5 * Math.PI) / 180 } }));
  const v = await vol(r);
  check("a taper of -5°: our draft of 5° in - smaller at the top than straight", !("refused" in r) && (r.steps[1] as any).draft === 5 && v[0] < 8000 && v[0] > 6000, JSON.stringify(["refused" in r ? r : r.steps[1], v]));
}
{
  const r = await one(base({ isThinExtrude: true, thinExtrudeWallLocationOne: "Side1", thinExtrudeWallThicknessOne: { expression: "2 mm", value: 0.2 } }));
  const v = await vol(r);
  check("thin, a 2 mm wall inside the outline: a square tube", !("refused" in r) && (r.steps[1] as any).thin === 2 && Math.abs(v[0] - (400 - 256) * 20) < 0.01, JSON.stringify(v));
}
const body2 = { kind: "body", _f3d: { producer: 2, body_index: 0 } };
{
  const r = await one(base({}), [
    { index: 3, name: "Split1", objectType: "SplitBodyFeature", detail: { splitBodies: [body2], splittingTool: { kind: "construction_plane", geometry: { type: "Plane", origin: [0.5, 0, 0], normal: [1, 0, 0], uDirection: [0, 1, 0] } } } },
    { index: 4, name: "RemoveBody1", objectType: "RemoveFeature", detail: { itemToRemove: { kind: "body", _f3d: { producer: 3, body_index: 1 } } } },
  ]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("split at x = 5 mm, a piece removed: one body left, a quarter or three quarters of the cube", !("refused" in r) && r.steps.map((x) => x.type).join() === "sketch,extrude,split,delete" && h.length === 1 && [2000, 6000].some((w) => Math.abs((h[0].volume ?? 0) - w) < 0.01), JSON.stringify(["refused" in r ? r : r.steps.map((x) => x.type), h.map((b) => b.volume)]));
}
{
  const r = await one(base({}), [
    { index: 3, name: "Pattern1", objectType: "CircularPatternFeature", detail: { patternEntityType: "BodiesPatternType", inputEntities: [body2], quantity: { expression: "4", value: 4 }, totalAngle: { expression: "360 deg", value: 2 * Math.PI }, axis: { kind: "construction_axis", origin: "Z" } } },
    { index: 4, name: "Combine1", objectType: "CombineFeature", detail: { operation: "JoinFeatureOperation", targetBody: body2, toolBodies: [1, 2].map((k) => ({ kind: "body", _f3d: { producer: 3, body_index: k } })), isKeepToolBodies: false } },
  ]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("four copies round Z (a 40 mm square in all), three joined: two bodies, 3 cubes and 1", !("refused" in r) && h.length === 2 && h.map((b) => Math.round(b.volume ?? 0)).sort((a, b) => a - b).join() === "8000,24000", JSON.stringify(["refused" in r ? r : r.steps.map((x) => x.type), h.map((b) => b.volume)]));
}
{
  const r = await one(base({}), [{ index: 3, name: "Mirror1", objectType: "MirrorFeature", detail: { patternEntityType: "BodiesPatternType", inputEntities: [body2], mirrorPlane: { kind: "construction_plane", origin: "YZ" }, isCombine: false } }]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("mirrored in the YZ plane: a second cube from x -20 to 0", h.length === 2 && h.some((b) => Math.abs(b.box.flat()[0] + 20) < 1e-6 && Math.abs(b.box.flat()[3]) < 1e-6), JSON.stringify(h.map((b) => b.box)));
}
{
  // A 4 mm hole cut through the cube at (5, -5), patterned 3 times 5 mm along X: features repeated on the body.
  const hole: F3dSketchJson = { name: "Hole", index: 3, model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 2], [0, 0, 0, 1]] }, points: [pt("p1", 0.5, -0.5, { connected: ["c0"] })], curves: [{ id: "c0", type: "SketchCircle", centerSketchPoint: "p1", radius: 0.2 }] };
  let k = 0;
  const r = await makeF3dSteps(makeF3dSketches([square, hole], parameters).sketches, [base({}), { ...extrude(4, "Cut1", "CutFeatureOperation", 3, ["c0"], { expression: "-20 mm", value: -2 }) }, { index: 5, name: "Pattern2", objectType: "RectangularPatternFeature", detail: { patternEntityType: "FeaturesPatternType", inputEntities: [{ kind: "feature", timeline_index: 4 }], directionOne: [1, 0, 0], quantityOne: { expression: "3", value: 3 }, distanceOne: { expression: "5 mm", value: 0.5 }, patternDistanceType: "SpacingPatternDistanceType", quantityTwo: { expression: "1", value: 1 } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("a hole patterned 3 times 5 mm along X: the cube less three holes", h.length === 1 && Math.abs((h[0].volume ?? 0) - (8000 - 3 * Math.PI * 4 * 20)) < 0.5, JSON.stringify(["refused" in r ? r : r.steps.map((x) => x.type), h.map((b) => b.volume)]));
}
{
  const r = await one(base({}), [{ index: 3, name: "Pattern3", objectType: "RectangularPatternFeature", detail: { patternEntityType: "BodiesPatternType", inputEntities: [body2], directionOne: [1, 0, 0], directionTwo: [0, 1, 0], quantityOne: { value: 2 }, quantityTwo: { value: 2 }, distanceOne: { value: 3 }, distanceTwo: { value: 3 } } }]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("a pattern two ways, 2 × 2 at 30 mm: four cubes, as a list of places", !("refused" in r) && (r.steps[2] as any).op.kind === "points" && h.length === 4 && h.every((b) => Math.abs((b.volume ?? 0) - 8000) < 0.01), JSON.stringify(["refused" in r ? r : (r.steps[2] as any).op, h.map((b) => b.box)]));
}

// Part 4: patterns both sides and with copies left out, a mirror joined, a revolve both ways.
{
  const r = await one(base({}), [{ index: 3, name: "Pattern4", objectType: "RectangularPatternFeature", detail: { patternEntityType: "BodiesPatternType", inputEntities: [body2], directionOne: [1, 0, 0], quantityOne: { value: 2 }, distanceOne: { value: 3 }, isSymmetricInDirectionOne: true, quantityTwo: { value: 1 } } }]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  const xs = h.map((b) => Math.round(b.box.flat()[0])).sort((a, b) => a - b).join();
  check("symmetric, 2 each side at 30 mm: cubes at x -30, 0, 30", xs === "-30,0,30", JSON.stringify(["refused" in r ? r : (r.steps[2] as any).op, xs]));
}
{
  const r = await one(base({}), [{ index: 3, name: "Pattern5", objectType: "RectangularPatternFeature", detail: { patternEntityType: "BodiesPatternType", inputEntities: [body2], directionOne: [1, 0, 0], quantityOne: { value: 4 }, distanceOne: { value: 3 }, quantityTwo: { value: 1 }, suppressedElementsIds: [2] } }]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  const xs = h.map((b) => Math.round(b.box.flat()[0])).sort((a, b) => a - b).join();
  check("4 at 30 mm, the third left out: cubes at x 0, 30, 90", xs === "0,30,90", JSON.stringify(xs));
}
{
  const r = await one(base({}), [{ index: 3, name: "Mirror2", objectType: "MirrorFeature", detail: { patternEntityType: "BodiesPatternType", inputEntities: [body2], mirrorPlane: { kind: "construction_plane", origin: "YZ" }, isCombine: true } }]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("mirrored in YZ and joined: one body 40 mm wide", h.length === 1 && Math.abs((h[0].volume ?? 0) - 16000) < 0.01 && Math.abs(h[0].box.flat()[0] + 20) < 1e-6, JSON.stringify(["refused" in r ? r : r.steps.map((x) => x.type), h.map((b) => [b.volume, b.box])]));
}
{
  const revOf = (ext: Record<string, unknown>) => makeF3dSteps(rk, [{ index: 1, name: "Revolve2", objectType: "RevolveFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, extentDefinition: ext, axis: { kind: "sketch_entity", sketch_timeline_index: 0, id: "c1" }, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }] } }], parameters, newId, facesAt);
  const quarter = 2 * Math.PI ** 2 * 30 * 100 / 4;
  const sym = await revOf({ _type: "AngleExtentDefinition", angle: { value: Math.PI / 2 }, isSymmetric: true });
  const hs = "refused" in sym ? [] : await bodyHealth(sym.steps);
  check("a revolve both ways alike, 90° each: half a ring, one body", hs.length === 1 && Math.abs((hs[0].volume ?? 0) - 2 * quarter) < quarter * 1e-3, JSON.stringify(["refused" in sym ? sym : sym.steps.map((x) => x.type), hs.map((b) => b.volume)]));
  const tw = await revOf({ _type: "TwoSidesAngleExtentDefinition", angleOne: { value: Math.PI / 2 }, angleTwo: { value: Math.PI / 4 } });
  const ht = "refused" in tw ? [] : await bodyHealth(tw.steps);
  check("a revolve both ways, 90° and 45°: three eighths of a ring", ht.length === 1 && Math.abs((ht[0].volume ?? 0) - 1.5 * quarter) < quarter * 1e-3, JSON.stringify(ht.map((b) => b.volume)));
}

// Part 4b: a construction plane of the timeline, a sweep, a hole, a thread, a loft along a centre line.
{
  const r = await one(base({}), [
    { index: 3, name: "Plane2", objectType: "ConstructionPlane", detail: { geometry: { type: "Plane", origin: [0.5, 0, 0], normal: [1, 0, 0], uDirection: [0, 1, 0] } } },
    { index: 4, name: "Split2", objectType: "SplitBodyFeature", detail: { splitBodies: [body2], splittingTool: { kind: "construction_plane", timeline_index: 3 } } },
  ]);
  const v = (await vol(r)).map((x) => Math.round(x)).sort((a, b) => a - b).join();
  check("split by a construction plane of the timeline, x 5 mm: 2000 and 6000", v === "2000,6000", JSON.stringify(["refused" in r ? r : "", v]));
}
const disc: F3dSketchJson = { name: "Disc", index: 0, points: [pt("o", 0, 0, { connected: ["c0"] })], curves: [{ id: "c0", type: "SketchCircle", centerSketchPoint: "o", radius: 0.5 }] };
const upLine: F3dSketchJson = { name: "Path", index: 1, model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]] }, points: [pt("q0", 0, 0, { connected: ["l0"] }), pt("q1", 0, 3, { connected: ["l0"] })], curves: [{ id: "l0", type: "SketchLine", startSketchPoint: "q0", endSketchPoint: "q1" }] };
{
  const ks = makeF3dSketches([disc, upLine], parameters).sketches;
  let k = 0;
  const r = await makeF3dSteps(ks, [{ index: 2, name: "Sweep2", objectType: "SweepFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }], path: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "l0" } }], distanceOne: { value: 1 }, distanceTwo: { value: 0 }, taperAngle: { value: 0 }, twistAngle: { value: 0 } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const v = "refused" in r ? [] : (await bodyHealth(r.steps)).map((b) => b.volume ?? 0);
  // Half of the path, from the profile: a rod half as long.
  const half = await makeF3dSteps(ks, [{ index: 2, name: "Sweep3", objectType: "SweepFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }], path: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "l0" } }], distanceOne: { value: 0.5 }, distanceTwo: { value: 0 }, taperAngle: { value: 0 }, twistAngle: { value: 0 } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const vh = "refused" in half ? [] : (await bodyHealth(half.steps)).map((b) => b.volume ?? 0);
  check("a sweep along half its path: a rod 15 mm long, from the profile", !("refused" in half) && (half.steps.at(-1) as any).reach === 0.5 && vh.length === 1 && Math.abs(vh[0] - Math.PI * 25 * 15) < 0.5, JSON.stringify(["refused" in half ? half : half.steps.at(-1), vh]));
  // A taper of 5 degrees out on the round rod: a cone cut short, its radius 5 → 5 + 30·tan 5°.
  const tp = await makeF3dSteps(ks, [{ index: 2, name: "Sweep4", objectType: "SweepFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }], path: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "l0" } }], distanceOne: { value: 1 }, distanceTwo: { value: 0 }, taperAngle: { value: (5 * Math.PI) / 180 }, twistAngle: { value: 0 } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const tv = "refused" in tp ? [] : (await bodyHealth(tp.steps)).map((b) => b.volume ?? 0);
  const r1 = 5 + 30 * Math.tan((5 * Math.PI) / 180);
  const cone = (Math.PI * 30 * (25 + 5 * r1 + r1 * r1)) / 3;
  check("a sweep with a 5 degree taper out: a cone cut short, its volume by hand", !("refused" in tp) && tv.length === 1 && Math.abs(tv[0] - cone) < cone * 0.002, JSON.stringify(["refused" in tp ? tp : tp.steps.at(-1), tv, cone]));
  check("a sweep of a 10 mm circle 30 mm up a sketch line: a rod", v.length === 1 && Math.abs(v[0] - Math.PI * 25 * 30) < 0.5, JSON.stringify(["refused" in r ? r : r.steps.at(-1), v]));
}
{
  // The 10 mm circle 30 mm up the line, a guide rail beside it leaning from 5 to 10 mm off: our rail - a cone cut short.
  const railed: F3dSketchJson = { ...upLine, points: [...upLine.points, pt("g0", 0.5, 0, { connected: ["g"] }), pt("g1", 1, 3, { connected: ["g"] })], curves: [...upLine.curves, { id: "g", type: "SketchLine", startSketchPoint: "g0", endSketchPoint: "g1" }] };
  const ks = makeF3dSketches([disc, railed], parameters).sketches;
  let k = 0;
  const r = await makeF3dSteps(ks, [{ index: 2, name: "Sweep6", objectType: "SweepFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }], path: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "l0" } }], guideRail: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "g" } }], profileScaling: "SweepProfileScaleOption", distanceOne: { value: 1 }, distanceTwo: { value: 0 }, taperAngle: { value: 0 }, twistAngle: { value: 0 } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const v = "refused" in r ? [] : (await bodyHealth(r.steps)).map((b) => b.volume ?? 0);
  const want = (Math.PI * 30 * (25 + 50 + 100)) / 3;
  check("a sweep with a guide rail leaning 5 → 10 mm off: our rail, a cone cut short", !("refused" in r) && (r.steps.at(-1) as any).rail?.entities?.[0] === "g" && v.length === 1 && Math.abs(v[0] - want) < want * 0.003, JSON.stringify(["refused" in r ? r : r.steps.at(-1), v, want]));
  const st = await makeF3dSteps(ks, [{ index: 2, name: "Sweep7", objectType: "SweepFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c0" }] }] }], path: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "l0" } }], guideRail: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "g" } }], profileScaling: "SweepProfileStretchOption", distanceOne: { value: 1 }, distanceTwo: { value: 0 }, taperAngle: { value: 0 }, twistAngle: { value: 0 } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  check("the same rail stretching the profile one way only: not ours, refused", "refused" in st, JSON.stringify(st));
}
{
  // A 10 mm square swept 30 mm up the same line, its sides leaning out 5°: our taper - a frustum of squares, 10 → 10 + 2·30·tan 5°.
  const sq: F3dSketchJson = { name: "Square", index: 0, points: [pt("a", -0.5, -0.5, { connected: ["s0", "s3"] }), pt("b", 0.5, -0.5, { connected: ["s0", "s1"] }), pt("c", 0.5, 0.5, { connected: ["s1", "s2"] }), pt("d", -0.5, 0.5, { connected: ["s2", "s3"] })], curves: [["s0", "a", "b"], ["s1", "b", "c"], ["s2", "c", "d"], ["s3", "d", "a"]].map(([id, a, b]) => ({ id, type: "SketchLine", startSketchPoint: a, endSketchPoint: b })) };
  const ks = makeF3dSketches([sq, upLine], parameters).sketches;
  let k = 0;
  const tp = await makeF3dSteps(ks, [{ index: 2, name: "Sweep5", objectType: "SweepFeature", detail: { operation: "NewBodyFeatureOperation", isSolid: true, profile: [{ kind: "profile", sketch_timeline_index: 0 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: ["s0", "s1", "s2", "s3"].map((id) => ({ id })) }] }], path: [{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 1, id: "l0" } }], distanceOne: { value: 1 }, distanceTwo: { value: 0 }, taperAngle: { value: (5 * Math.PI) / 180 }, twistAngle: { value: 0 } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const tv = "refused" in tp ? [] : (await bodyHealth(tp.steps)).map((b) => b.volume ?? 0);
  const e = 10 + 60 * Math.tan((5 * Math.PI) / 180);
  const want = (30 * (100 + 10 * e + e * e)) / 3;
  check("a square swept with a 5 degree taper out: our taper, a frustum of squares by hand", !("refused" in tp) && Math.abs((tp.steps.at(-1) as any).taper - 5) < 1e-9 && tv.length === 1 && Math.abs(tv[0] - want) < want * 0.002, JSON.stringify(["refused" in tp ? tp : tp.steps.at(-1), tv, want]));
}
{
  const hole = (more: Record<string, unknown>): F3dStepJson => ({ index: 3, name: "Hole1", objectType: "HoleFeature", detail: { holeType: "SimpleHoleType", holeDiameter: { value: 0.6 }, tipAngle: { value: 0 }, position: [1, -1, 2], direction: [0, 0, -1], extentDefinition: { _type: "DistanceExtentDefinition", distance: { value: 1 } }, ...more } });
  const r = await one(base({}), [hole({})]);
  const v = await vol(r);
  check("a hole 6 mm across, 10 mm deep, in the top: our hole", !("refused" in r) && r.steps[2].type === "hole" && Math.abs(v[0] - (8000 - Math.PI * 9 * 10)) < 0.5, JSON.stringify(["refused" in r ? r : r.steps[2], v]));
  const cb = await one(base({}), [hole({ holeType: "CounterboreHoleType", counterboreDiameter: { value: 1 }, counterboreDepth: { value: 0.3 }, extentDefinition: { _type: "AllExtentDefinition" } })]);
  const vc = await vol(cb);
  // Held 10 mm from two edges of the top (by the formula height / 2): our hole held from those edges; moved to 5 mm
  // from each, it is cut there.
  const edge = (a: number[], b: number[]) => ({ kind: "edge", start_point: a, end_point: b, mid_point: a.map((v, i) => (v + b[i]) / 2), length: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) });
  const off = { name: "d9", expression: "height / 2", value: 1 };
  const held = await one(base({}), [hole({ holePositionDefinition: { _type: "PlaneAndOffsetsHolePositionDefinition", edgeOne: edge([0, 0, 2], [2, 0, 2]), edgeTwo: edge([0, 0, 2], [0, -2, 2]), offsetOne: off, offsetTwo: off } })]);
  const hf = "refused" in held ? null : (held.steps[2] as any);
  const vh = await vol(held);
  check("a hole held from two edges of its face: ours, 10 mm from each, by the formula", !!hf?.from && Math.abs(hf.from[0].d - 10) < 1e-6 && Math.abs(hf.from[1].d - 10) < 1e-6 && hf.exprs?.["from.0.d"] === "height / 2" && hf.exprs?.["from.1.d"] === "height / 2" && Math.abs(vh[0] - (8000 - Math.PI * 9 * 10)) < 0.5, JSON.stringify([hf, vh]));
  if (hf) {
    const moved = structuredClone(held.steps) as any[];
    moved[2].from[0].d = 5;
    moved[2].from[1].d = 5;
    const wall = await facesAt(moved, [{ at: [5, -2, 15], normal: [0, -1, 0] }, { at: [10, -7, 15], normal: [0, -1, 0] }]);
    check("its distances made 5 mm: the hole is cut 5 mm from each edge, not where it was", !!wall[0] && !wall[1], JSON.stringify(wall));
  }
  // A countersink of 82° (an inch screw's): its cone as deep as that angle makes it.
  const cs = await one(base({}), [hole({ holeType: "CountersinkHoleType", countersinkDiameter: { value: 1 }, countersinkAngle: { value: (82 * Math.PI) / 180 }, extentDefinition: { _type: "AllExtentDefinition" } })]);
  const vs = await vol(cs);
  const h = 2 / Math.tan((41 * Math.PI) / 180);
  check("a countersunk hole of 82° right through: 6 mm through, its cone 10 mm across at the mouth, as deep as 82° makes it", !("refused" in cs) && (cs.steps[2] as any).sinkAngle === 82 && Math.abs(vs[0] - (8000 - Math.PI * 9 * 20 - (Math.PI * h / 3) * (25 + 15 + 9) + Math.PI * 9 * h)) < 0.5, JSON.stringify(["refused" in cs ? cs : cs.steps[2], vs]));
  check("a counterbored hole right through: 6 mm through, 10 mm across 3 mm deep", Math.abs(vc[0] - (8000 - Math.PI * 9 * 17 - Math.PI * 25 * 3)) < 0.5, JSON.stringify(["refused" in cb ? cb : cb.steps[2], vc]));
}
{
  const boss = extrude(5, "Extrude2", "JoinFeatureOperation", 4, ["c0"], { expression: "10 mm", value: 1 });
  let k = 0;
  const r = await makeF3dSteps(sk.sketches, [base({}), boss, { index: 6, name: "Thread1", objectType: "ThreadFeature", detail: { isModeled: false, isFullLength: true, inputCylindricalFaces: [{ kind: "face", point_on_face: [1.5, -1, 2.5], normal_at_point: [1, 0, 0] }], threadInfo: { threadPitch: 0.08, threadDesignation: "M10x0.8", isRightHanded: true } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const t = "refused" in r ? null : (r.steps.at(-1) as any);
  const v = "refused" in r ? [] : (await bodyHealth(r.steps)).map((b) => b.volume ?? 0);
  check("a thread drawn on a 10 mm boss: our cosmetic thread, M10x0.8, the body as it was", t?.type === "thread" && t.cosmetic && t.spec === "M10x0.8" && Math.abs(t.pitch - 0.8) < 1e-9 && Math.abs(v[0] - (8000 + Math.PI * 25 * 10)) < 0.5, JSON.stringify(["refused" in r ? r : t, v]));
}
{
  // The same thread on 4 mm of the boss, 1 mm in from its low end: our thread with that stretch.
  const boss = extrude(5, "Extrude2", "JoinFeatureOperation", 4, ["c0"], { expression: "10 mm", value: 1 });
  let k = 0;
  const r = await makeF3dSteps(sk.sketches, [base({}), boss, { index: 6, name: "Thread1", objectType: "ThreadFeature", detail: { isModeled: false, isFullLength: false, threadLength: { value: 0.4 }, threadOffset: { value: 0.1 }, threadLocation: "LowEndThreadLocation", inputCylindricalFaces: [{ kind: "face", point_on_face: [1.5, -1, 2.5], normal_at_point: [1, 0, 0] }], threadInfo: { threadPitch: 0.08, threadDesignation: "M10x0.8", isRightHanded: true } } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const t = "refused" in r ? null : (r.steps.at(-1) as any);
  check("a thread on part of the boss: 4 mm long, 1 mm in from the low end", t?.type === "thread" && Math.abs(t.length - 4) < 1e-9 && Math.abs(t.offset - 1) < 1e-9 && t.from === "low", JSON.stringify("refused" in r ? r : t));
}
{
  const path: F3dSketchJson = { ...upLine, index: 2 };
  const ks = makeF3dSketches([sq("Base", 0, 0, 2), sq("Top", 1, 3, 1), path], parameters).sketches;
  const s0 = { ...sec(0, 0), endCondition: { _type: "LoftTangentEndCondition" } };
  let k = 0;
  const r = await makeF3dSteps(ks, [{ index: 3, name: "Loft2", objectType: "LoftFeature", detail: { operation: "NewBodyFeatureOperation", centerLineOrRails: [[{ _type: "PathEntity", entity: { kind: "sketch_entity", sketch_timeline_index: 2, id: "l0" } }]], "centerLineOrRails.isCenterLine": true, loftSections: [s0, sec(1, 1)] } }], parameters, (t) => `${t}-${++k}`, facesAt);
  const f = "refused" in r ? null : (r.steps.at(-1) as any);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  check("a loft along a centre line, tangent out of the first profile: our guide and G1 start, one body", f?.guide?.entities?.[0] === "l0" && f.startContinuity === "g1" && h.length === 1 && (h[0].volume ?? 0) > 20000, JSON.stringify(["refused" in r ? r : f, h.map((b) => b.volume)]));
}

done();
