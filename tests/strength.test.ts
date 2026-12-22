// Run: npx tsx tests/strength.test.ts - how a part bends under a load, held to the formulas of the textbooks: a bar held
// at one end (how far its tip goes down, the stress along it), a bar pulled, a round bar, a tube, a plate with a hole
// pulled (three times the stress beside the hole), a bar at a slant to the grid.
import { after, check, circle, done, extrude, near, rect, sketch, XY, YZ, poly } from "./kit";
import { solveStrength, type StrengthInput } from "../src/strength/solve";
import type { Feature, Vec3 } from "../src/doc/types";

const mesh = async (fs: Feature[], id: string) => {
  const { r, errors } = await after(fs);
  check("(it builds)", !errors.length, errors);
  return r.bodies.find((b) => b.id === id)!;
};
const facing = (b: any, n: Vec3, at?: (c: Vec3) => boolean) =>
  b.faceGroups.filter((g: any) => { const f = b.faces[g.face]; return f.normal[0] * n[0] + f.normal[1] * n[1] + f.normal[2] * n[2] > 0.999 && (!at || at(f.center)); })
    .flatMap((g: any) => Array.from({ length: g.count / 3 }, (_, k) => g.start / 3 + k)) as number[];
const run = (b: any, o: Partial<StrengthInput>) => {
  const t = performance.now();
  const r = solveStrength({ positions: b.positions, indices: b.indices, young: 2000, poisson: 0.35, held: [], pushed: [], force: [0, 0, 0], ...o });
  return { ...r, ms: Math.round(performance.now() - t) };
};
const within = (a: number, b: number, part: number) => near(a / b, 1, part);
{
  // 100 long, 10 wide, 6 high, 10 N down at the end. Tip: F L^3 / 3 E I, and the shear's bit.
  const s = sketch("s", YZ(), [rect("a", 0, 0, 10, 6)]);
  const b = await mesh([s, extrude("bar", s, 100)], "bar");
  const r = run(b, { held: facing(b, [-1, 0, 0]), pushed: facing(b, [1, 0, 0]), force: [0, 0, -10] });
  const I = (10 * 6 ** 3) / 12;
  const G = 2000 / 2.7;
  const tip = (10 * 100 ** 3) / (3 * 2000 * I) + (1.2 * 10 * 100) / (G * 60);
  check("a bar held at one end: its tip goes down as the formula says", within(r.most.moved, tip, 0.02), [r.most.moved, tip, r.blocks, r.rounds, r.ms]);
  const root = (10 * 100 * 3) / I;
  check("the most stress near the held end: M / W", within(r.most.stress, root, 0.06) && r.most.at[0] < 6, [r.most.stress, root, r.most.at]);
  // Half way along, on top: half of it.
  let top = 0;
  for (let i = 0; i < b.positions.length / 3; i++) if (Math.abs(b.positions[3 * i] - 100) < 1e-6) top = Math.max(top, Math.hypot(r.moved[3 * i], r.moved[3 * i + 1], r.moved[3 * i + 2]));
  check("...and said at the mesh's own points", within(top, tip, 0.03), [top, tip]);
  // The same thin: 2 high, a few blocks through.
  const s2 = sketch("s", YZ(), [rect("a", 0, 0, 10, 2)]);
  const b2 = await mesh([s2, extrude("bar", s2, 100)], "bar");
  const r2 = run(b2, { held: facing(b2, [-1, 0, 0]), pushed: facing(b2, [1, 0, 0]), force: [0, 0, -1], blocks: 3000 });
  const tip2 = (1 * 100 ** 3) / (3 * 2000 * ((10 * 8) / 12));
  check("a thin strip, few blocks: still right", within(r2.most.moved, tip2, 0.04), [r2.most.moved, tip2, r2.blocks, r2.rounds, r2.ms]);
}
{
  // Pulled straight: F L / E A, F / A everywhere.
  const s = sketch("s", XY(), [rect("a", 0, 0, 12, 8)]);
  const b = await mesh([s, extrude("bar", s, 50)], "bar");
  const r = run(b, { held: facing(b, [0, 0, -1]), pushed: facing(b, [0, 0, 1]), force: [0, 0, 960], blocks: 6000 });
  check("a bar pulled: 10 MPa, 0.25 longer, across its layers too", within(r.most.moved, 0.25, 0.03) && within(r.most.layers, 10, 0.12), [r.most, r.ms]);
}
{
  const s = sketch("s", YZ(), [circle("a", 0, 0, 5)]);
  const b = await mesh([s, extrude("rod", s, 80)], "rod");
  const r = run(b, { held: facing(b, [-1, 0, 0]), pushed: facing(b, [1, 0, 0]), force: [0, 0, -20] });
  const I = (Math.PI * 5 ** 4) / 4;
  const tip = (20 * 80 ** 3) / (3 * 2000 * I);
  check("a round bar, its blocks only partly inside: within 6 in a hundred", within(r.most.moved, tip, 0.06), [r.most.moved, tip, r.blocks, r.ms]);
  check("its stress near the held end", within(r.most.stress, (20 * 80 * 5) / I, 0.15), [r.most.stress, (20 * 80 * 5) / I]);
}
{
  // A square tube 20 x 20, walls 2.
  const s = sketch("s", YZ(), [rect("a", 0, 0, 20, 20)]);
  const i = sketch("i", YZ(), [rect("b", 2, 2, 18, 18)]);
  const b = await mesh([s, extrude("tube", s, 150), i, extrude("in", i, 150, "cut", { target: "tube" })], "tube");
  const r = run(b, { held: facing(b, [-1, 0, 0]), pushed: facing(b, [1, 0, 0]), force: [0, 0, -50] });
  const I = (20 ** 4 - 16 ** 4) / 12;
  const tip = (50 * 150 ** 3) / (3 * 2000 * I) + (50 * 150) / ((2000 / 2.7) * 2 * 2 * 18);
  check("a tube", within(r.most.moved, tip, 0.06), [r.most.moved, tip, r.blocks, r.rounds, r.ms]);
}
{
  // A plate 60 wide, 4 thick, 120 long, a hole of 12 in the middle, pulled: beside the hole about 3 x (and with the plate this wide, 3.14 on the whole width).
  const s = sketch("s", XY(), [rect("a", 0, 0, 120, 60)]);
  const h = sketch("h", XY(4), [circle("c", 60, 30, 6)]);
  const b = await mesh([s, extrude("p", s, 4), h, extrude("x", h, -4, "cut", { target: "p" })], "p");
  const r = run(b, { held: facing(b, [-1, 0, 0], (c) => c[0] < 1), pushed: facing(b, [1, 0, 0], (c) => c[0] > 119), force: [2400, 0, 0], blocks: 40000 });
  check("a plate with a hole pulled: about three times the stress beside the hole", r.most.stress > 25 && r.most.stress < 36 && Math.hypot(r.most.at[0] - 60, r.most.at[1] - 30) < 8, [r.most, r.ms]);
}
{
  // The first bar turned 30 degrees in the grid.
  const [c, n] = [Math.cos(Math.PI / 6), 0.5];
  const q = (x: number, z: number): [number, number] => [x * c - z * n, x * n + z * c];
  const s = sketch("s", { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] } as any, [poly("a", [q(0, 0), q(100, 0), q(100, 6), q(0, 6)])]);
  const b = await mesh([s, extrude("bar", s, 10)], "bar");
  const r = run(b, { held: facing(b, [-c, 0, -n]), pushed: facing(b, [c, 0, n]), force: [10 * n, 0, -10 * c] });
  const tip = (10 * 100 ** 3) / (3 * 2000 * 180);
  check("the bar at a slant to the blocks: within 12 in a hundred", within(r.most.moved, tip, 0.12), [r.most.moved, tip, r.blocks, r.rounds, r.ms]);
}
{
  const s = sketch("s", YZ(), [rect("a", 0, 0, 20, 20)]);
  const b = await mesh([s, extrude("bar", s, 100)], "bar");
  const o = { held: facing(b, [-1, 0, 0]), pushed: facing(b, [1, 0, 0]), force: [0, 0, -50] as Vec3 };
  const solid = run(b, o).most.moved;
  const hollow = run(b, { ...o, shell: { wall: 2, infill: 0.15 } }).most.moved;
  // Walls alone: I of the tube 20 / 16; the infill adds a little.
  const tube = 20 ** 4 / (20 ** 4 - 16 ** 4);
  check("printed with 2 mm of wall and 15 % inside: between solid and the empty tube, nearer the tube", hollow / solid > 1.25 && hollow / solid < tube * 1.05, [hollow / solid, tube]);
}
for (const [say, o] of [["nothing held", { pushed: [0], force: [0, 0, 1] as Vec3 }], ["nothing pushed", { held: [0], force: [0, 0, 1] as Vec3 }]] as const) {
  const s = sketch("s", XY(), [rect("a", 0, 0, 10, 10)]);
  const b = await mesh([s, extrude("b", s, 10)], "b");
  let told = "";
  try { run(b, o as any); } catch (e) { told = (e as Error).message; }
  check(`${say}: said`, /Pick a face/.test(told), told);
}
done();
