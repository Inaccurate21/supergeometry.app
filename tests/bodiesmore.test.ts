// Run: npx tsx tests/bodiesmore.test.ts
// The newer body tools: thin walls, and the others added with them.
import { after, block, check, circle, done, extrude, near, rect, sketch, volume, XY, XZ } from "./kit";
import { edgeRefs } from "./grid";
import type { Feature } from "../src/doc/types";

// --- Thin: an extrude that is only a wall round its shape.
{
  const sq = sketch("s", XY(), [rect("r", 0, 0, 20, 20)]);
  for (const [side, want] of [["in", (400 - 256) * 10], ["out", (576 - 400) * 10], ["mid", (484 - 324) * 10]] as const) {
    const { body, err } = await after([sq, extrude("E", sq, 10, "new", { thin: 2, thinSide: side })], "E");
    check(`a 20 x 20 square, 10 up, a 2 mm wall ${side}side: volume ${want}`, !err && near(volume(body), want, 1e-3), { err, v: volume(body) });
  }
  const c = sketch("c", XY(), [circle("k", 0, 0, 10)]);
  const tube = await after([c, extrude("T", c, 30, "new", { thin: 1 })], "T");
  check("a circle r10, 30 up, 1 mm wall: a tube (π(100-81)·30)", !tube.err && near(volume(tube.body), Math.PI * 19 * 30, 0.05), { e: tube.err, v: volume(tube.body) });
  const thick = await after([c, extrude("T", c, 30, "new", { thin: 50 })], "T");
  check("a wall thicker than the shape: the shape whole", !thick.err && near(volume(thick.body), Math.PI * 100 * 30, 0.5), { e: thick.err, v: volume(thick.body) });
}

// --- Thin revolve: a cup turned from a rectangle beside the axis.
{
  const s = sketch("s", XZ(), [rect("r", 5, 0, 15, 10)]);
  const rev: Feature = { id: "R", name: "R", type: "revolve", source: (extrude("x", s, 1) as any).source, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new", thin: 1 } as Feature;
  const { body, err } = await after([s, rev], "R");
  // Ring 1 mm wall inside a 10 x 10 square: section 100 - 64 = 36 mm², centroid at r = 10: volume 2π·10·36.
  check("revolved thin: a hollow ring (2π·10·36)", !err && near(volume(body), 2 * Math.PI * 10 * 36, 0.5), { err, v: volume(body) });
}
// --- Full round: a rib's top rounded away whole, radius half its width.
{
  const rib = block("B", 40, 4, 10);
  await after(rib, "B");
  const top = edgeRefs("B", (m) => Math.abs(m[2] - 10) < 1e-6);
  const fr = { id: "F", name: "F", type: "fillet", edges: top, radius: 1, full: true } as Feature;
  const { body, err } = await after([...rib, fr], "B");
  check("a 4 mm rib's top made one half round (40·(4·8 + π·2²/2))", !err && near(volume(body), 40 * (32 + 2 * Math.PI), 0.05), { err, v: volume(body) });
  // Only the two long edges taken, though the whole outline of the top was picked: the ends stay flat.
  const flatEnds = (body as any).faces.filter((x: any) => x.geomType === "PLANE").length;
  check("…its two ends and its sides and floor still flat faces", flatEnds >= 5, flatEnds);
  const wide = block("W", 40, 10, 10);
  await after(wide, "W");
  const fr2 = { id: "F", name: "F", type: "fillet", edges: edgeRefs("W", (m) => Math.abs(m[2] - 10) < 1e-6), radius: 1, full: true } as Feature;
  const r2 = await after([...wide, fr2], "W");
  check("a 10 mm wall: radius 5 follows its width", !r2.err && near(volume(r2.body), 40 * (10 * 5 + (Math.PI * 25) / 2), 0.1), { e: r2.err, v: volume(r2.body) });
}
done();
