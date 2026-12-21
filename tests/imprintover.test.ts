// Run: npx tsx tests/imprintover.test.ts - Project as Edge with a shape drawn wider than the body: a rectangle over a
// round bar, hanging past both its sides (a ring all round it), past one side, and inside its outline; the same over
// the edge of a block. Each time the band is then sunk in and raised with Thicken, and the volume is the hand figure.
// (Hanging past the bar, it said nothing landed on the body.)
import { after, bodies, check, done, near, rect, circle, sketch, XY, profile, health } from "./kit";
import { measureVolume, type Shape3D } from "replicad";
import type { Feature, PlaneDef } from "../src/doc/types";

const side: PlaneDef = { origin: [0, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] };
const ce = [circle("c", 0, 0, 10)];
const bar = (y0: number, y1: number, gen?: number): Feature[] => {
  const es = [rect("r", 10, y0, 18, y1)];
  return [
    sketch("s", side, ce),
    { id: "b", name: "Bar", type: "extrude", source: profile("s", ce), distance: 60, mode: "new" } as Feature,
    sketch("k", XY(20), es),
    { id: "i", name: "Project as Edge", type: "imprint", body: "b", source: profile("k", es), ...(gen === undefined ? {} : { gen }) } as Feature,
  ];
};
// The angle of the bar the shape covers, from above (through, where it hangs past a side).
const cases: [string, number, number, number][] = [
  ["past both sides: a ring all round", -15, 15, 2 * Math.PI],
  ["inside the outline: a patch on top", -8, 8, 2 * Math.asin(0.8)],
  ["past one side: from the top line round to under it", -15, 4, Math.PI + 2 * Math.asin(0.4)],
];
for (const [name, y0, y1, angle] of cases) {
  const base = bar(y0, y1);
  const { r, errors } = await after(base);
  const b0 = bodies().get("b") as Shape3D;
  const v0 = Math.abs(measureVolume(b0));
  const band = r.bodies[0].faces.filter((f) => Math.abs(f.center[0] - 14) < 0.5 && f.area < 600);
  const area = band.reduce((t, f) => t + f.area, 0);
  check(`${name}: the band is there, as wide as the shape`, !errors.length && near(area, 10 * angle * 8, 1e-3) && near(v0, Math.PI * 100 * 60, 1e-6) && health(b0).healthy, [errors, area, 10 * angle * 8]);
  for (const d of [-1.5, 1.5]) {
    const push = { id: "t", name: "Thicken", type: "thicken", body: "b", faces: band.map((g) => ({ body: "b", center: g.center, normal: g.normal, area: g.area })), thickness: d } as unknown as Feature;
    const o = await after([...base, push]);
    const b = bodies().get("b") as Shape3D;
    const hand = (angle / 2) * ((10 + d) ** 2 - 100) * 8;
    check(`${name}: ${d < 0 ? "sunk in 1.5, a groove" : "raised 1.5, a rib"}`, !o.errors.length && near(Math.abs(measureVolume(b)) - v0, hand, 1e-3) && health(b).healthy, [o.errors, Math.abs(measureVolume(b)) - v0, hand]);
  }
}
{
  // A step made before this: as it was.
  const { errors } = await after(bar(-15, 15, 5));
  check("a step of an earlier version, past both sides: refused as it was", errors.length === 1 && /Nothing lands/.test(errors[0]), errors);
  const { r, errors: e2 } = await after(bar(-8, 8, 5));
  check("a step of an earlier version, inside the outline: the same patch", !e2.length && near(r.bodies[0].faces.filter((f) => Math.abs(f.center[0] - 14) < 0.5 && f.area < 600).reduce((t, f) => t + f.area, 0), 10 * 2 * Math.asin(0.8) * 8, 1e-3), e2);
}
{
  // Over the edge of a block: the part on the top, and down the side it hangs past - not on the bottom, out of sight.
  const bs = [rect("r", 0, 0, 40, 30)];
  const ks = [rect("q", 10, -5, 18, 10)];
  const steps: Feature[] = [
    sketch("s", XY(), bs),
    { id: "b", name: "Block", type: "extrude", source: profile("s", bs), distance: 20, mode: "new" } as Feature,
    sketch("k", XY(30), ks),
    { id: "i", name: "Project as Edge", type: "imprint", body: "b", source: profile("k", ks) } as Feature,
  ];
  const { r, errors } = await after(steps);
  const faces = r.bodies[0].faces;
  const top = faces.filter((f) => f.normal[2] > 0.99).map((f) => f.area).sort((a, b) => a - b);
  const bottom = faces.filter((f) => f.normal[2] < -0.99);
  check("over a block's edge: the top has the part of the shape that is on it", !errors.length && top.length === 2 && near(top[0], 80, 1e-6) && near(top[1], 1120, 1e-6) && health(bodies().get("b") as Shape3D).healthy, [errors, top]);
  check("...and the bottom, out of sight, stays whole", bottom.length === 1 && near(bottom[0].area, 1200, 1e-6), bottom.map((f) => f.area));
}
done();
