// Run: npx tsx tests/projectedge.test.ts - a round edge projected onto a plane it is seen edge on from: a line, as
// long as it is across. (It was a curve running there and back along itself, and no shape could be closed with it.)
import { check, done, near, XY } from "./kit";
import { projectPolyline } from "../src/sketch/edit";
import type { Vec3 } from "../src/doc/types";

const round = (from: number, to: number, n = 48, off = 0): Vec3[] => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n).map((t) => [10 * Math.cos(t) + 5, 10 * Math.sin(t) * off, 10 * Math.sin(t)]);
const ends = (e: any) => (e?.kind === "line" ? [e.a[0], e.b[0]].sort((a, b) => a - b) : []);
for (const lean of [false, true]) {
  const how = lean ? "a free copy" : "tied to its edge";
  const whole = projectPolyline(round(0, 2 * Math.PI), XY(), "CIRCLE", lean);
  check(`a hole's rim seen edge on, ${how}: a line 20 long`, near(ends(whole)[0], -5, 1e-6) && near(ends(whole)[1], 15, 1e-6), whole);
  const part = projectPolyline(round(0, (3 * Math.PI) / 2), XY(), "CIRCLE", lean);
  check(`three quarters of it, ${how}: the same line, its whole width`, near(ends(part)[0], -5, 0.05) && near(ends(part)[1], 15, 1e-6), part);
  const curve = projectPolyline(round(0, Math.PI, 24), XY(), "BSPLINE_CURVE", lean);
  check(`half of it, as a free curve, ${how}: a line`, near(ends(curve)[0], -5, 1e-6) && near(ends(curve)[1], 15, 1e-6), curve);
}
const slant = projectPolyline(round(0, Math.PI, 24, 0.2), XY(), "CIRCLE");
check("seen at a slant: part of an ellipse, as before", slant?.kind === "ellipse", slant?.kind);
const old = projectPolyline(round(0, 2 * Math.PI), XY(), "CIRCLE", false, false);
check("a curve an older project made this way: stays the curve it was", old?.kind === "spline", old?.kind);
done();
