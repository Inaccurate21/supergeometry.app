// Run: npx tsx tests/ribbontabs.test.ts
// The model's ribbon in kinds of work (Project, Sketch, Solid, Surface, Sheet Metal, Assembly, Analysis, Drawing,
// Production): every group a tab names is one there is, every tool a group names is one of the app's, and More's
// things brought out onto the top bar are More's own.
import { readFileSync } from "node:fs";
(globalThis as any).__APP_VERSION__ = "test";
const stored = new Map<string, string>();
const g = globalThis as any;
g.localStorage = { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v), removeItem: (k: string) => stored.delete(k) };
const make = (tag: string): any => ({
  tag, className: "", textContent: "", dataset: {}, style: { setProperty() {}, removeProperty() {} }, children: [], classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  setAttribute() {}, getAttribute: () => null, append() {}, prepend() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null,
});
g.document = { createElement: make, body: make("body"), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: make("html") };
g.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false }) };
g.matchMedia = () => ({ matches: false, addEventListener() {} });
g.location ??= { href: "test", search: "", hash: "" };
g.navigator ??= { userAgent: "test" };

let pass = 0;
let fail = 0;
const ok = (c: boolean, msg: string) => (c ? pass++ : (fail++, console.log("FAIL", msg)));

const { BANDS, DEFAULT_TABS, MODEL_PANELS, TABS_KIND } = await import("../src/ui/ribbon");
const app = readFileSync(new URL("../src/app.ts", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const ribbon = readFileSync(new URL("../src/ui/ribbon.ts", import.meta.url), "utf8");
const ids = new Set([...app.matchAll(/\bid: "([A-Za-z0-9-]+)"/g)].map((m) => m[1]));

ok(DEFAULT_TABS.map((t) => t.name).join("|") === "Project|Sketch|Solid|Surface|Sheet Metal|Assembly|Analysis|Drawing|Production", "the nine kinds of work, in order");
for (const t of DEFAULT_TABS) {
  ok(t.panels.length >= 2, `${t.name} has groups`);
  for (const p of t.panels) ok(p in MODEL_PANELS, `${t.name}: group ${p} is known`);
}
for (const b of BANDS) {
  ok(b.tools.length > 0, `${b.id} has tools`);
  for (const id of b.tools) ok(ids.has(id), `${b.id}: tool ${id} is one of the app's`);
}
// Every band is on some tab.
for (const b of BANDS) ok(DEFAULT_TABS.some((t) => t.panels.includes(b.id)), `${b.id} is on a tab`);
// The kinds of work are set out once over tabs saved before them.
ok(TABS_KIND >= 2, "tabs saved before are set aside once");
// More's things on the top bar: each one More holds.
const css0 = () => readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const out = [...ribbon.matchAll(/\["(m-[a-z]+)", "/g)].map((m) => m[1]);
ok(out.length >= 10, "More's things brought out");
for (const id of out) ok(html.includes(`id="${id}"`), `${id} is in More`);
// What the bar shows is not listed again in More.
ok(/syncMore\(true\)/.test(ribbon) && /syncMore\(false\)/.test(ribbon), "More drops what the bar shows, and gets it back when undocked");
ok(css0().includes("#more-menu > .rb-out { display: none !important; }"), "More's doubled items are hidden");
// Flush with the window: the ribbon's box in the stylesheet starts at the top and runs edge to edge.
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const box = css.slice(css.indexOf("#ribbon {\n  position: fixed;"), css.indexOf("}", css.indexOf("#ribbon {\n  position: fixed;")));
ok(/top: var\(--safe-t0\);/.test(box) && /left: 0;/.test(box) && /right: 0;/.test(box) && /border-radius: 0;/.test(box), "the ribbon is flush with the top and both sides");

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
