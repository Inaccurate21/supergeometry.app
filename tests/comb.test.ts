// Curvature comb: a circle's is even (1/r), a line's nothing, an S curve's changes side.
import { combOf } from "../src/view/comb";
import { check, done } from "./kit";
import type { Vec3 } from "../src/doc/types";

const arc: Vec3[] = Array.from({ length: 101 }, (_, i) => [10 * Math.cos((i / 100) * Math.PI), 10 * Math.sin((i / 100) * Math.PI), 0]);
const c = combOf(arc);
check("arc r10: curvature 0.1 all along", c.curvature.every((k) => Math.abs(k - 0.1) < 1e-4), c.max);
check("…teeth outwards (away from the centre)", c.teeth.slice(1, -1).every(([p, q]) => Math.hypot(q[0], q[1]) > Math.hypot(p[0], p[1])));
const line = combOf([[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]]);
check("a line: no curvature, no teeth", line.max === 0 && line.teeth.every(([p, q]) => p.every((v, i) => v === q[i])));
const s: Vec3[] = Array.from({ length: 201 }, (_, i) => {
  const x = (i / 200) * 2 * Math.PI;
  return [x * 10, 10 * Math.sin(x), 0];
});
const sc = combOf(s);
const side = (i: number) => Math.sign(sc.teeth[i][1][1] - sc.teeth[i][0][1]);
check("an S curve: its teeth change side", side(50) !== side(150), [side(50), side(150)]);
check("longest tooth a fifth of the length by default", Math.abs(Math.max(...c.teeth.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]))) - Math.PI * 10 * 0.2) < 0.05);
done();
