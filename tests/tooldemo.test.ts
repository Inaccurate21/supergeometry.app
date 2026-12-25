// Run: npx tsx tests/tooldemo.test.ts - the video guide's scenes: every one runs through without failing, both
// drawn whole and asked only for its words (as the window times them). And the stylesheet: the guide's window put
// away is not shown, whatever layout it has (a phone's strip is a grid: that rule kept it on screen once).
import { readFileSync } from "node:fs";
import { DEMOS, demoFor, showGuide, tryDemos } from "../src/ui/toolDemo";
import { settings } from "../src/settings";
import { GUIDE_2D } from "../src/draft2d/demos";
import { findCommand } from "../src/draft2d/commands";

let failed = 0;
const check = (name: string, ok: boolean, more = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${more ? ` - ${more}` : ""}`);
};
const bad = tryDemos();
// Buttons that open a tool which has a picture show that picture: a body's Create Drawing and Material, and Joint
// beside a face on each of two parts (they showed none).
for (const [id, label, of] of [["drawing", "Create Drawing", "bimDrawings"], ["material", "Material", "bimMaterials"], ["joint", "Joint", "bimAssemblies"]]) {
  const d = demoFor(`v-more-${id}`, label);
  check(`${label} shows the picture of ${of}`, !!d && d.demo === DEMOS[of]);
}
check("every scene runs, whole and for its words", !bad.length, bad.join("; "));
{
  // 2D design's tools: each with a picture is a tool there is, and every word under its picture is translated.
  const ids = Object.entries(GUIDE_2D);
  const lost = ids.filter(([name, id]) => findCommand(name)?.name !== name || !DEMOS[id]).map(([name]) => name);
  check(`2D design's tools with a picture (${ids.length}) are its tools`, ids.length > 60 && !lost.length, lost.join(", "));
  const pl = JSON.parse(readFileSync(new URL("../src/i18n/pl.json", import.meta.url), "utf8"));
  const words = new Set<string>();
  const face = () => {};
  for (const [, id] of ids) for (let i = 0; i <= 200; i++) {
    const s: any = { dry: true, caption: "", hand: null, face, path: face, line: face, text: face };
    DEMOS[id](i / 200, s);
    words.add(s.caption);
  }
  const bare = [...words].filter((w) => w && !(w in pl));
  check(`their words (${words.size}) are in Polish`, words.size > 150 && !bare.length, bare.join(" | "));
}
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
check("the guide's window put away is not shown, in any layout", /\.tool-demo\[hidden\]\s*\{\s*display:\s*none\s*!important;/.test(css));
{
  // A tool's guide up on a touch screen, then More > Video guide switched off: the guide goes. (It stayed, and came
  // back over the model as soon as the More list closed.) A few lines of page for it: elements that keep what is set.
  const g = globalThis as any;
  const make = (tag: string): any => ({ tag, dataset: {}, style: {}, children: [] as any[], hidden: false, textContent: "", offsetWidth: 208, offsetHeight: 180, clientHeight: 40, scrollHeight: 20, width: 0, height: 0,
    classList: { toggle() {}, remove() {}, add() {} }, setAttribute() {}, addEventListener() {}, append(...c: any[]) { this.children.push(...c); },
    getContext: () => new Proxy({}, { get: (t: any, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 10 })), set: (t: any, k, v) => ((t[k] = v), true) }) });
  const frames: (() => void)[] = [];
  g.document = { createElement: make, body: make("body"), querySelector: () => null, querySelectorAll: () => [] };
  g.window = { innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1 };
  g.matchMedia = () => ({ matches: true });
  g.requestAnimationFrame = (f: () => void) => (frames.push(f), frames.length);
  g.cancelAnimationFrame = () => {};
  Object.defineProperty(g, "localStorage", { value: { getItem: () => null, setItem() {}, removeItem() {} }, configurable: true });
  settings.set("showHints", true);
  showGuide("v-create-extrude", "Extrude");
  const box = g.document.body.children.find((c: any) => c.className === "tool-demo");
  check("a tool started by finger shows its guide", !!box && !box.hidden);
  settings.set("showHints", false);
  for (const f of frames.splice(0)) f();
  check("the video guide switched off: the guide that was up goes", !!box && box.hidden);
}
console.log(failed ? `${failed} FAILED` : "all 9 passed");
process.exit(failed ? 1 : 0);
