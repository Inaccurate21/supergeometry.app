// Spline editing (select a spline › Add point / Remove point / Reverse): src/sketch/sketchExtras.ts.
import type { SketchConstraint, SketchEntity } from "../src/doc/types";
import { fitWithin, splineAddPoint, splineRemovePoint, splineReverse, splineSimplify } from "../src/sketch/sketchExtras";
import { splinePoints } from "../src/sketch/curves";
import { check, done } from "./kit";

type Sp = Extract<SketchEntity, { kind: "spline" }>;
const s: Sp = { id: "s", kind: "spline", mode: "fit", closed: false, points: [[0, 0], [10, 5], [20, 0], [30, 5]], ends: [null, [35, 10]] };
const cs: SketchConstraint[] = [
  { id: "f0", type: "fix", pts: [{ e: "s", p: "k0" }], at: [0, 0] },
  { id: "f2", type: "fix", pts: [{ e: "s", p: "k2" }], at: [20, 0] },
  { id: "c3", type: "coincident", pts: [{ e: "s", p: "k3" }, { e: "l", p: "a" }] },
];
const a = splineAddPoint(s, [15, 2.6], cs);
check("add between points 1 and 2: 5 points, the new one third", a.spline.points.length === 5 && a.spline.points[2][0] === 15, a.spline.points);
check("…points after it renumbered in constraints (k2→k3, k3→k4), k0 kept", a.constraints[0].pts![0].p === "k0" && a.constraints[1].pts![0].p === "k3" && a.constraints[2].pts![0].p === "k4");
check("…the original untouched", s.points.length === 4 && cs[1].pts![0].p === "k2");
const r = splineRemovePoint(s, [19, 1], cs)!;
check("remove the point nearest (19, 1): point 2 gone", !!r && r.removed === 2 && r.spline.points.length === 3 && r.spline.points[2][0] === 30, r?.spline.points);
check("…its Fix gone, k3 → k2, k0 kept", r.constraints.length === 2 && r.constraints[0].pts![0].p === "k0" && r.constraints[1].pts![0].p === "k2");
const r2 = splineRemovePoint(s, [31, 5], cs)!;
check("the last point removed: its lead past the end goes too", r2.spline.ends![1] === null && r2.spline.points.length === 3);
check("two points left: nothing to remove", splineRemovePoint({ ...s, points: [[0, 0], [1, 1]] }, [0, 0], []) === null);
check("closed with three: nothing to remove", splineRemovePoint({ ...s, closed: true, points: [[0, 0], [1, 1], [2, 0]] }, [0, 0], []) === null);
const v = splineReverse(s, cs);
check("reverse: points the other way, leads swapped", v.spline.points[0][0] === 30 && v.spline.points[3][0] === 0 && v.spline.ends![0]![0] === 35 && v.spline.ends![1] === null, v.spline);
check("…references follow (k0→k3, k2→k1, k3→k0)", v.constraints[0].pts![0].p === "k3" && v.constraints[1].pts![0].p === "k1" && v.constraints[2].pts![0].p === "k0");

// Fit within a tolerance: 201 samples of a sine wave (amplitude 10, 100 long) -> a handful of points, within 0.05.
const wave = Array.from({ length: 201 }, (_, i) => [i / 2, 10 * Math.sin((i / 2 / 100) * 2 * Math.PI)] as [number, number]);
const fit = fitWithin(wave, 0.05);
const run = splinePoints(fit, false, "fit", 32);
const segD = (p: [number, number], a: [number, number], b: [number, number]) => {
  const v = [b[0] - a[0], b[1] - a[1]];
  const L2 = v[0] * v[0] + v[1] * v[1];
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / L2)) : 0;
  return Math.hypot(a[0] + v[0] * t - p[0], a[1] + v[1] * t - p[1]);
};
const off = Math.max(...wave.map((p) => Math.min(...run.slice(1).map((q, k) => segD(p, run[k], q)))));
check("201 points of a sine wave -> a tenth as many, every sample within 0.05 (+ sampling)", fit.length <= 20 && fit.length >= 4 && off < 0.055, [fit.length, off]);
check("…its ends the wave's ends", fit[0][0] === 0 && fit[fit.length - 1][0] === 100);
const loose = fitWithin(wave, 2);
check("a looser tolerance (2): fewer points", loose.length < fit.length, [loose.length, fit.length]);
// A spline of 40 points along a circle's quarter, simplified to 0.01: far fewer, its end constraint kept.
const q: Sp = { id: "q", kind: "spline", mode: "fit", closed: false, points: Array.from({ length: 40 }, (_, i) => [20 * Math.cos((i / 39) * Math.PI / 2), 20 * Math.sin((i / 39) * Math.PI / 2)] as [number, number]) };
const qc: SketchConstraint[] = [{ id: "e", type: "coincident", pts: [{ e: "q", p: "k39" }, { e: "o", p: "a" }] }, { id: "m", type: "fix", pts: [{ e: "q", p: "k20" }], at: [0, 0] }];
const simp = splineSimplify(q, 0.01, qc)!;
const sr = splinePoints(simp.spline.points, false, "fit", 32);
const worst = Math.max(...sr.map((p) => Math.abs(Math.hypot(p[0], p[1]) - 20)));
check("40 points on a quarter circle -> under half as many, still on the circle within 0.02", !!simp && simp.spline.points.length < 20 && worst < 0.02, [simp?.spline.points.length, worst]);
check("…the end's constraint follows it (k39 -> the new last point), the middle one's Fix gone", simp.constraints.length === 1 && simp.constraints[0].pts![0].p === `k${simp.spline.points.length - 1}`, simp.constraints);
done();
