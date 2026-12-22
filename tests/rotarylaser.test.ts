// Run: npx tsx tests/rotarylaser.test.ts
// Laser on a round face: a cylinder's and a cone's face as a rotary attachment sees them - along the side, and round
// it in mm at the diameter the rotary is set to; a cone's half angle to tilt the rotary by.
import { after, check, cylinder, done, extrude, near, sketch, XZ } from "./kit";
import { faceRef } from "./grid";
import { query } from "../src/kernel/engine";
import { rotaryRuns } from "../src/tools/cncTools";
import type { Feature, SketchEntity } from "../src/doc/types";
import type { RotaryFace } from "../src/kernel/unroll";

const box = (runs: [number, number][][]) => {
  const all = runs.flat();
  return [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
};
{
  const rod = cylinder("C", 15, 40);
  await after(rod, "C");
  const side = faceRef("C", (n) => Math.abs(n[2]) < 0.1);
  const r = (await query(rod, "rotary", { face: side })) as RotaryFace;
  check("a cylinder Ø30, 40 long", r.kind === "cylinder" && near(r.r0, 15, 1e-6) && near(r.side, 40, 1e-6) && r.half === 0, [r.kind, r.r0, r.side, r.half]);
  const [x0, x1, y0, y1] = box(rotaryRuns(r, 30));
  check("…at its own diameter: 40 along, once round π·30 mm", near(x1 - x0, 40, 1e-6) && near(y1 - y0, 30 * Math.PI, 1e-6), [x0, x1, y0, y1]);
  const [, , a0, a1] = box(rotaryRuns(r, 60));
  check("…the rotary set to Ø60: twice as much Y for the same turn", near(a1 - a0, 60 * Math.PI, 1e-6));
}
{
  const ks = sketch("K-s", XZ(), [
    { id: "l1", kind: "line", a: [0, 0], b: [10, 0] }, { id: "l2", kind: "line", a: [10, 0], b: [5, 10] }, { id: "l3", kind: "line", a: [5, 10], b: [0, 10] }, { id: "l4", kind: "line", a: [0, 10], b: [0, 0] },
  ] as SketchEntity[]);
  const rev = { id: "K", name: "K", type: "revolve", source: (extrude("x", ks, 1) as any).source, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature;
  await after([ks, rev], "K");
  const side = faceRef("K", (_n, _c, f) => f.geomType === "CONE");
  const r = (await query([ks, rev], "rotary", { face: side })) as RotaryFace;
  const slant = Math.hypot(5, 10);
  check("a cone Ø10 to Ø20 over 10: its side's length, its half angle", r.kind === "cone" && near(r.r0, 5, 1e-6) && near(r.r1, 10, 1e-6) && near(r.side, slant, 1e-6) && near(r.half, (Math.atan(0.5) * 180) / Math.PI, 1e-6), [r.kind, r.r0, r.r1, r.side, r.half]);
  const [x0, x1, y0, y1] = box(rotaryRuns(r, 15));
  check("…on the rotary at Ø15: along its side, once round π·15", near(x1 - x0, slant, 1e-6) && near(y1 - y0, 15 * Math.PI, 1e-6), [x0, x1, y0, y1]);
}
{
  const flat = cylinder("F", 5, 5);
  await after(flat, "F");
  const top = faceRef("F", (n) => n[2] > 0.9);
  check("a flat face: not for a rotary", (await query(flat, "rotary", { face: top })) === null);
}
done();
