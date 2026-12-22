// Run: npx tsx tests/printpose.test.ts - which way up a part prints best, and parts laid out on the bed. A T on its
// foot (its arms hang over) goes upside down; an L stays; a cone point down is turned over; a part that is right as
// it stands is left. The figures (area on the bed, space under what hangs) are worked out by hand.
import { after, check, circle, done, extrude, near, poly, rect, sketch, XY, XZ } from "./kit";
import { bestPose, laidOut, turnDown, turned } from "../src/doc/printPose";
import type { Feature, Vec3 } from "../src/doc/types";

const mesh = async (fs: Feature[], id: string) => {
  const { r, errors } = await after(fs);
  check("(it builds)", !errors.length, errors);
  return r.bodies.find((b) => b.id === id)!;
};
{
  // A table: foot 10 x 10 x 20, top 40 x 40 x 4.
  const s = sketch("s", XY(), [rect("a", -5, -5, 5, 5)]);
  const t = sketch("t", XY(20), [rect("b", -20, -20, 20, 20)]);
  const b = await mesh([s, extrude("foot", s, 20), t, extrude("top", t, 4, "join", { target: "foot" })], "foot");
  const p = bestPose(b)!;
  check("a table on its foot: 100 on the bed, 1500 x 20 of support", near(p.now.contact, 100, 0.01) && near(p.now.support, 1500 * 20, 1), p.now);
  check("better upside down: 1600 on the bed, no support", p.better && p.best.down[2] === 1 && near(p.best.contact, 1600, 0.01) && p.best.support < 1e-6, p.best);
}
{
  const s = sketch("s", XZ(), [poly("l", [[0, 0], [40, 0], [40, 5], [5, 5], [5, 30], [0, 30]])]);
  const p = bestPose(await mesh([s, extrude("l", s, 20)], "l"))!;
  check("an L on its long foot: no support as it stands, left so", !p.better && p.now.support < 1e-6, [p.now, p.best]);
}
{
  // A plate stood on its thin edge.
  const s = sketch("s", XZ(), [rect("a", 0, 0, 60, 50)]);
  const p = bestPose(await mesh([s, extrude("p", s, 3)], "p"))!;
  check("a plate on its edge: laid flat, 3 high", p.better && near(p.best.height, 3, 1e-6) && near(p.best.contact, 3000, 0.01), p.best);
}
{
  // A wedge whose slanting face is its largest: it can lie on that. At 45 degrees nothing hangs over further than prints.
  const s = sketch("s", XZ(), [poly("w", [[0, 0], [30, 30], [0, 30]])]);
  const p = bestPose(await mesh([s, extrude("w", s, 20)], "w"))!;
  check("a wedge on its point: laid on a flat face", p.better && p.now.contact < 1 && near(p.best.contact, 450, 0.01), p.best);
}
for (const d of [[0, 0, -1], [0, 0, 1], [1, 0, 0], [0, -1, 0], [0.6, 0, 0.8], [1 / 3, 2 / 3, -2 / 3]] as Vec3[]) {
  const t = turnDown(d);
  const q = turned(t, d);
  const det = t[0][0] * (t[1][1] * t[2][2] - t[1][2] * t[2][1]) - t[0][1] * (t[1][0] * t[2][2] - t[1][2] * t[2][0]) + t[0][2] * (t[1][0] * t[2][1] - t[1][1] * t[2][0]);
  check(`turned so ${d.map((x) => x.toFixed(2))} is down, not mirrored`, near(q[2], -1, 1e-9) && near(det, 1, 1e-9), [q, det]);
}
{
  const a = sketch("a", XY(5), [rect("a", 0, 0, 30, 20)]);
  const c = sketch("c", XY(), [circle("c", 0, 0, 10)]);
  const { r } = await after([a, extrude("a1", a, 5), c, extrude("c1", c, 8)]);
  const one = turnDown([0, 0, -1]);
  const parts = r.bodies.map((b) => ({ mesh: b, turn: one }));
  const at = laidOut(parts);
  const box = (i: number) => {
    const q = Array.from({ length: r.bodies[i].positions.length / 3 }, (_, k) => [0, 1, 2].map((x) => r.bodies[i].positions[3 * k + x] + at[i].move[x]));
    return [0, 1, 2].map((x) => [Math.min(...q.map((p) => p[x])), Math.max(...q.map((p) => p[x]))]);
  };
  const [p, q] = [box(0), box(1)];
  const apart = Math.max(...[0, 1].map((x) => Math.max(q[x][0] - p[x][1], p[x][0] - q[x][1])));
  check("two parts on top of each other: side by side, 5 apart, on the bed", apart > 5 - 1e-3 && near(p[2][0], 0, 1e-4) && near(q[2][0], 0, 1e-4), [p, q]);
}
done();
