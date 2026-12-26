// Run: npx tsx tests/latticeparts.test.ts - the air's lattice cut into parts, one for each core (analysis/latticeParts.ts),
// against the lattice in one piece: the same flow to the last bit, whatever is in it. (On the graphics card, and on
// real threads: tests/browser/airflow-engines.real.mjs.)
import { check, done } from "./kit";
import { mixingLengths, solveLattice, wallDistances, type LatticeInput, type LatticeOut } from "../src/analysis/airflow";
import { fanTable, fromTable, solveParts, splitLattice } from "../src/analysis/latticeParts";
import { coresFor } from "../src/analysis/latticeFast";

const nx = 30, ny = 16, nz = 22, N = nx * ny * nz;
const dims: [number, number, number] = [nx, ny, nz];
const at = (i: number) => [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))];
/** A box of air with a block in it: wrapped round, or a duct with walls. */
const make = (duct: boolean) => {
  const kind = new Uint8Array(N), inU = new Float32Array(3 * N);
  for (let i = 0; i < N; i++) {
    const [x, y, z] = at(i);
    if (duct && (y === 0 || z === 0 || y === ny - 1 || z === nz - 1)) kind[i] = 1;
    if (x === 0 && !kind[i]) ((kind[i] = 2), (inU[3 * i] = 0.08));
    else if (x === nx - 1 && !kind[i]) kind[i] = 3;
    if (x > 9 && x < 14 && y > 5 && y < 11 && z > 7 && z < 14) kind[i] = 1;
  }
  return { kind, inU };
};
const T = make(false), D = make(true);
const inRho = new Int32Array(N).fill(-1);
for (let i = 0; i < N; i++) if (D.kind[i] === 2) inRho[i] = i + 1;
const cells: number[] = [];
for (let i = 0; i < N; i++) if ((i % nx === 18 || i % nx === 19) && !D.kind[i]) cells.push(i);
const round = new Float32Array(3 * cells.length), r = new Float32Array(cells.length);
cells.forEach((c, k) => {
  const [, y, z] = at(c), a = y - 7.5, b = z - 10.5, R = Math.hypot(a, b) || 1;
  round.set([0, -b / R, a / R], 3 * k);
  r[k] = R;
});
const fan = { cells: Int32Array.from(cells), dir: [1, 0, 0] as [number, number, number], thick: 2, force: (q: number) => 0.002 * Math.max(-0.5, 1 - q / 30) };
const each = (v: number) => new Float32Array(cells.length).fill(v);
const open = D.kind.map((k) => (k === 2 ? 3 : k));
const settle = (f: Float32Array, M: number) => cells.reduce((s, i) => s + f[M + i] - f[2 * M + i], 0);
const links = new Float32Array(19 * N).fill(0.3);
const cases: Record<string, Omit<LatticeInput, "dims">> = {
  "round a block": { ...T, wrap: true, steps: 160, tail: 0.25 },
  "its walls where they are": { ...T, wrap: true, steps: 160, tail: 0.25, regular: true, tau0: 0.51, walls: links },
  "the law of the wall": { ...T, wrap: true, steps: 160, tail: 0.25, regular: true, tau0: 0.502, wallDist: wallDistances(dims, T.kind), attachedAlong: [1, 0, 0] },
  "the law of the wall, its walls where they are": { ...T, wrap: true, steps: 160, tail: 0.25, regular: true, tau0: 0.502, walls: links, wallDist: wallDistances(dims, T.kind), attachedAlong: [1, 0, 0] },
  "a duct": { ...D, steps: 160, regular: true, tau0: 0.505, inRho, mix2: mixingLengths(dims, D.kind, 1.2), wallDist: wallDistances(dims, D.kind) },
  "a duct till it settles": { ...D, steps: 3000, tau0: 0.6, inRho, settle, ramp: 200 },
  "a fan": { kind: open, steps: 200, regular: true, tau0: 0.505, fan: { ...fan, swirl: round.map((v) => 20 * v) } },
  "a fan's blades": { kind: open, steps: 200, regular: true, tau0: 0.505, fan: { ...fan, blades: { round, r, beta: each(0.5), share: each(0.08), row: each(0.9), past: each(2), open: 0.7, omega: 0.015 } } },
};
const apart = (a: LatticeOut, b: LatticeOut, kind: Uint8Array) => {
  let d = 0;
  for (let k = 0; k < a.u.length; k++) d = Math.max(d, Math.abs(a.u[k] - b.u[k]));
  for (let i = 0; i < N; i++) if (kind[i] !== 1) d = Math.max(d, Math.abs(a.rho[i] - b.rho[i]));
  return d;
};
for (const [name, c] of Object.entries(cases)) {
  const inp: LatticeInput = { dims, ...c };
  const one = solveLattice(inp);
  for (const n of [2, 4]) {
    const parts = splitLattice(inp, n);
    if (!parts) {
      check(`${name}: cut in ${n}`, false);
      continue;
    }
    const all = solveParts(inp, parts);
    const d = apart(one, all, inp.kind);
    const f = one.forces.reduce((s, F, k) => Math.max(s, ...F.map((v, a) => Math.abs(v - all.forces[k][a]))), 0);
    check(`${name}, in ${n} parts: the same air (${one.steps} steps)`, d < (c.fan ? 1e-7 : 1e-300) && all.steps === one.steps, [d, all.steps]);
    check(`… and the same force on the walls`, one.forces.length === all.forces.length && f < 1e-10, f);
    if (one.fan) check("… and the same fan", Math.abs(one.fan.flux / all.fan!.flux - 1) < 1e-6 && Math.abs(one.fan.force / all.fan!.force - 1) < 1e-6, [one.fan, all.fan]);
  }
}
const wild: LatticeInput = { dims, ...D, inU: D.inU.map((v) => 7 * v), steps: 600, tooFast: 0.35 };
check("air that runs away: stopped and said", solveParts(wild, splitLattice(wild, 3)!).wild !== undefined);
check("too few layers to cut: not cut", splitLattice({ dims: [nx, ny * nz, 1], ...T, steps: 1 }, 2) === null);
const t = fanTable((q) => 3 - q, 10);
check("a fan's curve as a table", Math.abs(fromTable(t, 4.321) - (3 - 4.321)) < 1e-9 && Math.abs(fromTable(t, -50) - 13) < 1e-9);
check("how many cores", coresFor(1) === 1 && coresFor(4) === 4 && coresFor(8) === 5 && coresFor(16) === 8);
done();
