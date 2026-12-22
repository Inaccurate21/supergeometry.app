// Run: npx tsx tests/bearingSpline.test.ts
// The printed ball bearing (L113) and the spline shaft with its hub (L114), built by the kernel and measured:
// - bearing 8 × 30 × 10, clearance 0.3: three bodies (the balls one body, not one each); the rings are the tubes less the groove (a circle's segment
//   turned round the axis - Pappus), the balls n spheres; 5 asked: 5;
// - ISO 14 6×23×26: the shaft's section is the minor circle and 6 teeth (strips cut by the circles) × its length;
//   the hub's hole the same grown by the clearance;
// - numbers that can't be: refused, said why.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { bearingPlan, splineArea } from "../src/kernel/printGen";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const plane = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] } as const;
let k = 0;
const gen = (kind: string, extra: object) => ({ id: `g${++k}`, name: kind, type: "generator", kind, plane, ...extra }) as unknown as Feature;
const build = async (f: Feature) => {
  const r = await regenerate([f]);
  const p = await bodyProperties([f]);
  return { p, errors: r.errors.map((e) => e.message).join(" | ") };
};
const near = (a: number, b: number, tol = 1e-4) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
{
  const spec = { d: 8, D: 30, B: 10, c: 0.3, balls: 0 };
  const { p, errors } = await build(gen("bearing", { bore: 8, diameter: 30, width: 10, clearance: 0.3, count: 0 }));
  const { db, n, rp, g, groove: a } = bearingPlan(spec);
  // The groove's part in each ring: the circle's segment beyond g from its centre.
  const seg = a * a * Math.acos(g / a) - g * Math.sqrt(a * a - g * g);
  const xbar = ((2 / 3) * (a * a - g * g) ** 1.5) / seg;
  const inner = Math.PI * ((rp - g) ** 2 - 16) * 10 - 2 * Math.PI * (rp - xbar) * seg;
  const outer = Math.PI * (225 - (rp + g) ** 2) * 10 - 2 * Math.PI * (rp + xbar) * seg;
  const balls = n * (4 / 3) * Math.PI * (db / 2) ** 3;
  const v = p.map((x) => x.volume);
  check(`bearing 8 × 30 × 10: inner ring, outer ring, ${n} balls Ø ${db}`, !errors && p.length === 3 && near(v[0], inner) && near(v[1], outer) && near(v[2], balls), `${errors} ${v} vs ${inner}, ${outer}, ${balls}`);
  const r = await build(gen("bearing", { bore: 8, diameter: 30, width: 10, clearance: 0.3, count: 5 }));
  check("…5 balls asked: 5", !r.errors && near(r.p[2].volume, 5 * (4 / 3) * Math.PI * (db / 2) ** 3), `${r.errors} ${r.p[2]?.volume}`);
  const t = await build(gen("bearing", { bore: 20, diameter: 24, width: 10, clearance: 0.3 }));
  check("a bearing with no room for balls: refused, said", /Too little room/.test(t.errors), t.errors);
}
{
  const spec = { n: 6, d: 23, D: 26, b: 6, c: 0.2, length: 40, hubD: 40, hubL: 20 };
  const { p, errors } = await build(gen("spline", { splineSize: "6×23×26", clearance: 0.2, length: 40, hubD: 40, hubL: 20 }));
  const shaft = splineArea(spec) * 40;
  const hub = (Math.PI * 400 - splineArea(spec, 0.2)) * 20;
  check("spline 6×23×26 × 40: the minor circle and 6 teeth", !errors && near(p[0].volume, shaft), `${errors} ${p[0]?.volume} vs ${shaft}`);
  check("…its hub Ø 40 × 20, the hole 0.2 bigger all round", p.length === 2 && near(p[1].volume, hub), `${p[1]?.volume} vs ${hub}`);
  const own = await build(gen("spline", { teeth: 10, minorD: 16, majorD: 20, keyW: 2.5, clearance: 0.2, length: 30, hubL: 0 }));
  const want = splineArea({ n: 10, d: 16, D: 20, b: 2.5, c: 0, length: 30, hubD: 0, hubL: 0 }) * 30;
  check("own sizes 10 × 16 × 20, teeth 2.5, no hub: one body", !own.errors && own.p.length === 1 && near(own.p[0].volume, want), `${own.errors} ${own.p[0]?.volume} vs ${want}`);
  const wide = await build(gen("spline", { teeth: 12, minorD: 16, majorD: 20, keyW: 6, length: 30, hubL: 0 }));
  check("teeth too wide for their number: refused, said", /too wide/.test(wide.errors), wide.errors);
}
done();
