// Run: npx tsx tests/xtwrite.test.ts
// XT export (25.12): solids written to XT (binary and text) by the app, then read back by the app's own XT reader
// (sg_cad.wasm, the same module) and made solids again: the same volume and box, closed, the colour kept. Each kind of
// surface the writer knows: planes, a cylinder (its seam left out), a cone (its tip), a ball (its poles), a torus, a
// B-surface, a body with a cavity (two shells) and two bodies at once. (Only the app's own reader is at hand: what
// another program makes of the files is not tested here.)
import { readFileSync } from "node:fs";
import opencascade from "replicad-opencascadejs";
import { cast, deserializeShape, draw, getOC, makeBox, makeCylinder, makeSphere, makeEllipsoid, setOC, type Shape3D } from "replicad";
import { readCad } from "../src/kernel/f3dBuild";
import { writeXt } from "../src/io/f3dRead";
import { xtDesc } from "../src/io/xtWrite";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const oc = getOC();
const wasm = readFileSync("src/io/f3d/sg_cad.wasm");
const box = (s: Shape3D) => { const b = s.boundingBox; return [...b.bounds[0], ...b.bounds[1]]; };
// (Volumes integrated to a billionth: the quick integration the reader reports gives a rational B-surface 0.7 % off
// - the vase read back measured 1790.7 of 1777.9 mm³, the same faces to eight digits of area.)
const exact = (s: unknown) => { const p = new oc.GProp_GProps(); oc.BRepGProp.VolumeProperties(s, p, 1e-9, false, false); return p.Mass(); };
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));

async function roundTrip(name: string, shapes: Shape3D[], colour?: [number, number, number]) {
  const desc = xtDesc(shapes.map((shape) => ({ shape, colour })));
  const out: { text: boolean; r: Awaited<ReturnType<typeof readCad>> }[] = [];
  for (const text of [false, true]) {
    const bytes = await writeXt(desc, text, wasm);
    out.push({ text, r: await readCad(bytes, `${name}.${text ? "x_t" : "x_b"}`, wasm) });
  }
  return out;
}

const cases: [string, () => Shape3D[], string][] = [
  ["block", () => [makeBox([0, 0, 0], [30, 20, 10])], "planes"],
  ["block with a hole", () => [makeBox([0, 0, 0], [30, 20, 10]).cut(makeCylinder(5, 10, [15, 10, 0], [0, 0, 1])) as Shape3D], "planes and a cylinder, its seam left out"],
  ["rod", () => [makeCylinder(7, 25, [0, 0, 0], [0, 0, 1])], "a cylinder alone: two ring edges"],
  ["cone", () => [draw([0, 0]).lineTo([10, 0]).lineTo([0, 20]).close().sketchOnPlane("XZ").revolve() as Shape3D], "a cone to a point: its tip left out"],
  ["cut cone", () => [draw([0, 0]).lineTo([4, 0]).lineTo([10, 15]).lineTo([0, 15]).close().sketchOnPlane("XZ").revolve() as Shape3D], "a cone widening up"],
  ["vase", () => [draw([0, 0]).lineTo([6, 0]).smoothSplineTo([4, 10]).smoothSplineTo([7, 20]).lineTo([0, 20]).close().sketchOnPlane("XZ").revolve() as Shape3D], "a surface of revolution of a spline: made a B-surface"],
  ["spline block", () => [draw([0, 0]).lineTo([20, 0]).smoothSplineTo([25, 15]).smoothSplineTo([0, 20]).close().sketchOnPlane("XY").extrude(8) as Shape3D], "edges of Bézier curves: made B-curves"],
  ["spline block moved", () => [draw([0, 0]).lineTo([20, 0]).smoothSplineTo([25, 15]).smoothSplineTo([0, 20]).close().sketchOnPlane("XY").extrude(8).translate([5, -3, 12]).rotate(30, [0, 0, 0], [1, 0, 0]) as Shape3D], "the same, moved and turned: the swept surface placed as the face is"],
  ["ball", () => [makeSphere(12)], "a ball: its poles left out, a face with no loop"],
  ["ring", () => [cast(new oc.BRepPrimAPI_MakeTorus(20, 5).Shape()) as Shape3D], "a torus: a face with no edges at all"],
  ["rounded block", () => [makeBox([0, 0, 0], [30, 20, 10]).fillet(3) as Shape3D], "planes, cylinders and the corners' balls"],
  ["egg", () => [makeEllipsoid(10, 7, 5)], "a B-surface"],
  ["hollow block", () => [makeBox([0, 0, 0], [30, 30, 30]).cut(makeBox([10, 10, 10], [20, 20, 20])) as Shape3D], "two shells: a cavity inside"],
  ["two blocks", () => [makeBox([0, 0, 0], [10, 10, 10]), makeBox([20, 0, 0], [35, 10, 10])], "two bodies: two solids in the file"],
];
for (const [name, make, what] of cases) {
  const shapes = make();
  const want = shapes.reduce((s, x) => s + exact(x.wrapped), 0);
  let got: Awaited<ReturnType<typeof roundTrip>>;
  try {
    got = await roundTrip(name, shapes, [0.8, 0.3, 0.1]);
  } catch (e) {
    check(`${name} (${what}): written and read back`, false, (e as Error).message);
    continue;
  }
  for (const { text, r } of got) {
    const vol = r.bodies.reduce((s, b) => s + exact((deserializeShape(b.brep) as Shape3D).wrapped), 0);
    const solid = r.bodies.length > 0 && r.bodies.every((b) => b.solid);
    check(`${name} (${what}), ${text ? "text" : "binary"}: read back as ${r.bodies.length} solid(s), ${vol.toFixed(4)} of ${want.toFixed(4)} mm³`, solid && near(vol, want, 1e-5) && r.bodies.length === shapes.length, { notes: r.notes, n: r.bodies.length });
  }
  const r = got[0].r;
  const wantBox = shapes.length === 1 ? box(shapes[0]) : null;
  if (wantBox) check(`${name}: the same box`, r.bodies.length === 1 && r.bodies[0].box.every((v, i) => Math.abs(v - wantBox[i]) < 1e-3), { got: r.bodies[0]?.box, want: wantBox });
  check(`${name}: its colour kept, nothing said against it`, r.bodies.every((b) => b.colour === "#cc4d1a") && r.notes.length === 0, { c: r.bodies.map((b) => b.colour), notes: r.notes });
}

// Refused: a sheet (no solid), with the reason.
const sheet = makeBox([0, 0, 0], [10, 10, 10]).faces[0] as unknown as Shape3D;
let why = "";
try { xtDesc([{ shape: sheet }]); } catch (e) { why = (e as Error).message; }
check("a surface (no solid): refused, and why", /only solids/.test(why), why);
done();
