// Run: npx tsx tests/ductroom.test.ts - the air past a duct's outlet (analysis/ductRoom.ts): a jet that widens, takes the
// room's air along and slows, its push kept; as much of it as the part let out; and an outlet much narrower than the
// inlet, which must give an answer that adds up (it gave none before).
import { check, done } from "./kit";
import { boxGrid, solveDuct, type Opening } from "../src/analysis/duct";
import { solveRoom } from "../src/analysis/ductRoom";
import { toWorld } from "../src/analysis/airflow";

type M = { positions: number[]; indices: number[] };
function box(lo: number[], hi: number[]): M {
  const positions: number[] = [];
  for (let i = 0; i < 8; i++) positions.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const indices = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  return { positions, indices };
}
const square = (x: number, a: number, b: number) => [x, a, a, x, b, a, x, b, b, x, a, a, x, b, b, x, a, b];

// A box 60 × 40 × 40 open at one end, a hole 18 × 18 in the other.
const a = 11, b = 29;
const part = [box([0, 0, 0], [60, 2, 40]), box([0, 38, 0], [60, 40, 40]), box([0, 2, 0], [60, 38, 2]), box([0, 2, 38], [60, 38, 40]), box([58, 2, 2], [60, a, 38]), box([58, b, 2], [60, 38, 38]), box([58, a, 2], [60, b, a]), box([58, a, b], [60, b, 38])];
const openings: Opening[] = [
  { tris: square(0, 0, 40), normal: [-1, 0, 0], role: "in" },
  { tris: square(60, a, b), normal: [1, 0, 0], role: "out" },
];
const duct = solveDuct(boxGrid(part.flatMap((x) => x.positions), 32), part, openings, { speed: 5 });
const [i, o] = duct.openings;
check("a hole a quarter of the inlet: as much out as in, and the speed that takes", duct.u.every(Number.isFinite) && Math.abs(i.flow + o.flow) < 0.08 * i.flow && Math.abs(o.speed) > 3 * Math.abs(i.speed), duct.openings);

// Its pressure drop against the sharp-edged hole's rule, ½ρv²(1 − β⁴)/0.61² (26.12: some of the room past a narrow outlet is
// worked out with the part; with the room right at the outlet it came out a third too low). The answer ends at the
// outlet all the same.
{
  const v = i.flow / 3600 / (18 * 18 * 1e-6), rule = (0.5 * 1.225 * v * v * (1 - (18 / 36) ** 4)) / 0.61 ** 2;
  check(`a hole a quarter of the inlet: the pressure it takes, within a tenth of the rule (${duct.drop.toFixed(0)} Pa, ${rule.toFixed(0)})`, Math.abs(duct.drop / rule - 1) < 0.1);
  const old = solveDuct(boxGrid(part.flatMap((x) => x.positions), 32), part, openings, { speed: 5, past: false, steps: 1500 });
  const vo = old.openings[0].flow / 3600 / (18 * 18 * 1e-6);
  check("… with the room right at the outlet a quarter too low or more", old.drop / ((0.5 * 1.225 * vo * vo * (1 - (18 / 36) ** 4)) / 0.61 ** 2) < 0.75, old.drop);
  const [nx, ny] = duct.dims;
  let seen = 0;
  for (let c = 0; c < duct.solid.length; c++) if (!duct.solid[c] && ((c % nx) + 0.5) * duct.grid.h + duct.grid.origin[0] > 60 + 2.1 * duct.grid.h) seen++;
  check("… none of that room in the answer", seen === 0 && ny > 0, seen);
}

const L = 120;
const r = solveRoom(duct, part, openings, { length: L, cells: 60000 })!;
check("the room past the outlet is worked out", !!r && r.u.every(Number.isFinite) && r.dims[0] * r.dims[1] * r.dims[2] < 300000, r?.dims);
/** Through the plane so far past the outlet: the flow (m³/h) and the push (N), of the air going on. */
const through = (at: number) => {
  const [nx, ny, nz] = r.dims, h = r.grid.h;
  const x = Math.round((60 + at - r.grid.origin[0]) / h - 0.5);
  let q = 0, m = 0, wide = 0;
  for (let z = 1; z < nz - 1; z++)
    for (let y = 1; y < ny - 1; y++) {
      const v = r.u[3 * (x + nx * (y + ny * z))] * duct.vref;
      if (v <= 0) continue;
      q += v * h * h * 1e-6 * 3600;
      m += 1.2 * v * v * h * h * 1e-6;
      if (v > 2) wide += h * h;
    }
  return { q, m, wide };
};
const near = through(12), mid = through(60), far = through(105);
check("near the hole: the air the part let out, a little of the room's with it", near.q > 0.9 * -o.flow && near.q < 1.5 * -o.flow, [near, o.flow]);
check("further on: more air, it takes the room's along", mid.q > 1.2 * near.q && far.q > 1.1 * mid.q, [near.q, mid.q, far.q]);
check("its push stays about the same", Math.abs(far.m / near.m - 1) < 0.08, [near.m, mid.m, far.m]);
check("wider the further", far.wide > mid.wide && mid.wide > near.wide, [near.wide, mid.wide, far.wide]);
check("its fastest air slows with the way", r.reach.length === 4 && r.reach[3].speed < r.reach[0].speed && r.reach[3].at === L, r.reach);
const ends = r.lines.map((l) => toWorld(r.grid, l.pts[l.pts.length - 1])[0]);
const starts = r.lines.map((l) => toWorld(r.grid, l.pts[0])[0]);
check("lines go on from the hole to the far end", r.lines.length >= 20 && starts.every((x) => Math.abs(x - 60) < 2 * r.grid.h) && ends.filter((x) => x > 60 + 0.8 * L).length > r.lines.length / 2, [starts[0], Math.max(...ends), r.lines.length]);
check("nothing let out: no room", solveRoom({ ...duct, openings: duct.openings.map((x) => ({ ...x, flow: 0 })) }, part, openings, { length: L, cells: 90000 }) === null);
done();
