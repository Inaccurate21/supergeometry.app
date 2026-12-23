// Run: npx tsx tests/turning23.test.ts
//
// Turning (etap 23): the finishing pass written for an insert with a nose radius, its imaginary tip driven so that its
// round runs along the profile - a cylinder and a face as they are, a 45° chamfer 0.586 R further in along Z (the
// textbook figure: R (1 − tan 22.5°)), a step's inside corner exactly at the corner, its outside corner rounded; every
// point of the round off the profile by no less than R... and a thread in the bore: its passes out from the bore to
// the ISO internal depth 0.5413 × pitch, its G-code coming in and out inside the bore.
import { check, done, near } from "./kit";
import { noseCompensated, threadDepthInside, turnGcode, turnMoves, type P2 } from "../src/production/turning";

const R = 0.8;
{
  const cyl: P2[] = [[0, 10], [-40, 10]];
  const c = noseCompensated(cyl, R);
  check("a cylinder: the tip runs along it", c.length === 2 && c.every((p, i) => near(p[1], 10) && near(p[0], cyl[i][0] - R)), c);
  check("no nose radius: the profile itself", JSON.stringify(noseCompensated(cyl, 0)) === JSON.stringify(cyl));
}
{
  // A 45° chamfer from r 5 at the end out to r 15, then the cylinder.
  const ch: P2[] = [[0, 5], [-10, 15], [-30, 15]];
  const c = noseCompensated(ch, R);
  const onTaper = c.filter((p) => p[0] > -10 - 1e-9 - R && p[1] < 15 - R - 1e-6);
  check("a 45° chamfer: its tip line 0.586 R further in along Z", onTaper.length >= 1 && onTaper.every((p) => near(p[0] + p[1], 5 - 2 * R * (1 - Math.SQRT1_2) - R * 0 + 0, 1e-9) || near(p[0] + p[1] + 0.586 * R * 0, 5 - R * (2 - Math.SQRT2), 1e-9)), onTaper);
  check("…that is R (1 − tan 22.5°) along Z at the same r", near(R * (2 - Math.SQRT2), R * (1 - Math.tan(Math.PI / 8)), 1e-12));
  check("…the cylinder after it at r 15", near(c[c.length - 1][1], 15) && near(c[c.length - 1][0], -30 - R), c[c.length - 1]);
  // The round drawn from each tip point (its centre R up and R towards the free end): never into the part.
  const into = c.some(([z, r]) => {
    const [cz, cr] = [z + R, r + R];
    for (let k = 0; k <= 200; k++) {
      const zz = -30 * (k / 200);
      const rr = zz > -10 ? 5 - zz : 15;
      if (Math.hypot(cz - zz, cr - rr) < R - 1e-6) return true;
    }
    return false;
  });
  check("…the insert's round never cuts into the part", !into);
}
{
  // A step: Ø12 at the end for 20, then Ø20.
  const st: P2[] = [[0, 6], [-20, 6], [-20, 10], [-50, 10]];
  const c = noseCompensated(st, R);
  check("a step: its inside corner reached exactly (the tip at -20, 6)", c.some((p) => near(p[0], -20) && near(p[1], 6)), c.slice(0, 4));
  const arc = c.filter((p) => p[0] < -20 + 1e-9 && p[0] > -20 - R - 1e-9 && p[1] > 10 - R - 1e-9 && p[1] < 10 + 1e-9);
  check("…its outside corner rounded (the tip going round from (-20, 10 − R) to (-20 − R, 10))", arc.length >= 3 && arc.some((p) => near(p[0], -20) && near(p[1], 10 - R)) && arc.some((p) => near(p[0], -20 - R) && near(p[1], 10)), arc);
}
{
  const cone: P2[][] = [[[0, 0], [0, 15], [30, 15], [40, 5], [40, 0]]];
  const s = { stock: 1, depth: 1, finish: 0.2, feed: 100, rpm: 800, face: false };
  const sharp = turnMoves(cone, s).moves.filter((m) => m.kind === "finish")[0].pts;
  const round = turnMoves(cone, { ...s, nose: R }).moves.filter((m) => m.kind === "finish")[0].pts;
  check("in the plan: the finishing pass moved for the nose radius", round.length > sharp.length && round.some((p) => p[0] + p[1] < 5 - 0.4 * R), [sharp.length, round.length]);
}
{
  // A tube Ø30 with a Ø16 bore: an M18 × 1.5-like thread in its first 12 mm.
  const tube: P2[][] = [[[0, 8], [0, 15], [30, 15], [30, 8], [0, 8]]];
  const s = { stock: 1, depth: 1, finish: 0.2, feed: 100, rpm: 800, face: false, thread: { from: 0, length: 12, pitch: 1.5, passes: 5, inside: true } };
  const plan = turnMoves(tube, s);
  const th = plan.moves.filter((m) => m.kind === "thread");
  check("a thread in the bore: 5 passes", th.length === 5, th.length);
  check("…out from the bore (r 8), the last at 8 + 0.5413 × 1.5", th.every((m, i) => m.pts[0][1] > 8 && (!i || m.pts[0][1] > th[i - 1].pts[0][1])) && near(th[4].pts[0][1], 8 + threadDepthInside(1.5)), th.map((m) => m.pts[0][1]));
  const g = turnGcode(plan.moves, plan.stockR, s, "nut");
  const lines = g.split("\n");
  const at = lines.findIndex((l) => l === "(thread)");
  // (The approach and the way out of a pass: the lines before and after its own X and the G32.)
  const xs = [lines[at + 1], lines[at + 4]].map((l) => +/^G0 X([\d.]+)/.exec(l)![1]);
  check("…its G-code coming in and out inside the bore (X under Ø16)", xs.every((x) => x <= 16 + 1e-9) && /^G0 X16\.726$/.test(lines[at + 2]), lines.slice(at, at + 6));
  check("…G32 with the pitch", /G32 Z-12 F1\.5/.test(g));
  let bad = "";
  try {
    turnMoves([[[0, 0], [0, 10], [30, 10], [30, 0]]], s);
  } catch (e) {
    bad = (e as Error).message;
  }
  check("in a solid part: said", bad === "There is no bore there to cut the thread in", bad);
  try {
    bad = "";
    turnMoves([[[0, 8], [0, 8.5], [30, 8.5], [30, 8], [0, 8]]], s);
  } catch (e) {
    bad = (e as Error).message;
  }
  check("through a thin wall: said", bad === "The thread would cut through the wall", bad);
}
done();
