// Run: npx tsx tests/imprintcurved.test.ts - Project as Edge onto a curved lid: a box 60 long whose top is part of a
// round 40 in radius (seen from the side), circles drawn above it and projected down. The patch is as big as the
// circle laid on the curve, and Thicken sinks it in or raises it by the hand figure. (A circle 16 across came out
// short by 0.3 mm in all, and Thicken would not take it at all.) A step made before this still builds.
import { after, bodies, check, done, near, line, circle, sketch, XY, profile, health } from "./kit";
import type { Shape3D } from "replicad";
import type { Feature, PlaneDef, SketchEntity } from "../src/doc/types";

const R = 40;
const zEdge = 25 - R + Math.sqrt(R * R - 400);
const side: PlaneDef = { origin: [0, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] };
const arc = { id: "c", kind: "arc", a: [40, zEdge], m: [20, 25], b: [0, zEdge] } as unknown as SketchEntity;
const prof = [line("a", [0, 0], [40, 0]), line("b", [40, 0], [40, zEdge]), arc, line("d", [0, zEdge], [0, 0])];
const lid = (r: number, y: number, gen?: number): Feature[] => {
  const es = [circle("o", 30, y, r)];
  return [
    sketch("s", side, prof),
    { id: "L", name: "Lid", type: "extrude", source: profile("s", prof), distance: 60, mode: "new" } as Feature,
    sketch("g", XY(50), es),
    { id: "i", name: "Project as Edge", type: "imprint", body: "L", source: profile("g", es), ...(gen === undefined ? {} : { gen }) } as Feature,
  ];
};
// The circle laid on the round (axis along x at y 20): each strip across it longer by R / sqrt(R^2 - (y - 20)^2).
const onCurve = (r: number, y: number) => {
  let a = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const v = -r + ((i + 0.5) * 2 * r) / n;
    a += ((2 * Math.sqrt(r * r - v * v) * R) / Math.sqrt(R * R - (y + v - 20) ** 2)) * ((2 * r) / n);
  }
  return a;
};
const V = () => Math.abs(health(bodies().get("L") as Shape3D).volume);
for (const [r, y] of [[8, 20], [10, 26], [5, 20], [3, 14]]) {
  const { r: res, errors } = await after(lid(r, y));
  const v0 = V();
  const patch = res.bodies[0].faces.filter((f) => f.area < 400 && f.normal[2] > 0.3 && Math.hypot(f.center[0] - 30, f.center[1] - y) < 1);
  const A = onCurve(r, y);
  check(`a circle ${2 * r} across at y ${y}: the patch is the circle laid on the curve`, !errors.length && patch.length === 1 && near(patch[0].area, A, A * 2e-4) && health(bodies().get("L") as Shape3D).healthy, [errors, patch.map((f) => f.area), A]);
  for (const t of [-0.6, 0.6, 1.5]) {
    const push = { id: "t", name: "Thicken", type: "thicken", body: "L", faces: patch.map((f) => ({ body: "L", center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve })), thickness: t } as unknown as Feature;
    const o = await after([...lid(r, y), push]);
    // Square to a round face, t thick: A (t + t^2 / 2R) outwards, A (t - t^2 / 2R) inwards.
    const want = A * (Math.abs(t) + (Math.sign(t) * t * t) / (2 * R));
    const got = Math.abs(V() - v0);
    check(`  ${t < 0 ? "sunk in" : "raised"} ${Math.abs(t)}`, !o.errors.length && near(got, want, want * 5e-4) && health(bodies().get("L") as Shape3D).healthy, [o.errors, got, want]);
  }
}
{
  const { errors } = await after(lid(8, 20, 6));
  check("a step of an earlier version: still builds", !errors.length && health(bodies().get("L") as Shape3D).healthy, errors);
}
{
  // A handle lofted from a square (20 across) to a circle (16 across) 40 up; a strip 4 high drawn in front of it,
  // projected, and the patch on its front sunk 0.5. (Thicken on that patch never finished.)
  const sq = [{ id: "q", kind: "polyline", points: [[-10, -10], [10, -10], [10, 10], [-10, 10]], closed: true } as unknown as SketchEntity];
  const ci = [circle("c", 0, 0, 8)];
  const st = [{ id: "s", kind: "polyline", points: [[-30, 15], [30, 15], [30, 19], [-30, 19]], closed: true } as unknown as SketchEntity];
  const front: PlaneDef = { origin: [0, -40, 0], xDir: [1, 0, 0], normal: [0, -1, 0] };
  const steps: Feature[] = [
    sketch("a", XY(0), sq),
    sketch("c", XY(40), ci),
    { id: "H", name: "Loft", type: "loft", sections: [profile("a", sq), profile("c", ci)], ruled: false, mode: "new" } as unknown as Feature,
    sketch("g", front, st),
    { id: "i", name: "Project as Edge", type: "imprint", body: "H", source: profile("g", st) } as Feature,
  ];
  const { r: res, errors } = await after(steps);
  const v0 = Math.abs(health(bodies().get("H") as Shape3D).volume);
  const patch = res.bodies[0].faces.filter((f) => f.normal[1] < -0.9 && f.center[2] > 15 && f.center[2] < 19 && f.area < 100);
  const t0 = Date.now();
  const push = { id: "t", name: "Thicken", type: "thicken", body: "H", faces: patch.map((f) => ({ body: "H", center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve })), thickness: -0.5 } as unknown as Feature;
  const o = await after([...steps, push]);
  const gone = v0 - Math.abs(health(bodies().get("H") as Shape3D).volume);
  const A = patch.reduce((t, f) => t + f.area, 0);
  check("a strip projected onto a lofted handle: its front patch sunk 0.5, at once", !errors.length && !o.errors.length && patch.length === 1 && gone > A * 0.5 * 0.97 && gone < A * 0.5 && Date.now() - t0 < 20000 && health(bodies().get("H") as Shape3D).healthy, [errors, o.errors, A, gone, Date.now() - t0]);
}
done();
