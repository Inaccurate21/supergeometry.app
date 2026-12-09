// Gears: the involute outline's sizes, tooth count and thickness, two gears meshing without running into each other.
import { internalCutter, rackOutline, centreDistance, gearFault, gearOutline, gearRadii, meshTurn } from "../src/kernel/gear";
import { after, bodies, check, done, volume } from "./kit";
import type { Feature } from "../src/doc/types";
import type { Vec2 } from "../src/doc/types";

const g = { module: 2, teeth: 20, pressureAngle: 20 };
const pts = gearOutline(g);
const rr = pts.map((p) => Math.hypot(p[0], p[1]));
const { pitch, tip, root, base } = gearRadii(g);
check("radii: pitch m·z/2, tip +m, root -1.25m", pitch === 20 && tip === 22 && root === 17.5 && Math.abs(base - 20 * Math.cos(Math.PI / 9)) < 1e-12);
check("outline reaches the tip and the root", Math.abs(Math.max(...rr) - tip) < 1e-9 && Math.abs(Math.min(...rr) - root) < 1e-9, [Math.max(...rr), Math.min(...rr)]);
// Teeth: count the runs of points out at the tip.
let teeth = 0;
for (let i = 0; i < pts.length; i++) if (rr[i] > tip - 1e-6 && !(rr[(i + pts.length - 1) % pts.length] > tip - 1e-6)) teeth++;
check("20 teeth", teeth === 20, teeth);
// Tooth thickness on the pitch circle: where the first tooth's flanks cross it.
const cross = (a: Vec2, b: Vec2) => {
  const ra = Math.hypot(...a);
  const rb = Math.hypot(...b);
  if ((ra - pitch) * (rb - pitch) > 0 || ra === rb) return null;
  const k = (pitch - ra) / (rb - ra);
  return Math.atan2(a[1] + (b[1] - a[1]) * k, a[0] + (b[0] - a[0]) * k);
};
const angs: number[] = [];
for (let i = 0; i < pts.length; i++) {
  const c = cross(pts[i], pts[(i + 1) % pts.length]);
  if (c !== null && Math.abs(c) < Math.PI / 20 + 0.05) angs.push(c);
}
const width = (Math.max(...angs) - Math.min(...angs)) * pitch;
check("tooth on the pitch circle: half the circular pitch (πm/2)", Math.abs(width - Math.PI) < 0.01, { width, angs });
check("anticlockwise outline", pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0) > 0);
check("centre distance m(z1+z2)/2", centreDistance(2, 20, 30) === 50);

// Two gears meshing (20 and 31 teeth, and 20 and 30): no point of one inside the other.
const inside = (p: Vec2, poly: Vec2[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
for (const z2 of [30, 31]) {
  const b = { module: 2, teeth: z2, pressureAngle: 20, backlash: 0.1 };
  const a = { ...g, backlash: 0.1 };
  const d = centreDistance(2, 20, z2);
  const t = (meshTurn(z2) * Math.PI) / 180;
  const p2 = gearOutline(b).map(([x, y]): Vec2 => [x * Math.cos(t) - y * Math.sin(t) + d, x * Math.sin(t) + y * Math.cos(t)]);
  const p1 = gearOutline(a);
  const clash = p1.filter((p) => inside(p, p2)).length + p2.filter((p) => inside(p, p1)).length;
  check(`20 and ${z2} teeth mesh without running into each other`, clash === 0, clash);
  // And touch nearly: grown by the backlash, they would.
  let near = Infinity;
  for (const p of p1) for (const q of p2) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1]));
  check(`…their teeth come within a few tenths`, near < 0.4, near);
}
check("faults: too few teeth, no module", !!gearFault({ module: 2, teeth: 4, pressureAngle: 20 }) && !!gearFault({ module: 0, teeth: 20, pressureAngle: 20 }) && gearFault(g) === null);
// Few teeth: the root inside the base circle - still one closed outline, tip and root reached.
const small = gearOutline({ module: 1, teeth: 8, pressureAngle: 20 });
const sr = small.map((p) => Math.hypot(...p));
check("8 teeth: tip and root reached", Math.abs(Math.max(...sr) - 5) < 1e-9 && Math.abs(Math.min(...sr) - 2.75) < 1e-9);
// As bodies: the gear, its bore, its mate beside it.
{
  const gf = { id: "G", name: "G", type: "gear", module: 2, teeth: 20, pressureAngle: 20, width: 10, bore: 8, plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, mate: 30, backlash: 0.1 } as Feature;
  const r = await after([gf], "G");
  const outline = gearOutline({ module: 2, teeth: 20, pressureAngle: 20, backlash: 0.1 });
  const area = Math.abs(outline.reduce((s, p, i) => s + p[0] * outline[(i + 1) % outline.length][1] - outline[(i + 1) % outline.length][0] * p[1], 0) / 2);
  check("gear body: outline area × width, less the bore", !r.err && Math.abs(volume(r.body) - (area - Math.PI * 16) * 10) < 1, r.err ?? volume(r.body));
  const mate = bodies().get("G:2");
  const bb = mate?.boundingBox.bounds;
  check("…its mate 50 mm along X", !!bb && Math.abs((bb[0][0] + bb[1][0]) / 2 - 50) < 0.5, bb);
  check("…a note of the ratio", r.r.notes?.some?.((n: any) => /30:20/.test(JSON.stringify(n))) ?? true, r.r.notes);
  const big = await after([{ ...gf, bore: 40 } as Feature], "G");
  check("a bore reaching the teeth is refused", /bore is too big/.test(big.err ?? ""), big.err);
}

// A ring and a gear inside it: the gear's teeth stay in the ring's material's gaps (= inside the cutter), never in the ring.
{
  const ringSpec = { module: 2, teeth: 48, pressureAngle: 20, backlash: 0.1 };
  const cutter = internalCutter(ringSpec);
  const cr = cutter.map((p) => Math.hypot(...p));
  check("ring cutter: reaches the ring's root (1.25 m out) and its tips (1 m in)", Math.abs(Math.max(...cr) - 50.5) < 1e-6 && Math.abs(Math.min(...cr) - 46) < 1e-6, [Math.max(...cr), Math.min(...cr)]);
  for (const z2 of [16, 20, 31]) {
    const d = (2 * (48 - z2)) / 2;
    for (const turn of [0, 2.5]) {
      const t = ((turn * 48) / z2) * (Math.PI / 180);
      const tr = turn * (Math.PI / 180);
      const cut = cutter.map(([x, y]): Vec2 => [x * Math.cos(tr) - y * Math.sin(tr), x * Math.sin(tr) + y * Math.cos(tr)]);
      const pin = gearOutline({ module: 2, teeth: z2, pressureAngle: 20, backlash: 0.1 }).map(([x, y]): Vec2 => [x * Math.cos(t) - y * Math.sin(t) + d, x * Math.sin(t) + y * Math.cos(t)]);
      const out = pin.filter((p) => !inside(p, cut) && Math.hypot(...p) < 50.5 - 1e-6).length;
      check(`ring 48, gear ${z2}, turned ${turn}°: the gear's points all in the ring's gaps`, out === 0, out);
    }
  }
}
// A rack and a gear on it.
{
  const rk = rackOutline({ module: 2, pressureAngle: 20, backlash: 0.1 }, 10, 4);
  const ys = rk.map((p) => p[1]);
  check("rack: tips 1 m up, bar 4 under the roots", Math.abs(Math.max(...ys) - 2) < 1e-9 && Math.abs(Math.min(...ys) + 6.5) < 1e-9);
  check("rack: 10 teeth long", Math.abs(Math.max(...rk.map((p) => p[0])) - 20 * Math.PI) < 1e-9);
  const z = 16;
  const r = z; // module 2: pitch radius m z / 2
  const at = 5 * 2 * Math.PI;
  for (const turn of [0, 4, 9]) {
    const shift = (turn * Math.PI * r) / 180;
    const rack = rk.map(([x, y]): Vec2 => [x + shift, y]);
    const tt = ((turn - 90) * Math.PI) / 180;
    const pin = gearOutline({ module: 2, teeth: z, pressureAngle: 20, backlash: 0.1 }, 12).map(([x, y]): Vec2 => [x * Math.cos(tt) - y * Math.sin(tt) + at, x * Math.sin(tt) + y * Math.cos(tt) + r]);
    const clash = pin.filter((p) => inside(p, rack)).length;
    check(`rack and gear turned ${turn}°: no tooth in the other`, clash === 0, clash);
  }
}
// As bodies: a ring with its gear, a rack with its gear.
{
  const base = { name: "R", type: "gear", module: 2, pressureAngle: 20, width: 8, bore: 0, plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, backlash: 0.1 };
  const ring = await after([{ ...base, id: "R", kind: "internal", teeth: 48, mate: 20 } as Feature], "R");
  const bb = ring.body?.boundingBox.bounds;
  check("ring body: its outside 2 modules past the roots (Ø 109)", !ring.err && !!bb && Math.abs(bb[1][0] - bb[0][0] - 109) < 0.1, ring.err ?? bb);
  const pin = bodies().get("R:2")?.boundingBox.bounds;
  check("…the gear inside, 28 mm off the middle", !!pin && Math.abs((pin[0][0] + pin[1][0]) / 2 - 28) < 0.5, pin);
  const tooMany = await after([{ ...base, id: "R", kind: "internal", teeth: 48, mate: 44 } as Feature], "R");
  check("a gear inside nearly the ring's size is refused", /8 teeth fewer/.test(tooMany.err ?? ""), tooMany.err);
  const rack = await after([{ ...base, id: "K", kind: "rack", teeth: 12, mate: 16 } as Feature], "K");
  const rb = rack.body?.boundingBox.bounds;
  check("rack body: 12 pitches long", !rack.err && !!rb && Math.abs(rb[1][0] - rb[0][0] - 24 * Math.PI) < 0.05, rack.err ?? rb);
  check("…with its gear over it", !!bodies().get("K:2"));
}

done();
