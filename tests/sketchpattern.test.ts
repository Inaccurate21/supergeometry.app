// Sketch patterns stay linked: change the original and its copies follow.
// Run: npx tsx tests/sketchpattern.test.ts
import type { SketchConstraint, SketchEntity } from "../src/doc/types";
import { definedCurves, setValueStrict, solve } from "../src/sketch/constraints";
import { check, done, near } from "./kit";

const C = (id: string, x: number, y: number, r: number) => ({ id, kind: "circle", center: [x, y], radius: r }) as SketchEntity;
const ents = [C("o", 0, 0, 2), C("c1", 10, 0, 2), C("c2", 20, 0, 2)];
const fix: SketchConstraint = { id: "f", type: "fix", pts: [{ e: "o", p: "c" }], at: [0, 0] };
const rad: SketchConstraint = { id: "r", type: "dim", curves: ["o"], prop: "radius", value: 2 };
const links: SketchConstraint[] = [
  { id: "p1", type: "pattern", curves: ["o", "c1"], at: [10, 0] },
  { id: "p2", type: "pattern", curves: ["o", "c2"], at: [20, 0] },
];
const all = [fix, rad, ...links];
const r = setValueStrict(ents, all, "r", 3);
const out = r?.result.entities.find((e) => e.id === "c2") as { center: [number, number]; radius: number } | undefined;
check("a linear pattern's copies take the original's new radius", !!out && near(out.radius, 3, 1e-6) && near(out.center[0], 20, 1e-6), out);
const d = definedCurves(ents, all);
check("the original held: so are its copies", !!d && d.all, d && [...d.defined]);

// Circular: a line turned 90° round the origin.
const L = (id: string, a: [number, number], b: [number, number]) => ({ id, kind: "line", a, b }) as SketchEntity;
const lines = [L("a", [5, 0], [8, 0]), L("b", [0, 5], [0, 8])];
const turn: SketchConstraint = { id: "t", type: "pattern", curves: ["a", "b"], turn: true, at: [0, 0], value: 90 };
const len: SketchConstraint = { id: "l", type: "dim", curves: ["a"], prop: "length", value: 3 };
const fa: SketchConstraint = { id: "fa", type: "fix", pts: [{ e: "a", p: "a" }], at: [5, 0] };
const h: SketchConstraint = { id: "h", type: "horizontal", curves: ["a"] };
const r2 = setValueStrict(lines, [fa, h, len, turn], "l", 6);
const b = r2?.result.entities.find((e) => e.id === "b") as { a: [number, number]; b: [number, number] } | undefined;
check("a circular pattern's copy follows (turned)", !!b && near(b.b[0], 0, 1e-6) && near(b.b[1], 11, 1e-6), b);

// An ellipse's copies lean as it does: in a row the same way, round a point each turned with its place. (The original
// given another angle, its copies stayed as they were.)
{
  const E = (id: string, x: number, y: number, rotation: number) => ({ id, kind: "ellipse", center: [x, y], rx: 5, ry: 2, rotation }) as SketchEntity;
  const es = [E("o", 10, 0, 0), E("row", 30, 0, 0), E("round", 0, 10, Math.PI / 2)];
  const hold: SketchConstraint = { id: "f", type: "fix", pts: [{ e: "o", p: "c" }], at: [10, 0] };
  const cs = (lean: object): SketchConstraint[] => [hold, { id: "p1", type: "pattern", curves: ["o", "row"], at: [20, 0], ...lean }, { id: "p2", type: "pattern", curves: ["o", "round"], turn: true, at: [0, 0], value: 90, ...lean }];
  const leans = (lean: object) => {
    const got = solve(es.map((e) => (e.id === "o" ? { ...e, rotation: Math.PI / 6 } : e)) as SketchEntity[], cs(lean), { fixed: new Set(["o"]) }).entities;
    return ["o", "row", "round"].map((id) => Math.round((((got.find((e) => e.id === id) as any)?.rotation ?? NaN) * 180) / Math.PI)).join();
  };
  check("an ellipse turned 30 degrees: its copies in a row and round a point with it", leans({ lean: true }) === "30,30,120", leans({ lean: true }));
  check("a pattern of an older project: as it was", leans({}) === "30,0,90", leans({}));
}

done();
