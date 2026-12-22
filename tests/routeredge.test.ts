// Run: npx tsx tests/routeredge.test.ts
// Router edge: a bit's profile taken off outside edges at right angles - a round over, a hollow, a bevel, an S
// (ogee), a step (rabbet) - along a straight edge and round a disc's rim; the bigger face is the one the bit rides on.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { profileArea, routerProfile } from "../src/kernel/routerProfile";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
check("round over 10: the square less a quarter circle", Math.abs(profileArea(routerProfile("roundover", 10)) - (100 - 25 * Math.PI)) < 0.02);
check("hollow (cove) 10: a quarter circle", Math.abs(profileArea(routerProfile("cove", 10)) - 25 * Math.PI) < 0.02);
check("S (ogee) 10: half of 20 × 20", Math.abs(profileArea(routerProfile("ogee", 10)) - 200) < 0.02);
check("step 10 × 4", Math.abs(profileArea(routerProfile("rabbet", 10, 4)) - 40) < 1e-9);

const sk = (id: string, es: object[]): Feature => ({ id, name: id, type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es }) as Feature;
const ext = (id: string, s: string, es: object[], d: number): Feature => ({ id, name: id, type: "extrude", source: { kind: "profile", sketch: s, regions: arrangement(es as any).regions.map(regionRef) }, distance: d, mode: "new" }) as Feature;
const rect = [{ id: "p", kind: "polyline", points: [[0, 0], [100, 0], [100, 60], [0, 60]], closed: true }];
const box = [sk("s", rect), ext("B", "s", rect, 20)];
const V = 100 * 60 * 20;
const front = { body: "B", mid: [50, 0, 20], dir: [1, 0, 0], length: 100 };
const run = async (fs: Feature[], extra: object, id = "B") => {
  const f = [...fs, { id: "R", name: "R", type: "routerEdge", edges: [front], kind: "roundover", size: 5, ...extra } as Feature];
  const r = await regenerate(f);
  const v = (await bodyProperties(f)).find((x) => x.id === id)?.volume ?? NaN;
  return { errors: r.errors.map((e) => e.message).join(), v };
};
for (const [kind, size, size2, area] of [["roundover", 5, undefined, 25 - 6.25 * Math.PI], ["cove", 5, undefined, 6.25 * Math.PI], ["chamfer", 5, undefined, 12.5], ["ogee", 3, undefined, 18], ["rabbet", 10, 5, 50]] as const) {
  const got = await run(box, { kind, size, size2 });
  check(`${kind} along the top front edge: that much taken, along the whole edge`, !got.errors && Math.abs(V - got.v - area * 100) < 0.5, `${got.errors} ${V - got.v} want ${area * 100}`);
}
// The rabbet on the other face (flipped): 10 down the front face, 5 into the top.
const fl = await run(box, { kind: "rabbet", size: 10, size2: 5, flip: true });
check("flipped: the same step, the other way round", !fl.errors && Math.abs(V - fl.v - 50 * 100) < 0.5, `${fl.errors} ${V - fl.v}`);
const inside = await run(box, { edges: [{ body: "B", mid: [50, 0, 20], dir: [1, 0, 0], length: 100 }], kind: "roundover", size: 25 });
check("a bit bigger than the edge's face: still built (it takes the whole face)", !inside.errors, inside.errors);

const circ = [{ id: "c", kind: "circle", center: [0, 0], radius: 50 }];
const disc = [sk("cs", circ), ext("D", "cs", circ, 20)];
const dr = await regenerate(disc);
const rim = dr.bodies[0].edges.find((e: any) => e.type === "CIRCLE" && Math.abs(e.mid[2] - 20) < 1e-6);
const fd = [...disc, { id: "R", name: "R", type: "routerEdge", edges: [{ body: "D", mid: rim.mid, dir: rim.dir, length: rim.length }], kind: "roundover", size: 5 } as Feature];
const rd = await regenerate(fd);
const vd = (await bodyProperties(fd))[0].volume;
const A = 25 * (1 - Math.PI / 4);
const cx = (5 * (10 - 3 * Math.PI)) / (12 - 3 * Math.PI);
check("round over a disc's rim: the profile turned round its axis", !rd.errors.length && Math.abs(Math.PI * 2500 * 20 - vd - 2 * Math.PI * (50 - cx) * A) < 1, `${rd.errors.map((e) => e.message)} ${Math.PI * 2500 * 20 - vd} want ${2 * Math.PI * (50 - cx) * A}`);
done();
