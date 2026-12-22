// Run: npx tsx tests/kerfbend.test.ts
// Kerf bending: grooves across the inside of a plate, short of its far face, as many as the bend needs to close up.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { kerfFault, kerfLines, kerfPlan } from "../src/kernel/livingHinge";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const spec = { thick: 6, skin: 1.5, kerf: 3, angle: 90, radius: 50 };
const k = kerfPlan(spec);
check("90° round 50 inside, 6 thick, 1.5 left: the band as long as the skin's arc", Math.abs(k.width - (Math.PI / 2) * 55.25) < 1e-9, k);
check("…grooves enough to take up what the inside loses (3 of 3 mm)", k.count === 3 && k.count * 3 >= (Math.PI / 2) * 5.25, k);
check("…4.5 deep, evenly spaced across the band", Math.abs(k.depth - 4.5) < 1e-9 && Math.abs(kerfLines(spec)[1]) < 1e-9);
check("a tighter bend needs more grooves", kerfPlan({ ...spec, angle: 180 }).count === 6);
check("at most 10 apart: more grooves, each closing less", kerfPlan({ ...spec, spacing: 10 }).count === 9 && kerfPlan({ ...spec, spacing: 10 }).pitch <= 10);
check("no wood left: told", /wood left/.test(kerfFault({ ...spec, skin: 6 }) ?? ""));
let bad = "";
try {
  kerfPlan({ ...spec, radius: 0, kerf: 0.5, thick: 20, skin: 1 });
} catch (e) {
  bad = (e as Error).message;
}
check("grooves that would touch: told", /touch/.test(bad), bad);

const es = [{ id: "p", kind: "polyline", points: [[0, 0], [200, 0], [200, 100], [0, 100]], closed: true }];
const base: Feature[] = [
  { id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es } as Feature,
  { id: "P", name: "P", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(es as any).regions.map(regionRef) }, distance: 6, mode: "new" } as Feature,
];
const f = [...base, { id: "H", name: "H", type: "livingHinge", body: "P", plane: { origin: [100, 50, 6], xDir: [1, 0, 0], normal: [0, 0, 1] }, length: 200, width: 20, slot: 15, bridge: 3, pitch: 2, kerf: 3, mode: "kerfs", thick: 6, skin: 1.5, angle: 90, radius: 50 } as Feature];
const r = await regenerate(f);
const v = (await bodyProperties(f)).find((x) => x.id === "P")?.volume ?? NaN;
check("on a plate: built", !r.errors.length, r.errors.map((e) => e.message));
check("…three grooves 3 wide, 4.5 deep, right across", Math.abs(200 * 100 * 6 - v - 3 * 3 * 4.5 * 200) < 0.05, v);
done();
