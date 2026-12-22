// Run: npx tsx tests/patternkeepscopy.test.ts - a step on one copy of a pattern of a feature stays on that copy when the
// spacing or the count changes. (The tops of three bosses in a row had one name, and the nearest was taken.)
import { after, block, check, circle, done, extrude, near, sketch, XY } from "./kit";
import type { Feature } from "../src/doc/types";

const round = sketch("bs", XY(5), [circle("bc", 20, 20, 6)]);
const row = (spacing: number, count: number, extra: Record<string, unknown> = {}): Feature =>
  ({ id: "M", name: "M", type: "transform", bodies: ["B"], copy: true, steps: ["P"], op: { kind: "linear", dir: [1, 0, 0], spacing, count }, unlinked: true, ...extra }) as unknown as Feature;
const base = (spacing: number, count: number, extra = {}): Feature[] => [...block("B", 220, 40, 5), round, extrude("P", round, 10, "join", { target: "B" }), row(spacing, count, extra)];
type R = Awaited<ReturnType<typeof after>>["r"];
const tops = (r: R, z: number) => r.bodies[0].faces.filter((f) => f.normal[2] > 0.99 && near(f.center[2], z, 1e-6)).map((f) => Math.round(f.center[0])).sort((a, b) => a - b).join();
const topAt = (r: R, x: number) => {
  const f = r.bodies[0].faces.find((g) => g.normal[2] > 0.99 && near(g.center[2], 15, 1e-6) && near(g.center[0], x, 0.01))!;
  return { body: "B", center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve };
};
const raise = (face: unknown, extra = {}): Feature => ({ id: "X", name: "X", type: "extrude", source: { kind: "face", face }, distance: 7, mode: "auto", target: "B", ...extra }) as unknown as Feature;

const first = (await after(base(30, 3))).r;
for (const [k, x] of [[1, 50], [2, 80]] as const) {
  const on = raise(topAt(first, x));
  for (const [spacing, count] of [[30, 3], [60, 3], [20, 3], [30, 5]] as const) {
    const { r, errors } = await after([...base(spacing, count), on]);
    check(`copy ${k} raised, then ${count} at ${spacing}: still copy ${k}`, !errors.length && tops(r, 22) === String(20 + k * spacing), [errors, tops(r, 22), tops(r, 15)]);
  }
}
{
  const { r, errors } = await after([...base(30, 2), raise(topAt(first, 80))]);
  check("the last copy raised, then one fewer: gone, not another copy's", errors.length === 1 && tops(r, 22) === "" && tops(r, 15) === "20,50", [errors, tops(r, 22)]);
  const own = await after([...base(60, 3), raise(topAt(first, 20))]);
  check("the first one itself raised: still that one", !own.errors.length && tops(own.r, 22) === "20", [own.errors, tops(own.r, 22)]);
  // The same for an edge: a round on the third one's rim.
  const rim = first.bodies[0].edges.find((e) => e.type === "CIRCLE" && near(e.mid[2], 15, 1e-6) && e.start[0] > 70)!;
  const edge = { body: "B", mid: rim.mid, dir: rim.dir, length: rim.length, steps: rim.steps, curves: rim.curves };
  const soft = { id: "R", name: "R", type: "fillet", body: "B", edges: [edge], radius: 1 } as unknown as Feature;
  const ff = await after([...base(60, 3), soft]);
  const low = ff.r.bodies[0].faces.filter((f) => /TOR/.test(f.type ?? "")).map((f) => Math.round(f.center[0]));
  check("a rim of the third one rounded, then 60 apart: still the third", !ff.errors.length && low.length === 1 && Math.abs(low[0] - 140) < 8, [ff.errors, low, edge.steps, edge.curves]);
  const none = await after([...base(30, 2), soft]);
  check("...and one fewer: gone", none.errors.length === 1, none.errors);
  // Made before this: as it was.
  const old = (await after(base(30, 3, { gen: 9 }))).r;
  const ref = topAt(old, 50);
  const was = await after([...base(60, 3, { gen: 9 }), raise(ref, { gen: 9 })]);
  check("steps of an earlier version: as they were", ref.step === "P" && tops(was.r, 22) === "20", [ref.step, tops(was.r, 22)]);
}
done();
