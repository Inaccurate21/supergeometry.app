// Run: npx tsx tests/gears3.test.ts
// Helical, bevel and worm gears: their sizes by the formulas, and the parts from the engine - a helical gear holds
// a spur's volume (the same outline, only turned up its width), a bevel pair meets at its apex without running
// into itself, a worm and its wheel at the centre distance.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bevelSizes, helicalTwist, wormSizes } from "../src/kernel/gear";
import { bodyInterference, bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

check("helical: 20 teeth m2, 10 wide at 20°: twist = 10·tan20°/20 rad", Math.abs(helicalTwist(2, 20, 10, 20) - (10 * Math.tan((20 * Math.PI) / 180)) / 20) < 1e-12);
const b = bevelSizes(2, 20, 40);
check("bevel 20:40: pitch cones add up to 90°, tan δ1 = 20/40", Math.abs(b.delta1 + b.delta2 - Math.PI / 2) < 1e-12 && Math.abs(Math.tan(b.delta1) - 0.5) < 1e-12);
check("…cone distance √(r1² + r2²) = 44.72", Math.abs(b.cone - Math.hypot(20, 40)) < 1e-9);
const w = wormSizes(2, 1, 10, 30);
check("worm m2, 1 start, q 10, wheel 30: Ø20, lead 2π, centres 40", Math.abs(w.d1 - 20) < 1e-12 && Math.abs(w.lead - 2 * Math.PI) < 1e-12 && Math.abs(w.centres - 40) < 1e-12);
check("…lead angle atan(1/10) = 5.71°", Math.abs((w.gamma * 180) / Math.PI - 5.7106) < 1e-3);

setOC(await (opencascade as unknown as () => Promise<any>)());
const plane = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const gear = (extra: object): Feature[] => [{ id: "G", name: "G", type: "gear", module: 2, teeth: 20, pressureAngle: 20, width: 10, bore: 6, plane, ...extra } as Feature];
const vol = async (f: Feature[], id = "G") => (await bodyProperties(f)).find((p) => p.id === id)?.volume ?? NaN;

const spur = await vol(gear({}));
const hel = gear({ helix: 20, mate: 30 });
const rh = await regenerate(hel);
check("helical pair: made, no error", !rh.errors.length && rh.bodies.length === 2, rh.errors.map((e) => e.message).join());
check("…the helical gear holds the spur's volume", Math.abs((await vol(hel)) - spur) / spur < 0.01, `${(await vol(hel)).toFixed(1)} vs ${spur.toFixed(1)}`);
const clashH = await bodyInterference(hel);
check("…the pair does not run into itself", clashH.reduce((s, c) => s + c.volume, 0) < 0.02 * spur, String(clashH.map((c) => c.volume)));

const bev = gear({ kind: "bevel", mate: 30, width: 8 });
const rb = await regenerate(bev);
check("bevel pair: made, no error", !rb.errors.length && rb.bodies.length === 2, rb.errors.map((e) => e.message).join());
const clashB = await bodyInterference(bev);
check("…they mesh without running into each other", clashB.reduce((s, c) => s + c.volume, 0) < 3, String(clashB.map((c) => c.volume.toFixed(2))));
check("…the second gear's axis lies along X (its box long in Y and Z, thin in X)", (() => {
  const g2 = rb.bodies.find((x) => x.id === "G:2")!;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < g2.positions.length; i += 3) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], g2.positions[i + k])), (hi[k] = Math.max(hi[k], g2.positions[i + k]));
  return hi[0] - lo[0] < 12 && hi[1] - lo[1] > 50 && hi[2] - lo[2] > 50;
})());

const worm = gear({ kind: "worm", teeth: 30, starts: 1, q: 10, width: 12, bore: 6 });
const rw = await regenerate(worm);
check("worm and wheel: made, no error", !rw.errors.length && rw.bodies.length === 2, rw.errors.map((e) => e.message).join());
const ww = rw.bodies.find((x) => x.id === "G:2")!;
let minX = Infinity, maxX = -Infinity;
for (let i = 0; i < ww.positions.length; i += 3) (minX = Math.min(minX, ww.positions[i])), (maxX = Math.max(maxX, ww.positions[i]));
check("…the worm at the centre distance (its middle at x = 40, tips Ø24)", Math.abs((minX + maxX) / 2 - 40) < 0.1 && Math.abs(maxX - minX - 24) < 0.2, `${minX.toFixed(2)}..${maxX.toFixed(2)}`);
const clashW = await bodyInterference(worm);
check("…worm and wheel barely touch where they mesh", clashW.reduce((s, c) => s + c.volume, 0) < 20, String(clashW.map((c) => c.volume.toFixed(2))));
done();
