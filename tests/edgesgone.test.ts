// Run: npx tsx tests/edgesgone.test.ts
// A round or bevel whose picked edges are partly gone after an earlier change: the edges still there are rounded and
// a note says how many were not found (the whole step was refused). None left: refused as before. Steps of an older
// version build as they did.
import type { Feature } from "../src/doc/types";
import { after, check, done, extrude, near, rect, sketch, volume, XY } from "./kit";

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
done();
