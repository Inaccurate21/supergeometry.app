// Run: npx tsx tests/constructpicks.test.ts
// Construction planes and axes worked out from what is tapped on the model: a plane square to a round edge, a plane
// turned about an edge, a midplane, an axis along an edge or through a round face's middle. Each held to the figure
// worked out by hand.
import { register } from "node:module";

// (The tools reach the sketch's fonts and the page as they load: stand-ins are enough here.)
register(
  "data:text/javascript," +
    encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === "opentype.js") return { url: "data:text/javascript,export const parse = () => null; export default {}", shortCircuit: true };
  return n(s, c);
}
export async function load(url, ctx, next) {
  if (/\\.(woff2?|ttf|otf|css|png|svg)($|[?])/.test(url)) return { format: "module", source: "export default ''", shortCircuit: true };
  return next(url, ctx);
}`),
);
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["document", "window", "localStorage", "navigator", "matchMedia", "requestAnimationFrame", "HTMLElement", "getComputedStyle", "self", "location"]) if (!(k in globalThis)) (globalThis as any)[k] = any;

const { after, check, cylinder, done, extrude, sketch, XZ } = await import("./kit");
const { DocStore } = await import("../src/doc/store");
const { CurvePointPlaneOp } = await import("../src/tools/planeOps");
type V = [number, number, number];
const L = (a: V) => Math.hypot(...a);
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => [a[0] / L(a), a[1] / L(a), a[2] / L(a)];

/** A stand-in app: the project store and the bodies of the last build. */
let result: any = null;
const view: any = new Proxy({ body: (id: string) => result?.bodies.find((b: any) => b.id === id), toScreen: (p: any) => [p.x * 10, p.y * 10], pick: () => null }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
const app: any = new Proxy({ store: new DocStore(), view, ui: any, selection: [], sketchPlane: () => null, sketchCurves: () => [], preview: () => Promise.resolve() }, { get: (t, k) => (k in t ? (t as any)[k] : () => any) });
const build = async (fs: any[]) => ((result = (await after(fs)).r), result);
const revolve = (id: string, entities: any[]) => {
  const s = sketch(`${id}-s`, XZ(), entities);
  return [s, { id, name: id, type: "revolve", source: (extrude("x", s, 1) as any).source, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" }];
};

// ---- A plane square to a cylinder's rim where it is tapped: on the rim, square to it there - it holds the axis.
// (It was square to the short straight piece the rim is drawn with: up to 3 degrees off, a little inside the rim.)
for (const r of [1, 5, 100]) {
  await build(cylinder("C", r, 10));
  const b = result.bodies.find((x: any) => x.id === "C");
  const edge = b.edges.findIndex((e: any) => e.type === "CIRCLE" && e.mid[2] > 5);
  let worst = 0;
  let off = 0;
  for (const t of [0.1, 0.37, 1.3, 2.9, 4.4]) {
    const op: any = new CurvePointPlaneOp(app, true);
    op.slots[0].accept({ kind: "edge", body: "C", edge, point: [r * Math.cos(t), r * Math.sin(t), 10] });
    const p = op.make();
    worst = Math.max(worst, p ? L(cross(unit(p.normal), [-Math.sin(t), Math.cos(t), 0])) : 1);
    off = Math.max(off, p ? Math.abs(Math.hypot(p.origin[0], p.origin[1]) - r) + Math.abs(p.origin[2] - 10) : 1);
  }
  check(`a plane square to the rim of a cylinder of radius ${r}, tapped at five places: square to the rim, on it`, worst < 1e-9 && off < 1e-9 * r, { worst, off });
}

// ---- A plane turned about an upright edge of a block, measured from its top face: the edge stands square to that face,
// so there is nothing to turn from - said so. (Nothing was made and the hint only repeated what to tap.) About a top
// edge from the top: 0, 90, 180, 360, -45 degrees and a hair, each where the figure says.
{
  const { EdgeAnglePlaneOp } = await import("../src/tools/planeOps");
  const { block } = await import("./kit");
  await build(block("B", 20, 10, 5));
  const b = result.bodies.find((x: any) => x.id === "B");
  const top = b.faces.find((f: any) => f.normal[2] > 0.99);
  const up = b.edges.findIndex((e: any) => Math.abs(e.dir[2]) > 0.99 && Math.abs(e.mid[0]) < 1e-9 && Math.abs(e.mid[1]) < 1e-9);
  const op: any = new EdgeAnglePlaneOp(app);
  op.slots[0].accept({ kind: "edge", body: "B", edge: up, point: [0, 0, 2] });
  op.ref = top.plane;
  check("a plane turned about an upright edge from the top face: not made, and the hint says why", !op.make() && /square to that face/.test(op.hint()), op.hint());
  const front = b.edges.findIndex((e: any) => Math.abs(e.mid[2] - 5) < 1e-9 && Math.abs(e.mid[1]) < 1e-9);
  const d = unit(sub(b.edges[front].end, b.edges[front].start));
  let worst = 0;
  for (const deg of [0, 90, 180, 360, -45, 1e-7, 30]) {
    const t = (deg * Math.PI) / 180;
    const want: V = [0, 1, 2].map((i) => [0, 0, 1][i] * Math.cos(t) + cross(d, [0, 0, 1])[i] * Math.sin(t)) as V;
    const at: any = new EdgeAnglePlaneOp(app);
    at.slots[0].accept({ kind: "edge", body: "B", edge: front, point: [10, 0, 5] });
    at.ref = top.plane;
    at.angle = deg;
    const p = at.make();
    worst = Math.max(worst, p ? L(sub(unit(p.normal), want)) + Math.abs(p.origin[2] - 5) + Math.abs(p.origin[1]) : 1);
  }
  check("a plane turned about a top edge from the top face, 0 to 360 degrees: where the figure says", worst < 1e-12, worst);
}

// ---- A midplane between two faces a little apart (the walls of a drafted box, 0.5 and 2 degrees): halfway between
// their directions too. (It took the first face's direction and leaned off the middle by half the angle.) Faces
// that cross (3 degrees and more apart) are refused; exactly facing faces give the plane between them.
{
  const { midplane } = await import("../src/tools/ops");
  let worst = 0;
  for (const deg of [0, 0.5, 2]) {
    const t = (deg * Math.PI) / 180;
    const m = midplane({ origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] }, { origin: [0, 0, 10], normal: [0, -Math.sin(t), -Math.cos(t)], xDir: [1, 0, 0] });
    worst = Math.max(worst, m ? L(cross(unit(m.normal), [0, Math.sin(t / 2), Math.cos(t / 2)])) + Math.abs(m.origin[2] - 5) + Math.abs(m.normal[0] * m.xDir[0] + m.normal[1] * m.xDir[1] + m.normal[2] * m.xDir[2]) : 1);
  }
  const crossing = midplane({ origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] }, { origin: [0, 0, 10], normal: [0, Math.sin(0.06), Math.cos(0.06)], xDir: [1, 0, 0] });
  check("a midplane of faces 0, 0.5 and 2 degrees apart: halfway between them in place and direction; 3.4 degrees: refused", worst < 1e-12 && !crossing, { worst, crossing });
  // Faces of a tilted part facing each other exactly: the first face's own directions, to the last digit.
  const n0: V = unit([0.963, -0.71, 0.859]);
  const x0: V = unit(cross(n0, [1, 0, 0]));
  const tilted = midplane({ origin: [1, 2, 3], normal: n0, xDir: x0 }, { origin: [1 + 8 * n0[0], 2 + 8 * n0[1], 3 + 8 * n0[2]], normal: [-n0[0], -n0[1], -n0[2]], xDir: x0 });
  check("a midplane of a tilted part's facing sides: the first side's directions exactly", !!tilted && tilted.normal.every((v, i) => v === n0[i]) && tilted.xDir.every((v, i) => v === x0[i]), tilted);
}

// ---- Axis Along Edge: along a straight edge, through a round one's centre; none for an ellipse's edge, which has no
// line to lie along. (An axis was made from its start, pointing the way the curve goes at its middle, off the curve.)
{
  const { edgeAxis } = await import("../src/tools/slots");
  const el = sketch("e", { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, [{ id: "el", kind: "ellipse", center: [0, 0], rx: 10, ry: 4, rotation: 0 } as never]);
  await build([el, extrude("E", el, 5)]);
  const b = result.bodies.find((x: any) => x.id === "E");
  const oval = b.edges.find((e: any) => e.type === "ELLIPSE");
  const side = b.edges.find((e: any) => e.type === "LINE");
  await build(cylinder("C", 5, 10, 3, 4));
  const rim = result.bodies[0].edges.find((e: any) => e.type === "CIRCLE");
  const ra = edgeAxis(rim) as any;
  const sa = edgeAxis(side) as any;
  check("Axis Along Edge: none for an ellipse's edge; along a straight one; through a rim's centre", !!oval && edgeAxis(oval) === null && !!sa && L(cross(unit(sa.dir), [0, 0, 1])) < 1e-12 && !!ra && L(sub(ra.origin, [3, 4, ra.origin[2]])) < 1e-9 && L(cross(unit(ra.dir), [0, 0, 1])) < 1e-12, { oval: oval && edgeAxis(oval), sa, ra });
}

// ---- Axis of a round face: a dome, a vase, the round on a cylinder's rim - their middle line, whatever the mesh. (A dome's
// came out 0.6 degrees off, a vase's 1.3, and a whole ring's (torus) was a line across it.) A whole ball and a whole
// ring have no one axis to give: refused, as any face that is not round.
{
  const { surfaceAxis } = await import("../src/tools/axisOps");
  const dome = revolve("D", [{ id: "a", kind: "arc", a: [5, 0], m: [5 * Math.SQRT1_2, 5 * Math.SQRT1_2], b: [0, 5] }, { id: "l", kind: "line", a: [0, 5], b: [0, 0] }, { id: "l2", kind: "line", a: [0, 0], b: [5, 0] }]);
  const vase = revolve("V", [{ id: "sp", kind: "spline", points: [[4, 0], [6, 4], [3, 9], [5, 14]], closed: false, mode: "fit" }, { id: "l1", kind: "line", a: [5, 14], b: [0, 14] }, { id: "l2", kind: "line", a: [0, 14], b: [0, 0] }, { id: "l3", kind: "line", a: [0, 0], b: [4, 0] }]);
  const ring = revolve("T", [{ id: "tc", kind: "circle", center: [10, 0], radius: 2 }]);
  // A bent pipe's elbow: a quarter of a ring. (Refused: its normals go every way round the tube.)
  const elbow = [ring[0], { ...(ring[1] as object), angle: 90 }];
  const ball = revolve("S", [{ id: "a", kind: "arc", a: [0, -5], m: [5, 0], b: [0, 5] }, { id: "l", kind: "line", a: [0, 5], b: [0, -5] }]);
  const off = (fs: any[], id: string, type: string) => {
    const b = result.bodies.find((x: any) => x.id === id);
    const f = b.faces.findIndex((x: any) => x.type === type);
    const ax = f >= 0 ? surfaceAxis(app, id, f) : undefined;
    return ax === undefined ? "no face" : ax && L(cross(unit(ax.dir as V), [0, 0, 1])) + Math.hypot(ax.origin[0], ax.origin[1]);
  };
  const got: Record<string, unknown> = {};
  for (const [name, fs, id, type] of [["dome", dome, "D", "SPHERE"], ["vase", vase, "V", "REVOLUTION_SURFACE"], ["ring", ring, "T", "TORUS"], ["elbow", elbow, "T", "TORUS"], ["ball", ball, "S", "SPHERE"]] as const) {
    await build(fs as any[]);
    got[name] = off(fs as any[], id, type);
  }
  await build(cylinder("C", 5, 10));
  const top = result.bodies[0].edges.filter((e: any) => e.type === "CIRCLE" && e.mid[2] > 5).map((e: any) => ({ body: "C", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }));
  await build([...cylinder("C", 5, 10), { id: "F", name: "F", type: "fillet", edges: top, radius: 1 }]);
  got.round = off([], "C", "TORUS");
  const right = (v: unknown) => typeof v === "number" && v < 1e-6;
  check("the axis of a dome, a vase, a rounded rim, a ring and a quarter ring: their middle line; a whole ball: none", right(got.dome) && right(got.vase) && right(got.round) && right(got.ring) && right(got.elbow) && got.ball === null, got);
}

// A straight edge stored as a spline (from a STEP file): Axis Along Edge lies along it (it said to tap a straight
// edge). One bowed by a thousandth of a mm is no line. Three points a hundred-thousandth of a mm apart and not in a
// line make a plane (they were refused as on one line); three in a line still do not.
{
  const { edgeAxis } = await import("../src/tools/slots");
  const straight = edgeAxis({ type: "BSPLINE_CURVE", start: [1, 2, 3], mid: [6, 2, 3], end: [11, 2, 3], length: 10, dir: [1, 0, 0] });
  const bowed = edgeAxis({ type: "BSPLINE_CURVE", start: [1, 2, 3], mid: [6, 2.001, 3], end: [11, 2, 3], length: 10 + 3e-7, dir: [1, 0, 0] });
  check("a straight spline edge gives an axis along it; a bowed one none", !!straight && L(sub(straight.origin as V, [1, 2, 3])) < 1e-12 && Math.abs((straight.dir as V)[0] - 1) < 1e-12 && bowed === null, { straight, bowed });
  const { ThreePointPlaneOp } = await import("../src/tools/planeOps");
  const op: any = new ThreePointPlaneOp(any);
  const e = 1e-5;
  op.pts = [[0, 0, 0], [e, 0, 0], [0, e, 0]];
  const tiny = op.make();
  op.pts = [[0, 0, 0], [e, 0, 0], [2 * e, 0, 0]];
  const inLine = op.make();
  op.pts = [[0, 0, 0], [0, 0, 0], [0, 10, 0]];
  const same = op.make();
  check("three points 0.00001 apart make a plane; three in a line, or two the same, do not", !!tiny && Math.abs(tiny.normal[2]) > 1 - 1e-12 && inLine === null && same === null, { tiny, inLine, same });
  // Three in a line 0.0001 mm apart, 100 mm and 10 m out, in many directions: no plane (a plane turned by rounding
  // alone came out). Three 0.0001 mm apart there, not in a line: a plane.
  let planes = 0;
  for (const out of [100, 1e4])
    for (let k = 0; k < 200; k++) {
      const d: V = [Math.cos(k), Math.sin(k * 1.7), Math.cos(k * 2.3)];
      const o: V = [out * Math.sin(k * 0.3), out * Math.cos(k * 0.7), out];
      op.pts = [o, o.map((x, i) => x + 1e-4 * d[i]), o.map((x, i) => x + 2.7e-4 * d[i])];
      if (op.make()) planes++;
    }
  op.pts = [[100, 100, 100], [100 + 1e-4, 100, 100], [100, 100 + 1e-4, 100]];
  const off = op.make();
  check("three points in a line 0.0001 apart far from the middle: no plane; not in a line: a plane", planes === 0 && !!off && Math.abs(off.normal[2]) > 1 - 1e-9, { planes, off });
}

done();
