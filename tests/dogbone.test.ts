// Dog-bone corners: the cutter's circle passes through the old corner, the arc joins the two cut lines, and the
// pocket's outline stays one closed shape - a square peg as big as the pocket fits right into its corners.
import { dogboneCorner } from "../src/sketch/edit";
import { arrangement } from "../src/sketch/regions";
import type { SketchEntity } from "../src/doc/types";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
type Arc = Extract<SketchEntity, { kind: "arc" }>;
function circ(e: Arc) {
  const [a, b, c] = [e.a, e.m, e.b];
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  const sq = (p: number[]) => p[0] ** 2 + p[1] ** 2;
  const x = (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d;
  const y = (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d;
  return { c: [x, y], r: Math.hypot(a[0] - x, a[1] - y) };
}
// A 40 × 30 pocket, a 6 mm bit (radius 3) in the corner at (0, 0).
const rect = { id: "r", kind: "rect", center: [20, 15], w: 40, h: 30, rotation: 0 } as SketchEntity;
const out = dogboneCorner([rect], [0, 0], 3, 1e-6)!;
check("made", !!out);
const arc = out.find((e) => e.kind === "arc") as Arc;
const { c, r } = circ(arc);
check("the arc is the cutter's circle (radius 3)", near(r, 3, 1e-9), r);
check("through the old corner (0, 0)", near(Math.hypot(c[0], c[1]), 3, 1e-9) && near(arc.m[0], 0) && near(arc.m[1], 0), { c, m: arc.m });
check("its centre on the line halfway between the sides, inside", near(c[0], c[1], 1e-9) && c[0] > 0, c);
check("the lines cut back 3√2 from the corner", near(Math.hypot(...arc.a), 3 * Math.SQRT2, 1e-9) && near(Math.hypot(...arc.b), 3 * Math.SQRT2, 1e-9), [arc.a, arc.b]);
// The relief goes beyond the sides (outside the rectangle), where the corner's material must go.
const mid1 = [(arc.a[0] + arc.m[0]) / 2, (arc.a[1] + arc.m[1]) / 2];
const onCircle = (p: number[]) => {
  const k = Math.hypot(p[0] - c[0], p[1] - c[1]);
  return [c[0] + ((p[0] - c[0]) / k) * 3, c[1] + ((p[1] - c[1]) / k) * 3];
};
const bulge = onCircle(mid1);
check("the arc bulges out past a side (below y = 0 or left of x = 0)", bulge[0] < -1e-6 || bulge[1] < -1e-6, bulge);
const reg = arrangement(out).regions;
check("still one closed shape", reg.length === 1, `${reg.length} regions`);
check("a cutter too big for the sides refused", dogboneCorner([rect], [0, 0], 25, 1e-6) === null);
console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
