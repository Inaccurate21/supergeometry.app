// Run: npx tsx tests/profilepieces.test.ts
// A shape picked in a sketch that later gets cut into pieces by other lines of the sketch (a lid drawn exactly over
// a box's rim, the box then made longer: the rim's outline now crosses the lid's rectangle), the step using only some
// of the pieces: a note says so (steps of generation 4 on). Which pieces are used is as before.
import { regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { arrangement, regionRef } from "../src/sketch/regions";
import { after, check, done, near, rect, sketch, extrude, volume, XY } from "./kit";

// A hollow box W x 60 x 40, walls 2.5: its top is a ring.
const box = (W: number): Feature[] => {
  const o = sketch("os", XY(), [rect("or", -W / 2, -30, W / 2, 30)]);
  const i = sketch("is", XY(40), [rect("ir", -W / 2 + 2.5, -27.5, W / 2 - 2.5, 27.5)]);
  return [o, extrude("B", o, 40), i, extrude("P", i, -38, "cut", { target: "B" })];
};
// The lid's sketch on the rim, a rectangle over the box's outside as it was at 80 long.
const rim = { body: "B", center: [0, 0, 40], normal: [0, 0, 1], area: 80 * 60 - 75 * 55, step: "B", curve: "cap:1@or:0" };
const lidSketch = { id: "ls", name: "ls", type: "sketch", plane: { ...XY(40) }, attachedTo: rim, entities: [rect("lr", -40, -30, 40, 30)] } as unknown as Feature;
const r0: any = await regenerate([...box(80), lidSketch]);
const es = [...(lidSketch as any).entities, ...(r0.sketchBoundaries?.ls ?? [])];
const refs = arrangement(es).regions.map(regionRef);
check("the lid's sketch: two shapes (the rim and the opening)", refs.length === 2 && near(refs.reduce((t, r) => t + r.a, 0), 4800, 1e-6), refs.map((r) => r.a));
const lid = (gen?: number) => ({ id: "L", name: "L", type: "extrude", source: { kind: "profile", sketch: "ls", regions: refs }, distance: 2, mode: "new", ...(gen !== undefined ? { gen } : {}) }) as unknown as Feature;
const notes = (r: any) => (r.notes ?? []).filter((n: any) => n.featureId === "L").map((n: any) => n.message).join(" ");
const lidBox = (r: any) => {
  const b = r.bodies.find((x: any) => x.id === "L");
  const p = b.positions;
  let y0 = 1e9, y1 = -1e9;
  for (let i = 1; i < p.length; i += 3) (y0 = Math.min(y0, p[i])), (y1 = Math.max(y1, p[i]));
  return y1 - y0;
};
{
  const a: any = await regenerate([...box(80), lidSketch, lid()]);
  check("as made: the lid 60 wide, no note", !a.errors.length && near(lidBox(a), 60, 1e-4) && !notes(a), `${JSON.stringify(a.errors)} ${notes(a)}`);
  const b: any = await regenerate([...box(100), lidSketch, lid()]);
  check("the box made 100 long: the lid as before (55 wide, the rim's strips left out), and a note says only some pieces are used", !b.errors.length && near(lidBox(b), 55, 1e-4) && /now cut into pieces .* only some of them are used/.test(notes(b)), `${lidBox(b)} ${notes(b)}`);
  const c: any = await regenerate([...box(100), lidSketch, lid(3)]);
  check("...a step of an older version: the same lid, no note", !c.errors.length && near(lidBox(c), 55, 1e-4) && !notes(c), notes(c));
  const d: any = await regenerate([...box(80), lidSketch, lid()]);
  check("the box back at 80: no note", !notes(d) && near(lidBox(d), 60, 1e-4), notes(d));
}
{
  // A plate 20 x 10 drawn as four lines and extruded 5; then a corner rounded (radius 2), bevelled or a notch cut into
  // its top side in the sketch: the plate a little smaller, and no note (it is not a shape cut into pieces).
  const ln = (id: string, a: [number, number], b: [number, number]) => ({ id, kind: "line", a, b }) as never;
  const plain = [ln("l1", [0, 0], [20, 0]), ln("l2", [20, 0], [20, 10]), ln("l3", [20, 10], [0, 10]), ln("l4", [0, 10], [0, 0])];
  const picked = arrangement(plain).regions.map(regionRef);
  const c = Math.SQRT1_2 * 2;
  const edits: [string, unknown[], number][] = [
    ["a corner rounded", [ln("l1", [0, 0], [20, 0]), ln("l2", [20, 0], [20, 8]), { id: "f1", kind: "arc", a: [20, 8], m: [18 + c, 8 + c], b: [18, 10] }, ln("l3", [18, 10], [0, 10]), ln("l4", [0, 10], [0, 0])], (200 - (4 - Math.PI)) * 5],
    ["a corner bevelled", [ln("l1", [0, 0], [20, 0]), ln("l2", [20, 0], [20, 7]), ln("ch", [20, 7], [17, 10]), ln("l3", [17, 10], [0, 10]), ln("l4", [0, 10], [0, 0])], (200 - 4.5) * 5],
    ["a notch cut into a side", [ln("l1", [0, 0], [20, 0]), ln("l2", [20, 0], [20, 10]), ln("l3", [20, 10], [12, 10]), ln("n1", [12, 10], [12, 7]), ln("n2", [12, 7], [8, 7]), ln("n3", [8, 7], [8, 10]), ln("l5", [8, 10], [0, 10]), ln("l4", [0, 10], [0, 0])], (200 - 12) * 5],
  ];
  for (const [what, es, v] of edits) {
    const a = await after([sketch("ps", XY(), es as never), { id: "E", name: "E", type: "extrude", source: { kind: "profile", sketch: "ps", regions: picked }, distance: 5, mode: "new" } as unknown as Feature], "E");
    const said = ((a.r as any).notes ?? []).map((n: any) => n.message).join(" ");
    check(`a plate with ${what} after it was extruded: built, no note`, !a.err && near(volume(a.body), v, 1e-6) && !said, `${a.errors} ${volume(a.body)} ${v} ${said}`);
  }
}
done();
