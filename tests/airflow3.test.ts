// Airflow, more exact and handier (src/analysis/airflow.ts): wind at any angle (the frame; a cube with the wind turned a
// quarter round the same as the wind blowing that way; a plate tilted against the wind tilted instead - the same force
// across; a level plate at ± the angle lifted up and pushed down alike), a finer grid round the body fed from the
// tunnel against the whole tunnel at that fineness, and real air (a high Reynolds number) giving a cube's drag near a
// real one's.
import { realTau, solveFlow, solveNested, toWorld, tunnelFor, voxelize, wallLinks, windFrame, flowFrame, type FlowDir } from "../src/analysis/airflow";
import { check, done } from "./kit";

function box(lo: number[], hi: number[]) {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const idx: number[] = [];
  for (const [a, b, c, d] of f) idx.push(a, b, c, a, c, d);
  return { positions: p, indices: idx };
}
const near = (a: number[][], b: number[][]) => a.every((r, i) => r.every((v, j) => Math.abs(v - b[i][j]) < 1e-9));

// The frame.
for (const d of ["+x", "-x", "+y", "-y", "+z", "-z"] as FlowDir[]) check(`wind frame ${d} with no angle: the plain one`, near(windFrame(d, 0, 0), flowFrame(d)));
{
  const f = windFrame("+x", 20, 35);
  const ortho = f.every((r, i) => f.every((s, j) => Math.abs(r[0] * s[0] + r[1] * s[1] + r[2] * s[2] - (i === j ? 1 : 0)) < 1e-9));
  const det = f[0][0] * (f[1][1] * f[2][2] - f[1][2] * f[2][1]) - f[0][1] * (f[1][0] * f[2][2] - f[1][2] * f[2][0]) + f[0][2] * (f[1][0] * f[2][1] - f[1][1] * f[2][0]);
  check(`wind frame +x pitched 20°, turned 35°: a proper turn (det ${det.toFixed(6)})`, ortho && Math.abs(det - 1) < 1e-9);
  check(`… the wind rises 20° (z of the wind ${f[0][2].toFixed(4)} = sin 20°)`, Math.abs(f[0][2] - Math.sin((20 * Math.PI) / 180)) < 1e-9);
  const y = windFrame("+x", 0, 90);
  check(`wind +x turned 90°: blows along +Y (${y[0].map((v) => v.toFixed(3)).join(", ")}), lift up +Z`, Math.abs(y[0][1] - 1) < 1e-9 && Math.abs(y[2][2] - 1) < 1e-9);
}

// A cube with the wind +x turned a quarter round against the wind along +y.
const cube = box([0, 0, 0], [20, 20, 20]);
{
  const ga = tunnelFor(cube.positions, "+x", 20, windFrame("+x", 0, 90));
  const gb = tunnelFor(cube.positions, "+y", 20);
  const ra = solveFlow({ dims: ga.dims, solid: voxelize(ga, [cube]) });
  const rb = solveFlow({ dims: gb.dims, solid: voxelize(gb, [cube]) });
  check(`cube, wind turned 90°: Cd ${ra.coeff[0].toFixed(3)} against ${rb.coeff[0].toFixed(3)} blowing along +Y`, Math.abs(ra.coeff[0] / rb.coeff[0] - 1) < 0.03);
}

// A plate: tilted 15° in the wind, against level in a wind turned −15° (the same as seen by the plate).
const plateXY = () => box([-15, -1.5, -15], [15, 1.5, 15]);
{
  const tilted = plateXY();
  const a = (15 * Math.PI) / 180;
  for (let i = 0; i < tilted.positions.length; i += 3) {
    const x = tilted.positions[i], y = tilted.positions[i + 1];
    tilted.positions[i] = x * Math.cos(a) - y * Math.sin(a);
    tilted.positions[i + 1] = x * Math.sin(a) + y * Math.cos(a);
  }
  const gt = tunnelFor(tilted.positions, "+x", 24);
  const rt = solveFlow({ dims: gt.dims, solid: voxelize(gt, [tilted]) });
  const level = plateXY();
  const gw = tunnelFor(level.positions, "+x", 24, windFrame("+x", 0, -15));
  const rw = solveFlow({ dims: gw.dims, solid: voxelize(gw, [level]) });
  check(`plate: tilted ${rt.coeff[0].toFixed(2)} drag, ${rt.coeff[1].toFixed(2)} across; wind turned instead ${rw.coeff[0].toFixed(2)}, ${rw.coeff[1].toFixed(2)} (within 25%)`, Math.abs(rw.coeff[0] / rt.coeff[0] - 1) < 0.25 && Math.abs(rw.coeff[1] / rt.coeff[1] - 1) < 0.25);
}
// A level plate (flat in XY) at +10° and −10° angle of attack: lifted up and pushed down alike, the same drag.
{
  const flat = box([-15, -15, -1.5], [15, 15, 1.5]);
  const up = tunnelFor(flat.positions, "+x", 20, windFrame("+x", 10, 0));
  const dn = tunnelFor(flat.positions, "+x", 20, windFrame("+x", -10, 0));
  const ru = solveFlow({ dims: up.dims, solid: voxelize(up, [flat]) });
  const rd = solveFlow({ dims: dn.dims, solid: voxelize(dn, [flat]) });
  check(`flat plate at +10°: lift ${ru.coeff[2].toFixed(3)} (up), at −10°: ${rd.coeff[2].toFixed(3)} (down), alike within 15%`, ru.coeff[2] > 0.1 && rd.coeff[2] < -0.1 && Math.abs(ru.coeff[2] + rd.coeff[2]) < 0.15 * ru.coeff[2]);
  check(`… drag ${ru.coeff[0].toFixed(3)} and ${rd.coeff[0].toFixed(3)} alike`, Math.abs(ru.coeff[0] / rd.coeff[0] - 1) < 0.15);
}

// A finer grid round the cube (twice as fine), fed from a coarse tunnel, against the whole tunnel at that fineness (the
// same Reynolds number: the viscosity in cubes doubled with them), both with the walls where the surface is.
{
  const t0 = Date.now();
  const gc = tunnelFor(cube.positions, "+x", 16);
  const sc = voxelize(gc, [cube]);
  const rc = solveFlow({ dims: gc.dims, solid: sc });
  const nest = solveNested({ grid: gc, result: rc }, [cube]);
  const gf = tunnelFor(cube.positions, "+x", 32);
  const sf = voxelize(gf, [cube]);
  const wf = wallLinks(gf, [cube], (i) => sf[i] === 1, (i) => sf[i] === 0);
  const rf = solveFlow({ dims: gf.dims, solid: sf, walls: wf, tau0: 0.52 });
  check(`finer near the body: ${nest.grid.dims.join("×")} cubes of ${nest.grid.h.toFixed(3)} mm (the tunnel's ${gc.h.toFixed(3)})`, Math.abs(nest.grid.h * 2 - gc.h) < 1e-9);
  const gap = Math.abs(rc.coeff[0] - rf.coeff[0]), left = Math.abs(nest.result.coeff[0] - rf.coeff[0]);
  check(`finer near the body: Cd ${nest.result.coeff[0].toFixed(3)} against the whole fine tunnel's ${rf.coeff[0].toFixed(3)} (coarse alone ${rc.coeff[0].toFixed(3)}): closes ${Math.round((1 - left / gap) * 100)}% of the gap (at least two thirds), within 10%`, left < gap / 3 && left / rf.coeff[0] < 0.1);
  // Where the pressure is highest: just in front of the cube's front face (x = 0), level with its middle. (Its value
  // comes out above the whole fine tunnel's - 2.0 against 1.5 from a parent of 5 cubes across the body: noted.)
  let best = -Infinity, at = 0;
  nest.result.cp.forEach((v, i) => {
    if (!nest.result.solid[i] && v > best) ((best = v), (at = i));
  });
  const [fx, fy] = nest.grid.dims;
  const w = toWorld(nest.grid, [(at % fx) + 0.5, (Math.floor(at / fx) % fy) + 0.5, Math.floor(at / (fx * fy)) + 0.5]);
  check(`finer near the body: the pressure highest at (${w.map((v) => v.toFixed(1)).join(", ")}) - just in front of the face x = 0`, w[0] < 0 && w[0] > -4 && w[1] > 0 && w[1] < 20 && w[2] > 0 && w[2] < 20);
  console.log(`  (finer grid case ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

// Real air: a 20 mm cube at 10 m/s (Re ≈ 13 000) with the eddy model and the regularised collision: steady, and the drag
// down towards a real cube's (~1.05 in open air; here 11% of the tunnel blocked).
{
  const g = tunnelFor(cube.positions, "+x", 24);
  const solid = voxelize(g, [cube]);
  const width = 20 / g.h;
  const tau = realTau(10, 20, width);
  const r = solveFlow({ dims: g.dims, solid, tau0: tau, regular: true });
  const low = solveFlow({ dims: g.dims, solid });
  check(`real air: τ ${tau.toFixed(5)}, model Re ${Math.round(r.re)}, Cd ${r.coeff[0].toFixed(2)} (the thick air's ${low.coeff[0].toFixed(2)}): below the thick air's, 0.8–1.8 (8 cubes across the cube, 11% of the tunnel blocked)`, Number.isFinite(r.coeff[0]) && r.coeff[0] > 0.8 && r.coeff[0] < 1.8 && r.coeff[0] < low.coeff[0] - 0.1);
  check(`real air: no side force to speak of (${r.coeff[1].toFixed(3)}, ${r.coeff[2].toFixed(3)})`, Math.abs(r.coeff[1]) < 0.2 && Math.abs(r.coeff[2]) < 0.2);
}

done();
