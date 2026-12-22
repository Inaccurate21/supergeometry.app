// Construction lines (Sketch › Line › Bisector / Parallel through / Perpendicular through / At an angle / Tangent from
// a point / Tangent to two): src/sketch/sketchExtras.ts bisectorLine, lineThrough, tangentLine.
import type { SketchEntity } from "../src/doc/types";
import { bisectorLine, lineThrough, tangentLine } from "../src/sketch/sketchExtras";
import { constraintError } from "../src/sketch/constraints";
import { check, done } from "./kit";

let n = 0;
const id = () => `k${n++}`;
const L = (i: string, a: [number, number], b: [number, number]): SketchEntity => ({ id: i, kind: "line", a, b });
type Ln = Extract<SketchEntity, { kind: "line" }>;
const ang = (l: Ln) => (Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI;
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

// Bisector: x axis and a line at 60° from the origin -> 30°, from (0, 0).
const es = [L("x", [0, 0], [40, 0]), L("s", [0, 0], [20, 20 * Math.sqrt(3)])];
let m = bisectorLine(es, "x", [20, 0], "s", [10, 17], id)!;
let l = m?.line as Ln;
check("bisector of 0° and 60°: 30°, from the corner", !!m && near(ang(l), 30) && near(l.a[0], 0) && near(l.a[1], 0), l);
check("…its start held on both lines", constraintError([...es, l], m.constraints) < 1e-9);
// The other side of the x axis tapped: the bisector between -x and 60° -> 120°.
m = bisectorLine(es, "x", [-5, 0], "s", [10, 17], id)!;
check("the x axis tapped behind the corner: 120°", !!m && near(ang(m.line as Ln), 120), m && ang(m.line as Ln));
// Lines that don't touch: they meet where they would. y = 10 from x 5..20 and x = 5 from y 20..40 -> meet at (5, 10).
const apart = [L("h", [5, 10], [20, 10]), L("v", [5, 20], [5, 40])];
m = bisectorLine(apart, "h", [15, 10], "v", [5, 30], id)!;
check("lines apart: from where they'd meet, at 45°", !!m && near((m.line as Ln).a[0], 5) && near((m.line as Ln).a[1], 10) && near(ang(m.line as Ln), 45), m?.line);
check("lines side by side: none", bisectorLine([L("p", [0, 0], [10, 0]), L("q", [0, 5], [10, 5])], "p", [1, 0], "q", [1, 5], id) === null);

// Through a point: parallel, perpendicular, at 30°.
const base = [L("b", [0, 0], [10, 10])];
for (const [how, want] of [["parallel", 45], ["perpendicular", 135], ["angle", 75]] as const) {
  const t = lineThrough(base, "b", [3, -4], how, 30, id)!;
  const tl = t.line as Ln;
  check(`${how} through (3, -4): at ${want}°, as long, held`, near(ang(tl), want) && near(tl.a[0], 3) && near(tl.a[1], -4) && near(Math.hypot(tl.b[0] - tl.a[0], tl.b[1] - tl.a[1]), Math.hypot(10, 10)) && constraintError([...base, tl], t.constraints) < 1e-6, [ang(tl), constraintError([...base, tl], t.constraints)]);
}

// Tangent from a point: circle r 5 round (0, 0) from (13, 0) - touching where x = 25/13, the upper one near the tap.
const circ = { id: "c", kind: "circle", center: [0, 0], radius: 5 } as SketchEntity;
m = tangentLine([circ], [13, 0], ["c"], [[1, 5]], id)!;
l = m?.line as Ln;
check("tangent from (13, 0) to a circle r 5: touches at (25/13, 60/13)", !!m && near(l.b[0], 25 / 13, 1e-5) && near(l.b[1], 60 / 13, 1e-5) && near(l.a[0], 13) && near(l.a[1], 0), l);
check("…the circle not moved", JSON.stringify(circ) === JSON.stringify({ id: "c", kind: "circle", center: [0, 0], radius: 5 }));
// Tangent to two circles of r 5 at (0, 0) and (30, 0), tapped on top: the line y = 5.
const two = [circ, { id: "d", kind: "circle", center: [30, 0], radius: 5 } as SketchEntity];
m = tangentLine(two, null, ["c", "d"], [[1, 4], [29, 4]], id)!;
l = m?.line as Ln;
check("tangent to two circles, tapped on top: y = 5 from x 0 to 30", !!m && near(l.a[1], 5, 1e-5) && near(l.b[1], 5, 1e-5) && near(l.a[0], 0, 1e-5) && near(l.b[0], 30, 1e-5), l);
// Tapped on top of one and under the other: the crossing one, through (15, 0).
m = tangentLine(two, null, ["c", "d"], [[1, 4], [29, -4]], id)!;
l = m?.line as Ln;
const crossY = l ? l.a[1] + ((15 - l.a[0]) * (l.b[1] - l.a[1])) / (l.b[0] - l.a[0]) : NaN;
check("top of one, under the other: the crossing tangent (through (15, 0))", !!m && near(crossY, 0, 1e-5) && l.a[1] > 0 && l.b[1] < 0, l);
// Every line made touches its circles: square to the radius where it meets each, and on it.
const touches = (ln: Ln, c: [number, number], r: number, p: [number, number]) => near(Math.hypot(p[0] - c[0], p[1] - c[1]), r, 1e-9) && near((p[0] - c[0]) * (ln.b[0] - ln.a[0]) + (p[1] - c[1]) * (ln.b[1] - ln.a[1]), 0, 1e-6);
check("…it really touches both (square to each radius)", touches(l, [0, 0], 5, l.a) && touches(l, [30, 0], 5, l.b), l);
// Circles of different sizes: r 5 at (0, 0) and r 10 at (40, 0), the outer tangent on top.
const big = [circ, { id: "e", kind: "circle", center: [40, 0], radius: 10 } as SketchEntity];
m = tangentLine(big, null, ["c", "e"], [[0, 5], [40, 10]], id)!;
l = m?.line as Ln;
check("different sizes, outer tangent on top: touches both", !!m && touches(l, [0, 0], 5, l.a) && touches(l, [40, 0], 10, l.b) && l.a[1] > 0 && l.b[1] > 0, l);
check("a point inside the circle: none", tangentLine([circ], [1, 0], ["c"], [[1, 5]], id) === null);
done();
