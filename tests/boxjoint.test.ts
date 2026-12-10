// Run: npx tsx tests/boxjoint.test.ts
// Finger and dovetail joints: two plates overlapping at a corner, the overlap shared out in turn; nothing left in
// both, nothing lost (but the clearance's gaps); dovetails widen towards the first plate's end.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyInterference, bodyProperties, regenerate } from "../src/kernel/engine";
import { jointPlan } from "../src/kernel/boxJoint";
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
// A: 5 thick along x, running off along +y; B: 5 thick along y, running off along +x. Overlap 5 × 5 × 30.
const base = [...plate("A", [[0, 0], [5, 0], [5, 50], [0, 50]]), ...plate("B", [[0, 0], [60, 0], [60, 5], [0, 5]])];
const [VA, VB, OV] = [5 * 50 * 30, 60 * 5 * 30, 5 * 5 * 30];

const p = jointPlan([[0, 0, 0], [5, 5, 30]], [[0, 0, 0], [5, 50, 30]], 5, 0, 10);
check("the plan: along z, the taper across y (where A carries on), through x", p.u === 2 && p.v === 1 && p.w === 0 && Math.abs(p.pitch - 6) < 1e-9);
check("…A's three tails (the ends are A's)", p.keepA.length === 3);
// Tail 2 (z 12 to 18): wider at A's end (y = 0) than inside.
const t2 = p.keepA[1].pts;
const wide = (y: number) => {
  const k = (y - t2[0][1]) / (t2[3][1] - t2[0][1]);
  return t2[1][2] + k * (t2[2][2] - t2[1][2]) - (t2[0][2] + k * (t2[3][2] - t2[0][2]));
};
check("…dovetails widest at A's end", wide(0) > wide(5) + 1.5, `${wide(0).toFixed(2)} ${wide(5).toFixed(2)}`);
let bad = "";
try {
  jointPlan([[0, 0, 0], [5, 5, 0]], [[0, 0, 0], [5, 50, 30]], 5, 0);
} catch (e) {
  bad = (e as Error).message;
}
check("bodies that only touch: told to overlap", /overlap/.test(bad));

const run = async (extra: object) => {
  const f = [...base, { id: "J", name: "J", type: "boxJoint", a: "A", b: "B", kind: "finger", count: 5, clearance: 0, ...extra } as Feature];
  const r = await regenerate(f);
  const props = await bodyProperties(f);
  const v = (id: string) => props.find((x) => x.id === id)?.volume ?? NaN;
  const clash = await bodyInterference(f, ["A", "B"]);
  return { errors: r.errors.map((e) => e.message).join(), a: v("A"), b: v("B"), clash: clash.reduce((s, c) => s + c.volume, 0) };
};
const near = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;
const fj = await run({});
check("fingers: built without an error", !fj.errors, fj.errors);
check("…A keeps 3 of the 5 fingers, B 2", near(fj.a, VA - OV * 2 / 5) && near(fj.b, VB - OV * 3 / 5), `${fj.a} ${fj.b}`);
check("…nothing left in both", fj.clash < 1e-3, String(fj.clash));
const fc = await run({ clearance: 0.2 });
check("clearance 0.2: four gaps of 0.2 × 5 × 5 gone, shared between both", near(fc.a + fc.b, VA + VB - OV - 4 * 0.2 * 25, 0.1), `${fc.a + fc.b}`);
const dv = await run({ kind: "dovetail", angle: 12 });
check("dovetails: built, nothing lost, nothing in both", !dv.errors && near(dv.a + dv.b, VA + VB - OV) && dv.clash < 1e-3, `${dv.errors} ${dv.a + dv.b} ${dv.clash}`);
done();
