// Run: npx tsx tests/pressin23.test.ts
//
// Press-in hardware (etap 23): the lengths studs and standoffs come in (the usual series, not one maker's), a
// length from the series checked (one not in it said, with the series), a part or size changed taking the nearest;
// and the thread as a cosmetic thread - a line wound round a stud's shank (outside) or a nut's hole (inside), a
// pitch a turn (ISO coarse), and on the drawing the thin line at the thread's depth.
import { after, block, check, done, near } from "./kit";
import { faceRef } from "./grid";
import { bodies } from "./kit";
import { cosmeticMarks, projectViews } from "../src/kernel/engine";
import { nearestPressLength, pressFault, pressLengths, PRESS_SIZES } from "../src/kernel/sheetPlus";
import { VIEW_SPECS } from "../src/bim/drawingSheet";
import type { Feature } from "../src/doc/types";

check("each size: its pitch (ISO coarse) and a series of stud and standoff lengths", PRESS_SIZES.every((s) => s.pitch > 0 && s.studs.length >= 5 && s.standoffs.length >= 5));
check("M3 pitch 0.5, M4 0.7, M8 1.25", PRESS_SIZES.find((s) => s.name === "M3")!.pitch === 0.5 && PRESS_SIZES.find((s) => s.name === "M4")!.pitch === 0.7 && PRESS_SIZES.find((s) => s.name === "M8")!.pitch === 1.25);
check("a nut: no lengths", pressLengths("nut", "M3").length === 0);
check("the nearest M4 stud to 13: 12; to 14: 15", nearestPressLength("stud", "M4", 13) === 12 && nearestPressLength("stud", "M4", 14) === 15);
check("a 13 mm M4 stud from the series: said, with the series", pressFault("stud", "M4", 13, 2, true) === "A M4 stud does not come 13 mm long (the series: 8, 10, 12, 15, 18, 20, 25, 30)", pressFault("stud", "M4", 13, 2, true));
check("…one of its own length: fine", pressFault("stud", "M4", 13, 2, false) === null);

const T = 2;
const plate = () => block("P", 100, 60, T);
await after(plate(), "P");
const top = faceRef("P", (n) => n[2] > 0.9);
const stud = { id: "PS", name: "PS", type: "pressIn", face: top, at: [20, 20, T], kind: "stud", size: "M4", length: 15, fromSeries: true } as unknown as Feature;
const nut = { id: "PN", name: "PN", type: "pressIn", face: top, at: [70, 40, T], kind: "nut", size: "M3", length: 0 } as unknown as Feature;
const fs = [...plate(), stud, nut];
const r = await after(fs, "P");
check("an M4 × 15 stud from the series and an M3 nut: built", !r.err && bodies().has("PS") && bodies().has("PN"), r.err);
const marks = cosmeticMarks(fs, bodies());
const bad = await after([...plate(), { ...stud, length: 13 } as Feature], "P");
check("…a 13 mm one from the series: the step says why", /does not come 13 mm long/.test(bad.err ?? ""), bad.err);
const ms = marks.find((m) => m.body === "PS");
const mn = marks.find((m) => m.body === "PN");
check("cosmetic threads: one on the stud, one in the nut", !!ms && !!mn, marks.map((m) => m.body));
const turnsOf = (segs: Float32Array, c: [number, number]) => {
  let ang = 0;
  for (let i = 0; i < segs.length; i += 6) {
    const a0 = Math.atan2(segs[i + 1] - c[1], segs[i] - c[0]);
    const a1 = Math.atan2(segs[i + 4] - c[1], segs[i + 3] - c[0]);
    let d = a1 - a0;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    ang += d;
  }
  return Math.abs(ang) / (2 * Math.PI);
};
const radii = (segs: Float32Array, c: [number, number]) => {
  const rs: number[] = [];
  for (let i = 0; i < segs.length; i += 3) rs.push(Math.hypot(segs[i] - c[0], segs[i + 1] - c[1]));
  return [Math.min(...rs), Math.max(...rs)];
};
if (ms && mn) {
  // The stud's thread: 15 mm out of the face at 0.7 a turn - 21.4 turns, just outside Ø4.
  check("…the stud's: 15 / 0.7 turns, just outside its Ø4 shank", near(turnsOf(ms.segs, [20, 20]), 15 / 0.7, 0.2) && radii(ms.segs, [20, 20])[0] > 2, [turnsOf(ms.segs, [20, 20]), radii(ms.segs, [20, 20])]);
  // The nut's: its hole through the nut and the sheet, 2.2 + 2 long at 0.5 a turn, just inside Ø3.
  const tn = turnsOf(mn.segs, [70, 40]);
  check("…the nut's: inside its Ø3 hole, a turn each 0.5 mm of it", radii(mn.segs, [70, 40])[1] < 1.5 && near(tn, (2.2 + T) / 0.5, 0.6), [tn, radii(mn.segs, [70, 40])]);
}
// On a drawing: the front view (looking along Y) - the stud's thin line at the thread's depth, a line more than without.
const front = VIEW_SPECS[0];
const withThread = (await projectViews(fs, [front], ["PS"]))[0].bodies[0];
check("on the drawing: the stud's view has the thread's thin lines", /M/.test(withThread.tangent) && withThread.tangent.length > 0, withThread.tangent.slice(0, 80));
done();
