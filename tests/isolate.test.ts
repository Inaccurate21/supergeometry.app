// Run: npx tsx tests/isolate.test.ts
// Isolate over model changes, on a stand-in app: the App's own isolate() and the code that takes each model made
// (apply), with the real engine; the rest of the page does nothing. What is shown is held to what was isolated.
import { register } from "node:module";
register(
  "data:text/javascript," +
    encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === "opentype.js") return { url: "data:text/javascript,export const parse = () => null; export default {}", shortCircuit: true };
  return n(s, c);
}
export async function load(url, ctx, next) {
  if (/\\.(woff2?|ttf|otf|css|png|svg|md|txt|html)($|[?])/.test(url)) return { format: "module", source: "export default ''", shortCircuit: true };
  return next(url, ctx);
}`),
);
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === Symbol.iterator ? undefined : any), apply: () => any, construct: () => any, set: () => true });
const el = (): any => new Proxy({ style: {}, hidden: false, value: "", classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, append() {}, remove() {}, addEventListener() {}, querySelector: () => el() } as any, { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => ((t[k] = v), true) });
const g = globalThis as any;
g.document = new Proxy({ body: el(), querySelector: () => null, querySelectorAll: () => [], createElement: () => el(), getElementById: () => el(), addEventListener() {}, removeEventListener() {} }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
g.window = new Proxy({ innerWidth: 1400, innerHeight: 900, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
if (!g.navigator?.userAgent) g.navigator = { userAgent: "node", maxTouchPoints: 0 };
g.requestAnimationFrame = (f: () => void) => setTimeout(f, 0);
g.cancelAnimationFrame = () => {};
for (const k of ["MutationObserver", "ResizeObserver", "matchMedia", "HTMLElement", "HTMLInputElement", "getComputedStyle", "self", "location", "Image", "CanvasTexture"]) if (!(k in g)) g[k] = any;

const { check, done, block } = await import("./kit");
const { DocStore } = await import("../src/doc/store");
const { App } = await import("../src/app");
const { regenerate } = await import("../src/kernel/engine");

const own = new Set(["isolate", "apply", "applyVisibility", "isolatedWithSketches", "refreshConstruction", "refreshSketches"]);
const store = new DocStore();
let hidden = new Set<string>();
let bodies: any[] = [];
const view = new Proxy({ setHidden: (h: Set<string>) => (hidden = new Set(h)), setBodies: (b: any[]) => (bodies = b), body: (id: string) => bodies.find((b) => b.id === id), vertexOf: () => undefined }, { get: (t, k) => (k in t ? (t as any)[k] : any) });
const app: any = new Proxy({ store, view, selection: [], result: null, tool: { refresh() {} }, selectTool: {}, items: { render() {} }, ui: any, solved: new WeakMap(), profileAt: new WeakMap(), revealed: new Set(), wasHidden: new Set() } as any, {
  get: (t, k) => (k in t ? t[k] : own.has(k as string) ? (App.prototype as any)[k] : k in App.prototype ? () => any : undefined),
  set: (t, k, v) => ((t[k] = v), true),
});
/** The project made these steps (a step undone, done again) - or, `preview`, a tool's preview of them. */
const build = async (fs: any[], preview = false) => {
  if (!preview) store.doc = { ...store.doc, features: fs };
  app.apply(await regenerate(structuredClone(fs)), preview ? fs : store.doc.features, true);
};
const shown = () => bodies.map((b) => b.id).filter((id) => !hidden.has(id)).join(",");
const [A, B, C, D] = [block("A", 10, 10, 10), block("B", 10, 10, 10, [20, 0, 0]), block("C", 10, 10, 10, [40, 0, 0]), block("D", 10, 10, 10, [60, 0, 0])];

await build([...A, ...B, ...C]);
app.isolate(["A"]);
check("A isolated: A alone shown", shown() === "A", shown());
await build([...A, ...B]);
await build([...A, ...B, ...C]);
check("C's step undone and done again: still hidden (it came back shown with A)", shown() === "A", shown());
await build([...A, ...B, ...C, ...D]);
check("D made while isolating: shown with A", shown() === "A,D", shown());
await build([...A, ...B, ...C]);
await build([...A, ...B, ...C, ...D]);
check("... D undone and done again: shown with A again", shown() === "A,D", shown());
const zero = structuredClone([...A, ...B, ...C]);
zero[1].distance = 0;
await build(zero, true);
await build([...A, ...B, ...C]);
check("a preview in which A fails for a moment: A still isolated after it (isolating ended, all shown)", app.isolated !== null && shown() === "A", [shown(), app.isolated]);
await build([...B, ...C]);
check("A's step itself undone: isolating ends, all shown", app.isolated === null && shown() === "B,C", [shown(), app.isolated]);
done();
