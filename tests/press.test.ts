// A body that presses on another (src/strength/press.ts, 26.12): where they meet, how the push spreads, when it would tip,
// how hard a blow is (the textbook's m·g·(1 + √(1 + 2h/δ))), and a held bar bent by a block standing on its end against
// the beam rule - in Strength, in Stress Analysis and on a thin plate worked out as a shell.
import { MATERIALS, solveFea } from "../src/analysis/fea";
import { blowOf, contactOf, GRAVITY, middleOf, ownStiffness, speedOf, type Contact, type Skin } from "../src/strength/press";
import { solveStrength } from "../src/strength/solve";
import { solveThin } from "../src/strength/thin";
import type { Vec3 } from "../src/doc/types";
import { check, done } from "./kit";

type M = Skin & { positions: number[]; indices: number[]; faces: number[] };
/** Faces: 0 bottom, 1 top, 2 front (−y), 3 back, 4 left (−x), 5 right. */
function box(lo: number[], hi: number[]): M {
  const positions: number[] = [];
  for (let i = 0; i < 8; i++) positions.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const indices = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  return { positions, indices, faces: Array.from({ length: 12 }, (_, t) => t >> 1) };
}
const both = (a: M, b: M): M => ({ positions: [...a.positions, ...b.positions], indices: [...a.indices, ...b.indices.map((i) => i + a.positions.length / 3)], faces: [...a.faces, ...b.faces] });
function ball(c: Vec3, r: number, n = 48): Skin {
  const positions: number[] = [], indices: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i < 2 * n; i++) {
    const [a, b] = [(Math.PI * j) / n, (Math.PI * i) / n];
    positions.push(c[0] + r * Math.sin(a) * Math.cos(b), c[1] + r * Math.sin(a) * Math.sin(b), c[2] + r * Math.cos(a));
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < 2 * n; i++) {
    const [p, q] = [j * 2 * n + i, j * 2 * n + ((i + 1) % (2 * n))];
    indices.push(p, p + 2 * n, q + 2 * n, p, q + 2 * n, q);
  }
  return { positions, indices };
}
const down: Vec3 = [0, 0, -1];
const pushMiddle = (c: Contact) => [0, 1, 2].map((a) => c.patches.reduce((s, p) => s + p.share * p.at[a], 0));
const near = (a: number[], b: number[], tol: number) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const sum = (c: Contact) => c.patches.reduce((s, p) => s + p.share, 0);

const plate = box([0, 0, 0], [100, 60, 5]);
{
  const m = middleOf(box([1000, 0, 0], [1010, 20, 30]));
  check("a body's volume and middle", Math.abs(m.volume - 6000) < 1e-6 && near(m.at, [1005, 10, 15], 1e-9), m);
  const c = contactOf(plate, box([20, 20, 5], [40, 40, 45]), down)!;
  check("a block standing on a plate: touches at once, over its whole foot, evenly", !!c && Math.abs(c.gap) < 1e-9 && Math.abs(c.area / 400 - 1) < 0.02 && near(c.at, [30, 30, 5], 0.05) && Math.abs(sum(c) - 1) < 1e-9 && !c.tips && c.slope < 1e-6 && c.patches.every((p) => Math.abs(p.share - 1 / 25) < 0.004), c && { ...c, patches: c.patches.length });
  const up = contactOf(plate, box([20, 20, 17.25], [40, 40, 45]), down)!;
  check("the same block over it: how far it falls", Math.abs(up.gap - 12.25) < 1e-9 && Math.abs(up.area / 400 - 1) < 0.02, up.gap);
  check("beside it: goes past", contactOf(plate, box([120, 20, 5], [140, 40, 45]), down) === null);
  check("under it, going down: goes away from it", contactOf(plate, box([20, 20, -40], [40, 40, -5]), down) === null);
  const side = contactOf(plate, box([-30, 20, 1], [-10, 40, 4]), [2, 0, 0])!;
  check("from the side, along x: onto the plate's edge", Math.abs(side.gap - 10) < 1e-9 && near(side.at, [0, 30, 2.5], 0.05) && Math.abs(side.area / 60 - 1) < 0.02, [side.gap, side.at, side.area]);
  const moved = contactOf(plate, box([120, 20, 5], [140, 40, 45]), down, [-60, 0, 0])!;
  check("moved to another spot first", near(moved.at, [70, 30, 5], 0.05), moved.at);
  // (Two shelves: the upper one is met, from above it; the lower one from between them.)
  const shelves = both(plate, box([0, 0, 50], [100, 60, 55]));
  check("two shelves: the first it comes to", Math.abs(contactOf(shelves, box([20, 20, 70], [40, 40, 80]), down)!.gap - 15) < 1e-9 && Math.abs(contactOf(shelves, box([20, 20, 20], [40, 40, 40]), down)!.gap - 15) < 1e-9);
}
{
  // Reaching out over the plate's end: 12 of 20 on it holds, its push at the edge; 8 of 20 tips.
  const on = contactOf(plate, box([88, 20, 5], [108, 40, 25]), down)!;
  const mid = pushMiddle(on);
  check("reaching out past the end: the push leans to the edge, its middle under the block's own", !on.tips && Math.abs(mid[0] - 98) < 0.25 && Math.abs(mid[1] - 30) < 0.1, mid);
  check("further out than its middle: it tips", contactOf(plate, box([92, 20, 5], [112, 40, 25]), down)!.tips);
}
{
  const c = contactOf(plate, ball([50, 30, 25], 10), down)!;
  check("a ball over it: falls 10 mm, touches at a spot under its middle", Math.abs(c.gap - 10) < 0.02 && near(c.at, [50, 30, 5], 0.05) && c.area < 4 && !c.tips, { ...c, patches: c.patches.length });
  // A wedge, its edge down along y at x = 41.3.
  const w: M = { positions: [41.3, 10, 9, 31.3, 10, 29, 51.3, 10, 29, 41.3, 50, 9, 31.3, 50, 29, 51.3, 50, 29], indices: [0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4], faces: [] };
  const e = contactOf(plate, w, down)!;
  check("an edge down: a line under it", Math.abs(e.gap - 4) < 0.02 && Math.abs(e.at[0] - 41.3) < 0.1 && Math.abs(e.at[1] - 30) < 0.2 && !e.tips && Math.abs(sum(e) - 1) < 1e-9, { ...e, patches: e.patches.length });
  // The same turned 30° about its middle: a line across the columns.
  const turn = (p: number[]) => p.map((_, i) => { const [x, y] = [p[i - (i % 3)] - 41.3, p[i - (i % 3) + 1] - 30]; const [c, s] = [Math.cos(0.5236), Math.sin(0.5236)]; return i % 3 === 0 ? 41.3 + c * x - s * y : i % 3 === 1 ? 30 + s * x + c * y : p[i]; });
  const g = contactOf(plate, { ...w, positions: turn(w.positions) }, down)!;
  check("… slanting too", Math.abs(g.gap - 4) < 0.05 && near(g.at, [41.3, 30, 5], 0.3) && !g.tips, { ...g, patches: g.patches.length });
  // Four legs under a top: the push on all four, evenly.
  const legs = [[20, 10], [70, 10], [20, 40], [70, 40]].map(([x, y]) => box([x, y, 5], [x + 4, y + 4, 40]));
  const table = [...legs, box([18, 8, 40], [76, 46, 44])].reduce((a, b) => both(a, b));
  const f = contactOf(plate, table, down)!;
  check("four legs: a quarter on each", !f.tips && [[22, 12], [72, 12], [22, 42], [72, 42]].every(([x, y]) => Math.abs(f.patches.filter((p) => Math.hypot(p.at[0] - x, p.at[1] - y) < 6).reduce((s, p) => s + p.share, 0) - 0.25) < 0.01), f.patches.map((p) => [p.at, p.share]));
}

// The blow: m·g·(1 + √(1 + 2h/δ)), δ what its weight bends the part by.
{
  const m = 2, g = GRAVITY.earth, h = 50, stiff = 100;
  const st = (m * g) / stiff;
  const want = m * g * (1 + Math.sqrt(1 + (2 * h) / st));
  const b = blowOf({ mass: m, speed: speedOf(h, g), pull: g, stiff });
  check("a drop: as the textbook has it", Math.abs(b.force / want - 1) < 1e-9 && b.time > 0.01 && b.time < 0.02, [b, want]);
  check("put on it all at once, not dropped: twice its weight", Math.abs(blowOf({ mass: m, speed: 0, pull: g, stiff }).force / (2 * m * g) - 1) < 1e-9);
  const soft = ownStiffness(box([0, 0, 0], [10, 10, 100]), down, 3000);
  check("a body's own give: 3·E·A/L", Math.abs(soft / 9000 - 1) < 1e-9, soft);
  check("… makes the blow softer", blowOf({ mass: m, speed: 1, pull: 0, stiff: 9000, own: soft }).force < 0.72 * blowOf({ mass: m, speed: 1, pull: 0, stiff: 9000 }).force);
}

// A steel bar 100 × 20 × 5 held at one end, a block 10 × 20 × 20 standing on the other: F·a²(3L − a)/(6EI), a = 95.
const steel = MATERIALS[0];
const tri = (m: M, f: number) => m.faces.flatMap((x, t) => (x === f ? [t] : []));
const corners = (m: M, l: number[]) => l.flatMap((t) => [0, 1, 2].flatMap((k) => m.positions.slice(3 * m.indices[3 * t + k], 3 * m.indices[3 * t + k] + 3)));
const F = 50, away = (thick: number) => (F * 95 ** 2 * (300 - 95)) / (6 * steel.E * ((20 * thick ** 3) / 12));
{
  const bar = box([0, 0, 0], [100, 20, 5]);
  const c = contactOf(bar, box([90, 0, 5], [100, 20, 25]), down)!;
  const loads = c.patches.map((p) => ({ tris: p.tris, force: [0, 0, -F * p.share] as Vec3, at: p.at }));
  const s = solveStrength({ ...bar, held: tri(bar, 4), pushed: [], force: [0, 0, 0], loads, young: steel.E, poisson: steel.nu, blocks: 12000 });
  check("Strength: a block on a held bar's end bends it as the rule says, within 4%", Math.abs(s.most.moved / away(5) - 1) < 0.04, [s.most.moved, away(5)]);
  const f = solveFea({ ...bar, fixed: corners(bar, tri(bar, 4)), loads, material: steel, cells: 6000 });
  check("Stress Analysis: the same, within 6%", Math.abs(f.maxDisplacement / away(5) - 1) < 0.06, [f.maxDisplacement, away(5)]);
  // A ball: its touch far smaller than the blocks.
  const b = contactOf(bar, ball([95, 10, 30], 6), down)!;
  const l2 = b.patches.map((p) => ({ tris: p.tris, force: [0, 0, -F * p.share] as Vec3, at: p.at }));
  const s2 = solveStrength({ ...bar, held: tri(bar, 4), pushed: [], force: [0, 0, 0], loads: l2, young: steel.E, poisson: steel.nu, blocks: 12000 });
  const f2 = solveFea({ ...bar, fixed: corners(bar, tri(bar, 4)), loads: l2, material: steel, cells: 6000 });
  check("a ball on it: the same bend, in both", Math.abs(s2.most.moved / away(5) - 1) < 0.05 && Math.abs(f2.maxDisplacement / away(5) - 1) < 0.07, [s2.most.moved, f2.maxDisplacement, away(5)]);
}
{
  const thin = box([0, 0, 0], [100, 20, 0.8]);
  const at = (p: Skin) => contactOf(thin, p, down)!.patches.map((q) => ({ tris: q.tris, force: [0, 0, -F * q.share] as Vec3, at: q.at }));
  const block = at(box([90, 0, 0.8], [100, 20, 20])), round = at(ball([95, 10, 30], 6));
  for (const [name, loads] of [["a block", block], ["a ball", round]] as const) {
    const o = { ...thin, held: tri(thin, 4), pushed: [], force: [0, 0, 0] as Vec3, loads, young: steel.E, poisson: steel.nu, blocks: 12000 };
    const s = solveThin(o, { ...thin, held: o.held, pushed: [] });
    const end = away(0.8);
    check(`${name} on a thin plate, worked out as a shell: as the rule says, within 6%`, !!s?.wall && Math.abs(s.most.moved / end - 1) < 0.06, [s?.most.moved, end, s?.wall]);
  }
}
{
  // Thick and thin at once: a 1 mm plate 60 long out of a 40 mm block, a ball on it 50 from the block, and how stiff it
  // is there from what the load does (3EI/a³, and the block's own give).
  const line = [[0, 0], [100, 0], [100, 1], [40, 1], [40, 10], [0, 10]], n = line.length;
  const m: M = { positions: [0, 20].flatMap((y) => line.flatMap(([x, z]) => [x, y, z])), indices: [], faces: [] };
  for (const [a, b, c] of [[0, 3, 5], [3, 4, 5], [0, 1, 3], [1, 2, 3]]) (m.indices.push(a, b, c, n + a, n + c, n + b), m.faces.push(0, 1));
  for (let i = 0; i < n; i++) (m.indices.push(i, n + i, n + ((i + 1) % n), i, n + ((i + 1) % n), (i + 1) % n), m.faces.push(2 + i, 2 + i));
  if (middleOf(m).volume < 4000) throw new Error("the part is not closed");
  const c = contactOf(m, ball([90, 10, 30], 6), down)!;
  const r = solveFea({ ...m, fixed: corners(m, tri(m, 7)), loads: c.patches.map((q) => ({ tris: q.tris, force: [0, 0, -q.share] as Vec3, at: q.at })), material: steel, cells: 6000 });
  const EI = (steel.E * 20) / 12, want = 50 ** 3 / 3 / EI;
  check("a ball on a thin plate out of a thick block: walls and bricks, gives as the rule says, within 8%", !!r.shell?.bricks && Math.abs(r.work / want - 1) < 0.08, [r.work, want, r.shell?.bricks]);
}
done();
