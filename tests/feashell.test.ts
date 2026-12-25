// Thin walls in the stress analysis as shells (src/analysis/feaShell.ts, 26.12): a 0.5 mm sheet far thinner than any
// brick the body's size allows. A cantilever strip held at one end, pushed at the other: its tip goes down F L³/(3EI)
// and the stress at its root is F L (t/2)/I (beam theory); pulled along, it stretches F L/(EA). A shelled box (walls
// 0.5 mm, half a metre across, the kind of part that before found no brick in its walls) solves; a block stays bricks.
import { MATERIALS, solveFea } from "../src/analysis/fea";
import { check, done } from "./kit";

type V = [number, number, number];
/** A closed box mesh with a face number per triangle (6 faces). */
function box(lo: V, hi: V, face0 = 0) {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const idx: number[] = [];
  const faces: number[] = [];
  f.forEach(([a, b, c, d], k) => (idx.push(a, b, c, a, c, d), faces.push(face0 + k, face0 + k)));
  return { positions: p, indices: idx, faces };
}
const trisOf = (m: { positions: number[]; indices: number[]; faces: number[] }, face: number) => {
  const t: number[] = [];
  for (let k = 0; k < m.faces.length; k++) if (m.faces[k] === face) for (let j = 0; j < 3; j++) t.push(...m.positions.slice(3 * m.indices[3 * k + j], 3 * m.indices[3 * k + j] + 3));
  return t;
};
const steel = MATERIALS[0];

{
  // 100 × 20 × 0.5, held at x = 0 (face 4), 1 N down at x = 100 (face 5).
  const L = 100, b = 20, t = 0.5, F = 1;
  const m = box([0, 0, 0], [L, b, t]);
  const r = solveFea({ ...m, fixed: trisOf(m, 4), loads: [{ tris: trisOf(m, 5), force: [0, 0, -F] }], material: steel });
  const I = (b * t ** 3) / 12;
  const want = (F * L ** 3) / (3 * steel.E * I);
  const sig = (F * L * (t / 2)) / I;
  check(`cantilever strip 0.5 mm: solved as a shell (${r.shell?.thickness.toFixed(3)} mm, ${r.cells} triangles), converged`, !!r.shell && Math.abs(r.shell.thickness - t) < 1e-6 && r.converged);
  check(`… tip down ${r.maxDisplacement.toFixed(3)} mm, beam theory ${want.toFixed(3)}: within 5%`, Math.abs(r.maxDisplacement / want - 1) < 0.05);
  check(`… greatest stress ${r.maxStress.toFixed(1)} MPa, at the root F·L·(t/2)/I ${sig.toFixed(1)}: within 12%`, Math.abs(r.maxStress / sig - 1) < 0.12);
  // Every corner of the body has its displacement (the far end's down by the tip's).
  const vz = Array.from({ length: m.positions.length / 3 }, (_, i) => (m.positions[3 * i] === L ? r.shell!.vertexU[3 * i + 2] : 0));
  check(`… the body's corners at the far end down as much (${Math.min(...vz).toFixed(3)} mm)`, Math.abs(-Math.min(...vz) / r.maxDisplacement - 1) < 0.05);
  const r2 = solveFea({ ...m, fixed: trisOf(m, 4), loads: [{ tris: trisOf(m, 5), force: [100, 0, 0] }], material: steel });
  const pull = (100 * L) / (steel.E * b * t);
  check(`… pulled along by 100 N: stretches ${r2.maxDisplacement.toExponential(3)} mm, F·L/(EA) ${pull.toExponential(3)}: within 5%`, Math.abs(r2.maxDisplacement / pull - 1) < 0.05);
}

{
  // A shelled box, 400 × 600 × 250, walls 0.5 mm, open at the top: five plates, as a shell command makes them.
  const W = 400, D = 600, H = 250, t = 0.5;
  const parts = [box([0, 0, 0], [W, D, t], 0), box([0, 0, t], [t, D, H], 6), box([W - t, 0, t], [W, D, H], 12), box([t, 0, t], [W - t, t, H], 18), box([t, D - t, t], [W - t, D, H], 24)];
  const positions: number[] = [], indices: number[] = [], faces: number[] = [];
  for (const q of parts) {
    const o = positions.length / 3;
    positions.push(...q.positions);
    indices.push(...q.indices.map((i) => i + o));
    faces.push(...q.faces);
  }
  const m = { positions, indices, faces };
  const t0 = Date.now();
  const r = solveFea({ ...m, fixed: trisOf(m, 0), loads: [{ tris: trisOf(m, 5 + 12), force: [-50, 0, 0] }], material: MATERIALS[4] });
  const s = (Date.now() - t0) / 1000;
  check(`shelled box 400 × 600 × 250, 0.5 mm walls: as shells, ${r.cells} triangles, converged (${s.toFixed(1)} s)`, !!r.shell && r.converged && r.cells > 500);
  check(`… a wall pushed 50 N: moves ${r.maxDisplacement.toFixed(2)} mm, stress up to ${r.maxStress.toFixed(1)} MPa (something, finite)`, r.maxDisplacement > 0 && Number.isFinite(r.maxStress) && r.maxStress > 0);
}

{
  const m = box([0, 0, 0], [40, 20, 20]);
  const r = solveFea({ ...m, fixed: trisOf(m, 4), loads: [{ tris: trisOf(m, 5), force: [0, 0, -100] }], material: steel, cells: 2000 });
  check(`a 40 × 20 × 20 block: bricks as before (${r.cells} bricks, no shell)`, !r.shell && r.cells > 1000);
}

done();
