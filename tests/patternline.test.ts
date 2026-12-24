// Run: npx tsx tests/patternline.test.ts
// A row of copies along a line of a sketch: a body, a hole and a cut each repeated along it, and the row turned when
// the line is. The line deleted: the row goes the way it last went, and a note says so.
import { after, block, bodies, check, circle, done, extrude, near, rect, sketch, volume, XY } from "./kit";
import { regenerate } from "../src/kernel/engine";
import type { Feature, Vec3 } from "../src/doc/types";

const along = (b: [number, number], a: [number, number] = [0, 0]): Feature => ({ id: "way", name: "way", type: "sketch", plane: XY(), entities: [{ id: "l", kind: "line", a, b }] }) as unknown as Feature;
const row = (extra: Record<string, unknown>, ref: Record<string, unknown> = {}, spacing = 20): Feature =>
  ({ id: "pat", name: "Pattern", type: "transform", bodies: ["A"], copy: false, op: { kind: "linear", dir: [1, 0, 0], spacing, count: 3, ref: { kind: "sketchLine", sketch: "way", entity: "l", ...ref } }, ...extra }) as unknown as Feature;
const starts = async (fs: Feature[]) => {
  const r = await after(fs);
  const at = [...bodies().values()].map((s) => (s as { boundingBox: { bounds: Vec3[] } }).boundingBox.bounds[0].map((v) => Math.round(v * 1e4) / 1e4));
  return { r, at: JSON.stringify(at.sort((p, q) => Math.hypot(...p) - Math.hypot(...q))) };
};

const small = block("A", 5, 5, 5);
{
  const s = await starts([...small, along([30, 40]), row({})]);
  check("a body along a slanted line: 20 apart along it", !s.r.errors.length && s.at === "[[0,0,0],[12,16,0],[24,32,0]]", [s.at, s.r.errors]);
  const back = await starts([...small, along([0, 0], [30, 40]), row({}, { rev: true })]);
  check("the line drawn the other way, taken from its far end: the same row", back.at === s.at, back.at);
  const turned = await starts([...small, along([0, 50]), row({})]);
  check("the line turned: the row turns with it", turned.at === "[[0,0,0],[0,20,0],[0,40,0]]", turned.at);
}
{
  const gone = [...small, { ...along([30, 40]), entities: [] } as unknown as Feature, row({})];
  const s = await starts(gone);
  const res = await regenerate(structuredClone(gone));
  check("the line deleted: the row goes the way it was picked, and a note says so", !s.r.errors.length && s.at === "[[0,0,0],[20,0,0],[40,0,0]]" && (res.notes ?? []).some((n) => /sketch line the copies run along is gone/.test(n.message)), [s.at, res.notes]);
}
{
  // A square pocket cut in a plate, repeated along the slanted line.
  const plate = block("A", 60, 60, 10);
  const ps = sketch("ps", XY(), [rect("pr", 6, 6, 10, 10)]);
  const cut = [ps, extrude("P", ps, 10, "cut")];
  const r = await after([...plate, ...cut, along([30, 40]), row({ steps: ["P"] })]);
  check("a cut along the line: three of them, one body", !r.errors.length && bodies().size === 1 && near(volume(bodies().get("A") as never), 36000 - 3 * 160, 1e-2), [r.errors, volume(bodies().get("A") as never)]);
}
{
  const plate = block("A", 60, 60, 10);
  const hs = sketch("hs", XY(), [circle("hc", 8, 8, 2)]);
  const cut = [hs, extrude("H", hs, 10, "cut")];
  const base = [...plate, ...cut];
  const mesh = (await regenerate(structuredClone(base))).bodies[0];
  const w = mesh.faces.find((f) => f.round?.hole)!;
  const r = await after([...base, along([30, 40]), row({ hole: { body: "A", center: w.center, normal: w.normal, area: w.area } })]);
  check("a hole along the line: three holes", !r.errors.length && near(volume(bodies().get("A") as never), 36000 - 3 * Math.PI * 40, 1e-2), [r.errors, volume(bodies().get("A") as never)]);
}
done();
