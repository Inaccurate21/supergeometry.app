// Run: npx tsx tests/f3dSketch.test.ts
// The sketches of an .f3d file made ours (src/io/f3dSketch.ts). First our own file, tests/fixtures/f3d/sketch.f3d
// (written by wasm/f3d's fixture example): its sketch on a plane moved (10, 20, 30) mm - a line 20 mm long, held
// horizontal, its length the dimension "width / 2" - and the user parameter width = 40 mm, read by the WebAssembly
// reader; the variable changed, the line follows. Then sketches as the reader hands them over, written out here, for
// the curves and constraints the file has none of: arcs, ellipses, splines, sizes along x, angles, offsets, a
// component's sketch, a hidden one.
import { readFileSync } from "node:fs";
import { readF3dBodies } from "../src/io/f3dRead";
import { makeF3dSketches, sketchPlane, type F3dSketchJson } from "../src/io/f3dSketch";
import { solve } from "../src/sketch/constraints";
import { resolveDoc } from "../src/doc/params";
import { emptyDoc, type SketchEntity, type SketchFeature } from "../src/doc/types";
import { check, done } from "./kit";

const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e;
const nearV = (a: number[], b: number[], e = 1e-6) => a.length === b.length && a.every((v, i) => near(v, b[i], e));

// ---- our file, through the reader.
const got = await readF3dBodies(readFileSync("tests/fixtures/f3d/sketch.f3d"), readFileSync("src/io/f3d/sg_f3d.wasm"));
const made = makeF3dSketches(got.sketches as F3dSketchJson[], got.parameters as never);
check("the file's sketch and its user parameter come in", made.sketches.length === 1 && JSON.stringify(made.variables) === JSON.stringify([{ name: "width", expr: "40 mm" }]), JSON.stringify({ n: made.sketches.length, v: made.variables }));
const sk = made.sketches[0];
check("…on its plane, moved (10, 20, 30) mm", nearV(sk.plane.origin, [10, 20, 30]) && nearV(sk.plane.xDir, [1, 0, 0]) && nearV(sk.plane.normal, [0, 0, 1]), JSON.stringify(sk.plane));
const line = sk.entities.find((e) => e.kind === "line") as SketchEntity & { kind: "line" };
check("…a line from (0, 0) to (20, 0)", sk.entities.length === 1 && !!line && nearV([...line.a, ...line.b], [0, 0, 20, 0]), JSON.stringify(sk.entities));
check("…held horizontal, its length 20 by the formula width / 2", sk.constraints.some((c) => c.type === "horizontal") && sk.constraints.some((c) => c.type === "dim" && c.prop === "length" && near(c.value!, 20) && c.expr === "width / 2"), JSON.stringify(sk.constraints));
check("…nothing left out", made.left.curves + made.left.constraints + made.left.dimensions === 0, JSON.stringify(made.left));
// The variable changed: the line is 30 long, from where it was.
const doc = emptyDoc();
doc.variables = [{ name: "width", expr: "60 mm" }];
doc.features.push({ id: "s1", name: sk.name, type: "sketch", plane: sk.plane, entities: sk.entities, constraints: sk.constraints } as SketchFeature);
const problems = resolveDoc(doc);
const after = (doc.features[0] as SketchFeature).entities[0] as SketchEntity & { kind: "line" };
check("width made 60 mm: the line is 30 long, still horizontal", !problems.length && near(Math.hypot(after.b[0] - after.a[0], after.b[1] - after.a[1]), 30, 1e-6) && near(after.a[1], after.b[1], 1e-9), JSON.stringify({ problems, after }));

// ---- sketches as the reader gives them (cm, radians).
const pt = (id: string, x: number, y: number, more = {}) => ({ id, xyz: [x, y, 0], ...more });
const many = makeF3dSketches(
  [
    {
      name: "Arcs",
      points: [pt("p0", 0, 0, { isFixed: true, connected: [] }), pt("p1", 0, 0, { connected: ["c0", "c3"] }), pt("p2", 4, 0, { connected: ["c0", "c1"] }), pt("p3", 5, 1, { connected: ["c1"] }), pt("p4", 4, 1), pt("p5", 0, 3, { connected: ["c2"] }), pt("p6", 2, 3, { connected: ["c2"] }), pt("p7", 0, 5), pt("p8", 3, 3, { connected: ["c3"] })],
      curves: [
        { id: "c0", type: "SketchLine", startSketchPoint: "p1", endSketchPoint: "p2" },
        // A quarter round p4, from p2 (straight down from it) to p3 (to its right).
        { id: "c1", type: "SketchArc", startSketchPoint: "p3", endSketchPoint: "p2", centerSketchPoint: "p4", geometry: { center: [4, 1, 0], normal: [0, 0, 1], referenceVector: [0, -1, 0], radius: 1, startAngle: 0, endAngle: Math.PI / 2 } },
        { id: "c2", type: "SketchLine", startSketchPoint: "p5", endSketchPoint: "p6", isConstruction: true },
        { id: "c3", type: "SketchLine", startSketchPoint: "p1", endSketchPoint: "p8" },
        { id: "c4", type: "SketchEllipticalArc", centerSketchPoint: "p7", geometry: { center: [0, 5, 0], majorAxis: [0, 1, 0], majorRadius: 2, minorRadius: 1, normal: [0, 0, -1], startAngle: 0, endAngle: Math.PI / 2 } },
        { id: "c5", type: "SketchControlPointSpline", geometry: { nurbs: { degree: 1, knots: [0, 0, 1, 1], controlPoints: [[6, 0, 0], [8, 2, 0]] } } },
        { id: "c6", type: "SketchCircle", centerSketchPoint: "p7", radius: 0.5 },
        { id: "c7", type: "SketchCircle", centerSketchPoint: "p7", radius: 0.75 },
      ],
      constraints: [
        { type: "CoincidentConstraint", refs: { entities: ["p1", "p0"] } },
        { type: "HorizontalConstraint", refs: { entities: ["c0"] } },
        { type: "TangentConstraint", refs: { entities: ["c0", "c1"] } },
        { type: "OffsetConstraint", refs: { entities: ["c6", "c7"] }, props: { parentCurves: ["c6"], childCurves: ["c7"], distance: 0.25 } },
        { type: "TextBoxConstraint", refs: { entities: ["c0"] } },
      ],
      dimensions: [
        { type: "SketchLinearDimension", parameter: { name: "d1", expression: "len", value: 4 }, refs: { entities: ["p1", "p2"] }, props: { orientation: "AlignedDimensionOrientation" } },
        { type: "SketchLinearDimension", parameter: { name: "d8", expression: "36.0555 mm", value: Math.hypot(2, 3) }, refs: { entities: ["p2", "p6"] }, props: { orientation: "AlignedDimensionOrientation" } },
        { type: "SketchLinearDimension", parameter: { name: "d2", expression: "20 mm", value: 2 }, refs: { entities: ["p5", "p6"] }, props: { orientation: "HorizontalDimensionOrientation" } },
        { type: "SketchLinearDimension", parameter: { name: "d3", expression: "50 mm", value: 5 }, refs: { entities: ["p1", "p7"] }, props: { orientation: "VerticalDimensionOrientation" } },
        { type: "SketchRadialDimension", parameter: { name: "d4", expression: "d1 / 4", value: 1 }, textPosition: [5, 2, 0], refs: { entities: ["c1"] } },
        { type: "SketchAngularDimension", parameter: { name: "d5", expression: "45 deg", value: Math.PI / 4, unit: "deg" }, refs: { entities: ["c0", "c3"] } },
        { type: "SketchOffsetCurvesDimension", parameter: { name: "d6", expression: "2.5 mm", value: 0.25 }, refs: { entities: ["c6"] } },
        { type: "SketchConcentricCircleDimension", parameter: { name: "d7", expression: "1 mm", value: 0.1 }, refs: { entities: ["c6", "c7"] } },
      ],
    },
    // A component's sketch: on the XZ plane of it, the component moved 100 mm along y and hidden in the file.
    { name: "Side", on: false, path: "Pin/", at: [1, 0, 0, 0, 0, 1, 0, 100, 0, 0, 1, 0, 0, 0, 0, 1], model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0.5], [0, 0, 0, 1]] }, points: [pt("p0", 1, 1)], curves: [] },
    { name: "Empty", points: [pt("p0", 0, 0, { isFixed: true, connected: [] })], curves: [] },
  ],
  { user: [{ name: "len", expression: "40 mm" }, { name: "twice", expression: "len * 2" }, { name: "in", expression: "1" }], model: [{ name: "d1", expression: "len" }, { name: "d4", expression: "d1 / 4" }, { name: "d9", expression: "9 mm" }] },
);
const [arcs, side] = many.sketches;
check("an empty sketch is left out; the others come in, the component's named after it", many.sketches.length === 2 && side.name === "Pin / Side", many.sketches.map((s) => s.name).join(", "));
const ent = (id: string) => arcs.entities.find((e) => e.id === id)!;
const arc = ent("c1") as SketchEntity & { kind: "arc" };
check("an arc: its ends its points, its middle on the round between them", arc.kind === "arc" && nearV([...arc.a, ...arc.b], [50, 10, 40, 0]) && nearV(arc.m, [40 + 10 * Math.SQRT1_2, 10 - 10 * Math.SQRT1_2]), JSON.stringify(arc));
check("a construction line stays construction", ent("c2").construction === true);
const ell = ent("c4") as SketchEntity & { kind: "ellipse" };
// (Turned the other way round - its normal down - its quarter from 0 to 90° is ours from 0 to -90°.)
check("part of an ellipse: its axes, its turn, its part (the other way round, its normal down)", ell.kind === "ellipse" && near(ell.rx, 20) && near(ell.ry, 10) && near(ell.rotation, Math.PI / 2) && near(ell.a0!, 0) && near(ell.sweep!, -Math.PI / 2), JSON.stringify(ell));
const spl = ent("c5") as SketchEntity & { kind: "spline" };
check("a spline by its control points: fitted through points along it", spl.kind === "spline" && spl.mode === "fit" && nearV(spl.points[0], [60, 0]) && nearV(spl.points[spl.points.length - 1], [80, 20]) && spl.points.every((p) => near(p[1], p[0] - 60, 1e-9)), JSON.stringify(spl.points.slice(0, 3)));
check("the origin point is a point of the sketch where something is held to it, fixed", arcs.entities.some((e) => e.kind === "point" && nearV(e.at, [0, 0])) && arcs.constraints.some((c) => c.type === "fix" && nearV(c.at!, [0, 0])));
const cons = (t: string) => arcs.constraints.filter((c) => c.type === t);
check("points two curves share are held together (the line's start and the other line's, the line's end and the arc's)", cons("coincident").length >= 3, JSON.stringify(cons("coincident")));
check("horizontal, tangent: put on", cons("horizontal").some((c) => c.curves?.[0] === "c0") && cons("tangent").length === 1);
check("an offset: the copy kept that far out from its shape", cons("follow").length === 1 && near(cons("follow")[0].how!.offset!, 2.5), JSON.stringify(cons("follow")));
check("a size between a line's two ends: its length, its formula naming a parameter kept", arcs.constraints.some((c) => c.type === "dim" && c.prop === "length" && c.curves?.[0] === "c0" && near(c.value!, 40) && c.expr === "len"));
check("a size between points of two curves: their distance", arcs.constraints.some((c) => c.type === "distance" && c.pts?.length === 2 && near(c.value!, Math.hypot(20, 30))));
const along = arcs.entities.filter((e) => e.id.startsWith("f3d-dim-"));
check("a size along x or y between points of two curves: a construction line held that way", along.length === 1 && along[0].construction === true && arcs.constraints.some((c) => c.type === "dim" && c.curves?.[0] === along[0].id && near(c.value!, 50)), JSON.stringify(along));
check("…but between the two ends of one line that runs that way: the line's length", arcs.constraints.some((c) => c.type === "dim" && c.curves?.[0] === "c2" && near(c.value!, 20)));
check("a radius, its formula naming a model parameter kept, where its text was", arcs.constraints.some((c) => c.type === "dim" && c.prop === "radius" && near(c.value!, 10) && c.expr === "d1 / 4" && nearV(c.place!, [50, 20])));
const ang = arcs.constraints.find((c) => c.prop === "angle");
check("an angle in degrees", !!ang && near(ang.value!, 45), JSON.stringify(ang));
check("what has nothing here the same is left out and counted (a text box, a concentric size); the offset's own size is the offset's", many.left.constraints === 1 && many.left.dimensions === 1, JSON.stringify(many.left));
const r = solve(arcs.entities, arcs.constraints);
check("as drawn, its constraints are met: solving moves nothing", r.ok && r.entities.every((e, i) => JSON.stringify(e) === JSON.stringify(arcs.entities[i]) || nearV(JSON.stringify(e).match(/-?\d+\.?\d*(e-?\d+)?/g)!.map(Number), JSON.stringify(arcs.entities[i]).match(/-?\d+\.?\d*(e-?\d+)?/g)!.map(Number), 1e-6)), JSON.stringify(r.ok));
check("the component's sketch: on its plane where the component stands, hidden as in the file", !side.on && nearV(side.plane.origin, [0, 100, 5]) && nearV(side.plane.xDir, [1, 0, 0]) && nearV(side.plane.normal, [0, 1, 0]), JSON.stringify(side.plane));
check("…a point on no curve is a point of its own", side.entities.length === 1 && side.entities[0].kind === "point");
const names = many.variables.map((v) => v.name).sort().join(",");
check("variables: the user parameters (a name that reads as a unit left out), and the model ones the formulas name", names === "d1,len,twice", names);
check("a mirrored frame keeps its y: the normal from x and y", nearV(sketchPlane({ model_frame: { sketch_to_model: [[-1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]] } }).normal, [0, 0, -1]));

// Texts: a word 5 mm high standing at (10, 20) mm, in the middle, turned 90° - ours, its curves in our font; one
// along a curve is left out, counted. (Its letters are made in the app - the fonts load there: f3d.real.mjs.)
{
  const m = makeF3dSketches([{ name: "Label", index: 0, points: [], curves: [], texts: [
    { id: "t1", text: "AB", height: 0.5, position: [1, 2, 0], angle: Math.PI / 2, definition: { _type: "MultiLineTextDefinition", horizontalAlignment: "CenterHorizontalAlignment" } },
    { id: "t2", text: "CD", height: 0.5, position: [0, 0, 0], definition: { _type: "AlongPathTextDefinition" } },
  ] }], null);
  const t = m.sketches[0]?.texts?.[0];
  check("a text: our text, 5 mm, at (10, 20), in the middle, 90°; the one along a curve counted as left out", m.sketches[0]?.texts?.length === 1 && t?.text === "AB" && t.size === 5 && t.at[0] === 10 && t.at[1] === 20 && t.align === "center" && Math.abs(t.angle - 90) < 1e-9 && m.left.curves === 1, JSON.stringify([m.sketches[0]?.texts, m.left]));
}

// Texts along a curve: along a line, on it; along an arc from its start through its middle, under it; along a whole
// circle from where the file starts it, clockwise. (The letters themselves are made in the app.)
{
  const m = makeF3dSketches([{ name: "Labels", index: 0,
    points: [pt("a", 0, 0), pt("b", 4, 0), pt("s", 1, 0), pt("e", -1, 0), pt("o", 0, 0, { connected: ["x"] })],
    curves: [{ id: "l", type: "SketchLine", startSketchPoint: "a", endSketchPoint: "b" },
      { id: "r", type: "SketchArc", startSketchPoint: "s", endSketchPoint: "e", centerSketchPoint: "o", geometry: { center: [0, 0, 0], radius: 1, referenceVector: [1, 0, 0], startAngle: 0, endAngle: Math.PI, normal: [0, 0, 1] } },
      { id: "c", type: "SketchCircle", centerSketchPoint: "o", radius: 2, geometry: { center: [0, 0, 0], radius: 2 } }],
    texts: [
      { id: "t1", text: "ON", height: 0.5, definition: { _type: "AlongPathTextDefinition", path: { id: "l" }, horizontalAlignment: "CenterHorizontalAlignment", isAbovePath: true } },
      { id: "t2", text: "UNDER", height: 0.3, definition: { _type: "AlongPathTextDefinition", path: { id: "r" }, isAbovePath: false } },
      { id: "t3", text: "ROUND", height: 0.3, definition: { _type: "AlongPathTextDefinition", path: { id: "c" } }, _f3d: { pathStart: Math.PI / 2, pathClockwise: true } },
    ] }], null);
  const [t1, t2, t3] = m.sketches[0]?.pathTexts ?? [];
  check("a text along a line: on it, from end to end, in the middle, 5 mm", t1?.text === "ON" && t1.size === 5 && t1.align === "center" && !t1.under && t1.path.length === 2 && nearV(t1.path[1], [40, 0]), JSON.stringify(t1));
  check("along an arc: under it, from its start over its top to its end", !!t2 && t2.under && nearV(t2.path[0], [10, 0], 1e-6) && nearV(t2.path[24], [0, 10], 1e-6) && nearV(t2.path[48], [-10, 0], 1e-6), JSON.stringify(t2?.path.filter((_, i) => i % 24 === 0)));
  check("along a circle: from where the file starts it (the top), clockwise", !!t3 && nearV(t3.path[0], [0, 20], 1e-6) && t3.path[1][0] > 0 && m.left.curves === 0, JSON.stringify([t3?.path.slice(0, 2), m.left]));
}

// Patterns: four circles round a point, their count the parameter n - ours, its copies the file's own (renamed as
// ours are and tied to their originals), following n; three lines in a row, a count of its own.
{
  const circ = (id: string, c: string, x: number, y: number) => ({ id, type: "SketchCircle", centerSketchPoint: c, radius: 0.5, geometry: { center: [x, y, 0], radius: 0.5 } });
  const m = makeF3dSketches([{ name: "Holes", index: 0,
    points: [pt("o", 0, 0, { connected: ["k"] }), pt("q0", 3, 0), pt("q1", 0, 3), pt("q2", -3, 0), pt("q3", 0, -3), pt("a0", 0, 5), pt("b0", 1, 5), pt("a1", 2, 5), pt("b1", 3, 5), pt("a2", 4, 5), pt("b2", 5, 5)],
    curves: [circ("c0", "q0", 3, 0), circ("c1", "q1", 0, 3), circ("c2", "q2", -3, 0), circ("c3", "q3", 0, -3),
      ...[0, 1, 2].map((i) => ({ id: `l${i}`, type: "SketchLine", startSketchPoint: `a${i}`, endSketchPoint: `b${i}` }))],
    constraints: [
      { id: "k", type: "CircularPatternConstraint", refs: { entities: ["c0", "c1", "c2", "c3", "o"] }, props: { centerPoint: "o", createdEntities: ["c1", "c2", "c3"], quantity: { name: "d7", expression: "n", value: 4 }, totalAngle: { value: 2 * Math.PI, unit: "rad" } } },
      { id: "r", type: "RectangularPatternConstraint", refs: { entities: ["l0", "l1", "l2"] }, props: { createdEntities: ["l1", "l2"], quantityOne: { value: 3 }, quantityTwo: { value: 1 } } },
    ],
  }], { user: [{ name: "n", expression: "4" }], model: [] });
  const h = m.sketches[0];
  const [rc, rl] = h.repeats ?? [];
  check("a circular pattern of n: ours, round its point, all the way, its count n; the copies renamed ours", rc?.kind === "circular" && rc.countExpr === "n" && rc.count === 4 && Math.abs(rc.angle! - 360) < 1e-9 && nearV(rc.at!, [0, 0]) && JSON.stringify(rc.src) === '["c0"]' && h.entities.filter((e) => e.id.startsWith("rp-")).length === 5 && m.left.constraints === 0, JSON.stringify([h.repeats, h.entities.map((e) => e.id), m.left]));
  check("a row of three lines: ours, its step 20 mm along x, a count of its own", rl?.kind === "linear" && rl.countExpr === "3" && nearV(rl.step!, [20, 0]), JSON.stringify(rl));
  check("n comes in as a variable", m.variables.some((v) => v.name === "n"), JSON.stringify(m.variables));
  // n made 6: six circles, 60° apart.
  const d = emptyDoc();
  d.variables = [{ name: "n", expr: "6" }];
  d.features.push({ id: "s1", name: h.name, type: "sketch", plane: h.plane, entities: h.entities, constraints: h.constraints, repeats: h.repeats } as SketchFeature);
  const probs = resolveDoc(d);
  const circles = (d.features[0] as SketchFeature).entities.filter((e) => e.kind === "circle") as (SketchEntity & { kind: "circle" })[];
  check("n made 6: six circles round the point, 60° apart", !probs.length && circles.length === 6 && circles.some((c) => nearV(c.center, [30 * Math.cos(Math.PI / 3), 30 * Math.sin(Math.PI / 3)], 1e-6)), JSON.stringify({ probs, c: circles.map((c) => c.center) }));
  // A pattern whose copies are not where ours would put them: left as its copies, counted.
  const bad = makeF3dSketches([{ name: "Odd", points: [pt("o", 0, 0), pt("q0", 3, 0), pt("q1", 1, 1)], curves: [circ("c0", "q0", 3, 0), circ("c1", "q1", 1, 1)],
    constraints: [{ id: "k", type: "CircularPatternConstraint", refs: { entities: ["c0", "c1", "o"] }, props: { centerPoint: "o", createdEntities: ["c1"], quantity: { value: 2 }, totalAngle: { value: Math.PI } } }] }], null);
  check("copies not where ours would be: left as they are, counted", !bad.sketches[0].repeats && bad.sketches[0].entities.filter((e) => e.kind === "circle").length === 2 && bad.left.constraints === 1, JSON.stringify([bad.sketches[0].repeats, bad.left]));
}

done();
