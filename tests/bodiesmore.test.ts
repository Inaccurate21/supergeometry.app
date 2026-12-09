// Run: npx tsx tests/bodiesmore.test.ts
// The newer body tools: thin walls, and the others added with them.
import { after, check, circle, done, extrude, near, rect, sketch, volume, XY, XZ } from "./kit";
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
done();
