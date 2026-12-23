// Run: npx tsx tests/minicyl.test.ts
//
// Air cylinders to ISO 6432 (etap 23): the round mini ones, bores 8-25 - the rod and its thread and the nose's
// mounting thread as the standard has them (Ø8/10: rod 4 M4, nose M12×1.25; Ø12/16: 6 M6, M16×1.5; Ø20: 8 M8,
// M22×1.5; Ø25: 10 M10×1.25, M22×1.5); a Ø16 × 50 built: a round tube Ø18 with its nose Ø16 out of the front, the
// rod out of the nose, the forces at 6 bar; the square ones as before; a stroke over 500 refused.
import { check, done, near } from "./kit";
import { bodyProperties } from "../src/kernel/engine";
import { cylinderPlan, MINI_CYLINDERS } from "../src/kernel/catalogGen";
import type { Feature, Vec3 } from "../src/doc/types";

const GROUND = { origin: [0, 0, 0] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3 };

check("six bores 8-25", MINI_CYLINDERS.map((c) => c.bore).join() === "8,10,12,16,20,25");
const std: Record<number, [number, string, string]> = { 8: [4, "M4", "M12×1.25"], 10: [4, "M4", "M12×1.25"], 12: [6, "M6", "M16×1.5"], 16: [6, "M6", "M16×1.5"], 20: [8, "M8", "M22×1.5"], 25: [10, "M10×1.25", "M22×1.5"] };
check("rods, rod threads and nose threads as ISO 6432 has them", MINI_CYLINDERS.every((c) => c.rod === std[c.bore][0] && c.thread === std[c.bore][1] && c.noseThread === std[c.bore][2]));
const p = cylinderPlan(16, 50, 0, 6, "6432");
// (π 16²/4 × 0.6 = 120.6 N; less the Ø6 rod's π 6²/4: 103.7 N.)
check("Ø16 at 6 bar: pushes 121 N, pulls 104 N", p.push === 121 && p.pull === 104, [p.push, p.pull]);
let bad = "";
try {
  cylinderPlan(16, 600, 0, 6, "6432");
} catch (e) {
  bad = (e as Error).message;
}
check("a stroke over 500: said", bad === "The stroke goes from 1 to 500 mm", bad);
try {
  bad = "";
  cylinderPlan(32, 100, 0, 6, "6432");
} catch (e) {
  bad = (e as Error).message;
}
check("Ø32 is not a mini one: said", /No ISO 6432 cylinder of bore 32/.test(bad), bad);

const ac = { id: "ac", name: "Cylinder", type: "generator", kind: "airCylinder", series: "6432", bore: 16, stroke: 50, extend: 1, pressure: 6, plane: GROUND } as unknown as Feature;
const pa = await bodyProperties([ac]);
const tube = pa.find((b) => b.id === "ac");
const rod = pa.find((b) => b.id === "ac:2");
const c = MINI_CYLINDERS.find((x) => x.bore === 16)!;
const L = c.body + 50;
check("Ø16 × 50 built: a round tube Ø18, its nose out to the length + 17", !!tube && near(tube.box[1][0] - tube.box[0][0], 18, 1e-3) && near(tube.box[1][2], L + 17, 1e-3), tube?.box);
// The tube a cylinder: its volume about π 9² L, the nose's ring (Ø16 less the rod's hole) on it.
const want = Math.PI * 81 * L + Math.PI * (64 - 3.5 * 3.5) * 17 - Math.PI * 3.5 * 3.5 * 1;
check("…round, not square: its volume a cylinder's and the nose's", !!tube && near(tube.volume, want, want * 0.01), [tube?.volume, want]);
check("…the rod all the way out: to the nose + 22 + 50", !!rod && near(rod.box[1][2], L + 17 + 22 + 50, 1e-3) && near(rod.box[1][0] - rod.box[0][0], 6, 1e-3), rod?.box);
const sq = await bodyProperties([{ ...ac, series: undefined, bore: 32, stroke: 100 } as unknown as Feature]);
check("no standard given: the square ISO 15552 one as before (45 square, 194 long)", near(sq[0].box[1][0] - sq[0].box[0][0], 45, 1e-3) && near(sq[0].box[1][2], 194, 1e-3), sq[0].box);
done();
