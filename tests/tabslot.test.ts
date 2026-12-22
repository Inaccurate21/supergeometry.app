// Run: npx tsx tests/tabslot.test.ts
// Tabs and slots: a shelf (A, standing up) reaching through a base (B). A keeps its tabs in the base, B gets a closed
// slot for each - the base stays whole round them; nothing left in both; with a clearance the slots are that much
// bigger.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyInterference, bodyProperties, regenerate } from "../src/kernel/engine";
import { jointPlan } from "../src/kernel/boxJoint";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const plate = (id: string, pts: number[][], z0: number, h: number): Feature[] => {
  const es = [{ id: `${id}p`, kind: "polyline", points: pts, closed: true }];
  return [
    { id: `${id}s`, name: `${id}s`, type: "sketch", plane: { origin: [0, 0, z0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es } as Feature,
    { id, name: id, type: "extrude", source: { kind: "profile", sketch: `${id}s`, regions: arrangement(es as any).regions.map(regionRef) }, distance: h, mode: "new" } as Feature,
  ];
};
// B: a base 100 × 40, 6 thick (z 0 to 6). A: a shelf 80 long (x 10 to 90), 5 thick (y 15 to 20), standing from z 0 to
// 50 - reaching down through the base. Overlap 80 × 5 × 6.
const base = [...plate("B", [[0, 0], [100, 0], [100, 40], [0, 40]], 0, 6), ...plate("A", [[10, 15], [90, 15], [90, 20], [10, 20]], 0, 50)];
const [VA, VB, OV] = [80 * 5 * 50, 100 * 40 * 6, 80 * 5 * 6];

const p = jointPlan([[10, 15, 0], [90, 20, 6]], [[10, 15, 0], [90, 20, 50]], 3, 0, 0, { width: 12 });
check("the plan: 3 tabs along x, each 12 wide, centred in thirds", p.u === 0 && p.keepA.length === 3 && p.keepA.every((q, i) => Math.abs(Math.min(...q.pts.map((x) => x[0])) - (10 + (i + 0.5) * 80 / 3 - 6)) < 1e-9 && Math.abs(Math.max(...q.pts.map((x) => x[0])) - Math.min(...q.pts.map((x) => x[0])) - 12) < 1e-9));
let bad = "";
try {
  jointPlan([[10, 15, 0], [90, 20, 6]], [[10, 15, 0], [90, 20, 50]], 3, 0, 0, { width: 30 });
} catch (e) {
  bad = (e as Error).message;
}
check("tabs wider than their share refused", /tab/.test(bad), bad);

const run = async (extra: object) => {
  const f = [...base, { id: "J", name: "J", type: "boxJoint", a: "A", b: "B", kind: "tabs", count: 3, clearance: 0, tabWidth: 12, ...extra } as Feature];
  const r = await regenerate(f);
  const props = await bodyProperties(f);
  const v = (id: string) => props.find((x) => x.id === id)?.volume ?? NaN;
  const clash = await bodyInterference(f, ["A", "B"]);
  return { errors: r.errors.map((e) => e.message).join(), a: v("A"), b: v("B"), clash: clash.reduce((s, c) => s + c.volume, 0) };
};
const near = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;
const TAB = 12 * 5 * 6;
const t = await run({});
check("built without an error", !t.errors, t.errors);
check("A keeps 3 tabs in the base, loses the rest of the overlap", near(t.a, VA - OV + 3 * TAB), `${t.a} vs ${VA - OV + 3 * TAB}`);
check("B loses only the three slots", near(t.b, VB - 3 * TAB), `${t.b} vs ${VB - 3 * TAB}`);
check("nothing left in both", t.clash < 1e-3, String(t.clash));
const c = await run({ clearance: 0.2 });
check("clearance 0.2: each slot 0.2 longer (0.1 each end), the tabs 0.2 shorter", near(c.b, VB - 3 * (12.2 * 5 * 6)) && near(c.a, VA - OV + 3 * (11.8 * 5 * 6)), `${c.a} ${c.b}`);
const odd = await run({ count: 1, tabWidth: 20 });
check("one tab in the middle", !odd.errors && near(odd.b, VB - 20 * 5 * 6), `${odd.errors} ${odd.b}`);
done();
