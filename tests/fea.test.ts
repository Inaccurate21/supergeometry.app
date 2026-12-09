// Stress analysis against beam theory: a cantilever, a bar pulled along its length.
import { cubeStiffness, displacementAt, MATERIALS, solveFea, type Vec3 } from "../src/analysis/fea";
import { check, done, near } from "./kit";

/** A box's mesh (outward triangles), and the triangles of its x = lo and x = hi ends. */
function box(L: number, W: number, H: number) {
  const P: Vec3[] = [];
  for (let q = 0; q < 8; q++) P.push([q & 1 ? L : 0, q & 2 ? W : 0, q & 4 ? H : 0]);
  const quads = [
    [0, 2, 6, 4], // x = 0
    [1, 5, 7, 3], // x = L
    [0, 4, 5, 1], // y = 0
    [2, 3, 7, 6], // y = W
    [0, 1, 3, 2], // z = 0
    [4, 6, 7, 5], // z = H
  ];
  const idx: number[] = [];
  const tris = (qs: number[][]) => qs.flatMap(([a, b, c, d]) => [...P[a], ...P[b], ...P[c], ...P[a], ...P[c], ...P[d]]);
  for (const [a, b, c, d] of quads) idx.push(a, b, c, a, c, d);
  return { positions: P.flat(), indices: idx, x0: tris([quads[0]]), x1: tris([quads[1]]) };
}

// The element: symmetric, and a rigid move costs nothing.
const K = cubeStiffness(0.3);
let asym = 0;
for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) asym = Math.max(asym, Math.abs(K[i * 24 + j] - K[j * 24 + i]));
check("cube stiffness symmetric", asym < 1e-9, `${asym}`);
let rigid = 0;
for (let i = 0; i < 24; i++) {
  let s = 0;
  for (let a = 0; a < 8; a++) s += K[i * 24 + a * 3 + 2];
  rigid = Math.max(rigid, Math.abs(s));
}
check("moving it whole takes no force", rigid < 1e-9, `${rigid}`);

const steel = MATERIALS[0];
// Cantilever 100 × 10 × 10, 100 N down at the free end: δ = FL³/3EI (+ a little shear), σ = M c / I.
{
  const b = box(100, 10, 10);
  const r = solveFea({ positions: b.positions, indices: b.indices, fixed: b.x0, loads: [{ tris: b.x1, force: [0, 0, -100] }], material: steel, cells: 8000 });
  const I = (10 * 10 ** 3) / 12;
  const delta = (100 * 100 ** 3) / (3 * steel.E * I);
  const tip = displacementAt(r, [100, 5, 5]);
  check("converged", r.converged, `${r.iterations} iterations, ${r.cells} cells`);
  check("tip deflection within 10% of beam theory", near(-tip[2], delta, delta * 0.1), `${(-tip[2]).toFixed(4)} vs ${delta.toFixed(4)}`);
  check("max displacement is the tip's", near(r.maxDisplacement, -tip[2], delta * 0.05), `${r.maxDisplacement}`);
  const sigma = (100 * 100 * 5) / I;
  check("peak bending stress about M c / I", r.stress99 > sigma * 0.6 && r.stress99 < sigma * 1.4, `${r.stress99.toFixed(1)} vs ${sigma.toFixed(1)} (max ${r.maxStress.toFixed(1)})`);
  check("safety factor from yield", near(r.safety, steel.yield / r.maxStress, 1e-9));
}
// A bar 50 × 10 × 10 pulled with 1000 N: σ = F / A = 10 MPa, stretch F L / E A.
{
  const b = box(50, 10, 10);
  const r = solveFea({ positions: b.positions, indices: b.indices, fixed: b.x0, loads: [{ tris: b.x1, force: [1000, 0, 0] }], material: MATERIALS[2], cells: 4000 });
  const stretch = (1000 * 50) / (MATERIALS[2].E * 100);
  const end = displacementAt(r, [50, 5, 5]);
  check("pulled: stretch about F L / E A", near(end[0], stretch, stretch * 0.15), `${end[0].toFixed(5)} vs ${stretch.toFixed(5)}`);
  // The middle of the bar, away from the held end: 10 MPa.
  const mid = Array.from(r.vm).sort((p, q) => p - q)[Math.floor(r.vm.length / 2)];
  check("pulled: stress F / A in the middle", near(mid, 10, 1.5), `${mid}`);
}
// Nothing held: refused.
{
  const b = box(20, 10, 10);
  let msg = "";
  try {
    solveFea({ positions: b.positions, indices: b.indices, fixed: [], loads: [{ tris: b.x1, force: [1, 0, 0] }], material: steel, cells: 1000 });
  } catch (e) {
    msg = String(e);
  }
  check("no fixed face: an error", /fixed/.test(msg), msg);
}
done();
