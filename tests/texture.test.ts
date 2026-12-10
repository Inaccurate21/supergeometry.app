// Surface texture for printing: refining keeps a box closed and its shape; fuzzy skin moves points within its depth,
// the same point the same way; the bottom stays flat on the bed; an image raises its white and not its black.
import { check, done } from "./kit";
import { greyOf, refine, textured } from "../src/io/texture";

function box(a: number, b: number, c: number) {
  const v: number[] = [];
  for (const z of [0, c]) for (const y of [0, b]) for (const x of [0, a]) v.push(x, y, z);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const t: number[] = [];
  for (const [p, q, r, s] of f) t.push(p, q, r, p, r, s);
  return { positions: v, indices: t };
}
function closed(t: number[]) {
  const n = new Map<string, number>();
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) n.set(`${t[i + k]},${t[i + ((k + 1) % 3)]}`, (n.get(`${t[i + k]},${t[i + ((k + 1) % 3)]}`) ?? 0) + 1);
  for (const [e, c] of n) {
    const [a, b] = e.split(",");
    if (c !== 1 || n.get(`${b},${a}`) !== 1) return false;
  }
  return true;
}
function volume(p: number[], t: number[]) {
  let v = 0;
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i] * 3, t[i + 1] * 3, t[i + 2] * 3];
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return v;
}
const b = box(20, 10, 6);
const r = refine(b, 1);
let longest = 0;
for (let i = 0; i < r.indices.length; i += 3)
  for (let k = 0; k < 3; k++) {
    const a = r.indices[i + k] * 3, c = r.indices[i + ((k + 1) % 3)] * 3;
    longest = Math.max(longest, Math.hypot(r.positions[a] - r.positions[c], r.positions[a + 1] - r.positions[c + 1], r.positions[a + 2] - r.positions[c + 2]));
  }
check("refined: no edge over 1 mm", longest <= 1 + 1e-9, String(longest));
check("…still closed, the same volume", closed(r.indices) && Math.abs(volume(r.positions, r.indices) - 1200) < 1e-6);
const f = textured(b, { kind: "fuzzy", depth: 0.4, size: 1, skipBottom: true });
check("fuzzy: still closed", closed(f.indices));
let worst = 0, bottomMoved = false;
for (let i = 0; i < f.positions.length / 3; i++) {
  const [x, y, z] = [f.positions[3 * i], f.positions[3 * i + 1], f.positions[3 * i + 2]];
  const out = Math.max(-x, x - 20, -y, y - 10, -z, z - 6);
  worst = Math.max(worst, out);
  if (Math.abs(z) < 1e-9 === false && z < 0) bottomMoved = true;
}
check("points move at most half the depth out", worst <= 0.2 + 1e-9, String(worst));
check("the bottom stays flat on the bed", !bottomMoved);
const f2 = textured(b, { kind: "fuzzy", depth: 0.4, size: 1, skipBottom: true });
check("the same every time", f2.positions.every((v, i) => v === f.positions[i]));
// An image: a stripe, white on one half, black on the other.
const img = { w: 2, h: 1, grey: [1, 0] };
const im = textured(box(10, 10, 2), { kind: "image", depth: 0.5, size: 10, skipBottom: true, image: img });
const top = Array.from({ length: im.positions.length / 3 }, (_, i) => [im.positions[3 * i], im.positions[3 * i + 1], im.positions[3 * i + 2]]).filter((p) => p[2] > 1.9 && p[0] > 1 && p[0] < 9 && p[1] > 1 && p[1] < 9);
// (Each pixel's middle: x 2.5 the white one's, 7.5 the black one's; blended between.)
const raised = top.filter((p) => p[0] > 2.2 && p[0] < 2.8).every((p) => p[2] > 2.4);
const level = top.filter((p) => p[0] > 7.2 && p[0] < 7.8).every((p) => p[2] < 2.06);
check("image: white raised by its depth, black left level", raised && level && top.length > 10);
const g = greyOf([255, 255, 255, 255, 0, 0, 0, 255], 2, 1);
check("an image's grey levels", g.w === 2 && g.grey[0] === 1 && g.grey[1] === 0);
done();
