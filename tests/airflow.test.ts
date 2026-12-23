// Airflow (src/analysis/airflow.ts): the tunnel round the bodies, which cubes are solid, and the flow - a cube's drag
// near a real one's, a plate across the air far draggier than one along it, no side force on a body that is the same
// both sides, the air slowing in front and speeding round.
import { cpNear, flowFrame, newtons, solveFlow, streamlines, toGrid, toWorld, tunnelFor, voxelize, type FlowDir } from "../src/analysis/airflow";
import { check, done } from "./kit";

/** A box mesh (12 triangles, outward). */
function box(lo: number[], hi: number[]) {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const idx: number[] = [];
  for (const [a, b, c, d] of f) idx.push(a, b, c, a, c, d);
  return { positions: p, indices: idx };
}

// The frame: each direction a proper swap; world → grid → world the same point.
for (const d of ["+x", "-x", "+y", "-y", "+z", "-z"] as FlowDir[]) {
  const m = flowFrame(d);
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const g = tunnelFor(box([0, 0, 0], [10, 20, 30]).positions, d, 20);
  const p: [number, number, number] = [3, 7, 11];
  const back = toWorld(g, toGrid(g, p));
  const along = toGrid(g, [1, 0, 0])[0] - toGrid(g, [0, 0, 0])[0], up = toGrid(g, [0, 1, 0])[0] - toGrid(g, [0, 0, 0])[0], fwd = toGrid(g, [0, 0, 1])[0] - toGrid(g, [0, 0, 0])[0];
  const want = { x: along, y: up, z: fwd }[d[1] as "x"] * (d[0] === "-" ? -1 : 1);
  check(`frame ${d}: a proper turn, the flow along the grid's x, the point back`, Math.abs(Math.abs(det) - 1) < 1e-9 && want > 0 && Math.hypot(back[0] - 3, back[1] - 7, back[2] - 11) < 1e-9);
}

// The tunnel and the solid cubes: a 20 mm cube, 24 across.
const cube = box([0, 0, 0], [20, 20, 20]);
const g = tunnelFor(cube.positions, "+x", 24);
const solid = voxelize(g, [cube]);
const n = solid.reduce((s, v) => s + v, 0);
const want = 8000 / g.h ** 3;
check(`cube voxelised: ${n} cubes for ${want.toFixed(0)} (h ${g.h.toFixed(2)} mm)`, Math.abs(n - want) / want < 0.35);
const inFront = toGrid(g, [-1, 10, 10]);
check(`room in front: the body starts ${inFront[0].toFixed(1)} cubes in`, inFront[0] > 4 && inFront[0] < 20);

const t0 = Date.now();
const r = solveFlow({ dims: g.dims, solid });
const cd = r.coeff[0];
check(`cube: drag coefficient ${cd.toFixed(2)} (a real cube ~1.05 in open air; at this low Reynolds number and 11% of the tunnel blocked ~1.5–2: 0.9–2.4)`, cd > 0.9 && cd < 2.4);
check(`cube: no side or up force (${r.coeff[1].toFixed(3)}, ${r.coeff[2].toFixed(3)})`, Math.abs(r.coeff[1]) < 0.12 && Math.abs(r.coeff[2]) < 0.12);
check(`cube: steady at the end (drag wobble ${r.wobble.toFixed(3)})`, r.wobble < 0.5 * cd);
// In front of the cube the air stops (pressure up); over its sides it speeds up and pressure drops.
const front = cpNear(r, toGrid(g, [0, 10, 10]), [-1, 0, 0]);
const side = cpNear(r, toGrid(g, [10, 20, 10]), [0, 1, 0]);
check(`pressure: front ${front.toFixed(2)} (≈ +1), over the side ${side.toFixed(2)} (< 0)`, front > 0.5 && front < 1.3 && side < 0);
const lines = streamlines(r, 5);
const passed = lines.filter((l) => l.pts[l.pts.length - 1][0] > g.dims[0] * 0.8).length;
check(`streamlines: ${lines.length} traced, ${passed} round the body to the far end`, lines.length >= 15 && passed >= lines.length * 0.6);
check(`newtons: Cd 1 at 10 m/s on 100 cm² = ${newtons(1, 10, 10000).toFixed(3)} N`, Math.abs(newtons(1, 10, 10000) - 0.6125) < 1e-9);
console.log(`  (cube solved in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${r.steps} steps, ${g.dims.join("×")})`);

// A plate across the air against the same plate along it.
const across = box([0, 0, 0], [2, 30, 30]);
const along = box([0, 0, 0], [30, 2, 30]);
const ga = tunnelFor([...across.positions, ...along.positions], "+x", 24);
const gb = { ...ga };
const ra = solveFlow({ dims: ga.dims, solid: voxelize(ga, [across]) });
const rb = solveFlow({ dims: gb.dims, solid: voxelize(gb, [along]) });
const fa = ra.coeff[0] * ra.area, fb = rb.coeff[0] * rb.area;
check(`plate across: drag ×area ${fa.toFixed(1)}; along: ${fb.toFixed(1)} - across far more`, fa > 3 * fb && ra.coeff[0] > 0.9);
// A plate tilted 15° to the air (its back edge raised along +Y): pushed down (−Y) as well as back.
{
  const plate = box([-15, -1.5, -15], [15, 1.5, 15]);
  const a = (15 * Math.PI) / 180;
  for (let i = 0; i < plate.positions.length; i += 3) {
    const x = plate.positions[i], y = plate.positions[i + 1];
    plate.positions[i] = x * Math.cos(a) - y * Math.sin(a);
    plate.positions[i + 1] = x * Math.sin(a) + y * Math.cos(a);
  }
  const gt = tunnelFor(plate.positions, "+x", 24);
  const rt = solveFlow({ dims: gt.dims, solid: voxelize(gt, [plate]) });
  check(`tilted plate: across ${rt.coeff[1].toFixed(2)} (down, −Y), drag ${rt.coeff[0].toFixed(2)}`, rt.coeff[1] < -0.2 && rt.coeff[0] > 0 && Math.abs(rt.coeff[2]) < 0.1);
}

done();
