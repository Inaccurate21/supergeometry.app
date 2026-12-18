// Run: npx tsx tests/texttool.test.ts
// Sketch text through the Sketch tool on a stand-in app (as tests/sketchtool.test.ts, with the real fonts): placed,
// opened again by a tap, changed, and what is built from it and patterned from it following.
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
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true, setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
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
const TI = await import("../src/sketch/textItems");
const { check, done } = kit;
const sketchOf = (A: any) => A.store.features.find((f: any) => f.type === "sketch");

/** A text placed with the Text tool: a tap, the words, Done. */
async function placeText(A: any, words: string, at: number[], size = 8) {
  A.toolItem("text").run();
  A.click(at[0], at[1]);
  await A.settle();
  A.tool.text = words;
  A.type("Size", size);
  A.log.panel.onDone();
  for (let i = 0; i < 4; i++) await A.settle();
}
/** A point on a curve, where a tap finds the curve and not one of its points. */
const onCurve = (e: any): number[] => (e.kind === "line" ? [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2] : e.kind === "arc" ? e.m : e.points[0]);
/** The text opened by a tap on its outline, its words changed, Done. */
async function changeText(A: any, tid: string, words: string) {
  A.toolItem("select").run();
  A.click(-40, -40);
  const q = onCurve(TI.curvesOfText(sketchOf(A).entities, tid)[0]);
  A.click(q[0], q[1]);
  for (let i = 0; i < 4; i++) await A.settle();
  A.tool.text = words;
  A.tool.refreshPreview();
  for (let i = 0; i < 4; i++) await A.settle();
  A.log.panel.onDone();
  for (let i = 0; i < 4; i++) await A.settle();
}
const geo = (e: any) => JSON.stringify(Object.fromEntries(Object.entries({ ...e, id: "", construction: undefined }).sort()), (_k, v) => (typeof v === "number" ? Math.round(v * 1e3) / 1e3 + 0 : v));
const moved = (e: any, d: number[]) => {
  const c = structuredClone(e);
  for (const k of ["a", "b", "m", "center"]) if (Array.isArray(c[k])) c[k] = [c[k][0] + d[0], c[k][1] + d[1]];
  if (Array.isArray(c.points)) c.points = c.points.map((p: number[]) => [p[0] + d[0], p[1] + d[1]]);
  return c;
};

// ---------------------------------------------------------------- a row of a text whose count is a variable
{
  const A = makeApp();
  A.store.commit((d: any) => void (d.variables = [{ name: "N", expr: "3" }]));
  A.open(new SketchTool(A.app, { plane: XY as any }));
  await A.settle();
  await placeText(A, "AB", [0, 0]);
  const tid = sketchOf(A).texts[0].id;
  A.toolItem("patternLinear").run();
  const q = onCurve(TI.curvesOfText(sketchOf(A).entities, tid)[0]);
  A.click(q[0], q[1]);
  A.type("Count", 3, "N");
  A.type("Spacing", 25);
  A.item(`Apply (${A.tool.selected.size})`).onClick();
  await A.settle();
  check("the row follows N", sketchOf(A).repeats?.length === 1);
  const copiesAre = (n: number) => {
    const sk = sketchOf(A);
    const orig = TI.curvesOfText(sk.entities, tid);
    const want = new Set<string>();
    for (let k = 1; k < n; k++) for (const e of orig) want.add(geo(moved(e, [25 * k, 0])));
    const have = sk.entities.filter((e: any) => e.id.startsWith("rp-")).map(geo);
    return have.length === want.size && have.every((g: string) => want.has(g));
  };
  check("its copies are the text moved", copiesAre(3));
  await changeText(A, tid, "Hello");
  check("the text is changed", sketchOf(A).texts[0].text === "Hello");
  check("words changed: the copies are of the new words", copiesAre(3));
  await changeText(A, tid, "A");
  check("words made shorter: the copies too", copiesAre(3));
  A.store.commit((d: any) => void (d.variables = [{ name: "N", expr: "4" }]));
  await A.settle();
  check("N changed after: the copies are whole letters of the new words", copiesAre(4));
}

done();
