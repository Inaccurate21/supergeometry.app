// Run: npx tsx tests/gridbin.test.ts
// Bins and baseplates on the 42 mm grid, and the fit test (etap 3a), built by the kernel and measured against
// volumes worked out from the profiles (a ruled loft between rounded rectangles: Simpson's rule is exact):
// - a 1 × 1 baseplate, open: the plate less its pocket; 2 × 2: less 4 (they meet along sharp ridges);
// - with a 3 mm floor and magnets: the floor added, 4 magnet holes taken;
// - a 2 × 1 bin, 3 units, no lip: two feet, the walls up to 21 mm, the inside from the floor up; 41.5·2+42-... wide;
// - with the lip: as tall as 21 + 4.4, still one closed solid; with 3 compartments along X: more material;
// - magnets under its feet: 8 holes taken;
// - fit test 6 holes from 0.05 by 0.05: two bodies, the holes 8.1 ... 8.6 across taken from the bar;
// - numbers that can't be: refused, said why.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { BIN_R, FOOT, fitBar, fitHoles, MAGNET, PLATE_R, POCKET, profileVolume, roundedArea } from "../src/kernel/printGen";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const plane = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] } as const;
let n = 0;
const gen = (kind: string, extra: object) => ({ id: `g${++n}`, name: kind, type: "generator", kind, plane, ...extra }) as unknown as Feature;
const build = async (f: Feature) => {
  const r = await regenerate([f]);
  const p = await bodyProperties([f]);
  return { p, errors: r.errors.map((e) => e.message).join(" | ") };
};
const near = (a: number, b: number, tol = 1e-3) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const pocket = profileVolume(42, 42, POCKET, (s) => Math.max(0.4, PLATE_R - s));
const foot = profileVolume(41.5, 41.5, FOOT, (s) => Math.max(0.4, BIN_R - s));
const magnet = Math.PI * (MAGNET.d / 2) ** 2 * MAGNET.depth;
{
  const { p, errors } = await build(gen("baseplate", { cellsX: 1, cellsY: 1, floor: 0 }));
  const two = await build(gen("baseplate", { cellsX: 2, cellsY: 2, floor: 0 }));
  check("2 × 2 baseplate, open: the plate less 4 pockets (pockets that meet along the ridges)", !two.errors && near(two.p[0].volume, roundedArea(84, 84, 4) * 4.65 - 4 * pocket), `${two.errors} ${two.p[0]?.volume}`);
  const want = roundedArea(42, 42, 4) * 4.65 - pocket;
  check("1 × 1 baseplate, open: the plate less its pocket", !errors && near(p[0].volume, want), `${errors} ${p[0]?.volume} vs ${want}`);
  const bb = p[0].box;
  check("…42 × 42 × 4.65", near(bb[1][0] - bb[0][0], 42) && near(bb[1][2] - bb[0][2], 4.65), JSON.stringify(bb));
}
{
  const { p, errors } = await build(gen("baseplate", { cellsX: 2, cellsY: 1, floor: 3, magnets: true }));
  const want = roundedArea(84, 42, 4) * 7.65 - 2 * pocket - 8 * magnet;
  check("2 × 1 baseplate, floor 3, magnets: 2 pockets and 8 magnet holes taken", !errors && near(p[0].volume, want), `${errors} ${p[0]?.volume} vs ${want}`);
}
const binVol = (nx: number, ny: number, units: number, wall: number, floor: number) => {
  const w = 42 * nx - 0.5;
  const h = 42 * ny - 0.5;
  const top = units * 7;
  return nx * ny * foot + roundedArea(w, h, BIN_R) * (top - 4.75) - roundedArea(w - 2 * wall, h - 2 * wall, BIN_R - wall) * (top - 4.75 - floor);
};
let plain = 0;
{
  const { p, errors } = await build(gen("bin", { cellsX: 2, cellsY: 1, units: 3, thick: 1.2, floor: 1, lip: false }));
  plain = p[0]?.volume ?? 0;
  const want = binVol(2, 1, 3, 1.2, 1);
  check("2 × 1 bin, 3 units, no lip: feet, walls to 21, inside from the floor", !errors && near(plain, want), `${errors} ${plain} vs ${want}`);
  const bb = p[0].box;
  check("…83.5 × 41.5 × 21", near(bb[1][0] - bb[0][0], 83.5) && near(bb[1][1] - bb[0][1], 41.5) && near(bb[1][2] - bb[0][2], 21), JSON.stringify(bb));
}
{
  const { p, errors } = await build(gen("bin", { cellsX: 2, cellsY: 1, units: 3, thick: 1.2, floor: 1, lip: true }));
  const bb = p[0]?.box;
  check("…with the lip: 25.4 tall, more material, one body", !errors && p.length === 1 && near(bb[1][2] - bb[0][2], 25.4) && p[0].volume > plain, `${errors} ${JSON.stringify(bb)} ${p[0]?.volume}`);
  const d = await build(gen("bin", { cellsX: 2, cellsY: 1, units: 3, thick: 1.2, floor: 1, lip: false, divX: 3 }));
  const wallV = 2 * 1.2 * (41.5 - 2.4) * (21 - 4.75 - 1);
  check("…3 compartments along X: two walls across the inside", !d.errors && near(d.p[0].volume - plain, wallV, 2e-3), `${d.errors} ${d.p[0]?.volume - plain} vs ${wallV}`);
  const m = await build(gen("bin", { cellsX: 2, cellsY: 1, units: 3, thick: 1.2, floor: 1, lip: false, magnets: true }));
  check("…magnets under the feet: 8 holes", !m.errors && near(plain - m.p[0].volume, 8 * magnet), `${m.errors} ${plain - m.p[0]?.volume} vs ${8 * magnet}`);
}
{
  const spec = { d: 8, count: 6, from: 0.05, step: 0.05, thick: 5, peg: 12, square: false };
  const { p, errors } = await build(gen("fitTest", { diameter: 8, count: 6, clearance: 0.05, step: 0.05, thick: 5, length: 12 }));
  const { length, width } = fitBar(spec);
  const holes = fitHoles(spec);
  const k = Math.min(1.2, width / 6);
  const want = length * width * 5 - holes.reduce((a, h) => a + Math.PI * (h.across / 2) ** 2 * 5, 0) - k * k * 5;
  check("fit test: a bar with 6 holes 8.1 … 8.6 and its notch, and a peg Ø 8 × 12", !errors && p.length === 2 && near(p[0].volume, want) && near(p[1].volume, Math.PI * 16 * 12), `${errors} ${p.map((x) => x.volume)} vs ${want}`);
  check("…the holes", holes.map((h) => h.across).join(",") === "8.1,8.2,8.3,8.4,8.5,8.6", holes.map((h) => h.across));
}
{
  const a = await build(gen("bin", { cellsX: 1, cellsY: 1, units: 1, floor: 3, lip: true }));
  check("a bin too low for its floor and lip: refused, said", /too low/.test(a.errors), a.errors);
  const b = await build(gen("baseplate", { cellsX: 1, cellsY: 1, floor: 1, magnets: true }));
  check("magnets in a 1 mm floor: refused, said", /at least/.test(b.errors), b.errors);
}
done();
