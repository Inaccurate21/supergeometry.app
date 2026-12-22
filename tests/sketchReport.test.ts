// Check Sketch's report (src/sketch/sketchExtras.ts sketchReport): free ways, curves not held, ends joined to nothing.
import type { SketchConstraint, SketchEntity } from "../src/doc/types";
import { sketchReport } from "../src/sketch/sketchExtras";
import { check, done } from "./kit";

const L = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, kind: "line", a, b });
// An open L of two lines, joined at the corner.
const two = [L("a", [0, 0], [10, 0]), L("b", [10, 0], [10, 5])];
const join: SketchConstraint = { id: "j", type: "coincident", pts: [{ e: "a", p: "b" }, { e: "b", p: "a" }] };
let r = sketchReport(two, [join]);
check("an open L: two ends joined to nothing, on both lines", r.open.length === 2 && r.openCurves.sort().join() === "a,b", r.openCurves);
check("…nothing held: both lines loose, free ways counted", r.loose.length === 2 && (r.free ?? 0) > 0 && !r.defined, r.free);
// The same closed into a triangle, fixed, sized: fully defined, nothing open.
const tri = [...two, L("c", [10, 5], [0, 0])];
const cs: SketchConstraint[] = [
  join,
  { id: "j2", type: "coincident", pts: [{ e: "b", p: "b" }, { e: "c", p: "a" }] },
  { id: "j3", type: "coincident", pts: [{ e: "c", p: "b" }, { e: "a", p: "a" }] },
  { id: "f", type: "fix", pts: [{ e: "a", p: "a" }], at: [0, 0] },
  { id: "h", type: "horizontal", curves: ["a"] },
  { id: "v", type: "vertical", curves: ["b"] },
  { id: "d1", type: "dim", curves: ["a"], prop: "length", value: 10 },
  { id: "d2", type: "dim", curves: ["b"], prop: "length", value: 5 },
];
r = sketchReport(tri, cs);
check("a fixed, sized, closed triangle: fully defined, no open ends", r.defined && r.free === 0 && !r.loose.length && !r.open.length, r);
// One size taken away: one free way, the lines it moves loose.
r = sketchReport(tri, cs.filter((c) => c.id !== "d2"));
check("one size taken away: one free way, loose curves listed", r.free === 1 && r.loose.length >= 2 && !r.defined, r);
// Construction lines don't count as open.
r = sketchReport([{ ...L("k", [0, 0], [5, 5]), construction: true }], []);
check("a construction line alone: no open ends, nothing loose to draw", !r.open.length && !r.loose.length);
done();
