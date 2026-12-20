// Run: npx tsx tests/midline.test.ts
// A line drawn from its middle with the Line tool, on a tablet (the Sketch tool on a stand-in app, as
// tests/sketchtool.test.ts): the length the card shows while drawing, and a formula typed in the box by the line.
// (A tablet: the card has the line's Length, and the box by the line is there too.)
Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Macintosh", maxTouchPoints: 5 }, configurable: true });
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { register } from "node:module";
register(
  "data:text/javascript," +
    encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === "opentype.js") return { url: ${JSON.stringify(new URL("../node_modules/opentype.js/dist/opentype.mjs", import.meta.url).href)}, shortCircuit: true };
  return n(s, c);
}
export async function load(url, ctx, next) {
  if (/\\.woff[?]url$/.test(url)) return { format: "module", source: "export default " + JSON.stringify(url.replace(/[?]url$/, "")), shortCircuit: true };
  if (/\\.(woff2?|ttf|otf|css|png|svg)($|[?])/.test(url)) return { format: "module", source: "export default ''", shortCircuit: true };
  return next(url, ctx);
}`),
);
// (Fonts are read from the disk: the text tool fetches its font file.)
{
  const realFetch = globalThis.fetch;
  (globalThis as any).fetch = async (u: any, ...rest: any[]) => (typeof u === "string" && u.startsWith("file:") ? new Response(readFileSync(fileURLToPath(u))) : realFetch(u, ...rest));
}
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === Symbol.iterator ? undefined : any), apply: () => any, construct: () => any, set: () => true });
const cls = new Set<string>();
const body = new Proxy({ classList: { add: (...c: string[]) => c.forEach((x) => cls.add(x)), remove: (...c: string[]) => c.forEach((x) => cls.delete(x)), toggle: (c: string, on?: boolean) => ((on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c), cls.has(c)), contains: (c: string) => cls.has(c) } }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
const store0 = new Map<string, string>();
const g = globalThis as any;
// (Elements the text window makes are plain objects: its box is given a value, focused, selected.)
const fakeEl = (tag = "div"): any => {
  const o: any = { tagName: tag.toUpperCase(), textContent: "", innerText: "", style: {}, dataset: {}, children: [],
    L: {} as any, addEventListener(t: string, f: any) { (o.L[t] ??= []).push(f); }, removeEventListener() {}, dispatchEvent: () => true, setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
    focus() {}, blur() {}, select() {}, setSelectionRange() {}, click() {}, appendChild: (c: any) => c, prepend() {}, append() {}, remove() {}, replaceChildren() {}, insertBefore: (c: any) => c,
    querySelector: () => null, querySelectorAll: () => [], contains: () => false, closest: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0 }),
    classList: { add() {}, remove() {}, toggle: () => false, contains: () => false } };
  return new Proxy(o, { get: (t, k) => (k in t ? t[k] : k === "then" ? undefined : any), set: (t, k, v) => ((t[k] = v), true) });
};
g.document = new Proxy({ body, querySelector: () => null, querySelectorAll: () => [], activeElement: null, createElement: () => fakeEl(), getElementById: () => fakeEl(), addEventListener() {}, removeEventListener() {} }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
g.window = new Proxy({ innerWidth: 1400, innerHeight: 900, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
g.innerWidth = 1400;
g.innerHeight = 900;
g.devicePixelRatio = 1;
g.HTMLInputElement = class {};
g.HTMLTextAreaElement = class {};
g.getSelection = () => null;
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
  const log = { values: null as any, panel: null as any, hints: [] as (string | null)[], toasts: [] as string[], tools: [] as any[], bottom: [] as any[], unknown: new Set<string>() };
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
      updatePanelValues: (v: any) => (log.values = v),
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
const { check, done } = kit;
const sketchOf = (A: any) => A.store.features.find((f: any) => f.type === "sketch");

// While a line is drawn from its middle, the card's Length is the whole line's, as the typed one is. (It showed half.)
{
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem("line-mid").run();
  A.click(5, 5);
  await A.settle();
  A.tool.hover?.(A.P(15, 5, { type: "touch" }));
  await A.settle();
  const keys = (A.tool as any).liveKeys as (string | null)[];
  const len = A.log.values?.[keys.indexOf("len")];
  check("from its middle at (5, 5) to the pointer at (15, 5): the card says 20 long", len !== undefined && Math.abs(len - 20) < 1e-9, { len, keys });
  A.key("Escape");
  A.toolItem("line-2pt").run();
  A.click(5, 5);
  await A.settle();
  A.tool.hover?.(A.P(15, 5, { type: "touch" }));
  await A.settle();
  const len2 = A.log.values?.[(A.tool as any).liveKeys.indexOf("len")];
  check("  end to end the same way: 10 long", len2 !== undefined && Math.abs(len2 - 10) < 1e-9, len2);
}

// A variable typed in the box by a line drawn from its middle: the length follows the variable, as for a line drawn
// end to end. (The formula was dropped: the line kept the number.)
for (const way of ["mid", "2pt"]) {
  const A = makeApp();
  A.store.commit((d: any) => void (d.variables = [{ name: "w", expr: "30 mm" }]));
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem(`line-${way}`).run();
  A.click(5, 5);
  A.tool.hover?.(A.P(15, 5));
  await A.settle();
  const box = (A.tool as any).lineDim;
  box.input.value = "w";
  for (const f of box.input.L.input ?? []) f({});
  A.click(15, 5);
  if (way === "2pt") A.key("Escape");
  await A.settle();
  const f = sketchOf(A);
  const line = f.entities[0];
  const dim = f.constraints.find((c: any) => c.type === "dim" && c.prop === "length");
  check(`${way}: "w" typed in the box: the line is 30 long and its length is w`, Math.abs(Math.hypot(line.b[0] - line.a[0], line.b[1] - line.a[1]) - 30) < 1e-9 && dim?.expr === "w", { line, dim });
  A.store.commit((d: any) => void (d.variables = [{ name: "w", expr: "40 mm" }]));
  await A.settle();
  const l2 = sketchOf(A).entities[0];
  check(`${way}:   w made 40: the line is 40 long`, Math.abs(Math.hypot(l2.b[0] - l2.a[0], l2.b[1] - l2.a[1]) - 40) < 1e-6, l2);
}

// A length and an angle typed on the card for a line drawn from its middle: both kept as its sizes, as for a line drawn
// end to end. (The angle was dropped.)
for (const way of ["mid", "2pt"]) {
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem(`line-${way}`).run();
  A.click(0, 0);
  A.tool.hover?.(A.P(10, 3));
  await A.settle();
  A.type("Length", 20);
  A.type("Angle", 30);
  A.click(10, 3);
  if (way === "2pt") A.key("Escape");
  await A.settle();
  const f = sketchOf(A);
  const l = f.entities[0];
  const ang = f.constraints.find((c: any) => c.type === "dim" && c.prop === "angle");
  const dir = (Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI;
  check(`${way}: 20 long at 30 degrees typed: the line is so, and its angle is kept as 30`, Math.abs(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) - 20) < 1e-9 && Math.abs(dir - 30) < 1e-9 && ang?.value === 30, { l, ang });
}

// A line drawn from its middle on the origin, on another line's middle or on another line's end, then split in half:
// the point where it is split stays where the middle was held. (The tie was let go, and the pieces came off it.)
for (const on of ["origin", "line", "end"]) {
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  // (Away from the origin, so the middle is tapped on the other line and not on the origin.)
  const o = on === "origin" ? [0, 0] : [2, -5];
  if (on !== "origin") (A.toolItem("line-2pt").run(), A.click(-8, -5), A.click(on === "line" ? 12 : 2, -5), A.click(on === "line" ? 12 : 2, -5, 2), A.key("Escape"));
  A.toolItem("line-mid").run();
  A.tool.hover?.(A.P(o[0], o[1]));
  A.click(o[0], o[1]);
  A.tool.hover?.(A.P(o[0] + 6, o[1] + 8));
  A.click(o[0] + 6, o[1] + 8);
  A.toolItem("split").run();
  A.click(o[0] + 3, o[1] + 4);
  A.toolItem("select").run();
  await A.settle();
  const f = sketchOf(A);
  const L = on === "origin" ? null : f.entities[0];
  const pieces = f.entities.filter((e: any) => e !== L);
  const meet = (s: any) => s.entities.find((e: any) => e.id === pieces[0].id).b;
  // The other line dragged by its middle (or, on the origin, a piece dragged by its middle): the split point goes with
  // what held the middle.
  if (L) A.drag(-3, -5, -3, -1);
  else A.drag(4.5, 6, 7.5, 6);
  await A.settle();
  const g = sketchOf(A);
  const l = L && g.entities.find((e: any) => e.id === L.id);
  const want = !l ? [0, 0] : on === "line" ? [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2] : l.b;
  const m = meet(g);
  check(`on the ${on}: split in half, then ${L ? "the other line" : "a piece"} dragged: the split point is still held there`, pieces.length === 2 && Math.hypot(m[0] - want[0], m[1] - want[1]) < 1e-6 && (!l || Math.abs(want[1] + 5) > 1), { m, want, cons: g.constraints, ents: g.entities });
}


// A variable typed in the box by a line, the line given up with Escape, then the next line given the same number
// plainly: its length is that number, not the variable. (The variable was kept from the line given up.)
for (const way of ["mid", "2pt"]) {
  const A = makeApp();
  A.store.commit((d: any) => void (d.variables = [{ name: "w", expr: "30 mm" }]));
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem(`line-${way}`).run();
  A.click(5, 5);
  A.tool.hover?.(A.P(15, 5));
  await A.settle();
  const box = (A.tool as any).lineDim;
  box.input.value = "w";
  for (const f of box.input.L.input ?? []) f({});
  A.key("Escape");
  await A.settle();
  A.click(0, -10);
  A.tool.hover?.(A.P(10, -10));
  await A.settle();
  A.type("Length", 30);
  A.click(10, -10);
  if (way === "2pt") A.key("Escape");
  await A.settle();
  const dim = sketchOf(A)?.constraints?.find((c: any) => c.type === "dim" && c.prop === "length");
  check(`${way}: "w" typed for a line given up, then 30 typed for the next: its length is 30, not w`, dim?.value === 30 && dim.expr === undefined, dim);
}

// On a phone, an angle typed with no length, then Done: it says a length is wanted too, and the line still waits for
// it (Done did nothing and said nothing). A length then typed makes the line at that angle.
for (const way of ["mid", "2pt"]) {
  const A = makeApp();
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  A.toolItem(`line-${way}`).run();
  A.click(0, 0);
  await A.settle();
  A.type("Angle", 30);
  A.log.toasts.length = 0;
  (A.tool as any).doneTool();
  await A.settle();
  const said = [...A.log.toasts];
  const none = !sketchOf(A)?.entities?.length;
  check(`${way}: only an angle typed, Done: a length is asked for, no line yet`, none && said.some((t: string) => /length/i.test(t)) && A.tool.kind === "line", { said, ents: sketchOf(A)?.entities, kind: A.tool.kind });
  A.type("Length", 20);
  (A.tool as any).doneTool();
  await A.settle();
  const l = sketchOf(A)?.entities?.[0];
  const dir = l && (Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI;
  check(`${way}:   then 20 typed and Done: the line is 20 long at 30 degrees`, !!l && Math.abs(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) - 20) < 1e-9 && Math.abs(dir - 30) < 1e-9, l);
}

done();
