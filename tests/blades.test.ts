// What takes from a fan's blades the lift each would have alone (src/analysis/blades.ts, 26.12): blades in a row against a
// sum over vortices along flat plates (nothing in common with the formula), the lift lost at the ends as Prandtl has it;
// and in the air through a pipe: the wall round the tips shuts their ends, a smaller fan's are open and it presses less.
import { endLift, rowLift } from "../src/analysis/blades";
import { boxGrid, ductSetup, fanOnFace, solveDuct, type Opening } from "../src/analysis/duct";
import { check, done } from "./kit";

type Mesh = { positions: number[]; indices: number[] };
/** A round tube along x (inner radius ri, outer ro), axis at (c, c), `seg` sides. */
function roundTube(L: number, ri: number, ro: number, c: number, seg = 64): Mesh {
  const p: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k < seg; k++) {
    const t = (2 * Math.PI * k) / seg;
    for (const x of [0, L]) for (const r of [ri, ro]) p.push(x, c + r * Math.cos(t), c + r * Math.sin(t));
  }
  // Per k: 0 inner@0, 1 outer@0, 2 inner@L, 3 outer@L.
  for (let k = 0; k < seg; k++) {
    const a = 4 * k, b = 4 * ((k + 1) % seg);
    idx.push(a + 1, b + 1, b + 3, a + 1, b + 3, a + 3); // outer side
    idx.push(a, a + 2, b + 2, a, b + 2, b); // inner side
    idx.push(a, b, b + 1, a, b + 1, a + 1); // end at 0
    idx.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2); // end at L
  }
  return { positions: p, indices: idx };
}

/** The share of a lone plate's lift one has in an endless row: `n` vortices along each at a quarter of its pieces, no
 *  flow through it at three quarters. The row goes along y, 1 apart; the plates `c` long, at `s` from the x axis. */
function byVortices(c: number, s: number, n = 80): number {
  const at = (k: number, f: number) => [((k + f) / n - 0.5) * c * Math.cos(s), ((k + f) / n - 0.5) * c * Math.sin(s)];
  const normal = [-Math.sin(s), Math.cos(s)];
  const solve = (row: boolean) => {
    const A = Array.from({ length: n }, (_, i) => {
      const p = at(i, 0.75);
      const line = Array.from({ length: n }, (_, j) => {
        const q = at(j, 0.25), [x, y] = [p[0] - q[0], p[1] - q[1]];
        let u: number, v: number;
        if (row) {
          // An endless column of vortices 1 apart: half as fast far away, one way on each side.
          const d = 2 * (Math.cosh(2 * Math.PI * x) - Math.cos(2 * Math.PI * y));
          ((u = -Math.sin(2 * Math.PI * y) / d), (v = Math.sinh(2 * Math.PI * x) / d));
        } else ((u = -y / (2 * Math.PI * (x * x + y * y))), (v = x / (2 * Math.PI * (x * x + y * y))));
        return u * normal[0] + v * normal[1];
      });
      return [...line, 1];
    });
    for (let i = 0; i < n; i++) {
      let m = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
      [A[i], A[m]] = [A[m], A[i]];
      for (let r = 0; r < n; r++) if (r !== i) for (let f = A[r][i] / A[i][i], k = i; k <= n; k++) A[r][k] -= f * A[i][k];
    }
    return A.reduce((sum, r, i) => sum + r[n] / r[i], 0);
  };
  return solve(true) / solve(false);
}
const deg = Math.PI / 180;
for (const [solidity, beta] of [[0.3, 25], [0.8, 25], [1.2, 40], [0.6, 60], [1.5, 75], [1, 90]]) {
  const a = rowLift(solidity, beta * deg), b = byVortices(solidity, (90 - beta) * deg);
  check(`blades ${solidity} of the way to the next wide, at ${beta}°: ${a.toFixed(3)} of a lone one's lift, by vortices ${b.toFixed(3)}`, Math.abs(a / b - 1) < 0.01);
}
check("blades far apart: as if alone", Math.abs(rowLift(1e-3, 0.4) - 1) < 1e-3 && rowLift(0, 0.4) === 1);
check("laid flat and touching: half as much again at the most", rowLift(1.2, 0) === 1.5 && rowLift(0.9, 1e-3) <= 1.5);
check("very close together, straight along the axis: tanh(πσ/2) / (πσ/2)", Math.abs(rowLift(4, Math.PI / 2) / (Math.tanh(2 * Math.PI) / (2 * Math.PI)) - 1) < 1e-6);
check("a blade's end: nothing left at the very tip, nearly all of it well in, all with a wall round it", endLift(0, 0.4, 1) < 1e-9 && endLift(3, 0.4, 1) > 0.99 && endLift(0, 0.4, 0) === 1 && Math.abs(endLift(0.4 * Math.log(2), 0.4, 1) - 2 / 3) < 1e-9);

{
  const L = 40, ri = 6, ro = 8, c = 8, pipe = roundTube(L, ri, ro, c);
  const ring = (x: number) => Array.from({ length: 64 }, (_, k) => [(2 * Math.PI * k) / 64, (2 * Math.PI * (k + 1)) / 64]).flatMap(([a, b]) => [x, c + ro * Math.cos(a), c + ro * Math.sin(a), x, c + ro * Math.cos(b), c + ro * Math.sin(b), x, c + ri * Math.cos(a), c + ri * Math.sin(a)]);
  const g = boxGrid(pipe.positions, 40), at = fanOnFace({ tris: ring(0), normal: [-1, 0, 0] });
  const ops: Opening[] = [{ tris: ring(0), normal: [-1, 0, 0], role: "open" }, { tris: ring(L), normal: [1, 0, 0], role: "open" }];
  const fan = (diameter: number, count = 5) => ({ center: at.center, axis: at.axis, diameter, rpm: 10000, blades: { count, pitch: 25, chord: 2, hub: 3 } });
  const open = (d: number) => ductSetup(g, [pipe], ops, fan(d)).fanBlades!.open;
  check(`a fan as wide as its pipe: no way round its blades' ends (${open(12).toFixed(2)}); one with room round it: open (${open(6).toFixed(2)})`, open(12) < 0.05 && open(6) > 0.6);
  const few = solveDuct(g, [pipe], ops, { real: true, fan: fan(12, 5) }).fan!, many = solveDuct(g, [pipe], ops, { real: true, fan: fan(12, 20) }).fan!;
  check(`four times the blades: more air, but far from four times the pressure (${few.pressure.toFixed(2)} → ${many.pressure.toFixed(2)} Pa)`, many.flow > few.flow && many.pressure < 2.5 * few.pressure);
}
done();
