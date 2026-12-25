// Run: npx tsx tests/sketchtool.test.ts
// The Sketch tool itself on a stand-in app: the real project store and engine, a view that turns a point of the
// sketch's plane into a screen point and back at 10 px a millimetre, a panel and a tool column that keep what the tool
// shows. Driven as a user does: presses, moves and releases at points of the plane, the tools in the column, the
// boxes and buttons of the panel.
import { register } from "node:module";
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
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === Symbol.iterator ? undefined : any), apply: () => any, construct: () => any, set: () => true });
const cls = new Set<string>();
const body = new Proxy({ classList: { add: (...c: string[]) => c.forEach((x) => cls.add(x)), remove: (...c: string[]) => c.forEach((x) => cls.delete(x)), toggle: (c: string, on?: boolean) => ((on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c), cls.has(c)), contains: (c: string) => cls.has(c) } }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
const store0 = new Map<string, string>();
const g = globalThis as any;
g.document = new Proxy({ body, querySelector: () => null, querySelectorAll: () => [], activeElement: null, createElement: () => any, getElementById: () => any, addEventListener() {}, removeEventListener() {} }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
g.window = new Proxy({ innerWidth: 1400, innerHeight: 900, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
g.innerWidth = 1400;
g.innerHeight = 900;
g.devicePixelRatio = 1;
g.localStorage = { getItem: (k: string) => store0.get(k) ?? null, setItem: (k: string, v: string) => store0.set(k, v), removeItem: (k: string) => store0.delete(k) };
if (!("navigator" in g) || !g.navigator?.userAgent) g.navigator = { userAgent: "node", maxTouchPoints: 0 };
let raf: (() => void)[] = [];
g.requestAnimationFrame = (f: () => void) => (raf.push(f), raf.length);
g.cancelAnimationFrame = () => {};
for (const k of ["MutationObserver", "ResizeObserver", "matchMedia", "HTMLElement", "HTMLInputElement", "getComputedStyle", "self", "location", "Image", "CanvasTexture"]) if (!(k in g)) g[k] = any;

const { settings } = await import("../src/settings");
settings.value.snap = { ...settings.value.snap, grid: false, guideLines: false, points3d: false };
settings.value.numpad = false;
const kit = await import("./kit");
const { regenerate } = await import("../src/kernel/engine");
const { DocStore } = await import("../src/doc/store");
const { SketchTool } = await import("../src/tools/sketch");
const vp = await import("../src/view/viewport");
const geom = await import("../src/geom");
const C = await import("../src/sketch/constraints");
const three = await import("three");

/** Screen: 10 px a millimetre, the plane's origin at (500, 500), v up. */
const S = 10, O = 500;
const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };

function makeApp(features: any[] = []) {
  const store = new DocStore();
  store.doc = { ...store.doc, features: structuredClone(features) };
  let result: any = null;
  let tool: any = null;
  let plane: any = XY;
  const log = { panel: null as any, hints: [] as (string | null)[], toasts: [] as string[], tools: [] as any[], bottom: [] as any[], unknown: new Set<string>() };
  const w2s = (w: number[]) => {
    const uv = geom.toPlane(plane, w as any);
    return [O + uv[0] * S, O - uv[1] * S] as [number, number];
  };
  const s2w = (x: number, y: number, pl: any) => {
    const p0 = vp.sketchToWorld(plane, [(x - O) / S, (O - y) / S]).toArray();
    const n = plane.normal;
    const den = n[0] * pl.normal[0] + n[1] * pl.normal[1] + n[2] * pl.normal[2];
    if (Math.abs(den) < 1e-9) return null;
    const t = ((pl.origin[0] - p0[0]) * pl.normal[0] + (pl.origin[1] - p0[1]) * pl.normal[1] + (pl.origin[2] - p0[2]) * pl.normal[2]) / den;
    return [p0[0] + n[0] * t, p0[1] + n[1] * t, p0[2] + n[2] * t];
  };
  const cam = new Proxy(
    {
      worldPerPixel: () => 1 / S,
      viewDir: () => new three.Vector3(-plane.normal[0], -plane.normal[1], -plane.normal[2]),
      ortho: true,
      flatForNow: false,
      target: new three.Vector3(),
      setOrtho() {},
      lookAlong() {},
      fit() {},
      get camera() {
        const c = new three.PerspectiveCamera(50, 1, 0.1, 1e5);
        const n = plane.normal, o = plane.origin;
        c.position.set(o[0] + n[0] * 500, o[1] + n[1] * 500, o[2] + n[2] * 500);
        c.up.set(...(plane.xDir[2] === 0 && n[2] !== 0 ? [0, 1, 0] : [0, 0, 1]));
        c.lookAt(o[0], o[1], o[2]);
        c.updateMatrixWorld();
        return c;
      },
    },
    { get: (t, k) => (k in t ? (t as any)[k] : any) },
  );
  /** The sketch's curves and points under a screen spot (points first), as the view picks them. */
  const pick = (x: number, y: number, opts: any = {}) => {
    // An edge of a body under the spot, as the view finds it on screen.
    if (opts.curves === false && opts.bodies !== false && opts.edges !== false) {
      let best: any = null;
      for (const b of result?.bodies ?? [])
        for (const g of b.edgeGroups)
          for (let i = g.start; i + 1 < g.start + g.count; i += 2) {
            const [p, q] = [i, i + 1].map((k) => w2s([b.edgePositions[k * 3], b.edgePositions[k * 3 + 1], b.edgePositions[k * 3 + 2]]));
            const L2 = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2;
            const t = L2 ? Math.max(0, Math.min(1, ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / L2)) : 0;
            const d = Math.hypot(x - p[0] - t * (q[0] - p[0]), y - p[1] - t * (q[1] - p[1]));
            const z = b.edgePositions[i * 3 + 2];
            if (d < (opts.edgeTolPx ?? 8) && L2 && (!best || d < best.d - 1e-6 || (d < best.d + 1e-6 && z > best.z))) best = { d, z, body: b.id, edge: g.edge };
          }
      return best ? { kind: "edge", body: best.body, edge: best.edge, point: s2w(x, y, plane) } : null;
    }
    if (!opts.curves) return null;
    const sid = typeof opts.curves === "string" ? opts.curves : tool?.activeSketch;
    if (!sid) return null;
    const tol = (opts.edgeTolPx ?? 8) / S;
    const w = s2w(x, y, plane);
    if (!w) return null;
    const uv = geom.toPlane(plane, w as any);
    const es = app.sketchCurves(sid);
    let bestP: any = null;
    for (const e of es) {
      if (e.id.startsWith("bnd-") || e.id.startsWith("lnk-")) continue;
      for (const q of C.pointsOf(e)) {
        const d = Math.hypot(q.at[0] - uv[0], q.at[1] - uv[1]);
        if (d < tol && (!bestP || d < bestP.d)) bestP = { d, e: e.id, p: q.p, at: q.at };
      }
    }
    if (bestP && opts.points !== false) return { kind: "point", sketch: sid, entity: bestP.e, p: bestP.p, point: w };
    let best: any = null;
    for (const e of es) {
      const d = Math.min(...curves.entityPrims(e).map((pr: any) => curves.closestOnPrim(pr, uv).d));
      if (d < tol && (!best || d < best.d)) best = { d, id: e.id };
    }
    return best ? { kind: "curve", sketch: sid, entity: best.id, point: w } : null;
  };
  const view: any = new Proxy(
    {
      width: 1000,
      height: 1000,
      cam,
      grid: { setPlane: (p: any) => p !== geom.GROUND && (plane = p) },
      get bodyList() { return result?.bodies ?? []; },
      get shownBodies() { return (result?.bodies ?? []).map((b: any) => b.id); },
      body: (id: string) => result?.bodies.find((b: any) => b.id === id),
      construction: { planes: [], axes: [] },
      pick,
      surfaceAt: () => null,
      rayToPlane: (x: number, y: number, pl: any) => s2w(x, y, pl),
      toScreen: (v: any) => w2s(Array.isArray(v) ? v : v.toArray()),
      coveredInsets: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
      setOriginPlanesVisible() {},
      requestRender() {},
      planeOf: (id: string) => ({ XY, XZ: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, YZ: { origin: [0, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] } } as any)[id],
    },
    { get: (t, k) => (k in t ? (t as any)[k] : (log.unknown.add("view." + String(k)), any)) },
  );
  const ui: any = new Proxy(
    {
      showPanel: (p: any) => (log.panel = p),
      setHint: (h: string | null) => log.hints.push(h),
      toast: (s: string) => log.toasts.push(s),
      setTools: (t: any[]) => (log.tools = t),
      setBottom: (t: any[]) => (log.bottom = t),
      setLabel() {},
      updatePanelValues() {},
      setPanelWarning() {},
    },
    { get: (t, k) => (k in t ? (t as any)[k] : (log.unknown.add("ui." + String(k)), any)) },
  );
  let pending: Promise<any> = Promise.resolve();
  const take = (r: any, fs: any[]) => {
    result = r;
    if (r.sketchEntities && fs === store.doc.features) store.adopt((d: any) => { for (const f of d.features) if (f.type === "sketch" && r.sketchEntities[f.id]) f.entities = r.sketchEntities[f.id]; });
    tool?.refresh?.();
    return r;
  };
  const app: any = new Proxy(
    {
      store,
      view,
      ui,
      kernel: { idle: false, regenerate },
      get result() { return result; },
      selection: [],
      setSelection() {},
      setHover() {},
      light() {},
      refreshUndo() {},
      firstShape: () => false,
      isolated: null,
      bottomTools: () => [],
      mainTools: () => [],
      setTool(t: any) {
        const was = tool;
        tool = null;
        was?.exit();
        tool = t;
        t?.enter();
      },
      preview(fs: any[]) {
        pending = pending.then(async () => take(await regenerate(structuredClone(fs)), fs));
        return pending;
      },
      sketchPlane: (id: string) => result?.sketchPlanes?.[id] ?? store.find(id)?.plane,
      sketchCurves: (id: string) => [...(store.find<any>(id)?.entities ?? []), ...(result?.sketchBoundaries?.[id] ?? [])],
      sketchFeature: (id: string) => store.find(id),
    },
    { get: (t, k) => (k in t ? (t as any)[k] : (log.unknown.add("app." + String(k)), () => undefined)) },
  );
  // The project changed: built again, as the app does.
  store.onChange(() => {
    const fs = store.doc.features;
    pending = pending.then(async () => (fs === store.doc.features ? take(await regenerate(structuredClone(fs as any[])), fs as any[]) : null));
  });
  const settle = async () => {
    for (let i = 0; i < 6; i++) {
      await pending;
      await new Promise((r) => setTimeout(r, 0));
      const q = raf;
      raf = [];
      for (const f of q) f();
    }
  };
  const build = async () => take(await regenerate(structuredClone(store.doc.features as any[])), store.doc.features as any[]);
  const items = () => (log.panel?.items ?? []) as any[];
  const item = (label: string) => {
    const it = items().find((i) => i.label === label || (typeof i.label === "string" && i.label.startsWith(label + " (")));
    if (!it) throw new Error(`no item ${label}: ${items().map((i) => i.label ?? i.type).join(", ")}`);
    return it;
  };
  const type = (label: string, v: number, expr: string | null = null) => {
    const it = item(label);
    it.onExpr?.(expr);
    it.onInput(v);
  };
  // Pointer, at a point of the sketch's plane.
  const P = (u: number, v: number, extra: any = {}) => ({ x: O + u * S, y: O - v * S, type: "mouse", shift: false, tol: 8, ...extra });
  let mode: "idle" | "captured" | "pending" = "idle";
  let at0: any = null;
  const press = (u: number, v: number, extra: any = {}) => {
    const p = P(u, v, extra);
    tool.hover?.(p);
    at0 = p;
    mode = tool.down?.(p) ? "captured" : "pending";
  };
  const move = (u: number, v: number, extra: any = {}) => {
    const p = P(u, v, extra);
    if (mode === "captured") return tool.drag?.(p);
    if (mode === "pending" && Math.hypot(p.x - at0.x, p.y - at0.y) >= 4) {
      if (tool.dragStart?.(at0)) {
        mode = "captured";
        tool.drag?.(p);
      } else mode = "idle";
    }
    if (mode === "idle" && !at0) tool.hover?.(p);
  };
  const release = (u: number, v: number, count = 1, extra: any = {}) => {
    const p = P(u, v, extra);
    if (mode === "captured") tool.up?.(p);
    else if (mode === "pending") tool.tap?.(p, count);
    mode = "idle";
    at0 = null;
  };
  /** A click: hover, press, release where it was (a tap). */
  const click = (u: number, v: number, count = 1, extra: any = {}) => {
    tool.hover?.(P(u, v, extra));
    press(u, v, extra);
    release(u, v, count, extra);
  };
  /** Press at one point, move in steps to another, let go there. */
  const drag = (u0: number, v0: number, u1: number, v1: number, extra: any = {}) => {
    press(u0, v0, extra);
    for (let i = 1; i <= 5; i++) move(u0 + ((u1 - u0) * i) / 5, v0 + ((v1 - v0) * i) / 5, extra);
    release(u1, v1, 1, extra);
  };
  const key = (k: string, extra: any = {}) => tool.key?.({ key: k, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, preventDefault() {}, stopPropagation() {}, ...extra });
  /** The app's Undo and Redo while the tool is on. */
  const undo = () => {
    if (tool instanceof SketchTool) {
      if (tool.undoPoint()) return;
      tool.stopDrawing();
    } else if (tool) app.setTool(null);
    store.undo();
  };
  const redo = () => {
    if (tool instanceof SketchTool) tool.stopDrawing();
    else if (tool) app.setTool(null);
    store.redo();
  };
  const toolItem = (id: string) => {
    const all = [...log.tools, ...log.tools.flatMap((t: any) => t.children ?? []), ...log.bottom];
    const it = all.find((t: any) => t.id === id);
    if (!it) throw new Error(`no tool ${id}: ${all.map((t: any) => t.id).join(", ")}`);
    return it;
  };
  return { app, store, log, settle, build, items, item, type, press, move, release, click, drag, key, undo, redo, toolItem, P, get tool() { return tool; }, open: (t: any) => app.setTool(t), get plane() { return plane; } };
}
const curves = await import("../src/sketch/curves");
const edit = await import("../src/sketch/edit");
const params = await import("../src/doc/params");

/** What is wrong with a sketch's ties: names of curves that are gone, and constraints the solver would move. */
function integrity(f: any): string[] {
  const bad: string[] = [];
  const ids = new Set((f.entities ?? []).map((e: any) => e.id));
  for (const c of f.constraints ?? []) for (const id of C.refsOf(c)) if (!ids.has(id)) bad.push(`constraint ${c.type} ${c.id} names gone ${id}`);
  for (const l of f.links ?? []) if (!ids.has(l.id)) bad.push(`link names gone ${l.id}`);
  for (const r of f.repeats ?? []) {
    for (const id of r.src ?? []) if (!ids.has(id)) bad.push(`repeat ${r.id} src gone ${id}`);
  }
  for (const r of f.refs ?? []) if (!ids.has(r.id)) bad.push(`ref gone ${r.id}`);
  const ents = new Map((f.entities ?? []).map((e: any) => [e.id, e]));
  for (const e of f.entities ?? []) for (const k of Object.values(e)) if (typeof k === "number" && !Number.isFinite(k)) bad.push(`entity ${e.id} has ${k}`);
  // Solved again as each rebuild does: nothing moves.
  if (f.constraints?.length) {
    const r = C.solveFine(f.entities, f.constraints, f.refs?.length ? { fixed: new Set(f.refs.map((x: any) => x.id)) } : {});
    if (!r.ok) bad.push("constraints can't all be met");
    else
      r.entities.forEach((e: any, i: number) => {
        const a = JSON.stringify(e, (_k, v) => (typeof v === "number" ? Math.round(v * 1e7) / 1e7 : v));
        const b = JSON.stringify(f.entities[i], (_k, v) => (typeof v === "number" ? Math.round(v * 1e7) / 1e7 : v));
        if (a !== b) bad.push(`solving moves ${e.id}: ${b} -> ${a}`);
      });
  }
  void ents;
  return bad;
}

// ---------------------------------------------------------------- the checks

const { check, done } = kit;
const sketchOf = (A: any) => A.store.features.find((f: any) => f.type === "sketch");
const near = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-9;
/** A 20 x 10 outline of four lines drawn with the Line tool (level and upright as drawn), and a circle at (30, 5). */
async function outline() {
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem("line").run();
  for (const [u, v] of [[0, 0], [20, 0], [20, 10], [0, 10], [0, 0]]) A.click(u, v);
  A.toolItem("circle-center").run();
  A.click(30, 5);
  A.click(33, 5);
  A.toolItem("select").run();
  await A.settle();
  return A;
}
const lineAt = (A: any, a: number[], b: number[]) => sketchOf(A).entities.find((e: any) => e.kind === "line" && near(e.a, a) && near(e.b, b));

// Rotate and Move's turn, applied: the curves stay where they were turned to (their Horizontal and Vertical went on
// holding them, and the next solve turned them back).
{
  const A = await outline();
  A.toolItem("rotate").run();
  A.click(10, 0, 2);
  A.click(0, 0);
  A.type("Angle", 30);
  A.item("Apply").onClick();
  await A.settle();
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
  const at = (u: number, v: number) => [u * c - v * s, u * s + v * c];
  check("outline turned 30 degrees stays turned", !!lineAt(A, at(0, 0), at(20, 0)) && !!lineAt(A, at(20, 0), at(20, 10)) && !!lineAt(A, at(20, 10), at(0, 10)), sketchOf(A).entities);
  check("its level and upright ties let go", !(sketchOf(A).constraints ?? []).some((k: any) => k.type === "horizontal" || k.type === "vertical"));
  A.undo();
  await A.settle();
  check("undo: back square", !!lineAt(A, [0, 0], [20, 0]) && (sketchOf(A).constraints ?? []).some((k: any) => k.type === "horizontal"));
}
{
  const A = await outline();
  A.toolItem("move").run();
  A.click(20, 5);
  A.type("Rotate", 30);
  A.item("Apply").onClick();
  await A.settle();
  const l = sketchOf(A).entities.find((e: any) => e.kind === "line" && Math.abs(e.a[0] - e.b[0]) > 1e-6 && Math.abs(e.a[1] - e.b[1]) > 1e-6);
  check("Move with Rotate 30: the side is turned", !!l && Math.abs(Math.abs(Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0])) * 180 / Math.PI - 120) < 1e-6, l);
}

// Split on a curve of a pattern whose count follows a variable: the pattern is of both pieces (it kept the first piece
// alone, and the next count made copies of half the curve).
{
  const A = await outline();
  A.store.commit((d: any) => (d.variables = [{ name: "n", expr: "3" }]));
  await A.settle();
  A.toolItem("patternLinear").run();
  A.click(20, 5);
  A.type("Count", 3, "n");
  A.type("Spacing", 30);
  A.type("Direction", 0);
  A.item("Apply").onClick();
  A.toolItem("select").run();
  A.key("Escape");
  A.toolItem("split").run();
  A.click(20, 3);
  await A.settle();
  A.store.commit((d: any) => (d.variables = [{ name: "n", expr: "4" }]));
  await A.settle();
  const s = sketchOf(A);
  const column = (x: number) => s.entities.filter((e: any) => e.kind === "line" && Math.abs(e.a[0] - x) < 1e-9 && Math.abs(e.b[0] - x) < 1e-9).reduce((t: number, e: any) => t + Math.abs(e.b[1] - e.a[1]), 0);
  check("split pattern side: every copy still the whole side", [50, 80, 110].every((x) => Math.abs(column(x) - 10) < 1e-9), [50, 80, 110].map(column));
  check("the pattern is of both pieces", s.repeats?.[0]?.src.length === 2, s.repeats);
}

// Join on two lines drawn on, the second one's end held on the first one's run: no tie of the line to itself is left.
{
  const A = await outline();
  A.toolItem("line").run();
  A.click(30, 20);
  A.click(35, 20);
  A.click(40, 20);
  A.click(40, 20, 2);
  A.toolItem("trim-join").run();
  A.click(32, 20);
  await A.settle();
  const s = sketchOf(A);
  const l = lineAt(A, [30, 20], [40, 20]);
  check("joined into one line", !!l && s.entities.length === 6, s.entities);
  check("no constraint holds the line's end on itself", !(s.constraints ?? []).some((c: any) => c.pts?.length === 1 && c.curves?.[0] === c.pts[0].e), s.constraints);
}

// Extend with two taps: the two ends that now meet stay joined (the join was put on, then dropped with the ties on
// points that moved). The line to reach tapped on its far half grows at its near end.
{
  const A = await outline();
  A.toolItem("line").run();
  A.click(25, 12);
  A.click(25, 20);
  A.click(25, 20, 2);
  A.click(40, 30);
  A.click(45, 30);
  A.click(45, 30, 2);
  A.click(50, 32);
  A.click(50, 40);
  A.click(50, 40, 2);
  A.toolItem("extend").run();
  A.click(25, 13);
  A.click(5, 0);
  A.click(44, 30);
  A.click(50, 33);
  await A.settle();
  const s = sketchOf(A);
  const bottom = lineAt(A, [0, 0], [25, 0]);
  const up = lineAt(A, [25, 0], [25, 20]);
  const l1 = lineAt(A, [40, 30], [50, 30]);
  const l2 = lineAt(A, [50, 30], [50, 40]);
  check("Extend: the bottom grows to the upright, it is not turned round", !!bottom && !!up, s.entities);
  const joined = (x: any, y: any) => !!x && !!y && (s.constraints ?? []).some((c: any) => c.type === "coincident" && c.pts?.length === 2 && c.pts.some((p: any) => p.e === x.id) && c.pts.some((p: any) => p.e === y.id));
  check("Extend: the upright's end is joined to the bottom", joined(bottom, up), s.constraints);
  check("Extend: two free lines that now meet are joined", !!l1 && !!l2 && joined(l1, l2), s.entities.slice(-2));
}

// Scale by reference: the circle's centre and a point on it can be tapped as the two points (the scale gimbal sits
// on the centre and took those taps).
{
  const A = await outline();
  A.toolItem("scale").run();
  A.click(33, 5);
  A.item("Reference: stays put").onClick();
  A.click(30, 5);
  A.click(33, 5);
  const t: any = A.tool;
  check("Scale reference: both points taken", JSON.stringify([t.edit.refA, t.edit.refB]) === "[[30,5],[33,5]]", [t.edit.refA, t.edit.refB]);
}

// Trim or Fillet on a curve of a pattern whose count follows a variable: the pattern is of what is left of the curve,
// and its copies follow (a trimmed side's second piece was left out; a rectangle trimmed or rounded took its pattern
// with it, and the copies no longer followed the count).
for (const how of ["trim", "trim rectangle", "fillet rectangle"]) {
  const A = await outline();
  A.store.commit((d: any) => (d.variables = [{ name: "n", expr: "3" }]));
  await A.settle();
  const rect = how.endsWith("rectangle");
  if (rect) (A.toolItem("rect-diagonal").run(), A.click(40, 20), A.click(44, 30));
  else (A.toolItem("line").run(), A.click(15, 5), A.click(25, 5), A.toolItem("line").run(), A.click(15, 8), A.click(25, 8));
  A.toolItem("select").run();
  await A.settle();
  A.toolItem("patternLinear").run();
  A.click(rect ? 40 : 20, rect ? 25 : 2);
  // This fork picks one curve per tap (a tap does not take the whole rectangle), so the other sides are tapped too.
  if (rect) (A.click(44, 22), A.click(41, 20), A.click(41, 30));
  A.type("Count", 3, "n");
  A.type("Spacing", 30);
  A.type("Direction", 0);
  A.item("Apply").onClick();
  A.toolItem("select").run();
  A.key("Escape");
  await A.settle();
  if (how === "trim") (A.toolItem("trim-cut").run(), A.click(20, 6.5));
  if (how === "trim rectangle") (A.toolItem("trim-cut").run(), A.click(44, 25));
  if (how === "fillet rectangle") (A.toolItem("fillet-round").run(), A.click(44, 30), A.click(60, -20), A.toolItem("select").run());
  await A.settle();
  A.store.commit((d: any) => (d.variables = [{ name: "n", expr: "4" }]));
  await A.settle();
  const s = sketchOf(A);
  const src = s.repeats?.[0]?.src ?? [];
  const want = how === "trim" ? 2 : how === "trim rectangle" ? 3 : 5;
  check(`${how} on a pattern's curve: the pattern is of what is left`, src.length === want && integrity(s).length === 0, [s.repeats, integrity(s)]);
  const copies = s.entities.filter((e: any) => e.id.startsWith("rp-"));
  check(`${how} on a pattern's curve: the copies follow the count`, copies.length === want * 3, copies.length);
}

// Mirror: a tap on a line of the shape picked mirrors the shape across that line, as the hint says (the tap let the
// line go instead). A single picked line tapped again is let go.
{
  const A = await outline();
  A.toolItem("mirror").run();
  A.click(10, 0);
  const picked = A.tool.selected.size;
  A.click(20, 5);
  await A.settle();
  const s = sketchOf(A);
  check("Mirror across the shape's own side: the outline is mirrored", picked === 4 && !!lineAt(A, [40, 0], [20, 0]) && !!lineAt(A, [20, 10], [40, 10]) && s.entities.filter((e: any) => e.kind === "line").length === 7, s.entities);
  const B = await outline();
  B.toolItem("line").run();
  B.click(50, 0);
  B.click(50, 10);
  B.toolItem("mirror").run();
  B.click(50, 5);
  B.click(50, 6);
  await B.settle();
  check("Mirror: the one picked line tapped again is let go", B.tool.selected.size === 0 && sketchOf(B).entities.length === 6, [B.tool.selected.size, sketchOf(B).entities.length]);
}

// A pattern's count typed far too big (a key held too long): no more copies than a count from a variable makes, and
// said (200000 made the tool throw on each redraw).
{
  const A = await outline();
  A.toolItem("patternLinear").run();
  A.click(20, 5);
  A.type("Count", 200000);
  A.type("Spacing", 30);
  A.item("Apply").onClick();
  await A.settle();
  const copies = sketchOf(A).entities.length - 5;
  check("a linear pattern's count of 200000: 499 copies, and said", copies === 499 && A.log.toasts.some((t: string) => /Up to 500 copies/.test(t)), [copies, A.log.toasts]);
}

// A finger dragging a corner, or a rectangle's corner, when a second finger comes down (the view router breaks the
// drag off): the sketch is as it was, no step, no drag left going; closed, nothing of the half move is kept.
{
  for (const rect of [false, true]) {
    const A = await outline();
    if (rect) (A.toolItem("rect-diagonal").run(), A.click(40, 20), A.click(44, 30), A.toolItem("select").run(), await A.settle());
    const before = JSON.stringify(sketchOf(A));
    const u0 = A.store.undoStack.length;
    const T = { type: "touch", tol: 10 };
    const [u, v] = rect ? [44, 30] : [20, 0];
    A.press(u, v, T);
    A.move(u + 1, v, T);
    A.move(u + 3, v, T);
    const moved = JSON.stringify(sketchOf(A)) !== before;
    A.tool.breakOff();
    await A.settle();
    const live = !!(A.tool as any).sdrag;
    A.app.setTool(null);
    await A.settle();
    check(`${rect ? "a rectangle's corner" : "a corner"} dragged, a second finger: the sketch as it was, no step, no drag left`, moved && !live && JSON.stringify(sketchOf(A)) === before && A.store.undoStack.length === u0, { moved, live, steps: A.store.undoStack.length - u0 });
  }
  // Undo tapped with another finger while a corner is dragged: the app breaks the drag off (as above), then undoes.
  // The circle drawn last stays gone when the finger lifts (the let-go of the drag put it back).
  const A = await outline();
  const u0 = A.store.undoStack.length;
  A.press(20, 0);
  A.move(21, 0);
  A.move(23, 0);
  A.tool.breakOff();
  A.undo();
  A.release(25, 0);
  await A.settle();
  const kinds = sketchOf(A).entities.map((e: any) => e.kind).join(",");
  check("Undo while a corner is dragged: the last shape is gone and stays gone, the corner where it was", kinds === "line,line,line,line" && !!lineAt(A, [0, 0], [20, 0]) && A.store.undoStack.length === u0 - 1 && A.store.redoStack.length === 1, { kinds, steps: A.store.undoStack.length - u0 });
}

// ---- The grid locked (Settings): the sketch gimbal's arrows move by the grid's size, as the drawing tools go by it.
// (They stepped by the zoom: 10 px a millimetre here gives half millimetres, and what was moved left the grid's lines.)
{
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  const t: any = A.tool;
  const slide = (to: number) => {
    t.sdrag = { kind: "gimbal", part: { kind: "axis", i: 0 }, from: A.P(0, 0), refs: [], center: [0, 0], last: { d: [0, 0], ang: 0 } };
    t.dragGeometry(A.P(to, 0));
    const d = t.sdrag.last.d[0];
    t.sdrag = null;
    return d;
  };
  const free = slide(3.3);
  settings.value.gridLocked = true;
  settings.value.gridStep = 2;
  const locked = slide(3.3);
  settings.value.gridLocked = false;
  settings.value.gridStep = 1;
  check("an arrow of the sketch gimbal dragged 3.3 mm: by the zoom 3.5, with a 2 mm grid locked 4", Math.abs(free - 3.5) < 1e-9 && Math.abs(locked - 4) < 1e-9, { free, locked });
}

// A tap that would give a shape no size (its second tap on its centre or first point again, as a snap pulls a tap
// 1 mm away back onto it; a rectangle with no width): left out, the tool still waits for that point, and the next
// tap makes the shape. (The shape was dropped with no word.)
{
  const cases: [string, number[][], number[], (e: any) => boolean][] = [
    ["circle-center", [[10, 10], [10, 10]], [13, 10], (e) => e.kind === "circle" && Math.abs(e.radius - 3) < 1e-9],
    ["circle-2pt", [[10, 10], [10, 10]], [16, 10], (e) => e.kind === "circle" && Math.abs(e.radius - 3) < 1e-9],
    ["circle-3pt", [[10, 10], [16, 10], [13, 10]], [13, 13], (e) => e.kind === "circle" && Math.abs(e.radius - 3) < 1e-9],
    ["rect-diagonal", [[10, 10], [10, 10]], [14, 13], (e) => e.kind === "rect" && Math.abs(e.w - 4) < 1e-9 && Math.abs(e.h - 3) < 1e-9],
    ["rect-diagonal", [[10, 10], [10, 15]], [14, 15], (e) => e.kind === "rect" && Math.abs(e.w - 4) < 1e-9 && Math.abs(e.h - 5) < 1e-9],
    ["rect-center", [[10, 10], [12, 10]], [12, 11], (e) => e.kind === "rect" && Math.abs(e.w - 4) < 1e-9 && Math.abs(e.h - 2) < 1e-9],
    ["rect-3pt", [[10, 10], [14, 10], [12, 10]], [12, 13], (e) => e.kind === "rect" && Math.abs(e.w - 4) < 1e-9 && Math.abs(e.h - 3) < 1e-9],
    ["polygon-6", [[10, 10], [10, 10]], [13, 10], (e) => e.kind === "polygon" && Math.abs(e.radius - 3) < 1e-9],
    ["ellipse", [[10, 10], [10, 10]], [14, 10], (e) => e.kind === "ellipse" && Math.abs(e.rx - 4) < 1e-9],
    ["arc-3pt", [[10, 10], [10, 10]], [16, 10], (e) => e.kind === "line" || e.kind === "arc"],
    ["arc-center", [[10, 10], [10, 10]], [13, 10], () => true],
    ["line", [[10, 10], [10, 10]], [14, 10], (e) => e.kind === "line" && Math.abs(e.b[0] - e.a[0] - 4) < 1e-9],
  ];
  for (const [id, taps, last, good] of cases) {
    const A = makeApp();
    A.open(new SketchTool(A.app, { plane: XY as any }));
    await A.settle();
    A.toolItem(id).run();
    for (const [u, v] of taps) A.click(u, v);
    await A.settle();
    const none = (sketchOf(A)?.entities ?? []).length === 0;
    A.click(last[0], last[1]);
    if (id === "ellipse") A.click(10, 12);
    if (id === "arc-3pt") A.click(13, 13);
    if (id === "arc-center") A.click(10, 13);
    await A.settle();
    const es = sketchOf(A)?.entities ?? [];
    // (Here a rectangle or a polygon is drawn as its joined sides - Settings → "Rectangles and polygons as lines": its
    // size read from them.)
    const sides = es.length > 1 && es.every((e: any) => e.kind === "line");
    const xs = es.flatMap((e: any) => [e.a?.[0], e.b?.[0]]), ys = es.flatMap((e: any) => [e.a?.[1], e.b?.[1]]);
    const asShape = sides && /^rect/.test(id) ? { kind: "rect", w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) } : sides && /^polygon/.test(id) ? { kind: "polygon", radius: (Math.max(...xs) - Math.min(...xs)) / 2 } : es[0];
    check(`${id}: taps ${JSON.stringify(taps)} make nothing yet, the next tap makes the shape`, none && es.length >= 1 && es.every((e: any) => e.kind !== "circle" || e.radius > 1e-9) && good(asShape), JSON.stringify(es));
  }
}

// Trim between tangent lines: the arc left ends exactly where each line touches it and is joined to the line's end,
// so a radius typed afterwards keeps the outline closed. (Its ends were about a ten-thousandth of a mm off the
// touching points and not tied to the lines: a new radius pulled the outline open and its extrude failed.) The same
// for a rectangle's side cut by a circle, its sides then sized.
{
  const outer = (c1: number[], r1: number, c2: number[], r2: number, side: number) => {
    const d = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]);
    const u = [(c2[0] - c1[0]) / d, (c2[1] - c1[1]) / d];
    const cos = (r1 - r2) / d, sin = Math.sqrt(1 - cos * cos) * side;
    const n = [u[0] * cos - u[1] * sin, u[0] * sin + u[1] * cos];
    return [[c1[0] + r1 * n[0], c1[1] + r1 * n[1]], [c2[0] + r2 * n[0], c2[1] + r2 * n[1]]];
  };
  const [a1, b1] = outer([0, 0], 20, [0, -80], 8, 1);
  const [a2, b2] = outer([0, 0], 20, [0, -80], 8, -1);
  const tan = (l: string, c: string) => ({ id: `t${l}${c}`, type: "tangent", curves: [l, c] });
  const on = (c: string, l: string, p: string) => ({ id: `o${l}${p}`, type: "coincident", curves: [c], pts: [{ e: l, p }] });
  const ends = (es: any[]) => es.filter((e: any) => e.kind === "line" || e.kind === "arc").flatMap((e: any) => [[e.id + "a", e.a], [e.id + "b", e.b]]);
  const gap = (es: any[]) => Math.max(...ends(es).map(([k, q]: any) => Math.min(...ends(es).filter(([k2]: any) => k2 !== k).map(([, q2]: any) => Math.hypot(q[0] - q2[0], q[1] - q2[1])))));
  const cases: [string, any[], any[], number[][], number[], Record<string, number>][] = [
    ["two circles with tangent lines, the inner arcs trimmed, the head's radius typed 25",
      [{ id: "C1", kind: "circle", center: [0, 0], radius: 20 }, { id: "C2", kind: "circle", center: [0, -80], radius: 8 }, { id: "L1", kind: "line", a: a1, b: b1 }, { id: "L2", kind: "line", a: a2, b: b2 }],
      [tan("L1", "C1"), tan("L1", "C2"), tan("L2", "C1"), tan("L2", "C2"), on("C1", "L1", "a"), on("C2", "L1", "b"), on("C1", "L2", "a"), on("C2", "L2", "b"), { id: "fx", type: "fix", pts: [{ e: "C1", p: "c" }] }],
      [[0, -20], [0, -72]], [0, 20], { Radius: 25 }],
    ["a rectangle's top cut by a circle, the piece inside and the circle's top trimmed, its bottom made 50 long",
      [{ id: "R1", kind: "polyline", points: [[0, 0], [40, 0], [40, 20], [0, 20]], closed: true }, { id: "C1", kind: "circle", center: [20, 20], radius: 6 }], [],
      [[17, 20], [23, 25.196]], [20, 0], { Length: 50 }],
  ];
  for (const [what, entities, constraints, taps, at, sizes] of cases) {
    const A = makeApp([{ id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities, constraints }]);
    A.open(new SketchTool(A.app, { sketchId: "SK" } as any));
    await A.settle();
    A.toolItem("trim-cut").run();
    for (const [u, v] of taps) (A.click(u, v), await A.settle());
    const cut = sketchOf(A).entities;
    const exact = what.startsWith("two") ? cut.filter((e: any) => e.kind === "line").every((l: any) => cut.some((c: any) => c.kind === "arc" && (near(c.a, l.a) || near(c.b, l.a)) && Math.abs(Math.hypot(l.a[0], l.a[1]) - 20) < 1e-9 && Math.abs((l.b[0] - l.a[0]) * l.a[0] + (l.b[1] - l.a[1]) * l.a[1]) < 1e-9 * Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) * 20)) : true;
    A.toolItem("select").run();
    A.click(-400, -400);
    A.click(at[0], at[1]);
    for (const [k, v] of Object.entries(sizes)) A.type(k, v);
    await A.settle();
    const after = sketchOf(A).entities;
    check(`${what}: the outline closed after the trim and after the size`, gap(cut) < 1e-9 && gap(after) < 1e-7, [gap(cut), gap(after)]);
    if (what.startsWith("two")) check(`${what}: the arc's ends exactly on the head's touching points`, exact, cut);
  }
}

// A circle sized by its diameter, then trimmed to an arc: a radius typed into the arc's box takes the place of that
// diameter (it was refused as contradicting the sketch, and in the first seconds after opening nothing was said). A
// radius the sketch cannot take is still refused, and said.
{
  const arc = { id: "A", kind: "arc", a: [20, 0], m: [0, 20], b: [-20, 0] };
  const A = makeApp([{ id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities: [arc], constraints: [{ id: "d", type: "dim", curves: ["A"], prop: "diameter", value: 40 }, { id: "f", type: "fix", pts: [{ e: "A", p: "c" }], at: [0, 0] }] }]);
  A.open(new SketchTool(A.app, { sketchId: "SK" } as any));
  await A.settle();
  A.toolItem("select").run();
  A.click(-400, -400);
  A.click(14.142, 14.142);
  A.type("Radius", 25);
  await A.settle();
  const a = sketchOf(A).entities.find((e: any) => e.id === "A");
  const dims = sketchOf(A).constraints.filter((c: any) => c.type === "dim");
  check("an arc that was a circle of diameter 40: radius 25 typed is taken", Math.abs(Math.hypot(a.m[0], a.m[1]) - 25) < 1e-6 && dims.length === 1 && dims[0].prop === "radius" && dims[0].value === 25 && !A.log.toasts.length, { a, dims, toasts: A.log.toasts });
  const B = makeApp([{ id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities: [arc], constraints: ["a", "b", "c"].map((p) => ({ id: `f${p}`, type: "fix", pts: [{ e: "A", p }], at: p === "a" ? [20, 0] : p === "b" ? [-20, 0] : [0, 0] })) }]);
  B.open(new SketchTool(B.app, { sketchId: "SK" } as any));
  await B.settle();
  B.toolItem("select").run();
  B.click(-400, -400);
  B.click(14.142, 14.142);
  // (Half a second after the page opened.)
  const now0 = performance.now;
  performance.now = () => 500;
  B.type("Radius", 25);
  performance.now = now0;
  await B.settle();
  check("an arc held at both ends and its centre: radius 25 refused, and said", B.log.toasts.some((t: string) => /contradicts/.test(t)), B.log.toasts);
}

// A corner round's radius typed before the corners are tapped: each corner takes it. (Each took a tenth of its own
// side, 1 and 2 here, and the 3 typed was dropped without a word.) Too big for a corner: refused, and said.
{
  const A = await outline();
  A.toolItem("fillet-round").run();
  A.type("Radius", 3);
  for (const [u, v] of [[20, 10], [0, 0]]) (A.click(u, v), await A.settle());
  A.click(60, 60);
  A.toolItem("select").run();
  await A.settle();
  const radii = sketchOf(A).entities.filter((e: any) => e.kind === "arc").map((e: any) => Math.round(curves.arcFrom3(e.a, e.m, e.b)!.r * 1e9) / 1e9);
  check("corner round 3 typed, then two corners tapped: both rounded 3", radii.length === 2 && radii.every((r: number) => r === 3), radii);
  A.toolItem("fillet-round").run();
  A.type("Radius", 8);
  A.click(20, 0);
  await A.settle();
  check("... 8 typed, a corner of the 10 high side tapped: refused, and said", sketchOf(A).entities.filter((e: any) => e.kind === "arc").length === 2 && A.log.toasts.some((t: string) => /too short/.test(t)), A.log.toasts);
}

// A constraint chip tapped a second time takes the constraint off, and says which. (It went with no word.)
{
  const A = await outline();
  A.toolItem("select").run();
  A.click(-40, -40);
  A.click(10, 0);
  A.click(10, 10, 1, { shift: true });
  await A.settle();
  const chip = (name: string) => (A.item("Constraints").chips as any[]).find((c) => c.label === name);
  const before = (sketchOf(A).constraints ?? []).length;
  const on = chip("Parallel");
  check("two lines picked: a Parallel chip", !!on, (A.item("Constraints").chips as any[]).map((c) => [c.label, c.on]));
  if (!on.on) (on.onClick(), await A.settle());
  check("... tapped: parallel is on", (sketchOf(A).constraints ?? []).some((c: any) => c.type === "parallel") && chip("Parallel")?.on);
  A.log.toasts.length = 0;
  chip("Parallel").onClick();
  await A.settle();
  check("... tapped again: it is off, and said", !(sketchOf(A).constraints ?? []).some((c: any) => c.type === "parallel") && A.log.toasts.some((t: string) => /^Parallel removed/.test(t)), A.log.toasts);
  void before;
}

// A line dragged away and let go where it began: nothing to undo and no line in History. (It added an "Edit" that
// did nothing, and Undo took that back first.) A real drag still is one step.
{
  const A = await outline();
  A.click(-40, -40);
  const was = JSON.stringify(sketchOf(A));
  const steps = (A.store as any).undoStack.length;
  A.press(10, 0);
  for (const [u, v] of [[11, 1], [13, 3], [16, 0], [10, 0]]) A.move(u, v);
  A.release(10, 0);
  await A.settle();
  check("a line dragged and let go where it began: the sketch as it was, nothing to undo", JSON.stringify(sketchOf(A)) === was && (A.store as any).undoStack.length === steps, [(A.store as any).undoStack.length - steps, sketchOf(A).log.at(-1)]);
  A.press(10, 0);
  for (const [u, v] of [[11, 1], [13, 3], [14, 3]]) A.move(u, v);
  A.release(14, 3);
  await A.settle();
  check("... dragged to another place: one step, said in its list", (A.store as any).undoStack.length === steps + 1 && sketchOf(A).log.at(-1)?.op === "Edit", [(A.store as any).undoStack.length - steps, sketchOf(A).log.at(-1)]);
}

// A corner rounded or bevelled by a tap is named so in History's list of the sketch. (It said Constraint.)
for (const [variant, name] of [["fillet-round", "Fillet"], ["fillet-chamfer", "Chamfer"]]) {
  const A = await outline();
  A.toolItem(variant).run();
  A.click(20, 0);
  await A.settle();
  A.click(-40, -40);
  await A.settle();
  const last = sketchOf(A).log.at(-1);
  check(`a corner tapped with ${name}, then empty space: the step is "${name}"`, last?.op === name && sketchOf(A).entities.length === 6, last);
  A.toolItem("select").run();
}

// Two corners rounded by taps, the second's radius still showing, then Undo: only the second round goes; Undo again
// takes the first. (Both went at once, and Redo brought back only the first.)
{
  const A = await outline();
  A.toolItem("fillet-round").run();
  A.type("Radius", 2);
  A.click(20, 0);
  await A.settle();
  A.click(20, 10);
  await A.settle();
  const arcs = () => sketchOf(A).entities.filter((e: any) => e.kind === "arc").length;
  check("two corners tapped: two rounds", arcs() === 2, arcs());
  A.undo();
  await A.settle();
  check("... Undo: the second round goes, the first stays", arcs() === 1 && (A.store as any).redoStack.length === 0, [arcs(), (A.store as any).redoStack.length]);
  A.click(-40, -40);
  await A.settle();
  check("... a tap on empty space then: still the one round, nothing to undo added", arcs() === 1 && sketchOf(A).log.at(-1)?.op === "Fillet" && sketchOf(A).log.at(-1)?.n === 1, sketchOf(A).log.at(-1));
  A.undo();
  await A.settle();
  check("... Undo again: no round left", arcs() === 0, arcs());
  A.redo();
  await A.settle();
  check("... Redo: the first round back", arcs() === 1, arcs());
}

// A rectangle drawn 40 x 20 with its width typed as a variable, then two corners rounded: the sizes stay (as how far
// its opposite sides are apart) and still drive it, and it stays a rectangle. (They went with the rectangle.)
{
  const A = makeApp();
  A.store.commit((d: any) => (d.variables = [{ name: "W", expr: "40" }]));
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem("rect-diagonal").run();
  A.click(0, 0);
  if (A.items().some((i: any) => i.label === "Values")) A.item("Values").onClick();
  A.type("Width", 40, "W");
  A.type("Height", 20);
  (A.tool as any).doneTool();
  await A.settle();
  A.toolItem("fillet-round").run();
  A.type("Radius", 3);
  for (const [u, v] of [[40, 20], [0, 0]]) (A.click(u, v), await A.settle());
  A.click(60, 60);
  A.toolItem("select").run();
  await A.settle();
  const box = () => {
    const ps = sketchOf(A).entities.flatMap((e: any) => [e.a, e.b, e.m].filter(Boolean));
    return [Math.min(...ps.map((p: any) => p[0])), Math.max(...ps.map((p: any) => p[0])), Math.min(...ps.map((p: any) => p[1])), Math.max(...ps.map((p: any) => p[1]))];
  };
  const sizes = (sketchOf(A).constraints ?? []).filter((c: any) => c.type === "distance");
  check("a sized rectangle rounded at two corners keeps its two sizes", sizes.length === 2 && sizes.some((c: any) => c.expr === "W" && c.value === 40) && sizes.some((c: any) => c.value === 20), sketchOf(A).constraints);
  A.app.setTool(null);
  A.store.commit((d: any) => (d.variables = [{ name: "W", expr: "55" }]));
  await A.settle();
  const b = box();
  check("... W made 55: 55 wide, still 20 high", Math.abs(b[1] - b[0] - 55) < 1e-6 && Math.abs(b[3] - b[2] - 20) < 1e-6, b);
  const lines = sketchOf(A).entities.filter((e: any) => e.kind === "line");
  check("... its sides still level and upright", lines.length === 4 && lines.every((l: any) => Math.abs(l.a[0] - l.b[0]) < 1e-6 || Math.abs(l.a[1] - l.b[1]) < 1e-6), lines);
  check("... and its sketch is sound", !integrity(sketchOf(A)).length, integrity(sketchOf(A)));
}
// That rectangle rounded at all four corners, turned 30 degrees with Move, then W changed: it stays a rectangle, turned.
// (Its level and upright ties were let go at the turn and nothing kept its sides square: it came out skewed.)
{
  const A = makeApp();
  A.store.commit((d: any) => (d.variables = [{ name: "W", expr: "40" }]));
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem("rect-diagonal").run();
  A.click(0, 0);
  if (A.items().some((i: any) => i.label === "Values")) A.item("Values").onClick();
  A.type("Width", 40, "W");
  A.type("Height", 20);
  (A.tool as any).doneTool();
  await A.settle();
  A.toolItem("fillet-round").run();
  A.type("Radius", 3);
  for (const [u, v] of [[0, 0], [40, 0], [40, 20], [0, 20]]) (A.click(u, v), await A.settle());
  A.click(60, 60);
  A.toolItem("select").run();
  A.click(-50, -50);
  A.click(20, 0, 2);
  await A.settle();
  A.toolItem("move").run();
  A.type("Rotate", 30);
  A.item("Apply").onClick();
  await A.settle();
  A.toolItem("select").run();
  await A.settle();
  A.app.setTool(null);
  A.store.commit((d: any) => (d.variables = [{ name: "W", expr: "50" }]));
  await A.settle();
  const ls = sketchOf(A).entities.filter((e: any) => e.kind === "line");
  const ang = (l: any) => Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]);
  const gapOf = (p: any, q: any) => Math.abs((q.a[0] - p.a[0]) * Math.sin(ang(p)) - (q.a[1] - p.a[1]) * Math.cos(ang(p)));
  const turned = ls.length === 4 && ls.every((l: any) => [0, 1, 2, 3].some((k) => Math.abs(Math.sin(ang(l) - Math.PI / 6 - (k * Math.PI) / 2)) < 1e-4));
  const gaps = ls.length === 4 ? [gapOf(ls[0], ls[2]), gapOf(ls[1], ls[3])].sort((a, b) => a - b) : [];
  check("a sized rounded rectangle turned 30, then W 50: 50 x 20, its sides still square and turned", turned && Math.abs(gaps[0] - 20) < 1e-6 && Math.abs(gaps[1] - 50) < 1e-6, [gaps, ls]);
}

// A heart's face offset out by 4 round its whole outline: what the tool shows before Apply is what the sketch then
// builds, in a sketch from an older version (its curves' offsets joined halfway at the notch) and in a new one (cut
// where they cross). The picture showed the new way on an older sketch.
{
  const { parseSVG } = await import("../src/io/svg");
  const heart = parseSVG('<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="54mm" viewBox="0 0 60 54"><path d="M30 52 C 12 38 2 28 2 16 C 2 7 9 2 16 2 C 22 2 27 5 30 10 C 33 5 38 2 44 2 C 51 2 58 7 58 16 C 58 28 48 38 30 52 Z"/></svg>').entities;
  const top = { origin: [0, 0, 10], xDir: [1, 0, 0], normal: [0, 0, 1] };
  const round = (es: any[]) => JSON.stringify(es.map((e) => ({ ...e, id: "" })), (_k, v) => (typeof v === "number" ? Math.round(v * 1e6) / 1e6 : v));
  const shown: Record<number, string> = {};
  for (const gen of [3, 4]) {
    const A = makeApp([
      { ...kit.sketch("s", XY as any, heart), gen },
      { ...kit.extrude("b", { id: "s", entities: heart } as any, 10), gen },
      { id: "k", name: "Sketch 2", type: "sketch", plane: top, attachedTo: { body: "b", center: [0, 0, 10], normal: [0, 0, 1], area: 1000, step: "b" }, entities: [], constraints: [], gen },
    ]);
    await A.build();
    A.open(new SketchTool(A.app, { sketchId: "k" } as any));
    await A.settle();
    A.toolItem("offset").run();
    A.click(-14, 25);
    await A.settle();
    A.type("Distance", 4);
    if ((A.tool as any).offsetResult().some((e: any) => e.kind !== "line" && Math.hypot(...(e.points?.[0] ?? e.a ?? [0, 0])) < 20)) A.type("Distance", -4);
    const preview = (A.tool as any).offsetResult();
    shown[gen] = round(preview);
    A.item("Apply").onClick();
    await A.settle();
    const built = (A.app.result.sketchBoundaries?.k ?? []).filter((e: any) => e.id.startsWith("lnk-"));
    check(`a heart's face offset out round its notch, sketch of version ${gen}: the picture is what is built`, preview.length === 6 && round(built) === round(preview), { preview: preview.length, built: built.length, toasts: A.log.toasts });
  }
  check("the two versions do differ there", shown[3] !== shown[4]);
}

// Lines drawn from their middle.
{
  const lineOf = (A: any) => sketchOf(A).entities.find((e: any) => e.kind === "line");
  const lenOf = (l: any) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  // The Length in a phone's card follows the whole line, as the length typed is the whole line's (it showed half).
  {
    const A = makeApp();
    A.open(new SketchTool(A.app, { plane: XY as any }));
    await A.settle();
    A.toolItem("line-mid").run();
    A.click(10, 10);
    A.tool.hover(A.P(20, 10));
    await A.settle();
    // (What the Length in a phone's card shows as the finger moves.)
    const shown = A.tool.liveValue("len", [20, 10]);
    check("a line from its middle: the Length shown while drawing is the whole line", Math.abs(shown - 20) < 1e-9, shown);
    A.key("Escape");
  }
  // A length typed in the box by the line as a variable: the line follows the variable (it kept only the number).
  {
    const A = makeApp();
    A.open(new SketchTool(A.app, { plane: XY as any }));
    await A.settle();
    A.store.commit((d: any) => (d.variables = [{ name: "L", expr: "50" }]));
    A.toolItem("line-mid").run();
    A.click(0, 0);
    A.tool.hover(A.P(5, 0));
    // (As the box by the line takes "L": its length and its text.)
    Object.assign(A.tool, { lenExpr: { v: 50, text: "L" }, typedThisShape: true });
    A.tool.locks.len = 50;
    A.tool.placeTyped();
    await A.settle();
    const dim = sketchOf(A).constraints.find((c: any) => c.type === "dim" && c.prop === "length");
    A.store.commit((d: any) => (d.variables = [{ name: "L", expr: "70" }]));
    await A.settle();
    check("a line from its middle typed L long: it follows L", dim?.expr === "L" && Math.abs(lenOf(lineOf(A)) - 70) < 1e-6, { dim, line: lineOf(A) });
  }
  // An end tapped on a circle's edge stays on it (it came off when the circle changed).
  {
    const A = makeApp();
    A.open(new SketchTool(A.app, { plane: XY as any }));
    await A.settle();
    A.toolItem("circle-center").run();
    A.click(40, 0);
    A.click(45, 0);
    A.toolItem("line-mid").run();
    A.click(40, 20);
    A.click(40, 5);
    A.toolItem("select").run();
    await A.settle();
    A.click(-400, -400);
    A.click(40 + 5 * Math.SQRT1_2, -5 * Math.SQRT1_2);
    A.type("Diameter", 20);
    await A.settle();
    const c = sketchOf(A).entities.find((e: any) => e.kind === "circle");
    const l = lineOf(A);
    check("a line from its middle ending on a circle: the circle made bigger, the end still on it", Math.abs(Math.hypot(l.b[0] - c.center[0], l.b[1] - c.center[1]) - c.radius) < 1e-6 && Math.abs(c.radius - 10) < 1e-9, { l, c });
  }
  // A middle tapped on another line's middle, a line's side or a circle's edge stays there when that shape changes
  // (it came loose); the other shape deleted, the line stays as it was.
  {
    const mid = (l: any) => [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2];
    const byId = (A: any, id: string) => sketchOf(A).entities.find((e: any) => e.id === id);
    const draw = async (other: (A: any) => void, m: number[]) => {
      const A = makeApp();
      A.open(new SketchTool(A.app, { plane: XY as any }));
      await A.settle();
      other(A);
      A.toolItem("select").run();
      A.toolItem("line-mid").run();
      A.click(m[0], m[1]);
      A.tool.hover(A.P(m[0] + 4, m[1] + 7));
      A.click(m[0] + 4, m[1] + 7);
      A.toolItem("select").run();
      await A.settle();
      const [o, n] = sketchOf(A).entities;
      return { A, o: o.id, n: n.id };
    };
    const level = (A: any) => (A.toolItem("line-2pt").run(), A.click(5, 5), A.click(25, 5), A.click(25, 5));
    {
      const { A, o, n } = await draw(level, [15, 5]);
      A.click(-400, -400);
      A.click(8, 5);
      A.type("Length", 40);
      await A.settle();
      const l = byId(A, o);
      check("a line from its middle on another line's middle: that line made 40 long, the middles still meet", Math.hypot(mid(byId(A, n))[0] - mid(l)[0], mid(byId(A, n))[1] - mid(l)[1]) < 1e-6 && Math.abs(lenOf(l) - 40) < 1e-6, { l, n: byId(A, n) });
      // Saved and opened again: nothing moves, and it still holds.
      const B = makeApp(JSON.parse(JSON.stringify(A.store.doc.features)));
      await B.build();
      B.open(new SketchTool(B.app, { sketchId: sketchOf(B).id } as any));
      await B.settle();
      const l1 = byId(B, o);
      B.drag(l1.b[0], l1.b[1], l1.b[0] + 10, l1.b[1]);
      await B.settle();
      check("opened again, that line (40 long) dragged by its end: the middles still meet", Math.hypot(mid(byId(B, n))[0] - mid(byId(B, o))[0], mid(byId(B, n))[1] - mid(byId(B, o))[1]) < 1e-6 && Math.abs(byId(B, o).a[0] - l1.a[0] - 10) < 1e-6, { o: byId(B, o), n: byId(B, n) });
      const n0 = byId(A, n);
      A.click(-400, -400);
      A.click(mid(byId(A, o))[0] - 10, 5);
      A.item("Delete").onClick();
      await A.settle();
      check("that line deleted: the line from its middle stays as it was", !byId(A, o) && JSON.stringify(byId(A, n)) === JSON.stringify(n0), { n: byId(A, n), n0 });
    }
    {
      const { A, o, n } = await draw(level, [10, 5]);
      A.drag(5, 5, 5, 15);
      await A.settle();
      const l = byId(A, o);
      const m = mid(byId(A, n));
      check("a line from its middle on a line's side: that line turned, the middle still on it", Math.abs((l.b[0] - l.a[0]) * (m[1] - l.a[1]) - (l.b[1] - l.a[1]) * (m[0] - l.a[0])) < 1e-6 && Math.abs(l.a[1] - 15) < 1e-6, { l, m });
    }
    {
      const { A, o, n } = await draw((A) => (A.toolItem("circle-center").run(), A.click(30, 0), A.click(40, 0)), [30, 10]);
      A.click(-400, -400);
      A.click(20, 0);
      A.type("Diameter", 30);
      await A.settle();
      const c = byId(A, o);
      const m = mid(byId(A, n));
      check("a line from its middle on a circle's edge: the circle made bigger, the middle still on it", Math.abs(Math.hypot(m[0] - c.center[0], m[1] - c.center[1]) - c.radius) < 1e-6 && Math.abs(c.radius - 15) < 1e-9, { c, m });
    }
    // Held level and 20 long from the origin, a line from its middle on its middle typed 10 long at 60 degrees: the
    // whole sketch is fully defined.
    {
      const { A, n } = await draw(level, [15, 5]);
      A.store.commit((d: any) => {
        const s = d.features.find((f: any) => f.type === "sketch");
        const o = s.entities[0].id;
        s.constraints.push({ id: "f1", type: "fix", pts: [{ e: o, p: "a" }], at: [5, 5] }, { id: "f2", type: "dim", curves: [o], prop: "length", value: 20 });
        s.constraints.push({ id: "f3", type: "dim", curves: [n], prop: "length", value: 10 });
      });
      await A.settle();
      const { definedCurves } = await import("../src/sketch/constraints");
      const before = definedCurves(sketchOf(A).entities, sketchOf(A).constraints);
      A.store.commit((d: any) => d.features.find((f: any) => f.type === "sketch").constraints.push({ id: "f4", type: "dim", curves: [n], prop: "angle", value: 60 }));
      await A.settle();
      const after = definedCurves(sketchOf(A).entities, sketchOf(A).constraints);
      check("a line from its middle on another's middle: free to turn until its angle is held, then fully defined", before?.defined.size === 1 && !before.all && after?.all === true, { before, after });
    }
  }
  // A length and an angle typed on a phone are both kept as sizes (the angle was dropped).
  {
    const A = makeApp();
    A.open(new SketchTool(A.app, { plane: XY as any }));
    await A.settle();
    A.toolItem("line-mid").run();
    A.click(0, 0);
    A.tool.hover(A.P(5, 5));
    // (As the card on a phone takes a Length and an Angle.)
    A.tool.locks.len = 40;
    A.tool.locks.ang = 30;
    A.tool.placeTyped();
    A.toolItem("select").run();
    await A.settle();
    const l0 = lineOf(A);
    A.drag(l0.b[0], l0.b[1], l0.b[0] + 4, l0.b[1] - 6);
    await A.settle();
    const l = lineOf(A);
    const ang = (Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI;
    check("a line from its middle typed 40 long at 30 degrees: an end dragged, it stays 40 long at 30 degrees", Math.abs(lenOf(l) - 40) < 1e-6 && Math.abs(ang - 30) < 1e-6, { l0, l });
  }
}

// A line's own end is not offered as its Midpoint, nor both its ends as mirror images across it (no line can do
// either: they were refused with words about constraints to take off). Another line's end, and a circle's centre
// with one end of the line, still are.
{
  const A = makeApp([{ id: "k", name: "Sketch 1", type: "sketch", plane: XY, entities: [{ id: "L", kind: "line", a: [0, -20], b: [0, 20] }, { id: "K", kind: "line", a: [5, 3], b: [-8, 6] }, { id: "C", kind: "circle", center: [10, 5], radius: 2 }], constraints: [] }]);
  await A.build();
  A.open(new SketchTool(A.app, { sketchId: "k" } as any));
  await A.settle();
  A.toolItem("select").run();
  const pick = async (...at: number[][]) => {
    A.click(-400, -400);
    at.forEach((p, i) => A.click(p[0], p[1], 1, i ? { shift: true } : {}));
    await A.settle();
  };
  const labels = () => (A.item("Constraints").chips as any[]).map((c) => c.label);
  await pick([0, 10], [0, 20]);
  const own = labels();
  A.log.toasts.length = 0;
  A.key("M", { shiftKey: true });
  await A.settle();
  check("a line and its own end: no Midpoint, and Shift+M says it doesn't fit", !own.includes("Midpoint") && A.log.toasts.some((t: string) => /doesn't fit/.test(t)) && !sketchOf(A).constraints?.length, { own, toasts: A.log.toasts });
  await pick([0, 10], [0, -20], [0, 20]);
  const ends = labels();
  await pick([0, 10], [5, 3]);
  const other = labels();
  await pick([0, 10], [0, 20], [10, 5]);
  const endAndCentre = labels();
  check("a line and both its ends: no Symmetry; another line's end: Midpoint; one end and a centre: Symmetry", !ends.includes("Symmetry") && other.includes("Midpoint") && endAndCentre.includes("Symmetry"), { ends, other, endAndCentre });
}

// Nor is a line's own end offered as on that line (it always is) or at a distance from it (always 0), nor its two
// ends as one point (no line has no length). Another line's end, and two ends of two lines, still are; and a spline's
// two ends can still be joined to close it.
{
  const A = makeApp([{ id: "k", name: "Sketch 1", type: "sketch", plane: XY, entities: [{ id: "L", kind: "line", a: [0, -20], b: [0, 20] }, { id: "K", kind: "line", a: [5, 3], b: [-8, 6] }, { id: "S", kind: "spline", points: [[20, 0], [30, 10], [40, 0]] }], constraints: [] }]);
  await A.build();
  A.open(new SketchTool(A.app, { sketchId: "k" } as any));
  await A.settle();
  A.toolItem("select").run();
  const pick = async (...at: number[][]) => {
    A.click(-400, -400);
    at.forEach((p, i) => A.click(p[0], p[1], 1, i ? { shift: true } : {}));
    await A.settle();
  };
  const labels = () => (A.item("Constraints").chips as any[]).map((c) => c.label);
  await pick([0, 10], [0, 20]);
  const own = labels();
  A.log.toasts.length = 0;
  A.key("N", { shiftKey: true });
  await A.settle();
  check("a line and its own end: no Coincident or Distance, and Shift+N says it doesn't fit", !own.includes("Coincident") && !own.includes("Distance") && A.log.toasts.some((t: string) => /doesn't fit/.test(t)) && !sketchOf(A).constraints?.length, { own, toasts: A.log.toasts });
  await pick([0, -20], [0, 20]);
  const ends = labels();
  await pick([0, 10], [5, 3]);
  const other = labels();
  await pick([0, 20], [5, 3]);
  const two = labels();
  await pick([20, 0], [40, 0]);
  const spline = labels();
  check("a line's two ends: no Coincident; another line's end, ends of two lines and a spline's two ends: Coincident", !ends.includes("Coincident") && other.includes("Coincident") && two.includes("Coincident") && spline.includes("Coincident"), { ends, other, two, spline });
}

// A shape's corner, end or centre tapped on the origin or on another shape's point stays there when a size is changed
// later, as a line's end does. (A 60 x 40 rectangle drawn from a corner on the origin, its side made 70, grew 5 each
// way and the corner left the origin; a three-point arc's end and a spline's first point were not held either.)
{
  const near = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4;
  const cases: [string, number[][], number[], (es: any[]) => boolean][] = [
    ["rect-diagonal", [[0, 0], [60, 40]], [30, 0], (es) => es.some((e) => e.kind === "line" && (near(e.a, [0, 0]) || near(e.b, [0, 0]))) && es.some((e) => e.kind === "line" && (near(e.a, [70, 0]) || near(e.b, [70, 0])))],
    ["rect-diagonal", [[60, 40], [0, 0]], [30, 0], (es) => es.some((e) => e.kind === "line" && (near(e.a, [0, 0]) || near(e.b, [0, 0])))],
    ["rect-3pt", [[0, 0], [60, 0], [60, 40]], [30, 0], (es) => es.some((e) => e.kind === "line" && (near(e.a, [0, 0]) || near(e.b, [0, 0])))],
    ["rect-center", [[0, 0], [30, 20]], [0, -20], (es) => es.some((e) => e.kind === "line" && (near(e.a, [-35, -20]) || near(e.b, [-35, -20])))],
    ["arc-3pt", [[0, 0], [40, 0], [20, 10]], [20, 10], (es) => near(es[0].a, [0, 0])],
  ];
  for (const [id, taps, side, good] of cases) {
    const A = makeApp();
    A.open(new SketchTool(A.app, { plane: XY as any }));
    await A.settle();
    A.toolItem(id).run();
    for (const [u, v] of taps) A.click(u, v);
    await A.settle();
    A.toolItem("select").run();
    A.click(side[0], side[1]);
    await A.settle();
    const box = A.items().find((i: any) => i.type === "number" && /Length|Radius/.test(i.label));
    box?.onExpr?.(null);
    box?.onInput(Number(box.value) + 10);
    await A.settle();
    const es = sketchOf(A)?.entities ?? [];
    check(`${id} from ${JSON.stringify(taps[0])}: a size changed keeps the point tapped on the origin there`, !!box && good(es), JSON.stringify(es));
  }
  // (From here on the rectangle is kept whole, as the author's setting has it: these checks are of the whole shape -
  // the fork's default, its sides as joined lines, has no rectangle to hold, drag whole or give a width.)
  settings.value.shapesAsLines = false;
  // A spline's first point on the origin, a rectangle's corner on a line's end: held there.
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem("spline").run();
  A.click(0, 0);
  A.click(20, 10);
  A.click(40, 0, 2);
  await A.settle();
  A.toolItem("line").run();
  A.click(-20, 30);
  A.click(10, 30);
  A.key("Escape");
  await A.settle();
  A.toolItem("rect-diagonal").run();
  A.click(10, 30);
  A.click(40, 50);
  await A.settle();
  const sk = sketchOf(A);
  const [sp, ln, rc] = sk.entities;
  const cs = sk.constraints ?? [];
  check("a spline's first point on the origin is held there; a rectangle's corner on a line's end is left free",
    cs.some((c: any) => c.type === "fix" && c.pts?.[0]?.e === sp.id && c.pts[0].p === "k0") && !cs.some((c: any) => c.pts?.some((q: any) => q.e === rc.id)), cs);
}

// The hint in Select names what is picked: a circle's diameter, an arc's radius, a point's X and Y, two picks to tie.
// (Each was told to tap a line to set its size.) And a shape's second point says what the third is.
{
  const A = makeApp([{ id: "k", name: "Sketch 1", type: "sketch", plane: XY, entities: [{ id: "L", kind: "line", a: [0, 0], b: [30, 0] }, { id: "C", kind: "circle", center: [60, 0], radius: 10 }, { id: "A", kind: "arc", a: [80, 0], m: [90, 10], b: [100, 0] }], constraints: [] }]);
  await A.build();
  A.open(new SketchTool(A.app, { sketchId: "k" } as any));
  await A.settle();
  A.toolItem("select").run();
  const hintFor = async (...at: number[][]) => {
    A.click(-400, -400);
    at.forEach((p, i) => A.click(p[0], p[1], 1, i ? { shift: true } : {}));
    await A.settle();
    return A.log.hints.at(-1) ?? "";
  };
  const h = { line: await hintFor([15, 0]), circle: await hintFor([70, 0]), arc: await hintFor([90, 10]), point: await hintFor([0, 0]), two: await hintFor([15, 0], [70, 0]), none: await hintFor() };
  check("Select's hint: a line's length, a circle's diameter, an arc's radius, a point's X and Y, two picks tied in Constraints",
    /length/.test(h.line) && /diameter/.test(h.circle) && /radius/.test(h.arc) && /X and Y/.test(h.point) && /Constraints/.test(h.two) && !/Tap a line/.test(h.circle + h.arc + h.point + h.two) && /Tap a line/.test(h.none), h);
  A.toolItem("arc-3pt").run();
  A.click(0, 40);
  A.click(20, 40);
  await A.settle();
  const bend = A.log.hints.at(-1) ?? "";
  A.tool.undoPoint();
  await A.settle();
  const back = A.log.hints.at(-1) ?? "";
  check("an arc's two ends placed: the hint asks for its bend; Undo of the second end asks for it again", /bend/.test(bend) && /other end/.test(back), { bend, back });
}

// A rectangle dragged by its side moves whole: one drawn from the origin stays where it is, one drawn from a line's end
// goes alone and leaves the line where it is (a rectangle is not joined to another shape's point). (Held by its
// corner, it turned and grew to follow the pointer.)
{
  const runs: [string, (A: any) => void, number[]][] = [
    ["from the origin", (A) => (A.toolItem("rect-diagonal").run(), A.click(0, 0), A.click(30, 20)), [15, 20, 20, 30]],
    ["from a line's end", (A) => (A.toolItem("line").run(), A.click(-20, 20), A.click(10, 30), A.key("Escape"), A.toolItem("rect-diagonal").run(), A.click(10, 30), A.click(40, 50)), [25, 50, 30, 60]],
  ];
  for (const [what, draw, d] of runs) {
    const A = makeApp();
    A.open(new SketchTool(A.app, { plane: XY as any }));
    await A.settle();
    draw(A);
    await A.settle();
    A.toolItem("select").run();
    A.click(-400, -400);
    A.drag(d[0], d[1], d[2], d[3]);
    await A.settle();
    const es = sketchOf(A).entities;
    const r = es.find((e: any) => e.kind === "rect");
    const l = es.find((e: any) => e.kind === "line");
    const moved = what === "from the origin" ? near(r?.center ?? [], [15, 10]) : near(r?.center ?? [], [30, 50]) && near(l.b, [10, 30]);
    check(`a rectangle drawn ${what} dragged by its side: moved whole or not at all, still 30 x 20 and level`, !!r && moved && Math.abs(r.w - 30) < 1e-9 && Math.abs(r.h - 20) < 1e-9 && Math.abs(r.rotation) < 1e-9, es);
  }
}

// A whole rectangle given a new width in its box, its corner held on the origin: it grows away from that corner and
// stays as it was turned. (The solver turned it to keep the corner: one drawn level came out leaning.)
for (const [id, taps, at, want] of [
  ["rect-diagonal", [[0, 0], [20, 10]], [10, 0], { center: [25, 5], h: 10, rotation: 0 }],
  ["rect-3pt", [[0, 0], [30, 30], [10, 50]], [15, 15], { center: [7.67766952966369, 27.67766952966369], h: Math.hypot(20, 20), rotation: Math.PI / 4 }],
] as [string, number[][], number[], any][]) {
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem(id).run();
  for (const [u, v] of taps) A.click(u, v);
  await A.settle();
  A.toolItem("select").run();
  A.click(-400, -400);
  A.click(at[0], at[1], 2);
  await A.settle();
  A.type("Width", 50);
  await A.settle();
  const r = sketchOf(A).entities.find((e: any) => e.kind === "rect");
  check(`${id} from the origin, Width 50 in its box: grows from the corner on the origin, not turned`, !!r && Math.hypot(r.center[0] - want.center[0], r.center[1] - want.center[1]) < 1e-6 && Math.abs(r.w - 50) < 1e-9 && Math.abs(r.h - want.h) < 1e-6 && Math.abs(r.rotation - want.rotation) < 1e-9, r);
}

// A rectangle drawn from the origin, its width typed as a variable: the variable changed, it grows away from the origin
// and stays level. (It turned to keep its corner on the origin, and the part built from it leaned.)
for (const id of ["rect-diagonal", "rect-3pt"]) {
  const A = makeApp();
  A.store.commit((d: any) => (d.variables = [{ name: "W", expr: "40" }]));
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem(id).run();
  A.click(0, 0);
  if (A.items().some((i: any) => i.label === "Values")) A.item("Values").onClick();
  A.type("Width", 40, "W");
  if (id === "rect-3pt") A.click(40, 0);
  A.type("Height", 20);
  (A.tool as any).doneTool();
  await A.settle();
  A.app.setTool(null);
  A.store.commit((d: any) => (d.variables = [{ name: "W", expr: "55" }]));
  await A.settle();
  const r = sketchOf(A).entities.find((e: any) => e.kind === "rect");
  check(`${id} from the origin, W 40 made 55: 55 x 20 from the origin, level`, !!r && near(r.center, [27.5, 10]) && Math.abs(r.w - 55) < 1e-9 && Math.abs(r.h - 20) < 1e-9 && Math.abs(r.rotation) < 1e-12, r);
}

// A whole rectangle or polygon picked: the hint asks for its own sizes, not a length, and does not say to double-tap for
// the whole shape it already is.
{
  const A = makeApp([{ id: "k", name: "Sketch 1", type: "sketch", plane: XY, entities: [{ id: "R", kind: "rect", center: [10, 5], w: 20, h: 10, rotation: 0 }, { id: "P", kind: "polygon", center: [50, 0], radius: 10, sides: 6, angle: 0 }], constraints: [] }]);
  await A.build();
  A.open(new SketchTool(A.app, { sketchId: "k" } as any));
  await A.settle();
  A.toolItem("select").run();
  A.click(-400, -400);
  A.click(10, 0, 2);
  await A.settle();
  const rect = A.log.hints.at(-1) ?? "";
  A.click(-400, -400);
  A.click(59.33, 2.5, 2);
  await A.settle();
  const poly = A.log.hints.at(-1) ?? "";
  check("a whole rectangle picked: its width and height; a whole polygon: its radius or sides; neither told to double-tap", /width and height/.test(rect) && /radius/.test(poly) && !/length|Double-tap/.test(rect + poly), { rect, poly });
}

// An arc's end picked, then the arc undone: the hint no longer asks for that point's X and Y.
{
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem("arc-3pt").run();
  A.click(60, 0);
  A.click(80, 0);
  A.click(70, 5);
  await A.settle();
  A.toolItem("select").run();
  A.click(-30, -30);
  A.click(80, 0);
  await A.settle();
  const picked = A.log.hints.at(-1) ?? "";
  A.undo();
  await A.settle();
  const after = A.log.hints.at(-1) ?? "";
  check("a point picked, its arc undone: the hint is the plain one again", /X and Y/.test(picked) && !/X and Y/.test(after), { picked, after });
}

// A circle 100 across with an offset copy 6 in: a diameter typed that leaves the copy nothing to follow is refused and
// said (at 10 the copy stayed 88 across without a word; at exactly 12 it was refused as contradicting a constraint).
{
  const ents = [
    { id: "C", kind: "circle", center: [0, 0], radius: 50 },
    { id: "K", kind: "circle", center: [0, 0], radius: 44 },
  ];
  const cons = [
    { id: "d", type: "dim", curves: ["C"], prop: "diameter", value: 100 },
    { id: "f", type: "fix", pts: [{ e: "C", p: "c" }], at: [0, 0] },
    { id: "o", type: "follow", curves: ["C", "K"], how: { offset: -6 } },
  ];
  for (const v of [10, 12, 20]) {
    const A = makeApp([{ id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities: structuredClone(ents), constraints: structuredClone(cons) }]);
    A.open(new SketchTool(A.app, { sketchId: "SK" } as any));
    await A.settle();
    A.toolItem("select").run();
    A.click(-400, -400);
    A.click(50, 0);
    A.type("Diameter", v);
    await A.settle();
    const es = sketchOf(A).entities;
    const [c, k] = ["C", "K"].map((id) => es.find((e: any) => e.id === id)?.radius);
    if (v < 20) check(`a circle with a copy 6 in, ${v} across typed: refused, and said why`, c === 50 && k === 44 && A.log.toasts.some((t: string) => /too small for the offset copy/.test(t)), { c, k, toasts: A.log.toasts });
    else check("... 20 across typed: taken, the copy 8 across", Math.abs(c - 10) < 1e-6 && Math.abs(k - 4) < 1e-6 && !A.log.toasts.length, { c, k, toasts: A.log.toasts });
  }
}

// A pattern whose count follows a variable, one of its copies deleted: it stays out when a size or the count changes.
// (It came back at the next change, and was cut.)
{
  const A = makeApp([
    { id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities: [{ id: "h", kind: "circle", center: [20, 0], radius: 2 }], repeats: [{ id: "P", src: ["h"], kind: "circular", count: 4, countExpr: "n", at: [0, 0], angle: 360 }] },
  ]);
  const { resolveDoc } = await import("../src/doc/params");
  const at = (n: string) => {
    A.store.commit((d: any) => { d.variables = [{ name: "n", expr: n }]; resolveDoc(d); });
    return sketchOf(A).entities.map((e: any) => ((Math.round((Math.atan2(e.center[1], e.center[0]) * 180) / Math.PI) + 360) % 360)).sort((a: number, b: number) => a - b).join();
  };
  const four = at("4");
  A.open(new SketchTool(A.app, { sketchId: "SK" } as any));
  await A.settle();
  A.toolItem("select").run();
  A.click(-22, 0);
  A.key("Delete");
  await A.settle();
  const left = at("4");
  const six = at("6"), two = at("2"), again = at("4");
  check("a copy of a counted pattern deleted: left out from then on, whatever the count", four === "0,90,180,270" && left === "0,90,270" && six === "0,60,180,240,300" && two === "0,180" && again === "0,90,270", { four, left, six, two, again });
}

// A line joined to a corner of a hexagon, or of a rectangle: the sides or the angle typed, it is still on that corner.
// (It was left where it was, and the next change of anything pulled the two together somewhere else.)
{
  const joined = async (shape: any, p: string, at: number[], pick: number[]) => {
    const A = makeApp([{ id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities: [shape, { id: "l", kind: "line", a: at, b: [60, 50] }], constraints: [{ id: "c", type: "coincident", pts: [{ e: "l", p: "a" }, { e: shape.id, p }] }] }]);
    A.open(new SketchTool(A.app, { sketchId: "SK" } as any));
    await A.settle();
    A.toolItem("select").run();
    A.click(-400, -400);
    A.click(pick[0], pick[1], 2);
    const corner = () => C.pointOf(sketchOf(A).entities.find((e: any) => e.id === shape.id), p);
    const end = () => sketchOf(A).entities.find((e: any) => e.id === "l").a;
    return { A, corner, end };
  };
  const hex = { id: "h", kind: "polygon", center: [0, 0], radius: 10, sides: 6, angle: 0 };
  const k = C.pointsOf(hex as any);
  const mid = [(k[4].at[0] + k[5].at[0]) / 2, (k[4].at[1] + k[5].at[1]) / 2];
  const H = await joined(hex, "k1", k[2].at, mid);
  H.A.type("Sides", 8);
  await H.A.settle();
  const c8 = H.corner(), e8 = H.end();
  check("a line on a hexagon's corner, 8 sides typed: on the same corner of the octagon", !!c8 && Math.hypot(c8[0] - e8[0], c8[1] - e8[1]) < 1e-6 && Math.abs(Math.hypot(...(e8 as [number, number])) - 10) < 1e-6, { c8, e8 });
  const G = await joined(hex, "k5", k[6].at, mid);
  G.A.type("Sides", 4);
  await G.A.settle();
  check("... on its sixth corner, 4 sides typed: the corner is gone, and that is said", sketchOf(G.A).entities[0].sides === 4 && !(sketchOf(G.A).constraints ?? []).length && G.A.log.toasts.some((t: string) => /no longer joined/.test(t)), [sketchOf(G.A).constraints, G.A.log.toasts]);
  const R = await joined({ id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0 }, "k2", C.pointOf({ id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0 } as any, "k2")!, [0, -5]);
  R.A.type("Angle", 30);
  await R.A.settle();
  const cr = R.corner()!, er = R.end();
  check("a line on a rectangle's corner, 30 degrees typed: still on it", Math.abs(sketchOf(R.A).entities[0].rotation - Math.PI / 6) < 1e-9 && Math.hypot(cr[0] - er[0], cr[1] - er[1]) < 1e-6, { cr, er });
}

// A pattern's count typed as a variable in the card, then as a plain number in the box by the pattern: that number, and
// no variable followed. (It said it followed the variable, and made as many as that.)
{
  const fake = () => {
    const ls: Record<string, () => void> = {};
    return new Proxy({ value: "", style: {}, ls, classList: { add() {}, remove() {}, toggle() {} }, append() {}, addEventListener: (t: string, f: () => void) => (ls[t] = f) } as any, { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => ((t[k] = v), true) });
  };
  const doc = g.document;
  g.document = new Proxy(doc, { get: (t, k) => (k === "createElement" ? fake : (t as any)[k]) });
  const A = makeApp([{ id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities: [{ id: "h", kind: "circle", center: [0, 0], radius: 2 }] }]);
  A.store.commit((d: any) => (d.variables = [{ name: "n", expr: "3" }]));
  A.open(new SketchTool(A.app, { sketchId: "SK" } as any));
  await A.settle();
  A.toolItem("patternLinear").run();
  A.click(2, 0);
  A.type("Count", 3, "n");
  A.type("Spacing", 10);
  A.type("Direction", 0);
  (A.tool as any).showPatternBox();
  const box = (A.tool as any).patBox;
  box.count.value = "5";
  box.dist.value = "10";
  box.count.ls.input();
  A.item("Apply").onClick();
  await A.settle();
  g.document = doc;
  const s = sketchOf(A);
  check("a count from a variable, then 5 typed in the box by the pattern: five, following nothing", s.entities.length === 5 && !s.repeats?.length, { n: s.entities.length, repeats: s.repeats });
}

// A curve drawn from one line's end to another's: held at both. (Its last point was not.)
{
  const A = makeApp([{ id: "SK", name: "Sketch 1", type: "sketch", plane: XY, entities: [{ id: "a", kind: "line", a: [-20, 0], b: [0, 0] }, { id: "b", kind: "line", a: [30, 10], b: [30, 40] }] }]);
  A.open(new SketchTool(A.app, { sketchId: "SK" } as any));
  await A.settle();
  A.toolItem("spline").run();
  A.click(0, 0);
  A.click(15, 12);
  A.click(30, 10);
  A.key("Enter");
  await A.settle();
  const s = sketchOf(A);
  const curve = s.entities.find((e: any) => e.kind === "spline");
  const held = (p: string, e: string) => (s.constraints ?? []).some((c: any) => c.type === "coincident" && c.pts?.some((q: any) => q.e === curve?.id && q.p === p) && c.pts.some((q: any) => q.e === e));
  check("a curve from one line's end to another's: held at both ends", curve?.points.length === 3 && held("k0", "a") && held("k2", "b"), s.constraints);
}

// An arc's start angle typed as its radius is dragged, in inches: degrees. (45 was taken as 45 inches: 1143 degrees.)
{
  const { setUnits } = await import("../src/units");
  const A = makeApp();
  A.store.commit((d: any) => (d.units = "in"));
  setUnits("in");
  A.open(new SketchTool(A.app, { plane: XY } as any));
  A.toolItem("arc-center").run();
  A.press(0, 0);
  A.move(5, 0);
  A.move(10, 0);
  const drag = (k: string) => (A.tool as any).dragKey({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, preventDefault() {}, stopPropagation() {} });
  drag("1");
  drag("Tab");
  drag("4");
  drag("5");
  const locks = { ...(A.tool as any).locks };
  setUnits("mm");
  check("an arc's start angle typed while dragging, in inches: 45 is 45 degrees", locks.a0 === 45 && Math.abs(locks.r - 25.4) < 1e-9, locks);
}

// A sketch on a face: an edge of that face picked with a line, a point or a circle of the sketch, to size or tie it to.
// The edge comes into the sketch with the first constraint that names it, and follows the body from then on.
{
  const box = (w: number) => kit.block("A", w, 20, 10);
  const TOP = { origin: [0, 0, 10], xDir: [1, 0, 0], normal: [0, 0, 1] };
  const begin = async (entities: any[]) => {
    const A = makeApp([...box(40), { id: "s1", name: "s1", type: "sketch", plane: TOP, entities }]);
    await A.build();
    A.open(new SketchTool(A.app, { sketchId: "s1" }));
    await A.settle();
    A.toolItem("select").run();
    return A;
  };
  const s1 = (A: any) => A.store.features.find((f: any) => f.id === "s1");
  const ent = (A: any, id: string) => s1(A).entities.find((e: any) => e.id === id);
  const line = { id: "l", kind: "line", a: [32, 4], b: [32, 16] };
  const isAt = (v: number, w: number) => Math.abs(v - w) < 1e-6;

  for (const first of ["line", "edge"]) {
    const A = await begin([line]);
    const steps = [() => A.click(32, 8), () => A.click(40, 8)];
    for (const f of first === "line" ? steps : steps.reverse()) f();
    check(`${first} first: the line and the edge are both picked, nothing in the sketch yet`, A.tool.pickedCount === 2 && s1(A).entities.length === 1 && !s1(A).links?.length, [A.tool.pickedCount, s1(A)]);
    A.tool.setDistance(5);
    await A.settle();
    const l = ent(A, "l");
    check("  5 from the edge: the line went there, the edge stayed", isAt(l.a[0], 35) && isAt(l.b[0], 35) && s1(A).entities.some((e: any) => e.id.startsWith("ref-") && e.construction && isAt(e.a[0], 40)), s1(A).entities);
    check("  the edge came in as one that follows its body", s1(A).links?.length === 1 && !integrity(s1(A)).length, [s1(A).links, integrity(s1(A))]);
    A.store.commit((d: any) => { const r = d.features[0].entities[0]; r.points = [[0, 0], [60, 0], [60, 20], [0, 20]]; });
    await A.settle();
    check("  the body made 20 longer: the line is still 5 from that edge", isAt(ent(A, "l").a[0], 55), s1(A).entities);
  }
  {
    const A = await begin([line]);
    A.click(40, 8);
    A.key("Escape");
    await A.settle();
    check("an edge picked and let go leaves nothing behind", s1(A).entities.length === 1 && !s1(A).links?.length && A.tool.pickedCount === 0);
    A.click(40, 8);
    A.click(40, 8);
    check("an edge tapped again is let go", A.tool.pickedCount === 0);
  }
  {
    const A = await begin([{ id: "l", kind: "line", a: [10, 5], b: [25, 9] }]);
    A.click(17.5, 7);
    A.click(20, 0);
    const chips = A.items().find((i: any) => i.type === "chips")?.chips.map((c: any) => c.label) ?? [];
    check("a slanted line and an edge: Parallel and Perpendicular are offered", chips.includes("Parallel") && chips.includes("Perpendicular"), chips);
    A.items().find((i: any) => i.type === "chips").chips.find((c: any) => c.label === "Parallel").onClick();
    await A.settle();
    const l = ent(A, "l");
    check("  Parallel: the line runs along the edge, the edge stayed", isAt(l.a[1], l.b[1]) && s1(A).entities.some((e: any) => e.id.startsWith("ref-") && isAt(e.a[1], 0) && isAt(e.b[1], 0)), s1(A).entities);
    A.undo();
    await A.settle();
    check("  undo: the line as it was, the edge out of the sketch again", isAt(ent(A, "l").b[1], 9) && s1(A).entities.length === 1, s1(A).entities);
  }
  for (const [a, b] of [[[10, 5], [25, 9]], [[25, 9], [10, 5]]]) {
    const A = await begin([{ id: "l", kind: "line", a, b }]);
    A.click(17.5, 7);
    A.click(20, 0);
    A.type("Angle", 30);
    await A.settle();
    const l = ent(A, "l");
    const deg = (Math.atan2(Math.abs(l.b[1] - l.a[1]), Math.abs(l.b[0] - l.a[0])) * 180) / Math.PI;
    check("30 degrees to an edge: the line turned, the edge still follows its body", isAt(deg, 30) && s1(A).links?.length === 1 && !integrity(s1(A)).length, [deg, s1(A).links, integrity(s1(A))]);
  }
  {
    const A = await begin([{ id: "c", kind: "circle", center: [20, 10], radius: 3 }]);
    A.click(20, 10);
    A.click(0, 10);
    A.tool.setDistance(8);
    await A.settle();
    const c = ent(A, "c");
    void c;
    // A long line beside a slanted edge, tied parallel to it by an angle and given a length: the distance is taken.
    const tri = kit.sketch("T-s", XY as any, [kit.poly("tp", [[0, 0], [200, 300], [0, 300]])]);
    const B = makeApp([tri, kit.extrude("T", tri, 10), { id: "s1", name: "s1", type: "sketch", plane: TOP, entities: [{ id: "l", kind: "line", a: [30, 100], b: [130, 250] }] }]);
    await B.build();
    B.open(new SketchTool(B.app, { sketchId: "s1" }));
    await B.settle();
    B.toolItem("select").run();
    B.click(80, 175);
    B.click(100, 150);
    B.type("Angle", 0);
    await B.settle();
    B.tool.setDistance(12);
    await B.settle();
    const m = ent(B, "l");
    const off = (p: number[]) => Math.abs(p[0] * 300 - p[1] * 200) / Math.hypot(200, 300);
    check("a long line 12 from a slanted edge, its angle to that edge kept", Math.abs(off(m.a) - 12) < 1e-5 && Math.abs(off(m.b) - 12) < 1e-5 && s1(B).constraints.length === 2, [off(m.a), off(m.b), B.log.toasts]);
    check("a circle's centre 8 from an edge, its size kept", isAt(c.center[0], 8) && isAt(c.center[1], 10) && isAt(c.radius, 3), c);
  }
}

done();
