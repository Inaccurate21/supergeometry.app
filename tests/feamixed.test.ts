// Stress analysis of parts thick and thin at once (src/analysis/feaMixed.ts, 26.12): their walls as shells, the rest as
// bricks, joined. Against beam and plate theory: a 1 mm plate out of a block (flush with its bottom, and out of its
// middle), a block on a held plate's end, a post on a plate held all round; and a housing against bricks alone fine
// enough for its walls (0.5 mm ones on its walls of 1.5: 337 000, six minutes; the number noted here).
import { ShapeUtils, Vector2 } from "three";
import { MATERIALS, solveFea } from "../src/analysis/fea";
import { solveThin } from "../src/strength/thin";
import { faceOfTris, faceTris } from "../src/tools/feaTool";
import { after, block, check, circle, done, extrude, rect, sketch, XY } from "./kit";

type Mesh = { positions: number[]; indices: number[]; faces: number[] };
/** An outline (x, z) drawn out along y, 0 to `w`: its faces 0 and 1 the ends, 2 + i the outline's side i. */
function bar(line: [number, number][], w: number): Mesh {
  const n = line.length, positions: number[] = [], indices: number[] = [], faces: number[] = [];
  for (const y of [0, w]) for (const [x, z] of line) positions.push(x, y, z);
  for (const [a, b, c] of ShapeUtils.triangulateShape(line.map(([x, z]) => new Vector2(x, z)), [])) (indices.push(a, b, c, n + a, n + c, n + b), faces.push(0, 1));
  for (let i = 0; i < n; i++) (indices.push(i, n + i, n + ((i + 1) % n), i, n + ((i + 1) % n), (i + 1) % n), faces.push(2 + i, 2 + i));
  // (Outward.)
  let v = 0;
  const P = (i: number) => positions.slice(3 * i, 3 * i + 3);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [P(indices[t]), P(indices[t + 1]), P(indices[t + 2])];
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  if (v < 0) for (let t = 0; t < indices.length; t += 3) [indices[t + 1], indices[t + 2]] = [indices[t + 2], indices[t + 1]];
  return { positions, indices, faces };
}
const trisOf = (m: Mesh, face: number) => m.faces.flatMap((f, k) => (f === face ? [0, 1, 2].flatMap((j) => m.positions.slice(3 * m.indices[3 * k + j], 3 * m.indices[3 * k + j] + 3)) : []));
const steel = MATERIALS[0], E = steel.E, I1 = 20 / 12;
const pct = (a: number, b: number) => `${(100 * (a / b - 1)).toFixed(1)}%`;
const run = (m: Mesh, held: number, pushed: number, force: [number, number, number]) => solveFea({ ...m, fixed: trisOf(m, held), loads: [{ tris: trisOf(m, pushed), force }], material: steel, cells: 6000 });

const mm3 = (F: number, L: number, I: number) => (F * L ** 3) / (3 * E * I);
{
  const r = run(bar([[0, 0], [100, 0], [100, 1], [40, 1], [40, 10], [0, 10]], 20), 7, 3, [0, 0, -1]);
  const want = mm3(1, 60, I1) + (40 ** 3 / 3 + 40 * 40 * 60 + 40 * 60 * 60) / (E * (20 * 1000) / 12);
  check(`a 1 mm plate past a 10 mm block, flush below: walls (${r.shell?.thickness.toFixed(2)} mm) and ${r.shell?.bricks} bricks`, !!r.shell?.bricks && Math.abs(r.shell.thickness - 1) < 1e-6 && r.converged && !r.loose);
  check("… its tip goes down as the beam rule says, within 5%", Math.abs(r.maxDisplacement / want - 1) < 0.05, `${r.maxDisplacement.toFixed(4)} mm, ${want.toFixed(4)}: ${pct(r.maxDisplacement, want)}`);
  const s = (60 * 0.5) / I1;
  check("… the stress at the plate's root F·L·(t/2)/I, within 12%", Math.abs(r.maxStress / s - 1) < 0.12, `${r.maxStress.toFixed(1)} MPa, ${s.toFixed(1)}`);
}
const tee = bar([[0, 0], [20, 0], [20, 9], [80, 9], [80, 10], [20, 10], [20, 20], [0, 20]], 20);
{
  const r = run(tee, 9, 5, [0, 0, -1]), want = mm3(1, 60, I1);
  check("a plate out of a block's middle: bends as the rule says, within 5%", !!r.shell?.bricks && Math.abs(r.maxDisplacement / want - 1) < 0.05, `${r.maxDisplacement.toFixed(4)} mm, ${want.toFixed(4)}: ${pct(r.maxDisplacement, want)}`);
  const p = run(tee, 9, 5, [100, 0, 0]), long = (100 * 60) / (E * 20);
  check("… pulled along: stretches F·L/(EA) and the dent in the block, no more than a fifth over", p.maxDisplacement > long && p.maxDisplacement < 1.2 * long, `${p.maxDisplacement.toExponential(3)} mm, ${long.toExponential(3)}: ${pct(p.maxDisplacement, long)}`);
}
{
  const r = run(bar([[0, 0], [80, 0], [80, 15], [60, 15], [60, 1], [0, 1]], 20), 7, 3, [0, 0, -1]);
  // The plate bends under F and its moment F·20 about its end; the block goes along stiff.
  const EI = E * I1, down = 60 ** 3 / 3 / EI + (20 * 60 * 60) / 2 / EI, turn = (60 * 60) / 2 / EI + (20 * 60) / EI;
  const want = down + 20 * turn;
  check("a block at the end of a held plate: down and turned with it, within 5%", !!r.shell?.bricks && Math.abs(r.maxDisplacement / want - 1) < 0.05, `${r.maxDisplacement.toFixed(4)} mm, ${want.toFixed(4)}: ${pct(r.maxDisplacement, want)}`);
}

/** A body the engine built, faces picked by their centre and normal. */
async function body(fs: Parameters<typeof after>[0], pick: ((c: number[], n: number[]) => boolean)[]) {
  const { r, err } = await after(fs, "p");
  const b = r.bodies.find((x) => x.id === "p")!;
  if (err) throw new Error(err);
  const faces = pick.map((p) => b.faces.flatMap((f, i) => (p(f.center, f.normal) ? [i] : [])));
  return { b, faces, tris: faces.map((l) => faceTris(b, l).flatMap((x) => Array.from(x.tris))), faceOf: faceOfTris(b) };
}
{
  // A post, 10 across, on a 100 × 100 × 1 plate held at its rim. A stiff boss in the middle of a held round plate takes off
  // 1 − c² − 4c²ln²c/(1 − c²) of a point load's dip (c = r / R); a square's dip under a point load is 0.0056 F a²/D.
  const s = sketch("s", XY(1), [circle("c", 50, 50, 5)]);
  const { b, tris, faceOf } = await body([...block("p", 100, 100, 1), s, extrude("e", s, 30, "join")], [(c, n) => Math.abs(n[2]) < 0.1 && c[2] < 1, (c, n) => c[2] > 30.9 && n[2] > 0.9]);
  const r = solveFea({ positions: b.positions, indices: b.indices, faces: faceOf, fixed: tris[0], loads: [{ tris: tris[1], force: [0, 0, -10] }], material: steel, cells: 5000 });
  const D = E / 12 / (1 - steel.nu ** 2), c = 0.1, want = ((0.0056 * 10 * 1e4) / D) * (1 - c * c - (4 * c * c * Math.log(c) ** 2) / (1 - c * c));
  check("a post on a plate held at its rim: dips as a plate with a stiff middle, within 8%", !!r.shell?.bricks && Math.abs(r.maxDisplacement / want - 1) < 0.08, `${r.maxDisplacement.toFixed(5)} mm, ${want.toFixed(5)}: ${pct(r.maxDisplacement, want)}`);
}
{
  // A housing of 1.5 mm walls with a heavy block in its corner, held by the block's top, a wall pushed.
  const h = sketch("h", XY(40), [rect("r", 1.5, 1.5, 98.5, 58.5)]), k = sketch("k", XY(1.5), [rect("q", 1.5, 1.5, 31.5, 21.5)]);
  const { b, faces, tris, faceOf } = await body(
    [...block("p", 100, 60, 40), h, extrude("x", h, -38.5, "cut"), k, extrude("y", k, 25, "join")],
    [(c, n) => n[2] > 0.9 && c[2] > 26 && c[2] < 27, (c, n) => n[0] > 0.9 && c[0] > 99],
  );
  const r = solveFea({ positions: b.positions, indices: b.indices, faces: faceOf, fixed: tris[0], loads: [{ tris: tris[1], force: [-50, 0, 0] }], material: steel, cells: 8000 });
  const fine = 0.0441;
  check("a housing with a block in its corner: moves as fine bricks have it, within 10%", !!r.shell?.bricks && !r.loose && Math.abs(r.maxDisplacement / fine - 1) < 0.1, `${r.maxDisplacement.toFixed(5)} mm, ${fine}: ${pct(r.maxDisplacement, fine)}`);
  // The same in Strength: the same answer (its own number of blocks), printed hollow it gives more.
  const list = (f: number[]) => [...faceOf].flatMap((x, t) => (f.includes(x) ? [t] : []));
  const thin = { positions: b.positions, indices: b.indices, faces: faceOf, held: list(faces[0]), pushed: list(faces[1]) };
  const o = { positions: b.positions, indices: b.indices, held: thin.held, pushed: thin.pushed, force: [-50, 0, 0] as [number, number, number], young: E, poisson: steel.nu, blocks: 8000 };
  const q = solveThin(o, thin);
  check("… Strength says the same", !!q && Math.abs(q.most.moved / r.maxDisplacement - 1) < 0.02, `${q?.most.moved.toFixed(5)} mm`);
  const hollow = solveThin({ ...o, shell: { wall: 0.4, infill: 0.15 } }, thin);
  check("… printed hollow it gives more, not wildly", !!hollow && hollow.most.moved > q!.most.moved * 1.03 && hollow.most.moved < q!.most.moved * 4, `${hollow?.most.moved.toFixed(5)} mm`);
}
{
  const r = run(bar([[0, 0], [60, 0], [60, 10], [0, 10]], 10), 5, 3, [0, 0, -100]);
  check("a plain bar: bricks alone, as before", !r.shell);
}
done();
