// Run: npx tsx tests/sweeprail.test.ts
// A sweep with a guide rail: the profile grows and shrinks the same way all round to keep reaching the rail.
// A 10 mm circle up a 40 mm line, the rail leaning from 5 to 10 off it: a cone cut short (r 5 → 10). The rail
// straight beside it: a rod. Bowing out: a barrel. A 10×6 rectangle the same way: a frustum, its size doubling. Round a quarter of radius
// 30 with the rail the concentric arc 3 inside: a quarter of a torus (Pappus). Refused: a rail that touches the path,
// one that stops short, and with an End size.
import type { Feature, SketchEntity } from "../src/doc/types";
import { after, check, circle, done, health, line, poly, sketch, XY, XZ } from "./kit";
import { arrangement, regionRef } from "../src/sketch/regions";
import { measureVolume } from "../src/kernel/ocFree";

const regions = (sk: Feature) => arrangement((sk as { entities: never }).entities).regions.map(regionRef);
const sweep = (src: Feature, path: string[], rail: string[], extra: Record<string, unknown> = {}): Feature =>
  ({ id: "S", name: "S", type: "sweep", source: { kind: "profile", sketch: src.id, regions: regions(src) }, path: { kind: "sketch", sketch: "p", entities: path }, rail: { kind: "sketch", sketch: "p", entities: rail }, mode: "new", ...extra }) as Feature;
const disc = sketch("q", XY(), [circle("c", 0, 0, 5)]);
const run = async (name: string, fs: Feature[], want: number, tol: number) => {
  const t0 = performance.now();
  const s = await after(fs, "S");
  const v = s.body ? measureVolume(s.body) : 0;
  check(`${name}: ${v.toFixed(2)} mm³ of ${want.toFixed(2)} (within ${tol * 100}%), one sound solid`, !s.err && Math.abs(v - want) < want * tol && health(s.body!).healthy, `${s.err ?? ""} ${Math.round(performance.now() - t0)} ms`);
};
await run("a circle up a line, the rail leaning 5 → 10 off it: a cone cut short", [sketch("p", XZ(), [line("a", [0, 0], [0, 40]), line("r", [5, 0], [10, 40])]), disc, sweep(disc, ["a"], ["r"])], (Math.PI * 40 * (25 + 50 + 100)) / 3, 2e-3);
await run("the rail straight beside it: a rod", [sketch("p", XZ(), [line("a", [0, 0], [0, 40]), line("r", [5, 0], [5, 40])]), disc, sweep(disc, ["a"], ["r"])], Math.PI * 25 * 40, 1e-4);
{
  const rect = sketch("q", XY(), [poly("b", [[-5, -3], [5, -3], [5, 3], [-5, 3]])]);
  await run("a 10×6 rectangle, the rail 5 → 10: a frustum, its size doubling", [sketch("p", XZ(), [line("a", [0, 0], [0, 40]), line("r", [5, 0], [10, 40])]), rect, sweep(rect, ["a"], ["r"])], (60 * 40 * 7) / 3, 2e-3);
}
{
  // Round a quarter: the path from the origin up, bending towards +X round (30, 0, 0); the rail the arc of radius 27.
  const H = Math.SQRT1_2;
  const arc = (id: string, r: number): SketchEntity => ({ id, kind: "arc", a: [30 - r, 0], m: [30 - r * H, r * H], b: [30, r] }) as SketchEntity;
  const small = sketch("q", XY(), [circle("c", 0, 0, 3)]);
  await run("round a quarter of radius 30, the rail 3 inside all the way: a quarter of a torus", [sketch("p", XZ(), [arc("a", 30), arc("r", 27)]), small, sweep(small, ["a"], ["r"])], Math.PI * 9 * ((Math.PI / 2) * 30), 2e-3);
}
{
  // A rail bowing out: the arc through (5, 0), (8, 20), (5, 40) - a barrel, its radius the rail's distance at each height.
  const cx = (64 - 25 - 400) / (2 * (8 - 5)); // the arc's centre on z = 20: (cx, 20)
  const R = Math.abs(8 - cx);
  let want = 0;
  for (let i = 0; i < 4000; i++) {
    const z = ((i + 0.5) / 4000) * 40;
    const d = cx + Math.sqrt(R * R - (z - 20) ** 2);
    want += Math.PI * d * d * (40 / 4000);
  }
  await run("a rail bowing out 5 → 8 → 5: a barrel", [sketch("p", XZ(), [line("a", [0, 0], [0, 40]), { id: "r", kind: "arc", a: [5, 0], m: [8, 20], b: [5, 40] } as SketchEntity]), disc, sweep(disc, ["a"], ["r"])], want, 3e-3);
}
{
  const s = await after([sketch("p", XZ(), [line("a", [0, 0], [0, 40]), line("r", [5, 0], [0, 40])]), disc, sweep(disc, ["a"], ["r"])], "S");
  check(`a rail meeting the path at its end: refused - "${s.err}"`, !!s.err && /rail/i.test(s.err));
  const t = await after([sketch("p", XZ(), [line("a", [0, 0], [0, 40]), line("r", [5, 0], [5, 20])]), disc, sweep(disc, ["a"], ["r"])], "S");
  check(`a rail stopping half way: refused - "${t.err}"`, !!t.err && /rail/i.test(t.err));
  const u = await after([sketch("p", XZ(), [line("a", [0, 0], [0, 40]), line("r", [5, 0], [10, 40])]), disc, sweep(disc, ["a"], ["r"], { scale: 2 })], "S");
  check(`a rail with an End size: refused - "${u.err}"`, !!u.err && /rail/i.test(u.err));
}
done();
