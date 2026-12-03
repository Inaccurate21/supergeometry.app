// Run: npx tsx tests/sketchbuttons.test.ts
// The sketch's constraint buttons, as they build from what is picked:
// - Equal with "Stays put: last picked": the size taken off was the one on the last picked (always every curve but
//   the first), so the last picked took the first's size.
import { check, done } from "./kit";
import type { SketchConstraint, SketchEntity } from "../src/doc/types";

// (The buttons' module reaches for the page at import: a do-nothing one is enough here.)
const any: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : any), apply: () => any, construct: () => any, set: () => true });
for (const k of ["document", "window", "localStorage", "navigator", "matchMedia", "requestAnimationFrame", "HTMLElement", "getComputedStyle"]) if (!(k in globalThis)) (globalThis as any)[k] = any;
const C = await import("../src/sketch/constraints");
const S = await import("../src/tools/sketchConstraints");

const L = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, kind: "line", a, b });
const len = (e?: SketchEntity) => (e?.kind === "line" ? Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) : NaN);

{
  // A 10 long with its size, B 20 long with its size; A picked, then B; Equal.
  const ents = [L("A", [0, 0], [10, 0]), L("B", [0, 20], [20, 20])];
  const cons: SketchConstraint[] = [
    { id: "dA", type: "dim", curves: ["A"], prop: "length", value: 10 },
    { id: "dB", type: "dim", curves: ["B"], prop: "length", value: 20 },
  ];
  for (const [anchor, want] of [["A", 10], ["B", 20]] as const) {
    const res = C.addForUser(ents, S.equalKept(cons, ents, anchor), S.buildConstraints("equal", [], ents, ents), anchor);
    const out = new Map(res.result.entities.map((e) => [e.id, e]));
    check(`Equal, ${anchor} staying put: both ${want} long`, res.ok && Math.abs(len(out.get("A")) - want) < 1e-6 && Math.abs(len(out.get("B")) - want) < 1e-6, { A: len(out.get("A")), B: len(out.get("B")) });
  }
}
done();
