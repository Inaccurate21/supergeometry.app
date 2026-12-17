// Run: npx tsx tests/edgesgone.test.ts
// A round or bevel whose picked edges are partly gone after an earlier change: the edges still there are rounded and
// a note says how many were not found (the whole step was refused). None left: refused as before. Steps of an older
// version build as they did.
import type { Feature } from "../src/doc/types";
import { after, check, circle, done, extrude, near, rect, sketch, volume, XY } from "./kit";

const PI = Math.PI;
const R = 4;
// A bracket: an arm (x0..x1 by 40, 5 thick) and a wall on its back edge (x 0..60, 5 deep, 30 high). Rounded: the
// arm's two front corners and the wall's two top ends. Each round takes (1 - pi/4) R^2 x 5.
const CORNER = (1 - PI / 4) * R * R * 5;
const bracket = (x0: number, x1: number): Feature[] => {
  const a = sketch("as", XY(), [rect("ar", x0, 0, x1, 40)]);
  const w = sketch("ws", XY(), [rect("wr", 0, 35, 60, 40)]);
  return [a, extrude("A", a, 5), w, extrude("W", w, 30, "join", { target: "A" })];
};
const solid = (x0: number, x1: number) => (x1 - x0) * 40 * 5 + 60 * 5 * 25;
const r0 = await after(bracket(0, 60));
const es = r0.r.bodies[0].edges;
const front = es.filter((e) => Math.abs(e.dir[2]) > 0.999 && near(e.mid[1], 0, 1e-6));
const top = es.filter((e) => Math.abs(e.dir[1]) > 0.999 && near(e.mid[2], 30, 1e-6) && (near(e.mid[0], 0, 1e-6) || near(e.mid[0], 60, 1e-6)));
check("the arm's two front corners and the wall's two top ends found", front.length === 2 && top.length === 2, [front.length, top.length]);
const refs = [...front, ...top].map((e) => ({ body: "A", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }));
const round = (type: "fillet" | "chamfer", gen?: number, edges = refs): Feature => ({ id: "F", name: "F", type, edges, radius: R, ...(gen !== undefined ? { gen } : {}) }) as Feature;
const notes = (a: Awaited<ReturnType<typeof after>>) => ((a.r as any).notes ?? []).map((n: any) => n.message).join(" ");
{
  const a = await after([...bracket(0, 60), round("fillet")], "A");
  check("as made: four rounds, no note", !a.err && near(volume(a.body), solid(0, 60) - 4 * CORNER, 1e-6) && !notes(a), `${a.errors} ${notes(a)}`);
  // The arm made wider to the right: the wall's right end is no longer on the arm's side, its edge there is gone.
  const b = await after([...bracket(0, 80), round("fillet")], "A");
  check("the arm 80 wide: three rounds", !b.err && near(volume(b.body), solid(0, 80) - 3 * CORNER, 1e-6), `${b.errors} ${volume(b.body)} ${solid(0, 80) - 3 * CORNER}`);
  check("...and a note says 1 of the 4 is no longer there", /1 of the 4 edges this was made on is no longer there; the other 3 are rounded/.test(notes(b)), notes(b));
  // Wider both ways: both of the wall's ends gone.
  const c = await after([...bracket(-10, 70), round("fillet")], "A");
  check("the arm wider both ways: the two front corners rounded, a note says 2 of the 4 are gone", !c.err && near(volume(c.body), solid(-10, 70) - 2 * CORNER, 1e-6) && /2 of the 4 edges .* are no longer there; the other 2 are rounded/.test(notes(c)), `${c.errors} ${notes(c)}`);
  const d = await after([...bracket(-10, 70), round("chamfer")], "A");
  check("the same for a bevel", !d.err && near(volume(d.body), solid(-10, 70) - 2 * (R * R * 5) / 2, 1e-6) && /2 of the 4 .* the other 2 are bevelled/.test(notes(d)), `${d.errors} ${notes(d)}`);
  const e = await after([...bracket(-10, 70), round("fillet", 3)], "A");
  check("a round of an older version: refused as before", /edge it was built on is gone/.test(e.err ?? ""), e.errors);
  const f = await after([...bracket(-10, 70), round("fillet", undefined, refs.slice(2))], "A");
  check("only the wall's ends picked, both gone: refused as before", /edge it was built on is gone/.test(f.err ?? ""), f.errors);
  const g = await after([...bracket(0, 60), round("fillet")], "A");
  check("the arm back as it was: four rounds again, no note", !g.err && near(volume(g.body), solid(0, 60) - 4 * CORNER, 1e-6) && !notes(g), `${g.errors} ${notes(g)}`);
}
{
  // A block 60 x 40 x 20 with a boss (radius 6, 8 high) on its top: its four top edges and the boss's top rounded.
  const blk = sketch("bs", XY(), [rect("br", 0, 0, 60, 40)]);
  const ks = sketch("ks", XY(20), [circle("kc", 15, 20, 6)]);
  const boss = extrude("K", ks, 8, "join", { target: "B" });
  const steps = [blk, extrude("B", blk, 20), ks, boss];
  const r = await after(steps);
  const picked = r.r.bodies[0].edges
    .filter((e) => Math.abs(e.dir[2]) < 1e-6 && (near(e.mid[2], 28, 1e-6) || (near(e.mid[2], 20, 1e-6) && (near(e.mid[0], 0, 1e-6) || near(e.mid[0], 60, 1e-6) || near(e.mid[1], 0, 1e-6) || near(e.mid[1], 40, 1e-6)))))
    .map((e) => ({ body: "B", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }));
  check("the block's four top edges and the boss's top found", picked.length === 5, picked.length);
  const rd = (gen?: number): Feature => ({ id: "F", name: "F", type: "fillet", edges: picked, radius: 1.5, ...(gen !== undefined ? { gen } : {}) }) as Feature;
  const off = steps.map((f) => (f.id === "K" ? { ...f, suppressed: true } : f));
  // The block alone with its top's four edges rounded (radius 1.5, round the corners as well).
  const plain = await after([blk, extrude("B", blk, 20), { id: "F", name: "F", type: "fillet", edges: picked.slice(0, 5).filter((e) => near(e.mid[2], 20, 1e-6)), radius: 1.5 } as Feature], "B");
  const a = await after([...off, rd()], "B");
  check("the boss switched off: the block's four edges rounded as on the block alone", !a.err && near(volume(a.body), volume(plain.body), 1e-6), `${a.errors} ${volume(a.body)} ${volume(plain.body)}`);
  check("...and a note says 1 of the 5 was made by a step that is switched off", /1 of the 5 edges this was made on was made by a step that is switched off; the other 4 are rounded. Turn that step back on in History to round them all/.test(notes(a)), notes(a));
  const b = await after([...off, rd(3)], "B");
  check("a round of an older version: refused as before", /switched off/.test(b.err ?? ""), b.errors);
  const c = await after([...steps, rd()], "B");
  check("the boss back on: all five rounded, no note", !c.err && !notes(c) && volume(c.body) < volume(a.body) + PI * 36 * 8 - 1, `${c.errors} ${notes(c)}`);
  const d = await after([...off, { ...rd(), edges: picked.filter((e) => near(e.mid[2], 28, 1e-6)) } as Feature], "B");
  check("only the boss's top picked, the boss off: refused, saying so", /switched off/.test(d.err ?? ""), d.errors);
}
{
  // A block 60 x 40 x 20, its front top edge rounded (radius 2); then a slot 6 wide and 3 deep cut across the top,
  // put in before the round, splits that edge in two (0 to 40 and 46 to 60): both pieces rounded, 54 in all.
  const blk = sketch("bs", XY(), [rect("br", 0, 0, 60, 40)]);
  const r = await after([blk, extrude("B", blk, 20)]);
  const front = r.r.bodies[0].edges.filter((e) => Math.abs(e.dir[0]) > 0.999 && near(e.mid[1], 0, 1e-6) && near(e.mid[2], 20, 1e-6));
  const ref = front.map((e) => ({ body: "B", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }));
  const ss = sketch("ss", XY(20), [rect("sr", 40, -5, 46, 45)]);
  const slotted = [blk, extrude("B", blk, 20), ss, extrude("S", ss, -3, "cut", { target: "B" })];
  const V = 60 * 40 * 20 - 6 * 40 * 3;
  const EDGE = (1 - PI / 4) * 4;
  const rd = (gen?: number): Feature => ({ id: "F", name: "F", type: "fillet", edges: ref, radius: 2, ...(gen !== undefined ? { gen } : {}) }) as Feature;
  const a = await after([...slotted, rd()], "B");
  check("a slot across the rounded edge: both pieces rounded", front.length === 1 && !a.err && near(volume(a.body), V - EDGE * 54, 1e-6), `${a.errors} ${V - volume(a.body)} ${EDGE * 54}`);
  const b = await after([...slotted, rd(3)], "B");
  check("a round of an older version: the piece by the edge's old middle, as before", !b.err && near(volume(b.body), V - EDGE * 40, 1e-6), `${b.errors} ${V - volume(b.body)}`);
  // The block's four top edges and a boss's top rounded, the boss then moved out over the left edge: the piece of
  // that edge under the boss's overhang faces down and is not rounded (as with an older version).
  const at = (x: number) => sketch("ks", XY(20), [circle("kc", x, 20, 6)]);
  const bossed = (x: number) => [blk, extrude("B", blk, 20), at(x), extrude("K", at(x), 8, "join", { target: "B" })];
  const r2 = await after(bossed(15));
  const tops = r2.r.bodies[0].edges
    .filter((e) => Math.abs(e.dir[2]) < 1e-6 && (near(e.mid[2], 28, 1e-6) || (near(e.mid[2], 20, 1e-6) && (near(e.mid[0], 0, 1e-6) || near(e.mid[0], 60, 1e-6) || near(e.mid[1], 0, 1e-6) || near(e.mid[1], 40, 1e-6)))))
    .map((e) => ({ body: "B", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }));
  const c = await after([...bossed(3), { ...rd(), edges: tops, radius: 1.5 } as Feature], "B");
  const d = await after([...bossed(3), { ...rd(3), edges: tops, radius: 1.5 } as Feature], "B");
  check("a boss moved over a rounded edge: rounded as with an older version", tops.length === 5 && !c.err && near(volume(c.body), volume(d.body), 1e-9), `${tops.length} ${c.errors} ${volume(c.body)} ${volume(d.body)}`);
}
done();
