// Run: npx tsx tests/tenon.test.ts
// Mortise and tenon: a rail reaching into a stile keeps a tenon in the middle of its thickness, with shoulders; the
// stile gets the mortise. Through or blind, square or round-ended (routed), nothing left in both.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyInterference, bodyProperties, regenerate } from "../src/kernel/engine";
import { tenonPlan } from "../src/kernel/boxJoint";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const plate = (id: string, pts: number[][]): Feature[] => {
  const es = [{ id: `${id}p`, kind: "polyline", points: pts, closed: true }];
  return [
    { id: `${id}s`, name: `${id}s`, type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es } as Feature,
    { id, name: id, type: "extrude", source: { kind: "profile", sketch: `${id}s`, regions: arrangement(es as any).regions.map(regionRef) }, distance: 30, mode: "new" } as Feature,
  ];
};
// Stile B: 100 long (x), 20 thick (y), 30 tall (z). Rail A: 20 thick (x 40..60), running off along +y, reaching through B.
const base = [...plate("A", [[40, 0], [60, 0], [60, 80], [40, 80]]), ...plate("B", [[0, 0], [100, 0], [100, 20], [0, 20]])];
const [VA, VB, OV] = [20 * 80 * 30, 100 * 20 * 30, 20 * 20 * 30];

const p = tenonPlan([[40, 0, 0], [60, 20, 30]], [[40, 0, 0], [60, 80, 30]], [[0, 0, 0], [100, 20, 30]], {}, 0);
check("the plan: in along y, thickness across x, width along z", p.v === 1 && p.w === 0 && p.u === 2, [p.u, p.v, p.w]);
check("…a third of the thickness, an eighth shoulders, through", Math.abs(p.thick - 20 / 3) < 1e-9 && Math.abs(p.width - 22.5) < 1e-9 && p.through, p);
let bad = "";
try {
  tenonPlan([[40, 0, 0], [60, 20, 30]], [[40, 0, 0], [60, 80, 30]], [[0, 0, 0], [100, 20, 30]], { shoulder: 16 }, 0);
} catch (e) {
  bad = (e as Error).message;
}
check("shoulders past the middle: told", /shoulders/.test(bad), bad);

const run = async (extra: object) => {
  const f = [...base, { id: "J", name: "J", type: "boxJoint", a: "A", b: "B", kind: "tenon", count: 1, clearance: 0, ...extra } as Feature];
  const r = await regenerate(f);
  const props = await bodyProperties(f);
  const v = (id: string) => props.find((x) => x.id === id)?.volume ?? NaN;
  const clash = await bodyInterference(f, ["A", "B"]);
  return { errors: r.errors.map((e) => e.message).join(), a: v("A"), b: v("B"), clash: clash.reduce((s, c) => s + c.volume, 0) };
};
const near = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;
const T = 20 / 3;
const W = 22.5;
const t = await run({});
check("through: built", !t.errors, t.errors);
check("…the rail keeps the tenon, the stile loses it", near(t.a, VA - OV + T * W * 20) && near(t.b, VB - T * W * 20), `${t.a} ${t.b}`);
check("…nothing left in both", t.clash < 1e-3, String(t.clash));
const bl = await run({ depth: 12 });
check("blind, 12 deep: the tenon and its mortise 12 deep", !bl.errors && near(bl.a, VA - OV + T * W * 12) && near(bl.b, VB - T * W * 12) && bl.clash < 1e-3, `${bl.errors} ${bl.a} ${bl.b}`);
const rd = await run({ tenonThick: 6, shoulder: 5, rounded: true });
const area = 14 * 6 + Math.PI * 9;
check("round ends (routed), 6 thick, 20 wide: its section a slot", !rd.errors && near(rd.b, VB - area * 20, 0.5) && near(rd.a, VA - OV + area * 20, 0.5) && rd.clash < 1e-3, `${rd.errors} ${rd.a} ${rd.b} want ${VB - area * 20}`);
const cl = await run({ tenonThick: 6, shoulder: 5, clearance: 0.2 });
check("clearance 0.2: the mortise 0.2 bigger each way than the tenon", !cl.errors && near(VB - cl.b, 20.2 * 6.2 * 20, 0.1) && near(cl.a - (VA - OV), 19.8 * 5.8 * 20, 0.1), `${VB - cl.b} ${cl.a - (VA - OV)}`);
done();
