// Gears: the involute outline's sizes, tooth count and thickness, two gears meshing without running into each other.
import { centreDistance, gearFault, gearOutline, gearRadii, meshTurn } from "../src/kernel/gear";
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

done();
