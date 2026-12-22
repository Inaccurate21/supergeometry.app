// Wing sections (four-digit series): thickness and camber where the published definition puts them, the trailing
// edge closed, and the outline a closed shape of the sketch (one region, to extrude).
import { nacaCode, nacaPoints } from "../src/sketch/airfoil";
import { arrangement } from "../src/sketch/regions";
import type { SketchEntity } from "../src/doc/types";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t: number) => Math.abs(a - b) <= t;

// 0012: symmetric, 12% thick, thickest near 30% of the chord.
{
  const pts = nacaPoints("0012", 100, 80)!;
  const top = pts.slice(0, 81);
  const bottom = pts.slice(80);
  let best = { x: 0, th: 0 };
  for (const u of top) {
    const l = bottom.reduce((a, b) => (Math.abs(b[0] - u[0]) < Math.abs(a[0] - u[0]) ? b : a));
    if (u[1] - l[1] > best.th) best = { x: u[0], th: u[1] - l[1] };
  }
  check("0012: 12 mm thick on a 100 mm chord", near(best.th, 12, 0.05), best);
  check("0012: thickest at about 30 mm", near(best.x, 30, 2), best);
  check("0012: top and bottom mirror each other", top.every((u, i) => near(u[1], -bottom[80 - i][1], 1e-9)));
  check("0012: leading edge at (0, 0), trailing edge at (100, 0), closed", near(pts[80][0], 0, 1e-9) && near(pts[0][0], 100, 1e-9) && near(pts[0][1], 0, 1e-9) && pts[0][0] === pts.at(-1)![0] && pts[0][1] === pts.at(-1)![1], [pts[0], pts[80], pts.at(-1)]);
}
// 2412: the middle line highest (2% of the chord) at 40% of it.
{
  const pts = nacaPoints("2412", 100, 80)!;
  const top = pts.slice(0, 81).reverse();
  const bottom = pts.slice(80);
  const mid = top.map((u, i) => [(u[0] + bottom[i][0]) / 2, (u[1] + bottom[i][1]) / 2]);
  const hi = mid.reduce((a, b) => (b[1] > a[1] ? b : a));
  check("2412: camber 2 mm at 40 mm", near(hi[1], 2, 0.02) && near(hi[0], 40, 1.5), hi);
}
// Turned and moved.
{
  const pts = nacaPoints("0012", 50, 20, 90, [10, 5])!;
  check("turned 90° round its leading edge at (10, 5): the trailing edge at (10, 55)", near(pts[0][0], 10, 1e-9) && near(pts[0][1], 55, 1e-9) && near(pts[20][0], 10, 1e-9) && near(pts[20][1], 5, 1e-9), [pts[0], pts[20]]);
}
// A closed shape of the sketch.
{
  const pts = nacaPoints("4415", 80, 40)!;
  const e = { id: "w", kind: "spline", points: pts, closed: false, mode: "fit" } as SketchEntity;
  const arr = arrangement([e]);
  check("the outline makes one closed shape", arr.regions.length === 1, `${arr.regions.length} regions`);
}
check("codes that are no section refused", ["12", "0000", "2012x", "2012 3", "2012".slice(0, 3)].every((c) => nacaCode(c) === null) && nacaCode("0400") === null && nacaPoints("2412", 0) === null);

console.log(failed ? `${failed} FAILED, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
