// Production helpers: loops chained, kerf, cut order, G-code, nesting, pin spots.
import { chainLoops, cutOrder, gcode, nest, offsetLoop, pinSpots, signedArea, cutSVG, edgeDistance, type V2 } from "../src/production/cutting";
import { check, done, near } from "./kit";

const sq = (x: number, y: number, s: number): V2[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
// Four edges in a jumble, one backwards: one loop.
const loops = chainLoops([[[0, 0], [10, 0]], [[10, 10], [0, 10]], [[10, 0], [10, 10]], [[0, 0], [0, 10]]]);
check("edges chained into one loop of 4", loops.length === 1 && loops[0].length === 4, JSON.stringify(loops));
check("outward offset grows area", near(Math.abs(signedArea(offsetLoop(sq(0, 0, 10), 1))), 144, 1e-6));
check("inward offset shrinks it (either winding)", near(Math.abs(signedArea(offsetLoop([...sq(0, 0, 10)].reverse(), -1))), 64, 1e-6));
// A plate with two holes, kerf 0.2: holes first, outline grown, holes shrunk.
const plate = [sq(0, 0, 100), sq(10, 10, 10), sq(80, 80, 10)];
const order = cutOrder(plate, 0.2);
check("holes cut first", order[0].hole && order[1].hole && !order[2].hole);
check("outline grown by half the kerf", near(Math.abs(signedArea(order[2].pts)), 100.2 * 100.2, 1e-6));
check("hole shrunk by half the kerf", near(Math.abs(signedArea(order[0].pts)), 9.8 * 9.8, 1e-6));
check("nearest hole first from the origin", Math.min(...order[0].pts.map((p) => p[0])) < 20);
const g = gcode(order, { power: 800, feed: 600, passes: 2 });
check("G-code: mm, absolute, laser on and off", /G21/.test(g) && /G90/.test(g) && (g.match(/M4 S800/g) ?? []).length === 6 && /M2\n$/.test(g));
const p = gcode(order, { power: 0, feed: 600, passes: 1, z: 1 });
check("plotter G-code: Z down instead of laser", /G1 Z-1/.test(p) && !/M4/.test(p));
check("SVG: red outline, blue holes", /#ff0000/.test(cutSVG(order)) && /#0000ff/.test(cutSVG(order)));
// Nesting: eight 40×20 parts on a 100×100 sheet, gap 2: fits on one (2 across, 4 down).
const parts = [{ id: "p", name: "Part", loops: [sq(0, 0, 40).map(([x, y]): V2 => [x, y / 2])] }];
const n = nest(parts, { w: 100, h: 100 }, 2, { p: 8 });
check("eight placed", n.placed.length === 8, `${n.placed.length}`);
check("on one sheet", n.sheets === 1, `${n.sheets}`);
const boxes = n.placed.map((q) => {
  const xs = q.loops[0].map((v) => v[0]);
  const ys = q.loops[0].map((v) => v[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
});
const overlap = boxes.some((a, i) => boxes.some((b, j) => j > i && a[0] < b[2] - 1e-9 && b[0] < a[2] - 1e-9 && a[1] < b[3] - 1e-9 && b[1] < a[3] - 1e-9));
check("none overlap", !overlap);
check("all on the sheet", boxes.every((b) => b[0] >= 2 - 1e-9 && b[1] >= 2 - 1e-9 && b[2] <= 98 + 1e-9 && b[3] <= 98 + 1e-9));
check("use 64%", near(n.used, 0.64, 1e-6), `${n.used}`);
const many = nest(parts, { w: 100, h: 100 }, 2, { p: 20 });
check("twenty need more than one sheet", many.sheets >= 2, `${many.sheets}`);
check("a part bigger than the sheet reported", nest([{ id: "big", name: "Big", loops: [sq(0, 0, 200)] }], { w: 100, h: 100 }, 1).tooBig[0] === "Big");
// Pins: two on a 60×20 face, 3 mm clear of the edges, far apart.
const spots = pinSpots([sq(0, 0, 60).map(([x, y]): V2 => [x, y / 3])], 2, 3);
check("two pin spots", spots.length === 2, JSON.stringify(spots));
check("clear of the edges", spots.every((s) => edgeDistance(s, [sq(0, 0, 60).map(([x, y]): V2 => [x, y / 3])]) >= 3 - 1e-9));
check("far apart", Math.hypot(spots[0][0] - spots[1][0], spots[0][1] - spots[1][1]) > 30);
check("not in a hole", pinSpots([sq(0, 0, 20), sq(4, 4, 12)], 1, 1).every((s) => !(s[0] > 4 && s[0] < 16 && s[1] > 4 && s[1] < 16)));
done();
