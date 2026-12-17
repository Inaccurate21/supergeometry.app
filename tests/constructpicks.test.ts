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

done();
