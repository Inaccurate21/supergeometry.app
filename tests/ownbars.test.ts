// Bars made yours: where a dragged button lands in a bar of any shape, where a bar let go of docks, and where a bar
// of your own stands (kept on the screen).
import { check, done } from "./kit";
import { dockFor, keepOn, moved, ownPlace, slotNear } from "../src/ui/barOrder";

// A column of four, a row of four, two columns.
const col = [0, 1, 2, 3].map((i) => ({ x: 20, y: 20 + i * 40 }));
check("column: nearest slot below", slotNear(col, 0, 22, 98) === 2);
check("column: stays near its own", slotNear(col, 1, 18, 64) === 1);
const row = [0, 1, 2, 3].map((i) => ({ x: 20 + i * 60, y: 20 }));
check("row: dragged right lands right", slotNear(row, 0, 200, 25) === 3);
const grid = [0, 1, 2, 3, 4, 5].map((i) => ({ x: 20 + (i % 2) * 60, y: 20 + Math.floor(i / 2) * 40 }));
check("two columns: to the second column, last row", slotNear(grid, 0, 78, 98) === 5);
check("moved: from 0 to 2", moved(["a", "b", "c", "d"], 0, 2).join() === "b,c,a,d");
check("moved: from 3 to 1", moved(["a", "b", "c", "d"], 3, 1).join() === "a,d,b,c");

const vw = 1280;
const vh = 800;
const box = (l: number, t: number, w = 60, h = 300) => ({ left: l, top: t, right: l + w, bottom: t + h });
check("near the left edge: docks left", dockFor(box(10, 200), vw, vh, ["left", "right", "top", "bottom"]) === "left");
check("near the right edge: docks right", dockFor(box(1200, 200), vw, vh, ["left", "right", "top", "bottom"]) === "right");
check("in the middle: floats", dockFor(box(500, 200), vw, vh, ["left", "right", "top", "bottom"]) === "float");
check("an edge it may not dock at: floats", dockFor(box(1200, 200), vw, vh, ["left"]) === "float");
check("the nearer of two edges", dockFor(box(30, 5, 60, 100), vw, vh, ["left", "top"]) === "top");

check("kept on the screen: off the right", keepOn(1300, 100, 60, 300, vw, vh).join() === `${vw - 64},100`);
check("kept on the screen: above the top", keepOn(100, -50, 60, 300, vw, vh).join() === "100,4");
check("own bar at the right edge", ownPlace({ dock: "right", x: 0, y: 200 }, 60, 300, vw, vh).join() === `${vw - 68},200`);
check("own bar at the bottom: above the bar there", ownPlace({ dock: "bottom", x: 400, y: 0 }, 300, 60, vw, vh).join() === `400,${vh - 136}`);
check("own bar floating where put", ownPlace({ dock: "float", x: 400, y: 300 }, 60, 200, vw, vh).join() === "400,300");
done();
