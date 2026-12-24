// Run: npx tsx tests/wrapcone24.test.ts - Wrap & Emboss on a cone (24.12): a flat sketch laid on a cone as the cone
// unrolls flat (a slice of a disc, no stretching), so its size is kept, then raised from it or sunk into it.
// The cone: a circle r 30 pulled up 40 mm tapering to r 20 (the side leans in 10 over 40). The sketch: a 10 x 10
// square on the plane x = 30 (along the axis), across -5..5, up 15..25 - centred at 20 mm up.
import { after, check, done, profile, rect, sketch, XY } from "./kit";
import { measureVolume } from "replicad";
import { debugBodies, regenerate } from "../src/kernel/engine";
import { healthOf, isHealthy } from "../src/kernel/repair";
import type { Feature, PlaneDef, SketchEntity } from "../src/doc/types";
import { query } from "../src/kernel/engine";
import { wrappedRuns } from "../src/production/rotaryWrap";
import { rotaryRuns } from "../src/tools/cncTools";
import { entityPolylines } from "../src/sketch/curves";
import type { RotaryFace } from "../src/kernel/unroll";

const baseEs = [{ id: "c", kind: "circle", center: [0, 0], radius: 30 }];
const cone: Feature[] = [sketch("cs", XY(0), baseEs), { id: "K", name: "Cone", type: "extrude", source: profile("cs", baseEs), distance: 40, taper: 2 / 3, mode: "new" } as Feature];
const r0 = await regenerate(cone);
const side = debugBodies().get("K")?.faces.find((f: any) => f.geomType === "CONE");
check("the tapered post builds, its side a cone", !r0.errors.length && !!side, JSON.stringify(r0.errors));
const plain = (debugBodies().get("K") as any)?.clone();
const v0 = (Math.PI * 40 * (30 * 30 + 30 * 20 + 20 * 20)) / 3;
const round = { body: "K", center: side?.center.toTuple?.() ?? [0, 0, 20], normal: side?.normalAt().toTuple(), area: side ? (side as any).area ?? 0 : 0 } as any;
const plane: PlaneDef = { origin: [30, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] };
const sq = [rect("q", -5, 15, 5, 25)];
const wrapOf = (es: any[], h: number) => [...cone, sketch("ws", plane, es), { id: "W", name: "W", type: "wrap", source: profile("ws", es), face: round, height: h } as Feature];

// The cone's own measures: leaning in by atan(10/40); at height z its radius is 30 - z/4. Up the slope (s mm) is
// z = s·cos(a). The square's middle (20 mm up) is 25 mm out; unrolled, that point is R = 25/sin(a) from the tip.
const a = Math.atan2(10, 40);
const sin = Math.sin(a), cos = Math.cos(a);
const Rm = 25 / sin;
// A thin layer h thick over the patch: h·area + h²/2 · ∫ (curvature round) dA, the curvature round cos(a)/radius (none
// along the slope) - the patch unrolled is the square itself, so area 100 and the integral is over the square: at
// (x across, y up the slope from the middle) the unrolled distance from the tip is |(x, Rm - y)|, the radius that × sin.
const layer = (h: number) => {
  let I = 0;
  const N = 200;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x = -5 + (i + 0.5) * (10 / N), y = -5 + (j + 0.5) * (10 / N);
    I += cos / (Math.hypot(x, Rm - y) * sin) * (10 / N) ** 2;
  }
  return 100 * h + (h * h / 2) * I * Math.sign(h);
};
for (const h of [1, -1]) {
  const got = await after(wrapOf(sq, h), "K");
  const dv = got.body ? measureVolume(got.body) - v0 : NaN;
  const want = h > 0 ? layer(1) : -(100 - (1 / 2) * (layer(1) - 100) * 2 / 1);
  // (Sunk: the layer inside, h²/2 · ∫ curvature taken off rather than added.)
  const wantIn = -(100 * 1 - (layer(1) - 100));
  const w = h > 0 ? want : wantIn;
  check(`${h > 0 ? "raised" : "sunk"} 1 mm: the square's 100 mm² (unrolled, not stretched) × 1, the curve's share besides: ${w.toFixed(3)} mm³`, !got.err && Math.abs(dv - w) < 0.02, got.err ?? `${dv.toFixed(4)} (want ${w.toFixed(4)})`);
  check(`  ...one body, sound`, !!got.body && isHealthy(healthOf(got.body)), got.err ?? "");
  if (got.body && h > 0 && plain) {
    // The raised square alone (the body less the plain cone): symmetric across the side the sketch faces, ±5 across on
    // the cone and, its sides standing square to the cone, a little wider 1 mm out - 5·(24+1)/24 at most (my first
    // bound, 5, forgot that), and up the slope its 10 mm is 10·cos(a) = 9.70 up, centred at
    // 20 - give or take the unrolled circle's bend at the corners (its bottom edge sags, top edge rises, by
    // 5²/(2·Rm)·cos(a) = 0.12).
    const bump = (got.body as any).cut(plain);
    const bb = bump.boundingBox.bounds;
    const zLo = 20 - 5 * cos, zHi = 20 + 5 * cos;
    check("  ...the raised square: centred across, ±5 on the cone (wider 1 mm out), 9.70 up the side about 20 mm up", Math.abs(bb[0][1] + bb[1][1]) < 1e-3 && bb[1][1] <= (5 * 25) / 23.75 && bb[1][1] > 4.5 && Math.abs(bb[0][2] - zLo) < 0.4 && Math.abs(bb[1][2] - zHi) < 0.4, JSON.stringify(bb));
  }
}
// The square's lengths: its middle height round the cone. On the cone at 20 mm up (radius 25) the square's middle line
// runs 10 mm round - 10/25 radians - and its upright middle 10 mm up the slope. Its face on the cone, measured.
{
  const got = await after(wrapOf(sq, 1), "K");
  const top = got.body?.faces.filter((f: any) => f.geomType === "CONE" || f.geomType === "BSPLINE_SURFACE" || f.geomType === "OFFSET_SURFACE");
  check("the raised square's faces are made", !!top && top.length >= 2, String(top?.length));
}
// Past the tip / off the cone: said.
const off = await after(wrapOf([rect("q", -5, 60, 5, 70)], 1), "K");
check("a square above the cone's top: said it is off the cone", !!off.err && /off the cone|past its end|tip/.test(off.err), off.err);

// The laser's rotary on the cone: the square drawn round it (not cut) lands where Wrap lays it. The rotary sees a cone
// as [distance from the tip along the side, angle round]: the square's 10 mm up the slope is 10 along the side, and its
// middle line (at 25 mm radius) 10 mm round is 10/25 rad. Checked against Wrap's own sunk square on the face.
{
  const r = (await query(cone, "rotary", { face: round })) as RotaryFace;
  check("the rotary takes the cone (its frame comes with it)", r?.kind === "cone" && !!r.cone, r?.kind);
  const lines = sq.flatMap((e) => entityPolylines(e as SketchEntity));
  const drawn = r ? wrappedRuns(r, plane, lines) : null;
  check("…the square drawn round it is laid on it", !!drawn && drawn.length > 0);
  if (drawn) {
    const xs = drawn.flat().map((p) => p[0]), ys = drawn.flat().map((p) => p[1]);
    // Along the side, counted from the narrow end (the top, radius 20: 20/sin(a) from the tip): the unrolled square's
    // near edge's middle Rm - 5 from the tip, its far corners |(5, Rm + 5)|.
    const top = 20 / sin;
    check("…along the side: from Rm - 5 to the far corners' |(5, Rm + 5)| from the tip", Math.abs(Math.min(...xs) - (Rm - 5 - top)) < 1e-3 && Math.abs(Math.max(...xs) - (Math.hypot(5, Rm + 5) - top)) < 1e-6, [Math.min(...xs), Math.max(...xs), Rm - 5 - top, Math.hypot(5, Rm + 5) - top]);
    // Round: the widest is the far edge from the tip (the bottom, radius further out ... the unrolled square's corners
    // at |(±5, Rm + 5)|): its angle 2·atan(5/(Rm+5))/sin(a) - the corner farthest round.
    const wide = (2 * Math.atan2(5, Rm - 5)) / sin;
    check("…round it: as wide as the unrolled square's corners make it", Math.abs(Math.max(...ys) - Math.min(...ys) - wide) < 1e-6, [Math.max(...ys) - Math.min(...ys), wide]);
    const mm = rotaryRuns({ ...r, edges: drawn }, 50);
    check("…the rotary's flat drawing comes out", mm.length > 0);
    const wrap = { id: "W", name: "W", type: "wrap", source: profile("ws", sq), face: round, height: -0.5 } as unknown as Feature;
    const fs = [...cone, sketch("ws", plane, sq), wrap];
    const res = await after(fs, "K");
    const rw = (await query(fs, "rotary", { face: round })) as RotaryFace;
    const lo = Math.min(...xs), hi = Math.max(...xs);
    const inner = rw?.edges.filter((l) => l.every(([x]) => x > lo - 1 && x < hi + 1)).flat() ?? [];
    // (The square lies across the cone's seam, angle 0 = 2π: the face's edges there read near 0 and near 2π - each
    // brought round to the drawn square's turn.)
    const ym = (Math.min(...ys) + Math.max(...ys)) / 2;
    const iy = inner.map((p) => p[1] + 2 * Math.PI * Math.round((ym - p[1]) / (2 * Math.PI)));
    check("Wrap's sunk square on the cone: where the drawn one lands", !res.err && inner.length > 0 && Math.abs(Math.min(...iy) - Math.min(...ys)) < 1e-3 && Math.abs(Math.max(...iy) - Math.max(...ys)) < 1e-3, [res.err, Math.min(...iy), Math.max(...iy), Math.min(...ys), Math.max(...ys)]);
  }
}
done();
