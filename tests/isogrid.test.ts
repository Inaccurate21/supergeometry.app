// The isometric sketch grid: the pointer goes to the nearest corner of its triangles.
import { check, done } from "./kit";
import { isoSnap } from "../src/sketch/sketchExtras";

const c = Math.cos(Math.PI / 6);
const near = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;
check("the origin stays", near(isoSnap([0.1, -0.2], 10), [0, 0]));
check("up the upright line: a side's length a step", near(isoSnap([0.4, 9.2], 10), [0, 10]));
check("along 30°: the next corner", near(isoSnap([8.4, 5.3], 10), [10 * c, 5]));
check("along 150°", near(isoSnap([-8.9, 4.6], 10), [-10 * c, 5]));
// Every point found is a corner: its distances to its neighbours are whole steps.
let worst = 0;
for (let k = 0; k < 500; k++) {
  const p: [number, number] = [Math.sin(k * 12.9898) * 50, Math.cos(k * 78.233) * 50];
  const q = isoSnap(p, 5);
  const i = q[0] / (5 * c), j = (q[1] - i * 2.5) / 5;
  if (Math.abs(i - Math.round(i)) > 1e-9 || Math.abs(j - Math.round(j)) > 1e-9) worst = Infinity;
  worst = Math.max(worst, Math.hypot(q[0] - p[0], q[1] - p[1]));
}
// (No point is further than a triangle's circumradius, step/√3, from its corner.)
check("always a corner, never further than step/√3", worst <= 5 / Math.sqrt(3) + 1e-9, String(worst));
done();
