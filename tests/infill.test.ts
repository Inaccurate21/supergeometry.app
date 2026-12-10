// Run: npx tsx tests/infill.test.ts
// Infill for printing: a box made hollow inside its shell, a lattice standing in the hollow; the file stays one
// closed surface, every face turned the right way, and the solid left is what the walls add up to.
import { cutAbove, infilled, latticeDistance, volumeOf, type InfillSpec } from "../src/io/infill";
import { check, done } from "./kit";

/** A box's mesh, a corner at lo, the other at hi (faces outwards). */
function box(lo: number[], hi: number[]) {
  const P: number[] = [];
  for (let k = 0; k < 8; k++) P.push(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]);
  const F = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
  return { positions: P, indices: F };
}
/** Every edge run once each way: closed, and its faces all turned alike. */
function closed(F: number[]): boolean {
  const c = new Map<string, number>();
  for (let t = 0; t < F.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const [a, b] = [F[t + e], F[t + ((e + 1) % 3)]];
      const k = `${a},${b}`;
      c.set(k, (c.get(k) ?? 0) + 1);
    }
  for (const [k, n] of c) {
    const [a, b] = k.split(",");
    if (c.get(`${b},${a}`) !== n) return false;
  }
  return true;
}

const b = box([-20, -20, 0], [20, 20, 20]);
check("the box is closed to begin with", closed(b.indices) && Math.abs(volumeOf(b.positions, b.indices) - 32000) < 1e-6);
const grid: InfillSpec = { kind: "grid", cell: 10, wall: 1, shell: 2 };
const g = infilled(b, grid);
check("a grid infill: still one closed surface, faces all turned alike", closed(g.indices), `${g.indices.length / 3} triangles`);
// Shell 32000 - 36·36·16 = 11264; three walls each way 1 thick, 36 by 16, less where they cross: 3312.
const want = (11264 + 3312) / 32000;
check("…the solid left is the shell and the walls (45.5 %)", Math.abs(g.solid - want) < 0.03, `${(g.solid * 100).toFixed(1)} % (step ${g.step.toFixed(2)})`);
check("…less than the box, more than its shell alone", g.solid < 1 && g.solid > 11264 / 32000);

const gy = infilled(b, { kind: "gyroid", cell: 10, wall: 1, shell: 2 });
check("a gyroid infill: closed, faces all turned alike", closed(gy.indices));
check("…a light part: between 25 and 60 % solid", gy.solid > 0.25 && gy.solid < 0.6, `${(gy.solid * 100).toFixed(1)} %`);
const hc = infilled(b, { kind: "honeycomb", cell: 8, wall: 0.8, shell: 1.6 });
check("a honeycomb infill: closed, between 15 and 60 % solid", closed(hc.indices) && hc.solid > 0.15 && hc.solid < 0.6, `${(hc.solid * 100).toFixed(1)} %`);
check("thicker walls: more solid", infilled(b, { ...grid, wall: 2.5 }).solid > g.solid + 0.05);

check("the honeycomb's wall runs between two cells' centres", latticeDistance({ kind: "honeycomb", cell: 8, wall: 1, shell: 1 }, 4, 0, 0) < 1e-9 && Math.abs(latticeDistance({ kind: "honeycomb", cell: 8, wall: 1, shell: 1 }, 0, 0, 0) - 4) < 1e-9);
check("the gyroid passes through the origin", latticeDistance({ kind: "gyroid", cell: 10, wall: 1, shell: 1 }, 0, 0, 0) < 1e-9);
const cb = cutAbove(b, 10);
check("the preview cut: the top left out, the sides clipped to the height", cb.positions.every((v, i) => i % 3 !== 2 || v <= 10) && cb.indices.length / 3 === 2 + 4 * 3, String(cb.indices.length / 3));
const cg = cutAbove(g, 10, g.skin);
check("…the hollow's faces told apart from the skin's", cg.inner.some((x) => x) && cg.inner.some((x) => !x));
done();
