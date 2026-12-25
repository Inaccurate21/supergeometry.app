// Air through parts (src/analysis/duct.ts): cases with known answers. A straight square duct and a round pipe in slow
// (laminar) flow against the textbook pressure gradient (square duct: f·Re = 56.91; round pipe: Hagen–Poiseuille,
// 32 ν U / D²), the walls where the surface is doing better than the cubes' steps on the round pipe; the air through
// an orifice: as much out as in, fastest in the hole; an opening not picked found; a fan in a duct running where its
// curve meets the duct's resistance. Real air in a round pipe against Blasius with the law of the wall; spinning blades against Euler's turbine rule; a fan from its blades against the fan laws.
import { AIR } from "../src/analysis/airflow";
import { boxGrid, fanOnFace, solveDuct, type Opening } from "../src/analysis/duct";
import { check, done } from "./kit";

type Mesh = { positions: number[]; indices: number[] };
function box(lo: number[], hi: number[]): Mesh {
  const p: number[] = [];
  for (let i = 0; i < 8; i++) p.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const f = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const idx: number[] = [];
  for (const [a, b, c, d] of f) idx.push(a, b, c, a, c, d);
  return { positions: p, indices: idx };
}
/** A square across x at `x` from (y0, z0) to (y1, z1): two triangles (an opening's face). */
const square = (x: number, a: number, b: number) => [x, a, a, x, b, a, x, b, b, x, a, a, x, b, b, x, a, b];
/** A square tube along x: inner a×a from `w` to `w + a`, walls w thick, as four boxes that do not overlap. */
function squareTube(L: number, a: number, w: number, gap?: [number, number]): Mesh[] {
  const o = a + 2 * w;
  const top = gap ? [box([0, a + w, 0], [gap[0], o, o]), box([gap[1], a + w, 0], [L, o, o])] : [box([0, a + w, 0], [L, o, o])];
  return [box([0, 0, 0], [L, w, o]), ...top, box([0, w, 0], [L, a + w, w]), box([0, w, a + w], [L, a + w, o])];
}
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
const all = (ms: Mesh[]) => ms.flatMap((m) => m.positions);

/** Mean pressure (lattice: Δρ/3) and mean speed along x (lattice) over the air in the cross-section at grid x. */
function section(r: ReturnType<typeof solveDuct>, gx: number) {
  const [nx, ny, nz] = r.dims;
  let p = 0, u = 0, c = 0;
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++) {
      const i = gx + nx * (y + ny * z);
      if (r.solid[i]) continue;
      p += (r.p[i] / (AIR * r.vref * r.vref)) * UL * UL;
      u += r.u[3 * i] * UL;
      c++;
    }
  return { p: p / c, u: u / c, flux: u, n: c };
}

// 1. A square duct, 10 × 10 inside, 40 long, in thick slow air (ν = 0.1 in lattice units: Re ≈ 8, the flow settles in a
// few cubes): the pressure gradient where the flow has settled against f·Re = 56.91.
// (Run slow in the lattice - 0.02 - so the thick air is barely squeezed by its own pressure drop.)
const tau = 0.8, nu = (tau - 0.5) / 3, UL = 0.02;
{
  const tube = squareTube(40, 10, 2);
  const g = boxGrid(all(tube), 40);
  const ops: Opening[] = [
    { tris: square(0, 0, 14), normal: [-1, 0, 0], role: "in" },
    { tris: square(40, 0, 14), normal: [1, 0, 0], role: "out" },
  ];
  const r = solveDuct(g, tube, ops, { speed: 2, tau0: tau, ulat: UL });
  const a = section(r, 3 + 15), b = section(r, 3 + 30);
  const grad = (a.p - b.p) / 15;
  const want = (28.455 * nu * b.u) / (10 * 10);
  check(`square duct: ${a.n} cubes across (10 × 10)`, a.n === 100);
  check(`square duct: pressure gradient ${grad.toExponential(3)} against ${want.toExponential(3)} (f·Re = 56.91): ${((grad / want - 1) * 100).toFixed(1)}%`, Math.abs(grad / want - 1) < 0.05);
  const [i, o] = r.openings;
  check(`square duct: in ${i.flow.toFixed(3)} m³/h, out ${(-o.flow).toFixed(3)} m³/h (as much out as in), in at ${i.speed.toFixed(2)} m/s`, Math.abs(i.flow + o.flow) < 0.02 * i.flow && Math.abs(i.speed - 2) < 0.15);
  check(`square duct: 2 m/s over 1 cm² = ${(2e-4 * 3600).toFixed(3)} m³/h; got ${i.flow.toFixed(3)}`, Math.abs(i.flow - 0.72) < 0.05);
  check(`square duct: pressure drop in → out ${r.drop.toExponential(2)} Pa (above 0), settled in ${r.steps} steps`, r.drop > 0);
  check(`square duct: lines from the inlet reach the outlet (${r.lines.filter((l) => l.pts[l.pts.length - 1][0] > g.dims[0] - 6).length}/${r.lines.length})`, r.lines.filter((l) => l.pts[l.pts.length - 1][0] > g.dims[0] - 6).length >= r.lines.length * 0.8);
}

// 2. A round pipe, 12 across, the same slow air: Hagen–Poiseuille. Its walls on the cubes' steps against the walls where
// the surface is.
{
  const pipe = roundTube(40, 6, 8, 8);
  const g = boxGrid(pipe.positions, 40);
  const ring = (x: number, nrm: number): number[] => {
    const t: number[] = [];
    for (let k = 0; k < 64; k++) {
      const a = (2 * Math.PI * k) / 64, b = (2 * Math.PI * (k + 1)) / 64;
      t.push(x, 8 + 8 * Math.cos(a), 8 + 8 * Math.sin(a), x, 8 + 8 * Math.cos(b), 8 + 8 * Math.sin(b), x, 8 + 6 * Math.cos(a), 8 + 6 * Math.sin(a));
    }
    return nrm ? t : t;
  };
  const ops: Opening[] = [
    { tris: ring(0, -1), normal: [-1, 0, 0], role: "in" },
    { tris: ring(40, 1), normal: [1, 0, 0], role: "out" },
  ];
  const err = (smooth: boolean) => {
    const r = solveDuct(g, [pipe], ops, { speed: 1, tau0: tau, smooth, ulat: UL });
    const a = section(r, 3 + 15), b = section(r, 3 + 30);
    const grad = (a.p - b.p) / 15;
    const U = b.flux / (Math.PI * 36);
    return { e: grad / ((32 * nu * U) / 144) - 1, n: b.n };
  };
  const stair = err(false), smooth = err(true);
  check(`round pipe: Hagen–Poiseuille, walls on the steps ${(stair.e * 100).toFixed(1)}% (${stair.n} cubes for 113.1)`, Math.abs(stair.e) < 0.25);
  check(`round pipe: walls where the surface is ${(smooth.e * 100).toFixed(1)}% - within 6% and nearer than the steps`, Math.abs(smooth.e) < 0.06 && Math.abs(smooth.e) < Math.abs(stair.e));
  const f = fanOnFace({ tris: ring(0, -1), normal: [-1, 0, 0] });
  check(`fan on the pipe's end: centre (${f.center.map((v) => v.toFixed(2)).join(", ")}), blowing in (${f.axis.join(", ")}), Ø ${f.diameter.toFixed(2)}`, Math.hypot(f.center[0], f.center[1] - 8, f.center[2] - 8) < 0.05 && f.axis[0] === 1 && Math.abs(f.diameter - 16) < 0.2);
}

// 3. An orifice: a plate across the square duct with a 6 × 6 hole. As much out as in; the air fastest in the hole, much
// faster than at the inlet; the pressure drops across the plate.
{
  const parts = [...squareTube(40, 10, 2), box([18, 2, 2], [22, 4, 12]), box([18, 10, 2], [22, 12, 12]), box([18, 4, 2], [22, 10, 4]), box([18, 4, 10], [22, 10, 12])];
  const g = boxGrid(all(parts), 40);
  const ops: Opening[] = [
    { tris: square(0, 0, 14), normal: [-1, 0, 0], role: "in" },
    { tris: square(40, 0, 14), normal: [1, 0, 0], role: "out" },
  ];
  const r = solveDuct(g, parts, ops, { flow: 0.72, tau0: tau, ulat: UL });
  const [i, o] = r.openings;
  check(`orifice: 0.72 m³/h asked, in ${i.flow.toFixed(3)}, out ${(-o.flow).toFixed(3)}`, Math.abs(i.flow - 0.72) < 0.04 && Math.abs(i.flow + o.flow) < 0.03 * i.flow);
  const at = r.fastest.at;
  check(`orifice: fastest ${r.fastest.speed.toFixed(2)} m/s at x ${at[0].toFixed(1)} (the hole 18–22), ${(r.fastest.speed / i.speed).toFixed(1)}× the inlet`, at[0] > 16 && at[0] < 25 && r.fastest.speed > 3 * i.speed);
  const before = section(r, 3 + 10), after = section(r, 3 + 30);
  check(`orifice: the pressure drops across the plate (${before.p.toExponential(2)} → ${after.p.toExponential(2)})`, before.p > after.p);
}

// 4. Openings not picked: no outlet; a hole in the duct's side the air would get out by.
{
  const tube = squareTube(40, 10, 2);
  const g = boxGrid(all(tube), 40);
  let msg = "";
  try {
    solveDuct(g, tube, [{ tris: square(0, 0, 14), normal: [-1, 0, 0], role: "in" }], { speed: 1, tau0: tau, steps: 10 });
  } catch (e) {
    msg = (e as Error).message;
  }
  check(`no outlet: "${msg}"`, msg === "pick an outlet: where the air leaves");
  const leaky = squareTube(40, 10, 2, [18, 22]);
  msg = "";
  try {
    solveDuct(boxGrid(all(leaky), 40), leaky, [{ tris: square(0, 0, 14), normal: [-1, 0, 0], role: "in" }, { tris: square(40, 0, 14), normal: [1, 0, 0], role: "out" }], { speed: 1, tau0: tau, steps: 10 });
  } catch (e) {
    msg = (e as Error).message;
  }
  check(`a hole in the side not picked: "${msg}"`, msg.startsWith("the air gets out another way"));
}

// 5. A fan in the square duct (both ends open to the room). First the duct's resistance from air pushed through it; then
// the fan, with its curve set to cross that resistance half way: it should run near half its free flow, where the
// curve (p0 at no flow → none at q0) meets the duct's line.
{
  const tube = squareTube(40, 10, 2);
  const g = boxGrid(all(tube), 40);
  const push = solveDuct(g, tube, [
    { tris: square(0, 0, 14), normal: [-1, 0, 0], role: "in" },
    { tris: square(40, 0, 14), normal: [1, 0, 0], role: "out" },
  ], { speed: 1, tau0: tau, ulat: UL });
  // The resistance in the lattice's terms: pressure (Δρ/3) per flux (cubes² × lattice speed).
  const dpLat = (push.drop / (AIR * push.vref ** 2)) * UL * UL;
  const R = dpLat / (UL * 100);
  // A fan over the whole bore (Ø 14.2 covers the 10 × 10), free flow q0 → its lattice flux UL × 100; p0 so that
  // p0 = R × q0: the lines cross at half the free flow.
  const diameter = 14.2;
  const q0 = 1; // m³/h
  const vref = q0 / 3600 / 100e-6; // (its free flow through the 100 cubes it fills)
  const p0 = ((R * UL * 100) / (UL * UL)) * AIR * vref * vref;
  const r = solveDuct(g, tube, [
    { tris: square(0, 0, 14), normal: [-1, 0, 0], role: "open" },
    { tris: square(40, 0, 14), normal: [1, 0, 0], role: "open" },
  ], { tau0: tau, ulat: UL, fan: { center: [0, 7, 7], axis: [1, 0, 0], diameter, q0, p0 } });
  const fanFlow = r.fan!.flow;
  const free = q0;
  const [a, b] = r.openings;
  check(`fan: runs at ${(fanFlow / free).toFixed(2)} of its free flow (the curves cross at 0.5)`, Math.abs(fanFlow / free - 0.5) < 0.08);
  check(`fan: in ${a.flow.toFixed(4)} m³/h at one end, out ${(-b.flow).toFixed(4)} at the other`, a.flow > 0 && Math.abs(a.flow + b.flow) < 0.05 * a.flow);
  check(`fan: lifts ${r.fan!.pressure.toExponential(2)} Pa of its ${p0.toExponential(2)} (about half)`, Math.abs(r.fan!.pressure / p0 - 0.5) < 0.1);
}

// 6. Real air (Re 10 000) through a round pipe 10 mm across, about 9 cubes over it: the pressure gradient where the flow
// has run 5 diameters against Blasius (f = 0.316 Re^-¼). With the law of the wall at the walls; without it (the eddy
// model alone) the slow layer at the wall is many cubes thick and the drop comes out several times too big.
{
  const D = 10, L = 100, ri = 5, ro = 7, c = 7;
  const pipe = roundTube(L, ri, ro, c);
  const ring = (x: number): number[] => {
    const t: number[] = [];
    for (let k = 0; k < 64; k++) {
      const a = (2 * Math.PI * k) / 64, b = (2 * Math.PI * (k + 1)) / 64;
      t.push(x, c + ro * Math.cos(a), c + ro * Math.sin(a), x, c + ro * Math.cos(b), c + ro * Math.sin(b), x, c + ri * Math.cos(a), c + ri * Math.sin(a));
    }
    return t;
  };
  const ops: Opening[] = [
    { tris: ring(0), normal: [-1, 0, 0], role: "in" },
    { tris: ring(L), normal: [1, 0, 0], role: "out" },
  ];
  const g = boxGrid(pipe.positions, 86);
  const speed = 15;
  const re = (speed * D * 1e-3) / 1.5e-5;
  const want = ((0.316 / Math.pow(re, 0.25)) * AIR * speed * speed) / (2 * D * 1e-3);
  const gradient = (law: boolean) => {
    const r = solveDuct(g, [pipe], ops, { speed, real: true, wallLaw: law });
    const [nx, ny, nz] = r.dims;
    const mean = (gx: number) => {
      let p = 0, n = 0;
      for (let z = 0; z < nz; z++)
        for (let y = 0; y < ny; y++) {
          const i = gx + nx * (y + ny * z);
          if (!r.solid[i]) ((p += r.p[i]), n++);
        }
      return p / n;
    };
    const xa = Math.round(nx * 0.55), xb = Math.round(nx * 0.85);
    return { grad: (mean(xa) - mean(xb)) / ((xb - xa) * r.grid.h * 1e-3), across: D / r.grid.h };
  };
  const law = gradient(true), plain = gradient(false);
  check(`real air in a pipe (Re ${re}, ${law.across.toFixed(1)} cubes across): ${law.grad.toFixed(0)} Pa/m with the law of the wall, Blasius ${want.toFixed(0)} - within 20%`, Math.abs(law.grad / want - 1) < 0.2);
  check(`real air in a pipe: without the law of the wall ${plain.grad.toFixed(0)} Pa/m - the law at least 3 times nearer`, Math.abs(plain.grad / want - 1) > 3 * Math.abs(law.grad / want - 1));
}

// 7. Spinning blades: a fan in the round pipe (12 across) turning at 3000 rpm in real air. The air just past it goes
// round as Euler's turbine rule has it - r c_θ = Δp / (ρ ω), the same at every radius - weighted by the flow; turning
// the other way, the other way round; further down the pipe the walls slow the swirl.
{
  const L = 40, ri = 6, ro = 8, c = 8;
  const pipe = roundTube(L, ri, ro, c);
  const ring = (x: number): number[] => {
    const t: number[] = [];
    for (let k = 0; k < 64; k++) {
      const a = (2 * Math.PI * k) / 64, b = (2 * Math.PI * (k + 1)) / 64;
      t.push(x, c + ro * Math.cos(a), c + ro * Math.sin(a), x, c + ro * Math.cos(b), c + ro * Math.sin(b), x, c + ri * Math.cos(a), c + ri * Math.sin(a));
    }
    return t;
  };
  const g = boxGrid(pipe.positions, 40);
  const at = fanOnFace({ tris: ring(0), normal: [-1, 0, 0] });
  const ops: Opening[] = [
    { tris: ring(0), normal: [-1, 0, 0], role: "open" },
    { tris: ring(L), normal: [1, 0, 0], role: "open" },
  ];
  const spin = (rpm: number) => solveDuct(g, [pipe], ops, { real: true, fan: { center: at.center, axis: at.axis, diameter: 12, q0: 4, p0: 5, rpm } });
  /** r × u about the pipe's axis (+x, right-handed), weighted by the flow through the cross-section at x (mm). */
  const roundAt = (r: ReturnType<typeof solveDuct>, X: number) => {
    const [nx, ny, nz] = r.dims;
    const gx = Math.floor((X - g.origin[0]) / g.h);
    let num = 0, den = 0;
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++) {
        const i = gx + nx * (y + ny * z);
        if (r.solid[i]) continue;
        const wy = (g.origin[1] + (y + 0.5) * g.h - c) * 1e-3, wz = (g.origin[2] + (z + 0.5) * g.h - c) * 1e-3;
        const ux = r.u[3 * i] * r.vref;
        num += (wy * r.u[3 * i + 2] - wz * r.u[3 * i + 1]) * r.vref * ux;
        den += ux;
      }
    return num / den;
  };
  const a = spin(3000);
  const euler = a.fan!.pressure / ((AIR * 3000 * 2 * Math.PI) / 60);
  const near = roundAt(a, 6), far = roundAt(a, 30);
  check(`spinning blades: just past the fan r·c_θ ${near.toExponential(2)} m²/s, Euler Δp/(ρω) ${euler.toExponential(2)} - within 10%`, Math.abs(near / euler - 1) < 0.1);
  check(`spinning blades: the swirl said (${a.fan!.swirl?.toFixed(2)} m/s past the fan), slowed by the walls down the pipe (${far.toExponential(2)})`, (a.fan!.swirl ?? 0) > 0.1 && far > 0 && far < 0.8 * near);
  const b = spin(-3000);
  check(`spinning blades the other way: the air round the other way (${roundAt(b, 6).toExponential(2)})`, Math.abs(roundAt(b, 6) + near) < 0.02 * Math.abs(near));
}

// 8. A fan worked out from its blades (count, angle, chord, hub) in the same pipe, real air: the fan laws - twice the
// speed, twice the flow and four times the pressure; more blades, more flow; blades set flat push next to nothing.
{
  const L = 40, ri = 6, ro = 8, c = 8;
  const pipe = roundTube(L, ri, ro, c);
  const ring = (x: number): number[] => {
    const t: number[] = [];
    for (let k = 0; k < 64; k++) {
      const a = (2 * Math.PI * k) / 64, b = (2 * Math.PI * (k + 1)) / 64;
      t.push(x, c + ro * Math.cos(a), c + ro * Math.sin(a), x, c + ro * Math.cos(b), c + ro * Math.sin(b), x, c + ri * Math.cos(a), c + ri * Math.sin(a));
    }
    return t;
  };
  const g = boxGrid(pipe.positions, 40);
  const at = fanOnFace({ tris: ring(0), normal: [-1, 0, 0] });
  const ops: Opening[] = [
    { tris: ring(0), normal: [-1, 0, 0], role: "open" },
    { tris: ring(L), normal: [1, 0, 0], role: "open" },
  ];
  const run = (rpm: number, count: number, pitch: number) =>
    solveDuct(g, [pipe], ops, { real: true, fan: { center: at.center, axis: at.axis, diameter: 12, rpm, blades: { count, pitch, chord: 3, hub: 4 } } }).fan!;
  const a = run(10000, 5, 25), b = run(20000, 5, 25), few = run(10000, 3, 25), flat = run(10000, 5, 0);
  check(`fan from blades: ${a.flow.toFixed(3)} m³/h at ${a.pressure.toFixed(2)} Pa (10 000 rpm, 5 blades at 25°) - it blows`, a.flow > 0.02 && a.pressure > 0.1);
  check(`fan from blades, twice the speed: flow × ${(b.flow / a.flow).toFixed(2)} (2), pressure × ${(b.pressure / a.pressure).toFixed(2)} (4)`, Math.abs(b.flow / a.flow - 2) < 0.1 && Math.abs(b.pressure / a.pressure - 4) < 0.4);
  check(`fan from blades: 3 blades ${few.flow.toFixed(3)} m³/h, under 5 blades'`, few.flow < 0.9 * a.flow && few.flow > 0);
  check(`fan from blades set flat: ${flat.flow.toFixed(4)} m³/h - next to nothing`, Math.abs(flat.flow) < 0.1 * a.flow);
}

// Walls far thinner than a cube (26.12, an owner's sheet-metal box with 0.5 mm walls): a square duct 100 × 100 mm,
// 400 long, its walls 0.5 mm, on a grid of 32 cubes along it (12.5 mm a cube). No cube's middle is in a wall, so the
// air would get out between them; every cube a wall passes through is taken as wall instead: the air goes from end
// to end, as much out as in. A duct with walls thicker than a cube stays as it was (not taken as thin).
{
  const tube = squareTube(400, 100, 0.5);
  const ops: Opening[] = [
    { tris: square(0, 0, 101), normal: [-1, 0, 0], role: "in" },
    { tris: square(400, 0, 101), normal: [1, 0, 0], role: "out" },
  ];
  const g = boxGrid(tube.flatMap((m) => m.positions), 32);
  const r = solveDuct(g, tube, ops, { speed: 2, steps: 1500 });
  const [i, o] = r.openings;
  check(`thin-walled duct (0.5 mm walls, ${g.h.toFixed(1)} mm cubes): worked out, its walls taken as a cube thick (${r.thin})`, r.thin === true);
  check(`… in ${i.flow.toFixed(1)} m³/h, out ${(-o.flow).toFixed(1)} m³/h: as much out as in (within 3%), the air in at 2 m/s (${i.speed.toFixed(2)})`, i.flow > 0 && Math.abs(-o.flow / i.flow - 1) < 0.03 && Math.abs(i.speed - 2) < 0.2);
  const thick = squareTube(400, 100, 30);
  const g2 = boxGrid(thick.flatMap((m) => m.positions), 32);
  const r2 = solveDuct(g2, thick, [{ tris: square(0, 0, 160), normal: [-1, 0, 0], role: "in" }, { tris: square(400, 0, 160), normal: [1, 0, 0], role: "out" }], { speed: 2, steps: 300 });
  check(`… a duct with 30 mm walls on the same grid: not taken as thin (${r2.thin})`, !r2.thin);
}

done();
