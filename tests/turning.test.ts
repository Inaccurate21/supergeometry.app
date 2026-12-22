// Run: npx tsx tests/turning.test.ts
// Turning on a lathe: a round part's profile read from it, roughing passes a depth apart down to the finishing
// allowance, then one pass along the profile; G-code with X as a diameter, Z 0 at the free end.
import { after, check, done, extrude, sketch, XZ } from "./kit";
import { query } from "../src/kernel/engine";
import { radiusAt, turnGcode, turnMoves, type P2 } from "../src/production/turning";
import type { Feature, SketchEntity } from "../src/doc/types";

// A stepped shaft round Z: Ø20 for 30, then Ø12 for 20 (50 long), turned from a sketch on XZ.
const ks = sketch("S-s", XZ(), [
  { id: "l1", kind: "line", a: [0, 0], b: [10, 0] }, { id: "l2", kind: "line", a: [10, 0], b: [10, 30] }, { id: "l3", kind: "line", a: [10, 30], b: [6, 30] },
  { id: "l4", kind: "line", a: [6, 30], b: [6, 50] }, { id: "l5", kind: "line", a: [6, 50], b: [0, 50] }, { id: "l6", kind: "line", a: [0, 50], b: [0, 0] },
] as SketchEntity[]);
const rev = { id: "S", name: "S", type: "revolve", source: (extrude("x", ks, 1) as any).source, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature;
const built = await after([ks, rev], "S");
check("the shaft built", !built.err, built.err);
const got = (await query([ks, rev], "latheProfile", { body: "S" })) as { profile: P2[][]; axis: number; length: number; radius: number; round: boolean };
check("its axis Z, 50 long, Ø20 at most", got.axis === 2 && Math.abs(got.length - 50) < 1e-6 && Math.abs(got.radius - 10) < 1e-6 && got.round, [got.axis, got.length, got.radius]);
check("…radius 10 low down, 6 near the top", Math.abs(radiusAt(got.profile, 15) - 10) < 1e-6 && Math.abs(radiusAt(got.profile, 40) - 6) < 1e-6, [radiusAt(got.profile, 15), radiusAt(got.profile, 40)]);
const s = { stock: 1, depth: 1, finish: 0.2, feed: 120, rpm: 900, face: true };
const plan = turnMoves(got.profile, s);
check("stock Ø22 (1 on the radius)", Math.abs(plan.stockR - 11) < 1e-6, plan.stockR);
const rough = plan.moves.filter((m) => m.kind === "rough");
// Radii 10, 9, 8, 7 (above 6 + 0.2): 10 runs the whole length, the rest only along the thin end (20 long).
const r10 = rough.filter((m) => Math.abs(m.pts[0][1] - 10) < 1e-9);
const r7 = rough.filter((m) => Math.abs(m.pts[0][1] - 7) < 1e-9);
check("roughing at r 10 only along the thin end (the Ø20 is left for the allowance)", r10.length === 1 && Math.abs(r10[0].pts[1][0] + 20) < 0.6, r10.map((m) => m.pts));
check("…at r 7 only along the thin end, from Z 0 to about Z -20", r7.length === 1 && Math.abs(r7[0].pts[0][0]) < 1e-9 && Math.abs(r7[0].pts[1][0] + 20) < 0.6, r7.map((m) => m.pts));
check("…no pass below r 6.2 (the allowance kept)", !rough.some((m) => m.pts.some((p) => p[1] < 6.2 - 1e-9)));
const semi = rough[rough.length - 1];
check("…then along the profile 0.2 out: r 6.2, a shoulder straight across at Z -20 to 10.2", semi.pts.length === 4 && Math.abs(semi.pts[1][0] + 20) < 1e-6 && Math.abs(semi.pts[2][1] - 10.2) < 1e-6, semi.pts);
const fin = plan.moves.find((m) => m.kind === "finish")!;
check("finishing: along the profile - r 6 at the end, r 10 by the chuck", Math.abs(fin.pts[0][1] - 6) < 1e-6 && Math.abs(fin.pts[fin.pts.length - 1][1] - 10) < 1e-6 && fin.pts.length === 4, fin.pts);
const g = turnGcode(plan.moves, plan.stockR, s, "shaft");
check("G-code: diameters (X12 on the finish), a face cut to X0, spindle on and off", /G1 X12 Z0 F120/.test(g) && /G1 X0 Z0/.test(g) && /S900 M3/.test(g) && /M30/.test(g), g.split("\n").slice(0, 14));
done();
