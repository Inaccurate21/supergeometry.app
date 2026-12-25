// Run: npx tsx tests/f3dMore.test.ts
// The step kinds of an .f3d timeline added after tests/f3dSteps.test.ts: written out as the reader hands them over
// (cm, radians; its own names for the kinds of extent and chamfer), made our steps and built by our engine. Each
// body's volume is worked out here by hand, not taken from the engine.
import { check, done } from "./kit";
import { makeF3dSketches, type F3dSketchJson } from "../src/io/f3dSketch";
import { makeF3dSteps, tryF3dSteps, type EdgesAt, type F3dStepJson, type FacesAt } from "../src/io/f3dSteps";
import { bodyHealth, query } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";

const V = (value: number, name = "") => ({ kind: "parameter", name, expression: "", value });
const at = (z: number) => ({ sketch_to_model: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, z], [0, 0, 0, 1]] });
const pt = (id: string, x: number, y: number, connected: string[]) => ({ id, xyz: [x, y, 0], connected });
// A rectangle x0..x1, y0..y1 (cm) at height z; its lines l0 (y0), l1 (x1), l2 (y1), l3 (x0).
const rect = (index: number, x0: number, y0: number, x1: number, y1: number, z = 0): F3dSketchJson =>
  ({
    name: `Sketch${index}`,
    index,
    model_frame: at(z),
    points: [pt("p0", x0, y0, ["l0", "l3"]), pt("p1", x1, y0, ["l0", "l1"]), pt("p2", x1, y1, ["l1", "l2"]), pt("p3", x0, y1, ["l2", "l3"])],
    curves: [["l0", "p0", "p1"], ["l1", "p1", "p2"], ["l2", "p2", "p3"], ["l3", "p3", "p0"]].map(([id, a, b]) => ({ id, type: "SketchLine", startSketchPoint: a, endSketchPoint: b })),
  }) as unknown as F3dSketchJson;
const circle = (index: number, x: number, y: number, r: number, z = 0) => ({ name: `Sketch${index}`, index, model_frame: at(z), points: [pt("p0", x, y, ["c0"])], curves: [{ id: "c0", type: "SketchCircle", centerSketchPoint: "p0", radius: r }] }) as unknown as F3dSketchJson;
const RECT = ["l0", "l1", "l2", "l3"];
const extrude = (index: number, sketch: number, ids: string[], operation: string, more: Record<string, unknown>, direction = 1): F3dStepJson => ({
  index,
  name: `Extrude${index}`,
  objectType: "ExtrudeFeature",
  detail: { operation: `${operation}FeatureOperation`, profile: [{ kind: "profile", sketch_timeline_index: sketch }], extentType: "OneSideFeatureExtentType", startExtent: { _type: "ProfilePlaneStartDefinition" }, _f3d_profile_loops: [{ loops: [{ outer: true, curves: ids.map((id) => ({ id })) }] }], ...more },
  _f3d: { extrude: { direction, direction_vector: [0, 0, 1] } },
});
const dist = (v: number) => ({ extentOne: { _type: "DistanceExtentDefinition", distance: V(v), isSymmetric: false } });
const step = (index: number, objectType: string, detail: Record<string, unknown>): F3dStepJson => ({ index, name: objectType, objectType, detail });
const face = (point_on_face: number[], normal_at_point: number[]) => ({ kind: "face", point_on_face, normal_at_point });
const edge = (a: number[], b: number[]) => ({ kind: "edge", length: Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), start_point: a, end_point: b, mid_point: a.map((v, i) => (v + b[i]) / 2) });
const body = (producer: number, body_index = 0) => ({ kind: "body", _f3d: { producer, body_index } });

let k = 0;
const newId = (t: string) => `${t}-${++k}`;
const facesAt = ((f: Feature[], spots: unknown) => query(f, "facesAt", { spots } as never)) as FacesAt;
const edgesAt = ((f: Feature[], spots: unknown) => query(f, "edgesAt", { spots } as never)) as EdgesAt;
const make = (sk: F3dSketchJson[], steps: F3dStepJson[], guess: number[] = []) => makeF3dSteps(makeF3dSketches(sk, null).sketches, steps, null, newId, facesAt, { edgesAt, guess });
const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-4);
/** Made and built: the volumes (mm³, sorted) are these. */
async function built(what: string, sk: F3dSketchJson[], steps: F3dStepJson[], want: number[], guess: number[] = [], box?: number[]) {
  const r = await make(sk, steps, guess);
  if ("refused" in r) return check(what, false, `refused: ${r.refused}`);
  const h = await bodyHealth(r.steps);
  const got = h.map((b) => b.volume ?? NaN).sort((a, b) => a - b);
  const boxed = !box || (h.length === 1 && h[0].box.flat().every((v, i) => Math.abs(v - box[i]) < 0.02));
  check(what, got.length === want.length && [...want].sort((a, b) => a - b).every((v, i) => near(got[i], v)) && boxed, JSON.stringify({ got, want, box: h.map((b) => b.box.flat()), asked: r.asked, steps: r.steps.filter((s) => s.type !== "sketch").map((s) => ({ ...s, source: undefined })) }).slice(0, 1500));
}
// A block 40 x 30 x 20 mm, its corner at the origin.
const base = rect(0, 0, 0, 4, 3);
const block = extrude(1, 0, RECT, "NewBody", dist(2));
const B = 24000;

// ---- how far an extrusion goes, by the reader's names
await built("through everything, as the reader names it: a hole r 5 through the block", [base, circle(2, 1.5, 1.5, 0.5, 2)], [block, extrude(3, 2, ["c0"], "Cut", { extentOne: { _type: "ThroughAllExtentDefinition", isPositiveDirection: false } })], [B - Math.PI * 25 * 20]);
await built("symmetric, half its length: 5 mm each way", [base], [extrude(1, 0, RECT, "NewBody", { extentType: "SymmetricFeatureExtentType", extentOne: { _type: "SymmetricExtentDefinition", distance: V(0.5), isFullLength: false } })], [12000], [], [0, 0, -5, 40, 30, 5]);
await built("symmetric, its full length: 5 mm in all", [base], [extrude(1, 0, RECT, "NewBody", { extentType: "SymmetricFeatureExtentType", extentOne: { _type: "SymmetricExtentDefinition", distance: V(0.5), isFullLength: true } })], [6000], [], [0, 0, -2.5, 40, 30, 2.5]);
await built("up to a face: from 50 mm up down onto the block's top", [base, circle(2, 1.5, 1.5, 0.5, 5)], [block, extrude(3, 2, ["c0"], "Join", { extentOne: { _type: "ToEntityExtentDefinition", entity: face([1, 1, 2], [0, 0, 1]) } }, -1)], [B + Math.PI * 25 * 30]);
await built("up to a construction plane 35 mm up", [base], [step(1, "ConstructionPlane", { geometry: { type: "Plane", origin: [0, 0, 3.5], normal: [0, 0, 1], uDirection: [1, 0, 0] } }), extrude(2, 0, RECT, "NewBody", { extentOne: { _type: "ToEntityExtentDefinition", entity: { kind: "construction_plane", timeline_index: 1 } } })], [1200 * 35]);
await built("…5 mm past it", [base], [step(1, "ConstructionPlane", { geometry: { type: "Plane", origin: [0, 0, 3.5], normal: [0, 0, 1], uDirection: [1, 0, 0] } }), extrude(2, 0, RECT, "NewBody", { extentOne: { _type: "ToEntityExtentDefinition", offset: V(0.5), entity: { kind: "construction_plane", timeline_index: 1 } } })], [1200 * 40]);
await built("starting from the block's top, its sketch on the floor", [base, circle(2, 1.5, 1.5, 0.5)], [block, extrude(3, 2, ["c0"], "Join", { ...dist(1), startExtent: { _type: "FromEntityStartDefinition", entity: face([1, 1, 2], [0, 0, 1]) } })], [B + Math.PI * 25 * 10]);
await built("both ways: 10 mm on and up to a plane 15 mm back", [base], [step(1, "ConstructionPlane", { geometry: { type: "Plane", origin: [0, 0, -1.5], normal: [0, 0, 1], uDirection: [1, 0, 0] } }), extrude(2, 0, RECT, "NewBody", { ...dist(1), extentType: "TwoSidesFeatureExtentType", hasTwoExtents: true, extentTwo: { _type: "ToEntityExtentDefinition", entity: { kind: "construction_plane", timeline_index: 1 } } })], [1200 * 25], [], [0, 0, -15, 40, 30, 10]);
{
  // A lean on one side of two only: the block 10 mm down, straight, and 10 mm up leaning in 10 degrees.
  const s = 10 * Math.tan((10 * Math.PI) / 180);
  const top = (40 - 2 * s) * (30 - 2 * s), mid = (40 - s) * (30 - s);
  await built("both ways, a lean on one side only", [base], [extrude(1, 0, RECT, "NewBody", { ...dist(1), extentType: "TwoSidesFeatureExtentType", hasTwoExtents: true, extentTwo: { _type: "DistanceExtentDefinition", distance: V(1) }, taperAngleOne: V((-10 * Math.PI) / 180) })], [12000 + (10 / 6) * (1200 + 4 * mid + top)]);
}

// ---- edges
const E = edge([0, 0, 2], [4, 0, 2]);
await built("a chamfer as the reader names it, 2 mm", [base], [block, step(2, "ChamferFeature", { chamferType: "EqualDistanceChamferType", edgeSets: [{ distance: V(0.2), edges: [E] }] })], [B - (2 * 2 * 40) / 2]);
await built("a chamfer of two distances, 2 and 4 mm", [base], [block, step(2, "ChamferFeature", { chamferType: "TwoDistancesChamferType", edgeSets: [{ distanceOne: V(0.2), distanceTwo: V(0.4), edges: [E] }] })], [B - (2 * 4 * 40) / 2]);
await built("a chamfer of a distance and an angle, 3 mm at 30°", [base], [block, step(2, "ChamferFeature", { chamferType: "DistanceAndAngleChamferType", edgeSets: [{ distance: V(0.3), angle: V(Math.PI / 6), edges: [E] }] })], [B - (3 * 3 * Math.tan(Math.PI / 6) * 40) / 2]);
{
  // The corner a round of r leaves out: (1 - π/4) r² across; r running evenly from 2 to 4 along 40 mm.
  const c = 1 - Math.PI / 4;
  await built("a round of 2 mm growing to 4 along the edge", [base], [block, step(2, "FilletFeature", { edgeSets: [{ _type: "VariableRadiusFilletEdgeSet", startRadius: V(0.2), endRadius: V(0.4), edges: [E] }] })], [B - (c * 40 * (4 + 8 + 16)) / 3]);
  {
    // 2, 5 in the middle and 4 at the end: from each to the next by a cubic, its slopes at the three 6, 0 and -2 a half
    // (the middle one the highest: level there). The square of each half's radius summed by hand (h = 1/2).
    const half = (a: number, b: number, sa: number, sb: number) => {
      let sum = 0;
      const N = 400;
      for (let k = 0; k <= N; k++) {
        const t = k / N;
        const r = (1 + 2 * t) * (1 - t) ** 2 * a + t * (1 - t) ** 2 * sa + t * t * (3 - 2 * t) * b + t * t * (t - 1) * sb;
        sum += ((k === 0 || k === N ? 1 : k % 2 ? 4 : 2) * r * r) / (3 * N) / 2;
      }
      return sum;
    };
    const sq = half(2, 5, 3, 0) + half(5, 4, 0, -1);
    await built("a round of 2 mm growing to 5 in the middle, 4 at the end", [base], [block, step(2, "FilletFeature", { edgeSets: [{ _type: "VariableRadiusFilletEdgeSet", startRadius: V(0.2), endRadius: V(0.4), midRadii: [V(0.5)], midPositions: [V(0.5)], edges: [E] }] })], [B - c * 40 * sq]);
  }
  await built("an asymmetric round, 3 mm along one face and 5 along the other", [base], [block, step(2, "FilletFeature", { edgeSets: [{ _type: "AsymmetricFilletEdgeSet", offsetOne: V(0.3), offsetTwo: V(0.5), edges: [E] }] })], [B - c * 15 * 40]);
  await built("a round given by its chord, 3 mm across: r = 3/√2", [base], [block, step(2, "FilletFeature", { edgeSets: [{ _type: "ChordLengthFilletEdgeSet", chordLength: V(0.3), edges: [E] }] })], [B - c * 4.5 * 40]);
  await built("the top's four edges, named by the face", [base], [block, step(2, "ChamferFeature", { chamferType: "EqualDistanceChamferType", edgeSets: [{ distance: V(0.2), edges: [face([1, 1, 2], [0, 0, 1])] }] })], [22 * 0 + 1200 * 18 + (2 / 6) * (1200 + 4 * 38 * 28 + 36 * 26)]);
  await built("a full round over a rib 10 wide", [rect(0, 0, 0, 4, 1)], [extrude(1, 0, RECT, "NewBody", dist(2)), step(2, "FilletFeature", { edgeSets: [{ _type: "FullRoundFilletEdgeSet", edges: [face([1, 0.5, 2], [0, 0, 1])] }] })], [8000 - c * 2 * 25 * 40]);
  // Two blocks meeting at a face: whose edge it is, the kernel says.
  await built("two bodies side by side: the edge named is the second's", [base, rect(2, 4, 0, 6, 3)], [block, extrude(3, 2, RECT, "NewBody", dist(2)), step(4, "ChamferFeature", { chamferType: "EqualDistanceChamferType", edgeSets: [{ distance: V(0.2), edges: [edge([4, 0, 2], [6, 0, 2])] }] })], [B, 12000 - 2 * 20]);
}

// ---- primitives (on a plane 10 mm up, turned about X by 90 degrees for one)
const up1 = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 1], [0, 0, 0, 1]];
const lay = [[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]];
const NEW = { operation: "NewBodyFeatureOperation" };
await built("a box 20 x 10 x 5 on a plane 10 up, placed by its corner", [], [step(0, "BoxFeature", { ...NEW, frame: up1, distanceX: V(2), distanceY: V(1), distanceZ: V(0.5) })], [1000], [], [0, 0, 10, 20, 10, 15]);
await built("…by the middle of its base", [], [step(0, "BoxFeature", { ...NEW, frame: up1, distanceX: V(2), distanceY: V(1), distanceZ: V(0.5) })], [1000], [1], [-10, -5, 10, 10, 5, 15]);
await built("a cylinder ⌀10 x 30 lying along -Y", [], [step(0, "CylinderFeature", { ...NEW, frame: lay, diameter: V(1), height: V(3) })], [Math.PI * 25 * 30], [], [-5, -30, -5, 5, 0, 5]);
await built("a ball ⌀20 cut out of the block's corner", [base], [block, step(2, "SphereFeature", { operation: "CutFeatureOperation", diameter: V(2) })], [B - ((4 / 3) * Math.PI * 1000) / 8]);
await built("a torus ⌀40, its tube ⌀6, inside that diameter", [], [step(0, "TorusFeature", { ...NEW, majorDiameter: V(4), minorDiameter: V(0.6), torusPosition: "InsideTorusPosition" })], [2 * Math.PI ** 2 * 17 * 9], [], [-20, -20, -3, 20, 20, 3]);
{
  const r = await make([], [step(0, "CoilFeature", { ...NEW, coilType: "PitchAndRevolutionCoilType", diameter: V(3), pitch: V(0.6), revolutions: V(4), sectionSize: V(0.2), sectionType: "CircularCoilSectionType", sectionPosition: "CenterCoilSectionPosition" })]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  // (Its section upright through the axis: swept round it, its area times the way round - Pappus.)
  check("a coil: 4 turns of ⌀2 round ⌀30, 6 mm a turn", h.length === 1 && Math.abs((h[0].volume ?? 0) - Math.PI * 2 * Math.PI * 15 * 4) < 3, JSON.stringify("refused" in r ? r : h.map((b) => [b.volume, b.box])));
}
{
  // How far round its middle goes on a circle that widens by w over n turns: 2π n (R + w/2); the section's area times
  // that (Pappus: only the way round counts, as the section stands upright through the axis).
  const coil = async (what: string, more: Record<string, unknown>, want: number, box: number[], guess: number[] = [], tol = 2e-3) => {
    const r = await make([], [step(0, "CoilFeature", { ...NEW, coilType: "PitchAndRevolutionCoilType", diameter: V(3), pitch: V(0.6), revolutions: V(4), sectionSize: V(0.2), sectionType: "CircularCoilSectionType", sectionPosition: "CenterCoilSectionPosition", ...more })], guess);
    const h = "refused" in r ? [] : await bodyHealth(r.steps);
    const b = h[0]?.box.flat() ?? [];
    check(what, h.length === 1 && Math.abs((h[0].volume ?? 0) / want - 1) < tol && box.every((v, i) => Math.abs(b[i] - v) < 0.15), JSON.stringify("refused" in r ? r : [h.map((x) => x.volume), want, b, box]));
  };
  const PI = Math.PI, w = 24 * Math.tan(0.2);
  const far = (out: number) => 15 + out;
  await coil("a coil on a cone leaning out by 0.2 rad", { angle: V(0.2) }, PI * 2 * PI * 4 * (15 + w / 2), [-far((w * 7) / 8) - 1, -far((w * 15) / 16) - 1, -1, far(w) + 1, far((w * 13) / 16) + 1, 25], [], 3e-3);
  await coil("…or in, the other way it may be meant", { angle: V(0.2) }, PI * 2 * PI * 4 * (15 - w / 2), [], [0, 1], 3e-3);
  await coil("a flat spiral, 6 mm further out each turn", { coilType: "SpiralCoilType" }, PI * 2 * PI * 4 * (15 + 12), [-37, -38.5, -1, 40, 35.5, 1], [], 6e-3);
  await coil("a square section", { sectionType: "SquareCoilSectionType" }, 4 * 2 * PI * 4 * 15, [-16, -16, -1, 16, 16, 25]);
  const s3 = Math.sqrt(3);
  await coil("a triangle, its point outwards, its side 2", { sectionType: "TriangularExternalCoilSectionType" }, s3 * 2 * PI * 4 * (15 - s3 / 6), [-15 - s3 / 2, -15 - s3 / 2, -1, 15 + s3 / 2, 15 + s3 / 2, 25]);
  await coil("…inwards, its height 2, outside the diameter", { sectionType: "TriangularInternalCoilSectionType", sectionPosition: "OutsideCoilSectionPosition" }, (4 / s3) * 2 * PI * 4 * (16 + 1 / 3), [], [0, 1]);
}
await built("a pipe ⌀6, 1 mm of wall, along a line 40 long", [rect(0, 0, 0, 4, 3)], [step(1, "PipeFeature", { ...NEW, path: [{ entity: { kind: "sketch_entity", sketch_timeline_index: 0, id: "l0" } }], sectionType: "CircularPipeSectionType", sectionSize: V(0.6), isHollow: true, sectionThickness: V(0.1) })], [Math.PI * (9 - 4) * 40]);

// ---- faces
await built("a face taken away: the round under it gone, the block whole again", [base], [block, step(2, "FilletFeature", { edgeSets: [{ _type: "ConstantRadiusFilletEdgeSet", radius: V(0.3), edges: [E] }] }), step(3, "DeleteFaceFeature", { deletedFaces: [face([2, 0.3 - 0.3 * Math.SQRT1_2, 1.7 + 0.3 * Math.SQRT1_2], [0, -Math.SQRT1_2, Math.SQRT1_2])] })], [B]);
await built("the top moved up 5 mm", [base], [block, step(2, "MoveFaceFeature", { faces: [face([1, 1, 2], [0, 0, 1])], transform: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0.5], [0, 0, 0, 1]] })], [1200 * 25]);
await built("two faces offset: the top out 5 mm, and a side", [base], [block, step(2, "OffsetFacesFeature", { inputFaces: [face([1, 1, 2], [0, 0, 1]), face([4, 1, 1], [1, 0, 0])], distance: V(0.5) })], [45 * 30 * 25]);
await built("the top put on a plane 35 mm up", [base], [step(1, "ConstructionPlane", { geometry: { type: "Plane", origin: [0, 0, 3.5], normal: [0, 0, 1], uDirection: [1, 0, 0] } }), { ...block, index: 2 }, step(3, "ReplaceFaceFeature", { sourceFaces: [face([1, 1, 2], [0, 0, 1])], targetFaces: [{ kind: "construction_plane", timeline_index: 1 }] })], [1200 * 35]);
await built("a side leaning in 10° from the bottom", [base], [block, step(2, "DraftFeature", { inputFaces: [face([4, 1, 1], [1, 0, 0])], plane: { kind: "construction_plane", origin: "XY" }, draftDefinition: { angle: V((10 * Math.PI) / 180) } })], [B - (20 * 20 * Math.tan((10 * Math.PI) / 180) * 30) / 2]);
{
  // The plane half-way up (10 of the 20 mm): each half loses the wedge above (below) it, 30 deep.
  const mid = step(1, "ConstructionPlane", { geometry: { type: "Plane", origin: [0, 0, 1], normal: [0, 0, 1], uDirection: [1, 0, 0] } });
  const lean = (a: number) => (10 * 10 * Math.tan((a * Math.PI) / 180) * 30) / 2;
  const side = [face([4, 1, 1.4], [1, 0, 0])];
  const by = { kind: "construction_plane", timeline_index: 1 };
  const R = (a: number) => V((a * Math.PI) / 180);
  await built("a side leaning both ways from half-way up: 10° above, 5° below", [base], [mid, { ...block, index: 2 }, step(3, "DraftFeature", { inputFaces: side, plane: by, draftDefinition: { angleOne: R(10) }, _f3d_angle_two: R(5) })], [B - lean(10) - lean(5)]);
  await built("…the same each way, from a flat parting tool, the pull given by another plane", [base], [mid, { ...block, index: 2 }, step(3, "DraftFeature", { inputFaces: side, plane: { kind: "construction_plane", origin: "XY" }, draftDefinition: { angle: R(8) }, _f3d_angle_two: R(8), _f3d_parting_tool: [by] })], [B - 2 * lean(8)]);
}
await built("a square pipe, 6 mm a side, 1 mm of wall, 40 long", [rect(0, 0, 0, 4, 3)], [step(1, "PipeFeature", { ...NEW, path: [{ entity: { kind: "sketch_entity", sketch_timeline_index: 0, id: "l0" } }], sectionType: "SquarePipeSectionType", sectionSize: V(0.6), isHollow: true, sectionThickness: V(0.1) })], [(36 - 16) * 40], [], [0, -3, -3, 40, 3, 3]);
await built("a three-sided one, solid", [rect(0, 0, 0, 4, 3)], [step(1, "PipeFeature", { ...NEW, path: [{ entity: { kind: "sketch_entity", sketch_timeline_index: 0, id: "l0" } }], sectionType: "TriangularPipeSectionType", sectionSize: V(0.6), isHollow: false })], [(Math.sqrt(3) / 4) * 36 * 40]);
await built("a wall 2 mm outside the block, the top open", [base], [block, step(2, "ShellFeature", { inputEntities: [face([1, 1, 2], [0, 0, 1])], outsideThickness: V(0.2) })], [44 * 34 * 22 - B], [], [-2, -2, -2, 42, 32, 20]);
await built("…with none open: sealed", [base], [block, step(2, "ShellFeature", { inputEntities: [body(1)], outsideThickness: V(0.2) })], [44 * 34 * 24 - B]);

// ---- bodies
await built("made half as big about a corner", [base], [block, step(2, "ScaleFeature", { inputEntities: [body(1)], isUniform: true, scaleFactor: V(0.5), point: { kind: "vertex", point: [4, 3, 2] } })], [B / 8], [], [20, 15, 10, 40, 30, 20]);
await built("stretched twice along X only", [base], [block, step(2, "ScaleFeature", { inputEntities: [body(1)], isUniform: false, xScale: V(2), yScale: V(1), zScale: V(1), point: { kind: "construction_point", origin: "Origin" } })], [B * 2]);
await built("copied in place, the copy moved 50 mm by an align", [base], [block, step(2, "CopyPasteBodies", { sourceBody: [body(1)] }), step(3, "AlignFeature", { inputEntities: [body(2)], transform: [[1, 0, 0, 5], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]] }), step(4, "Joint", {}), step(5, "Snapshot", {})], [B, B]);
await built("split by another body's shape", [base, circle(2, 0, 0, 1, -1)], [block, extrude(3, 2, ["c0"], "NewBody", dist(5)), step(4, "SplitBodyFeature", { splitBodies: [body(1)], splittingTool: body(3) })], [B - (Math.PI * 100 * 20) / 4, (Math.PI * 100 * 20) / 4, Math.PI * 100 * 50]);
{
  // Four over a quarter turn both ways from the first: at -60, -30, 0 and +30 degrees; the one at -30 left out.
  const spoke = rect(0, 3, -0.2, 5, 0.2);
  const Z = { axis: { kind: "construction_axis", origin: "Z" }, inputEntities: [body(1)], patternEntityType: "BodiesPatternType", quantity: V(4), totalAngle: V(Math.PI / 2), isSymmetric: true };
  const spokes = [extrude(1, 0, RECT, "NewBody", dist(1))];
  await built("a circular pattern both ways: four spokes", [spoke], [...spokes, step(2, "CircularPatternFeature", Z)], [800, 800, 800, 800]);
  const r = await make([spoke], [...spokes, step(2, "CircularPatternFeature", { ...Z, suppressedElementsIds: [2] })]);
  const h = "refused" in r ? [] : await bodyHealth(r.steps);
  const angles = h.map((b) => { const [lo, hi] = b.box as unknown as number[][]; return Math.round((Math.atan2((lo[1] + hi[1]) / 2, (lo[0] + hi[0]) / 2) * 180) / Math.PI); }).sort((a, b) => a - b);
  check("…with one left out, where the file has the others", angles.join() === "-60,0,30", JSON.stringify("refused" in r ? r : angles));
  await built("holes round a disc, one place of six left out: five holes", [circle(0, 0, 0, 5), circle(2, 3, 0, 0.5, 1)], [extrude(1, 0, ["c0"], "NewBody", dist(1)), extrude(3, 2, ["c0"], "Cut", { extentOne: { _type: "ThroughAllExtentDefinition", isPositiveDirection: false } }), step(4, "CircularPatternFeature", { axis: { kind: "construction_axis", origin: "Z" }, inputEntities: [{ kind: "feature", timeline_index: 3 }], patternEntityType: "FeaturesPatternType", quantity: V(6), suppressedElementsIds: [3] })], [Math.PI * 2500 * 10 - 5 * Math.PI * 25 * 10]);
  await built("five along a line, 20 mm apart", [rect(0, 0, 0, 1, 1), rect(2, 0, 0, 10, 1)], [extrude(1, 0, RECT, "NewBody", dist(1)), step(3, "PathPatternFeature", { inputEntities: [body(1)], patternEntityType: "BodiesPatternType", quantity: V(5), distance: V(2), patternDistanceType: "SpacingPatternDistanceType", path: [{ entity: { kind: "sketch_entity", sketch_timeline_index: 2, id: "l0" } }] })], [1000, 1000, 1000, 1000, 1000]);
}
{
  // ---- moves that mirror and scale; copies turning with their path; patterns of faces; both walls of a shell;
  // a face made to follow a curved one; an emboss on a round face, and one moved on its face; threads in holes
  const move = (m: number[][]) => step(2, "MoveFeature", { transform: [...m, [0, 0, 0, 1]], inputEntities: [body(1)] });
  await built("a move that mirrors: across the plane x = 5", [base], [block, move([[-1, 0, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0]])], [B], [], [-30, 0, 0, 10, 30, 20]);
  await built("…across x = 0 and slid along y", [base], [block, move([[-1, 0, 0, 0], [0, 1, 0, 2], [0, 0, 1, 0]])], [B], [], [-40, 20, 0, 0, 50, 20]);
  await built("…turned as well: x and y swapped, z over", [base], [block, move([[0, 1, 0, 0], [0, 0, 1, 0], [-1, 0, 0, 0]].map((r, i) => (i === 2 ? r.map((v) => -v) : r)).map((r, i) => (i === 1 ? r.map((v) => -v) : r)))], [B], [], [0, -20, 0, 30, 0, 40]);
  await built("a move twice as big, turned a quarter", [base], [block, move([[0, -2, 0, 0], [2, 0, 0, 0], [0, 0, 2, 1]])], [8 * B], [], [-60, 0, 10, 0, 80, 50]);
  // Copies of a 10 x 10 x 10 cube round a quarter of a circle r 50 mm, turning with it: they stay 50 mm out.
  const arc = { name: "Sketch2", index: 2, model_frame: at(0), points: [pt("c", 0, 0, ["a0"]), pt("p0", 5, 0, ["a0"]), pt("p1", 0, 5, ["a0"])], curves: [{ id: "a0", type: "SketchArc", centerSketchPoint: "c", startSketchPoint: "p0", endSketchPoint: "p1", geometry: { center: [0, 0, 0], normal: [0, 0, 1], referenceVector: [1, 0, 0], radius: 5, startAngle: 0, endAngle: Math.PI / 2 } }] } as unknown as F3dSketchJson;
  const along = (more: Record<string, unknown>) => step(3, "PathPatternFeature", { inputEntities: [body(1)], patternEntityType: "BodiesPatternType", quantity: V(4), distance: V((5 * Math.PI) / 2), patternDistanceType: "ExtentPatternDistanceType", path: [{ entity: { kind: "sketch_entity", sketch_timeline_index: 2, id: "a0" } }], ...more });
  for (const turning of [true, false]) {
    const cube = rect(0, 4.5, -0.5, 5.5, 0.5);
    let ok = "";
    for (const guess of [[0], [1]]) {
      const r = await make([cube, arc], [extrude(1, 0, RECT, "NewBody", dist(1)), along({ isOrientationAlongPath: turning, _f3d_objects_center: [5, 0, 0.5] })], guess);
      if ("refused" in r) continue;
      const h = await bodyHealth(r.steps);
      ok = JSON.stringify(h.map((b) => { const [lo, hi] = b.box as unknown as number[][]; return [Math.round(b.volume!), ...[0, 1].flatMap((k) => [Math.round((lo[k] + hi[k]) * 5) / 10, Math.round((hi[k] - lo[k]) * 10) / 10])]; }).sort((a, b) => a[3] - b[3]));
      break;
    }
    const w = (a: number) => (turning ? Math.round(10 * (Math.cos(a) + Math.sin(a)) * 10) / 10 : 10);
    const want = [0, 30, 60, 90].map((g) => (g * Math.PI) / 180).map((a) => [1000, Math.round(500 * Math.cos(a)) / 10, w(a), Math.round(500 * Math.sin(a)) / 10, w(a)]);
    check(`four cubes round a quarter circle, ${turning ? "turning with it" : "all facing one way"}`, ok === JSON.stringify(want), ok);
  }
  const holeIn = (more: Record<string, unknown> = {}) => step(2, "HoleFeature", { position: [1, 1, 2], direction: [0, 0, -1], holeType: "SimpleHoleType", holeDiameter: V(0.5), extentDefinition: { _type: "AllExtentDefinition" }, ...more });
  const wallOf = face([1.25, 1, 1], [-1, 0, 0]);
  await built("a pattern of a hole's face: three holes", [base], [block, holeIn(), step(3, "RectangularPatternFeature", { inputEntities: [wallOf], patternEntityType: "FacesPatternType", directionOne: [1, 0, 0], quantityOne: V(3), distanceOne: V(1), patternDistanceType: "SpacingPatternDistanceType" })], [B - 3 * Math.PI * 6.25 * 20]);
  await built("a shell with walls both sides: 1 mm in, 2 mm out, the top open", [base], [block, step(2, "ShellFeature", { inputEntities: [face([1, 1, 2], [0, 0, 1])], insideThickness: V(0.1), outsideThickness: V(0.2) })], [44 * 34 * 22 - 38 * 28 * 19], [], [-2, -2, -2, 42, 32, 20]);
  await built("…with none open", [base], [block, step(2, "ShellFeature", { inputEntities: [body(1)], insideThickness: V(0.1), outsideThickness: V(0.2) })], [44 * 34 * 24 - 38 * 28 * 18]);
  // The block's top made to follow a cylinder r 40 lying over it along y, its axis at x 20, z 0: a barrel's back.
  const over = { name: "Sketch2", index: 2, model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]] }, points: [pt("p0", 2, 0, ["c0"])], curves: [{ id: "c0", type: "SketchCircle", centerSketchPoint: "p0", radius: 4 }] } as unknown as F3dSketchJson;
  const roller = { ...extrude(3, 2, ["c0"], "NewBody", dist(1)), _f3d: { extrude: { direction: 1, direction_vector: [0, -1, 0] } } } as F3dStepJson;
  const seg = 40 * Math.sqrt(1600 - 400) / 2 + 800 * 2 * Math.asin(0.5);
  await built("a face made to follow a round one: the block's top a barrel's back", [base, over], [block, roller, step(4, "ReplaceFaceFeature", { sourceFaces: [face([1, 1, 2], [0, 0, 1])], targetFaces: [{ ...face([2, -0.5, 4], [0, 0, 1]), geometry: { type: "Cylinder" } }] })], [seg * 30, Math.PI * 1600 * 10]);
  // A 10 x 6 mm patch wrapped round a post r 15, 1 mm up: (10/15)/2 (16² - 15²) x 6.
  const front = { name: "Sketch2", index: 2, model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 0, -1, -2], [0, 1, 0, 0], [0, 0, 0, 1]] }, points: [pt("p0", -0.5, 1, ["l0", "l3"]), pt("p1", 0.5, 1, ["l0", "l1"]), pt("p2", 0.5, 1.6, ["l1", "l2"]), pt("p3", -0.5, 1.6, ["l2", "l3"])], curves: [["l0", "p0", "p1"], ["l1", "p1", "p2"], ["l2", "p2", "p3"], ["l3", "p3", "p0"]].map(([id, a, b]) => ({ id, type: "SketchLine", startSketchPoint: a, endSketchPoint: b })) } as unknown as F3dSketchJson;
  const emboss = (index: number, sketch: number, onto: unknown, more: Record<string, unknown>) => step(index, "EmbossFeature", { profile: [{ kind: "profile", sketch_timeline_index: sketch }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: RECT.map((id) => ({ id })) }] }], inputFaces: [onto], ...more });
  for (const h of [1, -1])
    await built(`an emboss ${h > 0 ? "raised on" : "sunk into"} a round post`, [circle(0, 0, 0, 1.5), front], [extrude(1, 0, ["c0"], "NewBody", dist(3)), emboss(3, 2, { ...face([0, -1.5, 1.3], [0, -1, 0]), geometry: { type: "Cylinder" } }, { depth: V(0.1 * h) })], [Math.PI * 225 * 30 + ((h * (10 / 15)) / 2) * Math.abs((15 + h) ** 2 - 225) * 6]);
  await built("an emboss moved 5 mm along and turned a quarter on its face", [base, rect(2, 1, 1, 2, 1.5, 2)], [block, emboss(3, 2, face([0.5, 0.5, 2], [0, 0, 1]), { depth: V(0.1), horizontalDistance: V(0.5), rotationAngle: V(Math.PI / 2) })], [B + 50], [], [0, 0, 0, 40, 30, 21]);
  // Threads in holes, as newer files name them: drawn, the hole's own; modelled, cut into its wall.
  const tap = (modelled: boolean, more: Record<string, unknown> = {}) => holeIn({ holeDiameter: V(0.68), holeTapType: "TappedHoleTapType", tappedHoleInfo: { threadPitch: 0.125, threadDesignation: "M8x1.25" }, thread: { _type: "ThreadFeature", isModeled: modelled, isFullLength: true, ...more } });
  const drawn = await make([base], [block, tap(false)]);
  const hole = "refused" in drawn ? null : (drawn.steps.find((s) => s.type === "hole") as { fit?: string; thread?: { name: string; pitch: number } });
  check("a tapped hole, its thread drawn: a tap hole M8x1.25", hole?.fit === "tap" && hole.thread?.name === "M8x1.25" && hole.thread.pitch === 1.25, JSON.stringify(hole));
  for (const [what, more, turns] of [["all through", {}, 16], ["8 mm from the mouth", { isFullLength: false, threadLength: V(0.8) }, 6.4]] as const) {
    const r = await make([base], [block, tap(true, more)]);
    const h = "refused" in r ? [] : await bodyHealth(r.steps);
    const cut = B - Math.PI * 3.4 ** 2 * 20 - (h[0]?.volume ?? NaN);
    // (An ISO groove is some 0.5 P² 0.54 deep-and-wide, once round per turn: about 10 mm³ a turn here.)
    check(`…modelled, ${what}: grooves cut in the wall`, h.length === 1 && !("refused" in r) && r.steps.some((s) => s.type === "thread" && !(s as { cosmetic?: boolean }).cosmetic) && cut > turns * 5 && cut < turns * 15, JSON.stringify("refused" in r ? r : { cut, turns }));
  }
}
await built("letters' plate: an emboss 1 mm out of the top, its sketch on the floor", [base, rect(2, 1, 1, 2, 2)], [block, step(3, "EmbossFeature", { profile: [{ kind: "profile", sketch_timeline_index: 2 }], _f3d_profile_loops: [{ loops: [{ outer: true, curves: RECT.map((id) => ({ id })) }] }], inputFaces: [face([0.5, 0.5, 2], [0, 0, 1])], depth: V(0.1) })], [B + 100]);
await built("a hole down to a plane 8 mm up", [base], [step(1, "ConstructionPlane", { geometry: { type: "Plane", origin: [0, 0, 0.8], normal: [0, 0, 1], uDirection: [1, 0, 0] } }), { ...block, index: 2 }, step(3, "HoleFeature", { position: [2, 1.5, 2], direction: [0, 0, -1], holeDiameter: V(1), extentDefinition: { _type: "OneSideToExtentDefinition", toEntity: { kind: "construction_plane", timeline_index: 1 } } })], [B - Math.PI * 25 * 12]);

// ---- what the file leaves open is tried until its bodies come out
{
  const steps = [step(0, "BoxFeature", { ...NEW, distanceX: V(2), distanceY: V(1), distanceZ: V(0.5) }), step(1, "ChamferFeature", { chamferType: "TwoDistancesChamferType", edgeSets: [{ distanceOne: V(0.1), distanceTwo: V(0.2), edges: [edge([-1, -0.5, 0.5], [1, -0.5, 0.5])] }] })];
  let tries = 0;
  const run = (box: number[], volume: number) =>
    tryF3dSteps((g) => make([], steps, g), async (s) => (tries++, (await bodyHealth(s)).map((b) => ({ volume: b.volume, box: b.box.flat() }))), [{ box, volume }]);
  const r = await run([-10, -5, 0, 10, 5, 5], 1000 - (1 * 2 * 20) / 2);
  check("a box by the middle of its base, bevelled: found by trying the ways it can stand", "made" in r, JSON.stringify({ tries, r }).slice(0, 600));
  const no = await run([-10, -5, 0, 10, 5, 7], 1400);
  check("a body no way comes out as: none taken, and not refused as a step", !("made" in no) && !no.refused, JSON.stringify(no).slice(0, 300));
}
{
  const r = await make([], [step(0, "MeshFeature", {})]);
  check("a step we have nothing the same of is still said", "refused" in r && r.refused === "MeshFeature (Mesh)", JSON.stringify(r));
}
done();
