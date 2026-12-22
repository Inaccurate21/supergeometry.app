// Run: npx tsx tests/fits.test.ts - how the bodies of a model stand to one another: which run into each other and by
// how much, which touch nothing, and the room where one goes into another - a peg in a hole, a lid's lip in a box, a
// bar in a slot - held to figures worked out by hand. And what that room comes to on a printer.
import { after, block, check, circle, cylinder, done, extrude, near, rect, sketch, XY } from "./kit";
import { bodyFits } from "../src/kernel/engine";
import { floating, verdictOf, verdictWords, verdicts } from "../src/doc/fitWords";
import type { Feature } from "../src/doc/types";

const fits = async (fs: Feature[]) => {
  const { errors } = await after(fs);
  check("(it builds)", !errors.length, errors);
  return bodyFits(fs);
};
const plate = (r: number): Feature[] => {
  const s = sketch("ps", XY(), [rect("r", -20, -20, 20, 20)]);
  const h = sketch("hs", XY(8), [circle("h", 0, 0, r)]);
  return [s, extrude("plate", s, 8), h, extrude("hole", h, -8, "cut", { target: "plate" })];
};
{
  const f = await fits([...plate(5.15), ...cylinder("peg", 5, 20)]);
  const p = f.pairs[0];
  check("a 10 peg in a 10.3 hole: one round fit, 0.3 of room", f.pairs.length === 1 && p.fits.length === 1 && p.fits[0].kind === "round" && near(p.fits[0].clearance, 0.3, 1e-6) && near(p.fits[0].size, 10, 1e-6), p);
  check("nothing in common, 0.15 apart", p.shared === 0 && near(p.gap!, 0.15, 1e-6), [p.shared, p.gap]);
  check("it slides on a good and a usual printer, not on a rough one", verdicts(p.fits[0]).join() === "loose,loose,snug" || verdicts(p.fits[0]).join() === "loose,loose,tight", verdictWords(p.fits[0]));
}
{
  // Too big: 10.2 in 10. In common: the ring between, 8 deep.
  const f = await fits([...plate(5), ...cylinder("peg", 5.1, 20)]);
  const p = f.pairs[0];
  check("a 10.2 peg in a 10 hole: 0.2 too big, and what they share", near(p.fits[0]?.clearance, -0.2, 1e-6) && near(p.shared!, Math.PI * (5.1 ** 2 - 25) * 8, 1e-3), p);
  check("does not go in on any printer", verdictWords(p.fits[0]) === "does not go in on any printer", verdictWords(p.fits[0]));
}
{
  // A thin peg in a big hole is no fit; nor is one beside the plate, on the same axis further up.
  const f = await fits([...plate(5), ...cylinder("peg", 3, 20)]);
  check("a 6 peg in a 10 hole: no fit", f.pairs.every((p) => !p.fits.length), f.pairs);
  const g = await fits([...plate(5), ...cylinder("peg", 4.9, 10, 0, 0, 9)]);
  check("a peg over the hole, not in it: no fit, 1 apart", g.pairs.length === 1 && !g.pairs[0].fits.length && near(g.pairs[0].gap!, Math.hypot(1, 0.1), 1e-3), g.pairs);
}
{
  // A box, walls 2, and a lid whose lip goes 3 down between them: 36 x 26 inside, the lip 35.6 x 25.5.
  const o = sketch("o", XY(), [rect("a", 0, 0, 40, 30)]);
  const i = sketch("i", XY(20), [rect("b", 2, 2, 38, 28)]);
  const lid = sketch("l", XY(20), [rect("c", 0, 0, 40, 30)]);
  const lip = sketch("m", XY(20), [rect("d", 2.2, 2.25, 37.8, 27.75)]);
  const f = await fits([o, extrude("box", o, 20), i, extrude("in", i, -18, "cut", { target: "box" }), lid, extrude("lid", lid, 2), lip, extrude("lip", lip, -3, "join", { target: "lid" })]);
  const p = f.pairs[0];
  check("a lid's lip: 0.4 of room one way, 0.5 the other", p.fits.length === 2 && near(p.fits[0].clearance, 0.4, 1e-6) && near(p.fits[0].size, 35.6, 1e-6) && near(p.fits[1].clearance, 0.5, 1e-6), p.fits);
  check("resting on the box: touching, not overlapping", p.gap! < 1e-6 && p.shared! < 1e-6, [p.gap, p.shared]);
}
{
  // Two blocks side by side, one on another, and one up in the air.
  const f = await fits([...block("a", 10, 10, 10), ...block("b", 10, 10, 10, [10, 0, 0]), ...block("c", 10, 10, 10, [0, 0, 10]), ...block("d", 10, 10, 10, [30, 0, 5])]);
  check("blocks that only touch: no fit, nothing in common", f.pairs.length >= 2 && f.pairs.every((p) => !p.fits.length && p.shared! < 1e-6 && p.gap! < 1e-6), f.pairs);
  const up = floating(f);
  check("the one that touches nothing: 5 up", up.length === 1 && up[0].id === "d" && near(up[0].above, 5, 1e-6), up);
}
{
  const f = await fits([...block("a", 10, 10, 10), ...block("b", 10, 10, 10, [7, 0, 0])]);
  check("two that run into each other: 300 in common, no fit", near(f.pairs[0].shared!, 300, 1e-4) && !f.pairs[0].fits.length, f.pairs[0]);
}
check("room after printing: 0.3 less 0.2 slides, 0.2 is snug, 0.1 needs force, 0 does not go in", [0.3, 0.2, 0.1, 0].map((c) => verdictOf(c, 0.2)).join() === "loose,snug,tight,no");
done();
