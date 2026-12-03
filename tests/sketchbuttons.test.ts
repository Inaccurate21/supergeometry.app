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
{
  // A whole ellipse locked: held as it is - its size and its turn too, as a locked circle's size is.
  const E: SketchEntity = { id: "E", kind: "ellipse", center: [0, 0], rx: 10, ry: 5, rotation: 0.3 } as SketchEntity;
  const lock = S.buildConstraints("fix", [], [E], [E]).map((c) => (c.type === "fix" ? { ...c, at: C.pointOf(E, c.pts![0].p)! } : c));
  const wider = C.addStrict([E], lock, [{ id: "rx", type: "dim", curves: ["E"], prop: "rx", value: 30 }]);
  const held = C.definedCurves([E], lock)?.defined.has("E");
  check("a locked ellipse: its size can't be changed, it shows as held", !wider.ok && held === true, { wider: wider.ok && (wider.result.entities[0] as { rx: number }).rx, held });
  const un = S.existingConstraints("fix", lock, [], [E]);
  check("unlocked: all its lock goes", un.length === lock.length, { un: un.length, lock: lock.length });
}
{
  // Two parallel lines 5 apart picked, with a distance already between an end of each: Distance is the gap's, and
  // the one between the ends is not theirs (it showed 11.18 for the gap, and setting the gap deleted it).
  const A = L("A", [0, 0], [10, 0]);
  const B = L("B", [0, 5], [10, 5]);
  const ends: SketchConstraint = { id: "pp", type: "distance", pts: [{ e: "A", p: "a" }, { e: "B", p: "b" }], value: Math.hypot(10, 5) };
  const gap: SketchConstraint = { id: "ll", type: "distance", pts: [], curves: ["A", "B"], value: 5 };
  check("two lines picked: the distance between their ends is not theirs", !S.existingConstraints("distance", [ends], [], [A, B]).length);
  check("...the gap between them is", S.existingConstraints("distance", [ends, gap], [], [A, B]).map((c) => c.id).join() === "ll");
  check("the two ends picked: the distance between them is theirs", S.existingConstraints("distance", [ends, gap], ends.pts!, []).map((c) => c.id).join() === "pp");
}
{
  // Tangent on two circles of a size that overlap: they touch from outside - not one on top of the other (with
  // Equal, centres 8 apart became 0 apart), nor one grown round the other.
  const circ = (id: string, x: number, r: number): SketchEntity => ({ id, kind: "circle", center: [x, 0], radius: r }) as SketchEntity;
  for (const eq of [true, false]) {
    const r = C.addForUser([circ("a", 0, 10), circ("b", 8, 10)], eq ? [{ id: "eq", type: "equal", curves: ["a", "b"] }] : [], [{ id: "t", type: "tangent", curves: ["a", "b"] }], "a");
    const [A, B] = r.result.entities as Extract<SketchEntity, { kind: "circle" }>[];
    const d = Math.hypot(A.center[0] - B.center[0], A.center[1] - B.center[1]);
    check(`two circles r 10, 8 apart${eq ? ", Equal" : ""}: Tangent has them touch from outside`, r.ok && Math.abs(d - (A.radius + B.radius)) < 1e-6, { d, ra: A.radius, rb: B.radius });
  }
  // A small one mostly inside a big one: it touches it from inside, as before.
  const r = C.addForUser([circ("a", 0, 10), circ("b", 8, 3)], [], [{ id: "t", type: "tangent", curves: ["a", "b"] }], "a");
  const [A, B] = r.result.entities as Extract<SketchEntity, { kind: "circle" }>[];
  const d = Math.hypot(A.center[0] - B.center[0], A.center[1] - B.center[1]);
  check("a small circle poking out of a big one: touches it from inside", r.ok && Math.abs(d - Math.abs(A.radius - B.radius)) < 1e-6, { d, ra: A.radius, rb: B.radius });
}
done();
