// Run: npx tsx tests/kernelfree.test.ts - what the engine leaves of the kernel's objects for JS to delete later.
//
// Each kernel object JS has not deleted waits for JS's garbage collection, which only runs between steps: whatever
// a step leaves inside a loop piles up in the engine's memory until the step ends (a cookie cutter's two rims rounded
// at once took the engine from 100 to 358 MB in one rebuild, and broke it down in a long run). Each check here asks
// a body for something the engine asks thousands of times a rebuild, and counts what was left waiting.
import { drawRectangle, EdgeFinder, FaceFinder, getOC, makeBox, makeCylinder, measureArea, measureVolume, type Shape3D } from "replicad";
import { hairThin } from "../src/kernel/health";
import { plainArea, plainVolume } from "../src/kernel/ocFree";
import { makeBSplineApproximation } from "../src/kernel/release";
import { after, block, check, cylinder, done, extrude, near, rect, sketch, XY } from "./kit";
import type { Feature } from "../src/doc/types";

/** What `work` returns, and how many of the kernel's objects it left for JS to delete (of these kinds, if given). */
function waiting<T>(work: () => T, kinds?: string[]): [T, number] {
  const [count, end] = counting(kinds);
  try {
    return [work(), count()];
  } finally {
    end();
  }
}

/** The same, for work that takes its time (a rebuild). */
async function waitingFor<T>(work: () => Promise<T>, kinds?: string[]): Promise<[T, number]> {
  const [count, end] = counting(kinds);
  try {
    return [await work(), count()];
  } finally {
    end();
  }
}

/**
 * From now on: how many of the kernel's objects (of these kinds, if given) were handed to JS's collector to delete
 * and are not deleted yet; and its end.
 */
function counting(kinds?: string[]): [() => number, () => void] {
  const proto = FinalizationRegistry.prototype as unknown as { register: (...a: unknown[]) => void };
  const reg = proto.register;
  type Kernel = { isDeleted(): boolean; constructor: { name: string } };
  const isKernel = (o: unknown): o is Kernel => !!o && typeof (o as Kernel).isDeleted === "function";
  const handed = new Set<Kernel>();
  proto.register = function (this: unknown, ...a: unknown[]) {
    // (Handed over itself, or - by the kernel's own bindings - the JS object that holds it.)
    const o = isKernel(a[1]) ? a[1] : isKernel(a[0]) ? a[0] : null;
    if (o && (!kinds || kinds.includes(o.constructor.name))) handed.add(o);
    return reg.apply(this, a);
  };
  return [
    () => [...handed].filter((o) => !o.isDeleted()).length,
    () => {
      proto.register = reg;
    },
  ];
}

// (The engine puts its own ways in place as it starts a rebuild.)
await (await import("../src/kernel/engine")).regenerate([]);

// ---------------------------------------------------------------- an edge's kind, closed or not, its period
{
  const can = makeCylinder(5, 10) as Shape3D;
  const rim = can.edges.find((e) => e.geomType === "CIRCLE")!;
  const side = can.edges.find((e) => e.geomType === "LINE")!;
  const [got, left] = waiting(() => [rim.geomType, side.geomType, rim.isClosed, side.isClosed, rim.isPeriodic, rim.period] as const);
  check("an edge's kind, whether it is closed and periodic, its period: as the kernel has them", got[0] === "CIRCLE" && got[1] === "LINE" && got[2] && !got[3] && got[4] && near(got[5], 2 * Math.PI, 1e-12), got);
  check("... and nothing of the kernel's left waiting for JS to delete it", left === 0, left);
}

// ---------------------------------------------------------------- areas and volumes, as replicad measured them
{
  const can = makeCylinder(5, 10) as Shape3D;
  const faces = can.faces;
  const [areas, left] = waiting(() => [plainArea(can), plainVolume(can), ...faces.map((f) => plainArea(f))]);
  const theirs = [measureArea(can), measureVolume(can), ...faces.map((f) => measureArea(f))];
  check("a body's area and volume, and each face's area: the very numbers replicad's measure gives", areas.length === theirs.length && areas.every((a, i) => a === theirs[i]), [areas, theirs]);
  check("... and nothing of the kernel's left waiting for JS to delete it", left === 0, left);
  // (Each face of a body measured, to find slivers.)
  const block = makeBox([0, 0, 0], [3, 4, 5]) as Shape3D;
  const [thin, leftThin] = waiting(() => hairThin(block), ["GProp_GProps"]);
  check("a body's slivers counted: none on a block, and nothing of the kernel's left waiting", thin === 0 && leftThin === 0, [thin, leftThin]);
}

// ---------------------------------------------------------------- how far apart two bodies are
// (A cut with a clearance holds what is left to its gap, measured between the bodies.)
{
  const [{ errors }, left] = await waitingFor(() => after([...block("plate", 40, 30, 10), ...cylinder("peg", 5, 20, 20, 15, -5), { id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "plate", tools: ["peg"], clearance: 0.2, keepTools: true, gen: 5 } as Feature]), ["BRepExtrema_DistShapeShape"]);
  check("a peg cut from a plate with a clearance of 0.2: built, and no measure between bodies left waiting", errors.length === 0 && left === 0, [errors, left]);
}

// ---------------------------------------------------------------- rounds, bevels, shells and solids of faces
// (The kernel's builders, each holding all it worked out; a step that tries several sizes made one a try.)
{
  const BUILDERS = ["BRepFilletAPI_MakeFillet", "BRepFilletAPI_MakeChamfer", "BRepOffsetAPI_MakeThickSolid", "BRepBuilderAPI_Sewing", "ShapeFix_Solid"];
  const cube = makeBox([0, 0, 0], [10, 10, 10]) as Shape3D;
  const top = (finder: { inList(l: unknown[]): unknown }) => finder.inList(cube.edges.filter((e) => near(e.pointAt(0.5).z, 10)));
  const [made, left] = waiting(() => [cube.fillet(1, top as never), cube.chamfer(1, top as never), cube.shell(1, (f) => f.inPlane("XY", 10))] as Shape3D[], BUILDERS);
  const lost = [10 * 10 * 10 - measureVolume(made[0]), 10 * 10 * 10 - measureVolume(made[1]), measureVolume(made[2])];
  // (Along the 32 mm of straight edge between the corners: (1 - pi/4) r^2 a mm rounded, r^2 / 2 bevelled; at each
  // corner, where two meet, 1/3 r^3 rounded and 2/3 r^3 bevelled. The shell: the 8 x 8 x 9 hollow.)
  const want = [32 * (1 - Math.PI / 4) + 4 / 3, 16 + 8 / 3, 1000 - 8 * 8 * 9];
  check("a cube's top edges rounded 1, bevelled 1, the cube shelled 1 open at the top: each its size", lost.every((v, i) => near(v, want[i], 1e-6 * 1000)), [lost, want]);
  check("... and none of the kernel's builders left waiting for JS to delete it", left === 0, left);
  const square = sketch("t", XY(), [rect("r", -5, -5, 5, 5)]);
  const squareTaper = [square, extrude("T", square, 10, "new", { taper: 0.5 })];
  const [built, leftT] = await waitingFor(() => after(squareTaper, "T"), BUILDERS);
  // (A square frustum: h/3 (A + a + sqrt(A a)), 10 x 10 to 5 x 5.)
  check("a square extruded 10 with its far end half the size: the frustum, and no builder left waiting", !built.err && near(measureVolume(built.body!), (10 / 3) * (100 + 25 + 50), 1e-6) && leftT === 0, [built.err, built.body && measureVolume(built.body), leftT]);
}

// ---------------------------------------------------------------- distances between curves in a flat drawing
// (A wrap's outline is cut from others as flat curves; the cut measures between each pair.)
{
  const sides = (drawRectangle(10, 5) as unknown as { blueprint: { curves: { distanceFromPoint(p: number[]): number; distanceFromCurve(c: unknown): number; firstPoint: number[]; lastPoint: number[] }[] } }).blueprint.curves;
  const [d, left] = waiting(() => [Math.min(...sides.map((c) => c.distanceFromPoint([0, 10]))), Math.min(...sides.slice(1).map((c) => sides[0].distanceFromCurve(c))), Math.max(...sides.slice(1).map((c) => sides[0].distanceFromCurve(c)))], ["gp_Pnt2d", "Geom2dAPI_ProjectPointOnCurve", "Geom2dAPI_ExtremaCurveCurve"]);
  // (The point 7.5 above the top side; a side touches the two beside it and is 5 or 10 from the one across.)
  const across = sides[0].firstPoint[0] === sides[0].lastPoint[0] ? 10 : 5;
  check("a 10 x 5 rectangle drawn flat: a point 7.5 above it, a side touching its neighbours and the far side across", near(d[0], 7.5, 1e-9) && near(d[1], 0, 1e-9) && near(d[2], across, 1e-9), d);
  check("... and nothing of the kernel's left waiting for JS to delete it", left === 0, left);
}

// ---------------------------------------------------------------- which edges or faces a round or a shell is for
{
  const cube = makeBox([0, 0, 0], [10, 10, 10]) as Shape3D;
  const top = cube.edges.filter((e) => near(e.pointAt(0.5).z, 10));
  // (Each finder keeps the direction or plane it was given: made before.)
  const finders = [new EdgeFinder().inList(top), new EdgeFinder().inDirection("Z"), new FaceFinder().inList(cube.faces.slice(0, 3)), new FaceFinder().parallelTo("XZ")];
  const [kept, left] = waiting(() => finders.map((f) => f.find(cube).length), ["gp_Vec"]);
  check("a cube's edges and faces picked: its 4 top edges, 4 upright ones, 3 faces named, its front and back", kept.join() === "4,4,3,2", kept);
  check("... and no direction or normal left waiting for JS to delete it", left === 0, left);
}

// ---------------------------------------------------------------- a curve fitted through points
// (The kernel's edge maker is not handed to JS's collector at all: watched as it is made.)
{
  const oc = getOC() as unknown as Record<string, unknown>;
  const Maker = oc.BRepBuilderAPI_MakeEdge as new (...a: unknown[]) => { isDeleted(): boolean };
  const makers: { isDeleted(): boolean }[] = [];
  const watched = function (...a: unknown[]) {
    const m = new Maker(...a);
    makers.push(m);
    return m;
  };
  Object.setPrototypeOf(watched, Maker);
  watched.prototype = Maker.prototype;
  oc.BRepBuilderAPI_MakeEdge = watched;
  let edge;
  try {
    edge = makeBSplineApproximation(Array.from({ length: 9 }, (_, i) => [10 * Math.cos(i / 4), 10 * Math.sin(i / 4), i]));
  } finally {
    oc.BRepBuilderAPI_MakeEdge = Maker;
  }
  const [a, b] = [edge.startPoint.toTuple(), edge.endPoint.toTuple()];
  check("a curve fitted through nine points: from the first to the last", near(a[0], 10, 1e-6) && near(a[2], 0, 1e-6) && near(b[0], 10 * Math.cos(2), 1e-6) && near(b[2], 8, 1e-6), [a, b]);
  check("... and the kernel's edge maker deleted once it has made it", makers.length === 1 && makers.every((m) => m.isDeleted()), makers.map((m) => m.isDeleted()));
}

done();
