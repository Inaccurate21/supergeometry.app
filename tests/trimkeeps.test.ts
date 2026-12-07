// Run: npx tsx tests/trimkeeps.test.ts
// Trimmed, a spline or an ellipse keeps its shape: what is left was a fit spline through 13 points of it - a wavy
// spline's long piece strayed 1.6 from where it was, an ellipse's 0.1.
import type { SketchEntity, Vec2 } from "../src/doc/types";
import { carryConstraints, trim } from "../src/sketch/edit";
import type { SketchConstraint } from "../src/doc/types";
import { constraintError } from "../src/sketch/constraints";
import { closestOnPrim, entityPrims, evalPrim } from "../src/sketch/curves";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : info);
};
/** How far what is left strays from the curve it was cut from. */
const strays = (from: SketchEntity, kept: SketchEntity[]) => {
  let worst = 0;
  for (const e of kept) for (let k = 0; k <= 400; k++) worst = Math.max(worst, closestOnPrim(entityPrims(from)[0], evalPrim(entityPrims(e)[0], k / 400)).d);
  return worst;
};

{
  const pts: Vec2[] = Array.from({ length: 21 }, (_, i) => [i * 2, i % 2 ? 3 : -3]);
  const sp: SketchEntity = { id: "s", kind: "spline", points: pts, closed: false, mode: "fit" };
  const out = trim([sp, { id: "l", kind: "line", a: [38, -10], b: [38, 10] }], "s", [39.5, 0]);
  const kept = out.filter((e) => e.kind === "spline");
  const d = strays(sp, kept);
  check("a wavy spline with its end trimmed: what is left follows it (to 0.1)", kept.length === 1 && d < 0.1, `strays ${d}`);
}
{
  const el: SketchEntity = { id: "e", kind: "ellipse", center: [0, 0], rx: 20, ry: 4, rotation: 0.4 };
  const cut = (x: number): SketchEntity => ({ id: "m", kind: "line", a: [x * Math.cos(0.4) - 10 * -Math.sin(0.4), x * Math.sin(0.4) - 10 * Math.cos(0.4)], b: [x * Math.cos(0.4) + 10 * -Math.sin(0.4), x * Math.sin(0.4) + 10 * Math.cos(0.4)] });
  const out = trim([el, cut(18)], "e", [20 * Math.cos(0.4), 20 * Math.sin(0.4)]);
  const kept = out.filter((e) => e.id !== "m");
  const d = strays(el, kept);
  check("an ellipse with its tip trimmed: a part of the same ellipse", kept.length === 1 && kept[0].kind === "ellipse" && d < 1e-9, `${kept.map((e) => e.kind)} strays ${d}`);
}
{
  // A rectangle or polygon with a side trimmed comes apart into lines: its width and height go to sides still
  // whole, as their lengths; its radius goes. (They stayed on a line, shown in the list and holding nothing.)
  const r: SketchEntity = { id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0.3 };
  const cut: SketchEntity = { id: "l", kind: "line", a: [-1, -20], b: [1, 20] };
  const cs: SketchConstraint[] = [{ id: "W", type: "dim", prop: "w", curves: ["r"], value: 20 }, { id: "H", type: "dim", prop: "h", curves: ["r"], value: 10 }];
  const top = [-5 * Math.sin(0.3) + 2 * Math.cos(0.3), 5 * Math.cos(0.3) + 2 * Math.sin(0.3)] as Vec2;
  const out = trim([r, cut], "r", top);
  const kept = carryConstraints([r, cut], out, cs);
  const len = (id: string) => { const e = out.find((x) => x.id === id); return e?.kind === "line" ? Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) : -1; };
  check("a trimmed rectangle's width and height: lengths of whole sides", kept.length === 2 && kept.every((c) => c.prop === "length") && Math.abs(len(kept[0].curves![0]) - 20) < 1e-9 && Math.abs(len(kept[1].curves![0]) - 10) < 1e-9 && constraintError(out, kept) < 1e-9, JSON.stringify(kept));
  const p: SketchEntity = { id: "p", kind: "polygon", center: [0, 0], radius: 10, sides: 6, angle: 0 };
  const po = trim([p, cut], "p", [2, 8.66]);
  check("a trimmed polygon's radius goes", carryConstraints([p, cut], po, [{ id: "R", type: "dim", prop: "radius", curves: ["p"], value: 10 }]).length === 0);
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
