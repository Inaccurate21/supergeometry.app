// Find Identical Bodies: the same part, moved and turned, found; a body as big but another shape (the same volume,
// another area, or the same volume and area but its mass spread otherwise) not.
import { identicalGroups, principalMoments } from "../src/doc/sameBodies";
import type { BodyProps } from "../src/kernel/protocol";
import { check, done } from "./kit";

// A box w × d × h: its inertia about its centre (density 1), turned by a rotation matrix R: R I Rᵀ.
const boxI = (w: number, d: number, h: number) => {
  const m = w * d * h;
  return [(m * (d * d + h * h)) / 12, 0, 0, 0, (m * (w * w + h * h)) / 12, 0, 0, 0, (m * (w * w + d * d)) / 12];
};
const turn = (I: number[], ax: number, ay: number) => {
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
  const R = [cy, 0, sy, sx * sy, cx, -sx * cy, -cx * sy, sx, cx * cy];
  const mul = (A: number[], B: number[]) => Array.from({ length: 9 }, (_, k) => [0, 1, 2].reduce((s, j) => s + A[Math.floor(k / 3) * 3 + j] * B[j * 3 + (k % 3)], 0));
  const Rt = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]];
  return mul(mul(R, I), Rt);
};
const body = (id: string, w: number, d: number, h: number, ax = 0, ay = 0): BodyProps => ({ id, name: id, volume: w * d * h, area: 2 * (w * d + d * h + w * h), center: [0, 0, 0], box: [[0, 0, 0], [1, 1, 1]], inertia: turn(boxI(w, d, h), ax, ay) });

const m = principalMoments(turn(boxI(10, 20, 30), 0.7, 0.3));
const m0 = [...boxI(10, 20, 30).filter((_, k) => k % 4 === 0)].sort((a, b) => a - b);
check("principal moments of a turned box: as before it turned", m.every((x, k) => Math.abs(x - m0[k]) < 1e-6 * m0[2]), { m, m0 });

const g = identicalGroups([
  body("a", 10, 20, 30),
  body("b", 10, 20, 30, 0.7, 0.3), // the same, turned
  body("c", 20, 30, 10), // the same, lying another way
  body("d", 10, 20, 30.01), // a hundredth longer
  body("e", 6000 ** (1 / 3), 6000 ** (1 / 3), 6000 ** (1 / 3)), // as big (6000 mm³), a cube
  body("f", 5, 5, 5),
  body("g", 5, 5, 5, 1, 1),
]);
check("two groups: a b c (one box, three ways), f g", g.length === 2 && g[0].join() === "a,b,c" && g[1].join() === "f,g", g);
// Same volume and area, another shape: the moments tell them apart.
const p = { ...body("p", 10, 10, 10), inertia: boxI(10, 10, 10) };
const q = { ...body("q", 10, 10, 10), inertia: boxI(10, 10, 10).map((x, k) => (k === 0 ? x * 1.2 : x)) };
check("same volume and area, mass spread otherwise: not the same", identicalGroups([p, q]).length === 0);
done();
