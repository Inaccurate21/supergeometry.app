// Run: npx tsx tests/livinghinge.test.ts
// A living hinge: staggered rows of slots across a band of a plate - the ends left whole, rows offset half a step,
// the plate still one piece, and exactly the slots' volume gone.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { hingeFault, hingeSlots, type HingeSpec } from "../src/kernel/livingHinge";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

const spec: HingeSpec = { length: 60, width: 20, slot: 15, bridge: 3, pitch: 2, kerf: 0.5 };
const slots = hingeSlots(spec);
const rows = [...new Set(slots.map((q) => q.v))].sort((a, b) => a - b);
check("ten rows 2 apart, centred on the band", rows.length === 10 && Math.abs(rows[0] + 9) < 1e-9 && Math.abs(rows[9] - 9) < 1e-9, rows.join(" "));
check("every slot a bridge short of the band's ends", slots.every((q) => q.u0 >= -27 - 1e-9 && q.u1 <= 27 + 1e-9));
check("a bridge between slots in a row", rows.every((v) => {
  const r = slots.filter((q) => q.v === v).sort((a, b) => a.u0 - b.u0);
  return r.every((q, i) => i === 0 || q.u0 - r[i - 1].u1 >= 3 - 1e-9);
}));
const mids = (v: number) => slots.filter((q) => q.v === v && q.u1 - q.u0 > 14.9).map((q) => (q.u0 + q.u1) / 2);
check("rows offset half a step (9 mm) from the next", mids(rows[0]).every((m) => mids(rows[1]).some((n) => Math.abs(Math.abs(m - n) - 9) < 1e-9)), `${mids(rows[0])} | ${mids(rows[1])}`);
check("slots longer than the band: told", /longer than the band/.test(hingeFault({ ...spec, slot: 58 }) ?? ""));

setOC(await (opencascade as unknown as () => Promise<any>)());
const es = [{ id: "p", kind: "polyline", points: [[-30, -20], [30, -20], [30, 20], [-30, 20]], closed: true }];
const f: Feature[] = [
  { id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es } as Feature,
  { id: "A", name: "A", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(es as any).regions.map(regionRef) }, distance: 3, mode: "new" } as Feature,
  { id: "H", name: "H", type: "livingHinge", body: "A", plane: { origin: [0, 0, 3], xDir: [1, 0, 0], normal: [0, 0, 1] }, ...spec } as Feature,
];
const r = await regenerate(f);
check("cut into the plate without an error, still one piece", !r.errors.length && r.bodies.length === 1, r.errors.map((e) => e.message).join());
const [p] = await bodyProperties(f);
const gone = slots.reduce((s, q) => s + (q.u1 - q.u0), 0) * 0.5 * 3;
check("exactly the slots' volume gone", Math.abs(60 * 40 * 3 - p.volume - gone) < 0.05, `${60 * 40 * 3 - p.volume} vs ${gone}`);
done();
