// Thin walls round which the air blows (26.12): a box shelled to 0.5 mm on a wind-tunnel grid of 10 mm cubes. No
// cube's middle is inside a wall, so the cubes by their middles found nothing ("the bodies are too thin for this
// grid"); every cube a wall passes through is wall instead. A solid block on the same grid stays as it was.
import { solidOf, type Grid } from "../src/analysis/airflow";
import { check, done } from "./kit";

type M = { positions: number[]; indices: number[] };
function box(lo: number[], hi: number[]): M {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const idx: number[] = [];
  for (const [a, b, c, d] of f) idx.push(a, b, c, a, c, d);
  return { positions: p, indices: idx };
}
const grid: Grid = { dims: [50, 40, 30], h: 10, origin: [-100, -100, -50], frame: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
const t = 0.5;
const shelled = [box([0, 0, 0], [300, 200, t]), box([0, 0, t], [t, 200, 150]), box([300 - t, 0, t], [300, 200, 150]), box([t, 0, t], [300 - t, t, 150]), box([t, 200 - t, t], [300 - t, 200, 150])];
const a = solidOf(grid, shelled);
const n = a.solid.reduce((s, v) => s + v, 0);
// The bottom alone is 30 × 20 cubes (it lies across a layer of cube middles' gaps: one layer, or two where it touches).
check(`shelled box: walls kept (${n} cubes), taken as thin`, a.thin && n >= 30 * 20 + 2 * 20 * 15 + 2 * 30 * 15);
const b = solidOf(grid, [box([0, 0, 0], [300, 200, 150])]);
const m = b.solid.reduce((s, v) => s + v, 0);
check(`a solid block: by the cubes' middles as before (${m} cubes = 30 × 20 × 15), not thin`, !b.thin && m === 30 * 20 * 15);
done();
