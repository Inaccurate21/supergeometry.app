// Run: npx tsx tests/cpoint.test.ts
// A construction point goes through the rebuild as one (kept with the axes, told apart as a point); a block's
// moments of inertia come out of the engine as the textbook has them.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const es = [{ id: "p", kind: "polyline", points: [[0, 0], [10, 0], [10, 20], [0, 20]], closed: true }];
const features: Feature[] = [
  { id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es } as Feature,
  { id: "A", name: "A", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(es as any).regions.map(regionRef) }, distance: 30, mode: "new" } as Feature,
  { id: "P", name: "Point 01", type: "cpoint", at: [5, 10, 30], kind: "corner" } as Feature,
];
const r = await regenerate(features);
const pt = r.axes.find((a) => a.id === "P");
check("the point comes out of the rebuild, as a point", !!pt && pt.kind === "point" && pt.plane.origin.join() === "5,10,30");
check("…without an error, the block still there", !r.errors.length && r.bodies.length === 1);
const [p] = await bodyProperties(features);
const near = (a: number, b: number, rel = 2e-3) => Math.abs(a - b) <= rel * Math.abs(b);
check("the block's inertia: Ixx = V(b²+c²)/12", !!p.inertia && near(p.inertia[0], (6000 * (400 + 900)) / 12), String(p.inertia?.[0]));
check("Izz = V(a²+b²)/12, no products", !!p.inertia && near(p.inertia[8], (6000 * (100 + 400)) / 12) && Math.abs(p.inertia[1]) < 1, String(p.inertia?.[8]));
done();
