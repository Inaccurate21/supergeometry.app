// Run: npx tsx tests/sweeptaper.test.ts
// A sweep with a taper, any shape: a 10×6 rectangle along a path straight up 20 then round a quarter of radius 10,
// its sides leaning out 5°: its outline moved out by the run times tan 5° all the way, sharp corners kept - the
// volume the integral of (10 + 2·s·t)(6 + 2·s·t) along the run s. Leaning in, smaller by the same rule. A ring (a
// rectangle with a round hole): the hole closes in as the outline grows. Too much taper in, and with a twist: refused.
import type { Feature, SketchEntity } from "../src/doc/types";
import { after, check, circle, done, health, line, poly, sketch, XY, XZ } from "./kit";
import { arrangement, regionRef } from "../src/sketch/regions";
import { measureVolume } from "../src/kernel/ocFree";

const regions = (sk: Feature) => arrangement((sk as { entities: never }).entities).regions.map(regionRef);
const H = Math.SQRT1_2;
const path = sketch("p", XZ(), [line("a", [0, 0], [0, 20]), { id: "b", kind: "arc", a: [0, 20], m: [10 - 10 * H, 20 + 10 * H], b: [10, 30] } as SketchEntity]);
const L = 20 + (Math.PI / 2) * 10;
const sweep = (src: Feature, extra: Record<string, unknown> = {}, pick?: (r: ReturnType<typeof regions>) => ReturnType<typeof regions>): Feature =>
  ({ id: "S", name: "S", type: "sweep", source: { kind: "profile", sketch: src.id, regions: pick ? pick(regions(src)) : regions(src) }, path: { kind: "sketch", sketch: "p", entities: ["a", "b"] }, mode: "new", ...extra }) as Feature;
const along = (area: (o: number) => number, deg: number) => {
  const t = Math.tan((deg * Math.PI) / 180);
  let v = 0;
  const n = 4000;
  for (let i = 0; i < n; i++) v += area(((i + 0.5) / n) * L * t) * (L / n);
  return v;
};
const rect = sketch("q", XY(), [poly("r", [[-5, -3], [5, -3], [5, 3], [-5, 3]])]);
for (const deg of [5, -3]) {
  const t0 = performance.now();
  const s = await after([path, rect, sweep(rect, { taper: deg })], "S");
  const v = s.body ? measureVolume(s.body) : 0;
  const want = along((o) => (10 + 2 * o) * (6 + 2 * o), deg);
  check(`a rectangle along a line and an arc, ${deg > 0 ? "leaning out" : "leaning in"} ${Math.abs(deg)}°: ${v.toFixed(2)} mm³ of ${want.toFixed(2)} (within 0.1%), one sound solid`, !s.err && Math.abs(v - want) < want * 1e-3 && health(s.body!).healthy, `${s.err ?? ""} ${Math.round(performance.now() - t0)} ms`);
}
{
  // Sharp corners kept: the end, square to the path at (10, 0, 30) facing +X, 10 + 2·L·tan 5° (along Z) by 6 + 2·L·tan 5° (along Y).
  const s = await after([path, rect, sweep(rect, { taper: 5 })], "S");
  const o = L * Math.tan((5 * Math.PI) / 180);
  const [lo, hi] = s.body!.boundingBox.bounds;
  check(`its end ${(hi[1] - lo[1]).toFixed(3)} across in Y (the 6 side, now ${(6 + 2 * o).toFixed(3)}) - its corners sharp`, Math.abs(hi[1] - lo[1] - (6 + 2 * o)) < 1e-3, [lo, hi]);
}
{
  const ring = sketch("q", XY(), [poly("r", [[-5, -3], [5, -3], [5, 3], [-5, 3]]), circle("h", 0, 0, 2)]);
  const s = await after([path, ring, sweep(ring, { taper: 2 }, (r) => r.filter((x) => x.a > 20 && x.a < 50))], "S");
  const v = s.body ? measureVolume(s.body) : 0;
  const want = along((o) => (10 + 2 * o) * (6 + 2 * o) - Math.PI * (2 - o) ** 2, 2);
  check(`a rectangle with a hole, leaning out 2°: the hole closing in - ${v.toFixed(2)} of ${want.toFixed(2)} (within 0.2%)`, !s.err && Math.abs(v - want) < want * 2e-3 && health(s.body!).healthy, s.err);
}
{
  // Straight up a line (not made as a plain extrusion then): a frustum of rectangles.
  const up = sketch("p", XZ(), [line("a", [0, 0], [0, 20])]);
  const s = await after([up, rect, { ...sweep(rect, { taper: 5 }), path: { kind: "sketch", sketch: "p", entities: ["a"] } } as Feature], "S");
  const t = Math.tan((5 * Math.PI) / 180);
  let want = 0;
  for (let i = 0; i < 4000; i++) {
    const o = ((i + 0.5) / 4000) * 20 * t;
    want += (10 + 2 * o) * (6 + 2 * o) * (20 / 4000);
  }
  const v = s.body ? measureVolume(s.body) : 0;
  check(`straight up 20, leaning out 5°: ${v.toFixed(2)} of ${want.toFixed(2)} (within 0.1%)`, !s.err && Math.abs(v - want) < want * 1e-3, s.err);
}
{
  const s = await after([path, rect, sweep(rect, { taper: -20 })], "S");
  check(`leaning in so far the 6 side closes up: refused - "${s.err}"`, !!s.err && /taper/i.test(s.err));
  const t = await after([path, rect, sweep(rect, { taper: 5, twist: 30 })], "S");
  check(`a taper with a twist: refused - "${t.err}"`, !!t.err && /taper/i.test(t.err));
}
done();
