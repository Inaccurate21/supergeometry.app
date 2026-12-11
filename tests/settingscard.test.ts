// Run: npx tsx tests/settingscard.test.ts
(globalThis as any).__APP_VERSION__ = "test";
// Settings > Units & grid: the Locked size box, typed into. A size is kept; what is not a size (0, below 0, a word, a
// number too big to be one) leaves the size as it was.
const stored = new Map<string, string>();
const g = globalThis as any;
g.localStorage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) };
// A few lines of DOM: elements that hold their children, class, text and listeners.
const all: any[] = [];
const make = (tag: string): any => {
  const on: Record<string, ((e: any) => void)[]> = {};
  const e: any = {
    tag, className: "", textContent: "", dataset: {}, style: {}, children: [] as any[], childNodes: [] as any[], attrs: {} as Record<string, string>,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(k: string, v: string) { this.attrs[k] = v; },
    append(...c: any[]) { this.children.push(...c); },
    prepend(...c: any[]) { this.children.unshift(...c); },
    addEventListener(t: string, f: (e: any) => void) { (on[t] ??= []).push(f); },
    dispatchEvent(ev: any) { for (const f of on[ev.type] ?? []) f(ev); return true; },
    fire(t: string) { for (const f of on[t] ?? []) f({ type: t, preventDefault() {}, stopPropagation() {} }); },
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  all.push(e);
  return e;
};
g.document = { createElement: make, body: make("body"), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: make("html") };
g.window = { innerWidth: 1400, innerHeight: 900, addEventListener() {}, matchMedia: () => ({ matches: false }) };
g.matchMedia = () => ({ matches: false, addEventListener() {} });
g.Event = class { constructor(public type: string) {} };
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["navigator", "requestAnimationFrame", "HTMLElement", "getComputedStyle", "self", "location"]) if (!(k in g)) g[k] = any;
const { setupRightColumn } = await import("../src/ui/panels");
const { settings } = await import("../src/settings");
const opens: Record<string, (host: any) => void> = {};
const ui: any = new Proxy({ addRight: (id: string, _i: string, _t: string, open: any) => ((opens[id] = open), make("button")), refreshPopover() {} }, { get: (t, k) => (k in t ? (t as any)[k] : () => undefined) });
const view: any = { grid: { step: 5 }, fitAll() {}, frameHooks: new Set() };
setupRightColumn(ui, view, { doc: { views: [] } } as any, () => {});
const { check, done } = await import("./kit");
for (const [typed, want] of [["2.5", 2.5], ["1e999", 1], ["Infinity", 1], ["0", 1], ["-3", 1], ["abc", 1]] as [string, number][]) {
  settings.set("gridStep", 1);
  all.length = 0;
  opens.units(make("div"));
  const box = all.find((e) => /pop-input/.test(e.className));
  box.textContent = typed;
  box.dispatchEvent({ type: "change" });
  check(`locked grid size typed as ${typed}: ${want}`, settings.value.gridStep === want, settings.value.gridStep);
}
done();
