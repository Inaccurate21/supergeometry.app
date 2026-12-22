// Run: npx tsx tests/cycloLantern.test.ts
// L112 gear kinds, built by the kernel and measured:
// - cycloidal drive 12 pins on Ø 60, pins Ø 6, eccentricity 1.5: the disc is its outline (11 lobes, worked out here
//   for pins grown by the 0.15 clearance) × 6 less the bore and 6 output holes; the housing a ring round the pin circle with 12 half-pins standing out;
// - the disc and the housing do not overlap (at rest);
// - lantern gear 24 : 8 at pitch 8: the gear is the pin-swept outline × width; the pinion two discs, a hub, 8 pins;
//   the two never overlap;
// - crown wheel 24 pegs and an 8-pin pinion across it (one disc, at the far end): the crown's disc and pegs, the
//   two not overlapping; too tall pegs refused, said why;
// - numbers that can't be: refused.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { cycloidOutline, lanternGearOutline, lanternSizes, polyArea } from "../src/kernel/printGen";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const plane = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] } as const;
let k = 0;
const gen = (kind: string, extra: object) => ({ id: `g${++k}`, name: kind, type: "generator", kind, plane, ...extra }) as unknown as Feature;
const build = async (fs: Feature[]) => {
  const r = await regenerate(fs);
  const p = await bodyProperties(fs);
  return { p, errors: r.errors.map((e) => e.message).join(" | ") };
};
const near = (a: number, b: number, tol = 1e-4) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
// The volume two bodies share: an intersect step with the second kept as a tool.
const shared = async (f: Feature, a: string, b: string) => {
  const x = { id: `X${++k}`, name: "x", type: "boolean", op: "intersect", target: a, tools: [b], keepTools: true } as unknown as Feature;
  const r = await build([f, x]);
  // (Nothing shared: the step says the result is empty.)
  if (/result is empty/.test(r.errors)) return { v: 0, errors: "" };
  return { v: r.p.find((q) => q.id === a)?.volume ?? 0, errors: r.errors };
};
{
  const c = { N: 12, R: 30, rp: 3, e: 1.5 };
  const f = gen("cycloDrive", { count: 12, diameter: 60, pin: 6, ecc: 1.5, thick: 6, bore: 16, outCount: 6, outPin: 5, outR: 16, wall: 4, clearance: 0.15 });
  const { p, errors } = await build([f]);
  const disc = Math.abs(polyArea(cycloidOutline({ ...c, rp: 3.15 }))) * 6 - Math.PI * 64 * 6 - 6 * Math.PI * 4 ** 2 * 6;
  // Each pin's half outside the circle R: the pin less the lens it shares with the circle.
  const R = 30;
  const r = 3;
  const a1 = Math.acos((R * R + R * R - r * r) / (2 * R * R));
  const a2 = Math.acos((r * r + R * R - R * R) / (2 * r * R));
  const lensArea = R * R * a1 + r * r * a2 - 0.5 * Math.sqrt((-R + r + R) * (R + r - R) * (R - r + R) * (R + r + R));
  const housing = (Math.PI * (37 ** 2 - 30 ** 2) + 12 * (Math.PI * r * r - (Math.PI * r * r - lensArea))) * 6;
  check("cycloidal disc: 11 lobes × 6, less the bore and 6 output holes", !errors && p.length === 2 && near(p[0].volume, disc), `${errors} ${p[0]?.volume} vs ${disc}`);
  check("…the housing: a ring Ø 74 round the pin circle, 12 half-pins standing out of it", near(p[1].volume, housing), `${p[1]?.volume} vs ${housing}`);
  const s = await shared(f, f.id, `${f.id}:2`);
  check("…the disc and the housing do not overlap", !s.errors && s.v < 1e-6, `${s.errors} ${s.v}`);
  const bad = await build([gen("cycloDrive", { count: 12, diameter: 60, pin: 6, ecc: 4, thick: 6, bore: 16, outCount: 0, wall: 4 })]);
  check("an eccentricity too big for the pins: refused, said", /crosses itself|too big/.test(bad.errors), bad.errors);
}
{
  const spec = { n: 8, z: 24, p: 8, dp: 3, c: 0.2 };
  const f = gen("lantern", { count: 8, teeth: 24, pitch: 8, pin: 3, width: 8, thick: 2, bore: 0, clearance: 0.2 });
  const { p, errors } = await build([f]);
  const gear = Math.abs(polyArea(lanternGearOutline(spec))) * 8;
  const { Rp } = lanternSizes(spec);
  const Rd = Rp + 1.5 + 1.5;
  const rh = Math.min(Rp - 1.5 - 0.8, lanternSizes(spec).C - lanternSizes(spec).Ra - 0.5);
  const pinion = Math.PI * rh * rh * 12 + 2 * Math.PI * (Rd * Rd - rh * rh) * 2 + 8 * Math.PI * 1.5 ** 2 * 8;
  check("lantern gear 24 : 8: the gear is its pin-swept outline × 8", !errors && near(p[0].volume, gear), `${errors} ${p[0]?.volume} vs ${gear}`);
  check("…the pinion: two discs, a hub and 8 pins", near(p[1].volume, pinion, 1e-3), `${p[1]?.volume} vs ${pinion}`);
  const s = await shared(f, f.id, `${f.id}:2`);
  check("…the gear and the pinion do not overlap", !s.errors && s.v < 1e-6, `${s.errors} ${s.v}`);
}
{
  const f = gen("crown", { count: 8, teeth: 24, pitch: 8, pin: 3, width: 8, thick: 4, depth: 3, bore: 0, clearance: 0.2 });
  const { p, errors } = await build([f]);
  const { Rg } = lanternSizes({ n: 8, z: 24, p: 8, dp: 3, c: 0.2 });
  const crown = Math.PI * (Rg + 1.5 + 1) ** 2 * 4 + 24 * Math.PI * 1.5 ** 2 * 3;
  check("crown wheel: a disc and 24 pegs 3 tall; the pinion across it", !errors && p.length === 2 && near(p[0].volume, crown, 1e-3), `${errors} ${p[0]?.volume} vs ${crown}`);
  const tall = await build([gen("crown", { count: 8, teeth: 24, pitch: 8, pin: 3, width: 8, thick: 4, depth: 12, bore: 0, clearance: 0.2 })]);
  check("pegs too tall: refused, said", /hit the pegs/.test(tall.errors), tall.errors);
  const s = await shared(f, f.id, `${f.id}:2`);
  check("…the crown and the pinion do not overlap", !s.errors && s.v < 1e-6, `${s.errors} ${s.v}`);
}
{
  const a = await build([gen("lantern", { count: 8, teeth: 24, pitch: 8, pin: 7, width: 8 })]);
  check("pins too thick for the pitch: refused, said", /thinner/.test(a.errors), a.errors);
}
done();
