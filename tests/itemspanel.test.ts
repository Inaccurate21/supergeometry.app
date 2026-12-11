// Run: npx tsx tests/itemspanel.test.ts
// The Items panel on a page of a few lines (elements that hold their children, classes, text and listeners), with the
// real project store: rows ticked, folders made, hidden, emptied, moved and removed, each undone and redone; ticks of
// what is gone.
// ---- the page
const g = globalThis as any;
const all: any[] = [];
const make = (tag: string): any => {
  const on: Record<string, ((e: any) => void)[]> = {};
  const cls = new Set<string>();
  const e: any = {
    tag, textContent: "", innerHTML: "", dataset: {}, style: {}, children: [] as any[], childNodes: [] as any[], attrs: {} as Record<string, string>, parent: null, title: "", hidden: false, checked: false, disabled: false,
    get className() { return [...cls].join(" "); },
    set className(v: string) { cls.clear(); for (const c of String(v).split(/\s+/).filter(Boolean)) cls.add(c); },
    classList: { add: (c: string) => cls.add(c), remove: (c: string) => cls.delete(c), toggle: (c: string, on?: boolean) => ((on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c), cls.has(c)), contains: (c: string) => cls.has(c) },
    setAttribute(k: string, v: string) { this.attrs[k] = v; },
    append(...c: any[]) { for (const x of c) { if (typeof x === "object") x.parent = this; this.children.push(x); } },
    prepend(...c: any[]) { for (const x of c) if (typeof x === "object") x.parent = this; this.children.unshift(...c); },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((x: any) => x !== this); },
    addEventListener(t: string, f: (e: any) => void) { (on[t] ??= []).push(f); },
    removeEventListener() {},
    dispatchEvent(ev: any) { for (const f of on[ev.type] ?? []) f(ev); return true; },
    click(extra: any = {}) { for (const f of on.click ?? []) f({ type: "click", preventDefault() {}, stopPropagation() {}, ctrlKey: false, shiftKey: false, metaKey: false, ...extra }); },
    focus() {},
    blur() {},
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }),
    querySelector(sel: string) { return find(this, sel)[0] ?? null; },
    querySelectorAll(sel: string) { return find(this, sel); },
    text() { return [this.textContent, ...this.children.map((c: any) => (typeof c === "string" ? c : c.text()))].join(""); },
  };
  Object.defineProperty(e, "innerHTML", { get: () => "", set: () => { e.children = []; } });
  all.push(e);
  return e;
};
const walk = (e: any): any[] => e.children.filter((c: any) => typeof c === "object").flatMap((c: any) => [c, ...walk(c)]);
const find = (root: any, sel: string) => {
  const m = /^(\w+)?(?:\.([\w-]+))?(?:\[data-id="(.*)"\])?$/.exec(sel.replace(/:not\(.*\)/, ""));
  return walk(root).filter((x) => (!m?.[1] || x.tag === m[1]) && (!m?.[2] || x.classList.contains(m[2])) && (!m?.[3] || x.dataset.id === m[3]));
};
const byId = new Map<string, any>();
g.document = { createElement: make, body: make("body"), getElementById: (id: string) => (byId.has(id) ? byId.get(id) : (byId.set(id, make("div")), byId.get(id))), querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, documentElement: make("html"), execCommand() {} };
g.window = { setTimeout: () => 0, clearTimeout() {}, innerWidth: 1400, innerHeight: 900, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false }) };
g.addEventListener = () => {};
g.removeEventListener = () => {};
g.matchMedia = () => ({ matches: false, addEventListener() {} });
g.Event = class { constructor(public type: string) {} };
g.CSS = { escape: (s: string) => s };
g.innerWidth = 1400;
const stored = new Map<string, string>();
g.localStorage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) };
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === Symbol.iterator ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["navigator", "requestAnimationFrame", "HTMLElement", "HTMLInputElement", "getComputedStyle", "self", "location", "MutationObserver", "ResizeObserver"]) if (!(k in g)) g[k] = any;
const tree = (e: any): any[] => walk(e);

const { check, done } = await import("./kit");
const { ItemsPanel } = await import("../src/ui/items");
const { DocStore } = await import("../src/doc/store");
const store = new DocStore();
const sk = (id: string) => ({ id, name: id, type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [] });
store.doc = { ...store.doc, features: [sk("S1")] as any };
let answer: string | null = "F1";
const p = new ItemsPanel(store, { selectBody() {}, editSketch() {}, selectPlane() {}, selectImage() {}, deleteBody() {}, deleteFeature: (id: string) => store.remove(id), rename() {}, askName: async () => answer, isolated: () => null, deselect() {} });
let res = { bodies: ["A", "B", "C"].map((id) => ({ id, name: id })) } as any;
store.onChange(() => p.render(res));
p.render(res);
const list = byId.get("items-list");
const rows = () => tree(list).filter((e) => e.classList.contains("items-row"));
const rowOf = (id: string) => rows().find((r) => r.dataset.id === id);
const folderRow = (name: string) => rows().find((r) => r.classList.contains("folder-row") && r.children.some((c: any) => c.classList?.contains("items-name") && c.text().includes(name)));
const nameBtn = (row: any) => row.children.find((c: any) => c.classList.contains("items-name"));
const btns = (row: any) => row.children.filter((c: any) => c.tag === "button");
const bar = () => tree(list).find((e) => e.classList.contains("items-groupbar"));
const barBtn = (re: RegExp) => bar()?.children.find((c: any) => c.tag === "button" && re.test(c.text()));
const settle = () => new Promise((r) => setTimeout(r, 5));
const states: string[] = [JSON.stringify(store.doc)];
const folders = () => JSON.stringify((store.doc.folders ?? []).map((f: any) => [f.name, f.items, f.parent ? (store.doc.folders ?? []).find((x: any) => x.id === f.parent)?.name : null]));
const step = (what: string, want: string, hidden: string[]) => {
  states.push(JSON.stringify(store.doc));
  check(what, folders() === want && JSON.stringify(store.doc.hidden) === JSON.stringify(hidden), [folders(), store.doc.hidden]);
};
const tick = (id: string) => nameBtn(rowOf(id)).click({ ctrlKey: true });

// ---- folders, each a step of its own
tick("A"); tick("B"); tick("S1");
barBtn(/New folder/).click(); await settle();
step("A, B and S1 ticked, New folder: F1 holds them", '[["F1",["A","B","S1"],null]]', []);
answer = "F2";
tick("A");
barBtn(/New subfolder/).click(); await settle();
step("A ticked in F1, New subfolder: F2 in F1 holds A", '[["F1",["B","S1"],null],["F2",["A"],"F1"]]', []);
btns(folderRow("F1"))[0].click();
step("F1's eye: everything in it hidden, its subfolder's too", '[["F1",["B","S1"],null],["F2",["A"],"F1"]]', ["B", "S1", "A"]);
btns(folderRow("F1"))[0].click();
step("F1's eye again: shown", '[["F1",["B","S1"],null],["F2",["A"],"F1"]]', []);
tick("A"); barBtn(/Remove/).click();
step("A taken out of F2: into F1, one level up", '[["F1",["B","S1","A"],null],["F2",[],"F1"]]', []);
tick("B"); barBtn(/Move/).click();
folderRow("F2").children.find((c: any) => c.tag === "input").dispatchEvent({ type: "change" });
step("B moved into F2", '[["F1",["S1","A"],null],["F2",["B"],"F1"]]', []);
const del = btns(folderRow("F1")).at(-1);
del.click(); del.click();
step("F1 removed: what it held is loose, F2 a folder of its own", '[["F2",["B"],null]]', []);
const n = states.length - 1;
let same = true;
for (let i = n - 1; i >= 0; i--) (store.undo(), (same &&= JSON.stringify(store.doc) === states[i]));
for (let i = 1; i <= n; i++) (store.redo(), (same &&= JSON.stringify(store.doc) === states[i]));
check("each folder step undone and redone: the project as it was, byte for byte", same);

// ---- ticks of what is gone: none to make a folder of
tick("C"); tick("S1");
res = { bodies: ["A", "B"].map((id) => ({ id, name: id })) } as any;
p.render(res);
check("C ticked, then gone from the model (its step undone): the bar counts S1 only", /New folder \(1\)/.test(bar()?.text() ?? ""), bar()?.text());
store.openDoc({ ...store.doc, features: [sk("T1")] as any, folders: undefined } as any);
res = { bodies: [{ id: "X", name: "X" }] } as any;
p.render(res);
check("another project opened: nothing of the last one ticked, no bar", !bar(), bar()?.text());
done();
