// Run: npx tsx tests/splitlines.test.ts - Split Body along sketch lines: each line is carried straight through the
// body, square to its sketch. A 40 x 30 x 20 block, the sketch on a plane above it (not through it): a line across,
// a line drawn short of the edges (carried on), two joined lines, an arc across a corner, a circle, lines on a
// plane at the side, lines with a plane; and what cuts nothing off says so.
import { after, bodies, check, done, near, rect, circle, line, sketch, XY, XZ, profile, health } from "./kit";
import { measureVolume, type Shape3D } from "replicad";
import type { Feature, SketchEntity, PlaneDef } from "../src/doc/types";

const bs = [rect("r", 0, 0, 40, 30)];
const block: Feature[] = [sketch("s", XY(), bs), { id: "b", name: "Block", type: "extrude", source: profile("s", bs), distance: 20, mode: "new" } as Feature];
const split = (es: SketchEntity[], more: Record<string, unknown> = {}, plane: PlaneDef = XY(50), ids = es.map((e) => e.id)): Feature[] => [
  ...block,
  sketch("k", plane, es),
  { id: "x", name: "Split Body", type: "split", body: "b", plane: XY(), noPlane: true, lines: [{ kind: "sketch", sketch: "k", entities: ids }], ...more } as unknown as Feature,
];
const vols = () => [...bodies().values()].map((s) => Math.abs(measureVolume(s as Shape3D))).sort((a, b) => a - b);
const sound = () => [...bodies().values()].every((s) => health(s as Shape3D).healthy);
const same = (got: number[], want: number[], tol = 1e-4) => got.length === want.length && want.sort((a, b) => a - b).every((v, i) => near(got[i], v, tol));

{
  const { errors } = await after(split([line("l", [15, -5], [15, 35])]));
  check("a line across, drawn on a plane above the block: two pieces", !errors.length && same(vols(), [15 * 30 * 20, 25 * 30 * 20]) && sound(), [errors, vols()]);
  check("the biggest piece stays the body, the other is the step's", near(Math.abs(measureVolume(bodies().get("b") as Shape3D)), 15000, 1e-4) && near(Math.abs(measureVolume(bodies().get("x") as Shape3D)), 9000, 1e-4), [...bodies().keys()]);
}
{
  const { errors } = await after(split([line("l", [15, 10], [15, 20])]));
  check("a line drawn short of both edges is carried on across", !errors.length && same(vols(), [9000, 15000]) && sound(), [errors, vols()]);
}
{
  const { errors } = await after(split([line("l", [10, 5], [30, 25])]));
  check("a slanted line through the middle: two halves", !errors.length && vols().length === 2 && near(vols()[0] + vols()[1], 24000, 1e-3) && near(vols()[0], 12000, 1e-3) && sound(), [errors, vols()]);
}
{
  // Two joined lines, a corner inside the block: the loose ends are carried on, the joined ones meet.
  const { errors } = await after(split([line("l1", [10, 20], [10, 10]), line("l2", [10, 10], [20, 10])]));
  check("two joined lines: the corner piece off (ends carried on to the edges, the corner kept)", !errors.length && same(vols(), [30 * 20 * 20, 24000 - 30 * 20 * 20]) && sound(), [errors, vols()]);
}
{
  // An arc across the corner at 0,0: centre the corner, radius 10 (ends on the edges, drawn a little past them).
  const arc = { id: "a", kind: "arc", a: [10.2, -2], m: [7.0710678, 7.0710678], b: [-2, 10.2] } as unknown as SketchEntity;
  const { errors } = await after(split([arc]));
  check("an arc across a corner: the corner piece off", !errors.length && vols().length === 2 && near(vols()[0] + vols()[1], 24000, 1e-3) && vols()[0] > 1200 && vols()[0] < 2100 && sound(), [errors, vols()]);
}
{
  const { errors } = await after(split([circle("c", 20, 15, 5)]));
  check("a circle: its inside cut from its outside", !errors.length && same(vols(), [Math.PI * 25 * 20, 24000 - Math.PI * 25 * 20], 1e-3) && sound(), [errors, vols()]);
}
{
  const { errors } = await after(split([line("l1", [10, -5], [10, 35]), line("l2", [25, -5], [25, 35])]));
  check("two lines: three pieces", !errors.length && same(vols(), [10 * 600, 15 * 600, 15 * 600]) && sound(), [errors, vols()]);
}
{
  // A sketch at the side (seen from the front): a level line at z 5 cuts a slab off the bottom.
  const { errors } = await after(split([line("l", [-5, 5], [45, 5])], {}, XZ(-30)));
  check("lines of a sketch at the side cut the other way", !errors.length && same(vols(), [40 * 30 * 5, 40 * 30 * 15]) && sound(), [errors, vols()]);
}
{
  // With a plane as well: the block halved at z 10 and cut along the line.
  const { errors } = await after(split([line("l", [15, -5], [15, 35])], { plane: XY(10), noPlane: undefined }));
  check("a plane and a line at once: four pieces", !errors.length && same(vols(), [4500, 4500, 7500, 7500]) && sound(), [errors, vols()]);
}
{
  // Only one of a sketch's lines picked: the other does not cut.
  const { errors } = await after(split([line("l1", [10, -5], [10, 35]), line("l2", [25, -5], [25, 35])], {}, XY(50), ["l2"]));
  check("only the line picked cuts", !errors.length && same(vols(), [9000, 15000]), [errors, vols()]);
}
{
  const { errors } = await after(split([line("l", [60, -5], [60, 35])]));
  check("a line beside the block: says the lines must cross it", errors.length === 1 && /don't cut the body in two/.test(errors[0]) && near(vols()[0], 24000, 1e-6), errors);
  const arc = { id: "a", kind: "arc", a: [10, 10], m: [15, 15], b: [20, 10] } as unknown as SketchEntity;
  const r2 = await after(split([arc]));
  check("an arc that stops inside the block: the same", r2.errors.length === 1 && /don't cut the body in two/.test(r2.errors[0]), r2.errors);
  const r3 = await after(split([line("l", [15, -5], [15, 35])], {}, XY(50), ["gone"]));
  check("a picked line since deleted: says so", r3.errors.length === 1 && /was deleted/.test(r3.errors[0]), r3.errors);
}
{
  // The line moved: the cut follows.
  const { errors } = await after(split([line("l", [30, -5], [30, 35])]));
  check("the line moved to 30: the pieces follow", !errors.length && same(vols(), [6000, 18000]), [errors, vols()]);
}
done();
