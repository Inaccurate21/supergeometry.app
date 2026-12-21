// Run: npx tsx tests/splitjoin.test.ts - Split Body along sketch lines that meet: a line that starts on another one
// picked (the stem of a T, from its end or from its middle) stops there, and so does one that meets a line of
// another sketch, on any plane seen the same way. A 50 x 30 x 6 plate, the lines drawn on its top. (The stem ran
// on through the rest, a piece too many.) A step made before this still builds as it did.
import { after, bodies, check, done, near, rect, line, sketch, XY, profile, health } from "./kit";
import type { Shape3D } from "replicad";
import type { Feature, SketchEntity } from "../src/doc/types";

const ps = [rect("p", 0, 0, 50, 30)];
const plate: Feature[] = [sketch("s", XY(), ps), { id: "b", name: "Plate", type: "extrude", source: profile("s", ps), distance: 6, mode: "new" } as Feature];
const split = (sets: [string, SketchEntity[]][], gen?: number, at: number[] = []): Feature[] => [
  ...plate,
  ...sets.map(([id, es], i) => sketch(id, XY(at[i] ?? 6), es)),
  { id: "x", name: "Split Body", type: "split", body: "b", plane: XY(), noPlane: true, lines: sets.map(([id, es]) => ({ kind: "sketch", sketch: id, entities: es.map((e) => e.id) })), ...(gen === undefined ? {} : { gen }) } as unknown as Feature,
];
const vols = () => [...bodies().values()].map((s) => Math.abs(health(s as Shape3D).volume)).sort((a, b) => a - b);
const sound = () => [...bodies().values()].every((s) => health(s as Shape3D).healthy);
const same = (got: number[], want: number[]) => got.length === want.length && [...want].sort((a, b) => a - b).every((v, i) => near(got[i], v, 1e-4));
// A bar across at x 20, a stem from it to the right at y 15: the left 20 x 30, two pieces 30 x 15 on the right.
const T = [20 * 30 * 6, 30 * 15 * 6, 30 * 15 * 6];
{
  const { errors } = await after(split([["k", [line("a", [20, 0], [20, 30]), line("c", [20, 15], [50, 15])]]]));
  check("a T, its stem starting on the bar's middle: three pieces", !errors.length && same(vols(), T) && sound(), [errors, vols()]);
  const r2 = await after(split([["k", [line("a", [20, -5], [20, 35]), line("c", [20, 15], [55, 15])]]]));
  check("the same, drawn past the edges", !r2.errors.length && same(vols(), T) && sound(), [r2.errors, vols()]);
  const r3 = await after(split([["k", [line("a", [20, 10], [20, 20]), line("c", [20, 15], [40, 15])]]]));
  check("both drawn short (the bar carried on, the stem to the edge)", !r3.errors.length && same(vols(), T) && sound(), [r3.errors, vols()]);
  // A stem that starts on an arc.
  const arc = { id: "a", kind: "arc", a: [20, -5], m: [25, 15], b: [20, 35] } as unknown as SketchEntity;
  const r4 = await after(split([["k", [arc, line("c", [25, 15], [55, 15])]]]));
  const v = vols();
  check("a stem starting on an arc: three pieces", !r4.errors.length && v.length === 3 && near(v[0], v[1], 1e-3) && near(v[0] + v[1] + v[2], 9000, 1e-3) && sound(), [r4.errors, v]);
}
{
  // The two legs of a corner drawn in two sketches: one piece off the corner, not four.
  const { errors } = await after(split([["k1", [line("a", [30, -5], [30, 10])]], ["k2", [line("c", [30, 10], [55, 10])]]]));
  check("a corner of two sketches' lines: the corner piece off", !errors.length && same(vols(), [20 * 10 * 6, 9000 - 20 * 10 * 6]) && sound(), [errors, vols()]);
  // A T across two sketches.
  const r2 = await after(split([["k1", [line("a", [20, -5], [20, 35])]], ["k2", [line("c", [20, 15], [55, 15])]]]));
  check("a T of two sketches' lines: three pieces", !r2.errors.length && same(vols(), T) && sound(), [r2.errors, vols()]);
}
{
  // The two sketches at other heights, seen the same way: one on the plate's top, one on its bottom, or on a plane
  // above. The stem stops on the bar as it is seen from above.
  const { errors } = await after(split([["k1", [line("a", [20, -5], [20, 35])]], ["k2", [line("c", [20, 15], [55, 15])]]], undefined, [6, 0]));
  check("a T, the bar on the top and the stem on the bottom: three pieces", !errors.length && same(vols(), T) && sound(), [errors, vols()]);
  const r2 = await after(split([["k1", [line("a", [30, -5], [30, 10])]], ["k2", [line("c", [30, 10], [55, 10])]]], undefined, [6, 40]));
  check("a corner, its second leg drawn on a plane above: the corner piece off", !r2.errors.length && same(vols(), [20 * 10 * 6, 9000 - 20 * 10 * 6]) && sound(), [r2.errors, vols()]);
  // Made before this: as it was built (the stem carried on through).
  const r3 = await after(split([["k1", [line("a", [20, -5], [20, 35])]], ["k2", [line("c", [20, 15], [55, 15])]]], 7, [6, 0]));
  check("... a step of an earlier version: as it was", !r3.errors.length && same(vols(), [20 * 15 * 6, 20 * 15 * 6, 30 * 15 * 6, 30 * 15 * 6]), [r3.errors, vols()]);
}
{
  // Lines that cross each other are still carried on past the crossing: a plus, four pieces.
  const { errors } = await after(split([["k", [line("a", [20, 10], [20, 20]), line("c", [15, 15], [25, 15])]]]));
  check("two short lines crossing: carried on, four pieces", !errors.length && same(vols(), [20 * 15 * 6, 20 * 15 * 6, 30 * 15 * 6, 30 * 15 * 6]) && sound(), [errors, vols()]);
}
{
  // A step made before this: as it was built (the stem carried on through, four pieces).
  const { errors } = await after(split([["k", [line("a", [20, 0], [20, 30]), line("c", [20, 15], [50, 15])]]], 6));
  check("a step of an earlier version: as it was", !errors.length && same(vols(), [20 * 15 * 6, 20 * 15 * 6, 30 * 15 * 6, 30 * 15 * 6]), [errors, vols()]);
}
done();
