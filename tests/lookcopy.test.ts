// Copy Look / Paste Look: the look of one body (colour, fade, material, render look) laid on others exactly - what the
// copied one has not is taken off them too; other bodies left as they were.
import { lookOf, pasteLook } from "../src/doc/lookCopy";
import type { ProjectDoc } from "../src/doc/types";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const doc = {
  features: [],
  colors: { a: "#c0392b", b: "#2e86de", c: "#27ae60" },
  opacity: { a: 0.5, c: 0.3 },
  materials: { a: "steel" },
  render: { shots: [], looks: { a: { look: "brushed", color: "#ccc" }, b: { look: "glass" } } },
} as unknown as ProjectDoc;
const look = lookOf(doc, "a");
check("the look read: colour, fade, material, render look", look.color === "#c0392b" && look.opacity === 0.5 && look.material === "steel" && look.render?.look === "brushed", look);
pasteLook(doc, ["b"], look);
check("laid on b: b looks as a", JSON.stringify(lookOf(doc, "b")) === JSON.stringify(look), lookOf(doc, "b"));
check("c left as it was", doc.colors!.c === "#27ae60" && doc.opacity!.c === 0.3 && !doc.materials!.c, lookOf(doc, "c"));
check("the copy is its own (a changed after: b keeps its look)", ((doc.render!.looks.a.look = "chrome"), doc.render!.looks.b.look === "brushed"));
// A plain body's look laid on a: a's own colour, fade, material and render look taken off.
const plain = lookOf(doc, "nothing");
pasteLook(doc, ["a"], plain);
check("a plain look laid on a: a has none of its own any more", JSON.stringify(lookOf(doc, "a")) === "{}", lookOf(doc, "a"));
console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
