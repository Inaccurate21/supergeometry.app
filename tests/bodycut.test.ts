// Run: npx tsx tests/bodycut.test.ts
// Cut into pieces: a panel too big for one sheet cut into a grid of pieces that each fit (alike, or full sheets and
// the rest); a shape cut into layers to cut from sheet - straight-sided at each layer's middle, or as the body is.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import { cutsAlong, layersOf, sheetWay } from "../src/kernel/pieces";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
check("3000 at most 1220 each, alike: 3 of 1000", cutsAlong(3000, 1220, true).join() === "1000,2000");
check("…full sheets: 1220, 2440 and the rest", cutsAlong(3000, 1220, false).join() === "1220,2440");
check("a 3000 × 1500 panel on 2440 × 1220 sheets: turned, 3 pieces (not 4)", sheetWay(3000, 1500, 2440, 1220).count === 3, sheetWay(3000, 1500, 2440, 1220));
check("a 2400 × 1300 panel: the sheet turned needs 2, not 4", sheetWay(2400, 1300, 1220, 2440).count === 2, sheetWay(2400, 1300, 1220, 2440));
check("layers of 3 over 10: 4, the last past the end", layersOf(0, 10, 3).join() === "0,3,6,9");

const sk = (id: string, es: object[], z = 0): Feature => ({ id, name: id, type: "sketch", plane: { origin: [0, 0, z], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es }) as Feature;
const ext = (id: string, s: string, es: object[], d: number): Feature => ({ id, name: id, type: "extrude", source: { kind: "profile", sketch: s, regions: arrangement(es as any).regions.map(regionRef) }, distance: d, mode: "new" }) as Feature;
const rect = [{ id: "p", kind: "polyline", points: [[0, 0], [3000, 0], [3000, 1500], [0, 1500]], closed: true }];
const panel = [sk("s", rect), ext("P", "s", rect, 18)];
const f1 = [...panel, { id: "C", name: "C", type: "bodyCut", body: "P", mode: "panels", sheetW: 2440, sheetH: 1220, equal: true } as Feature];
const r1 = await regenerate(f1);
const p1 = await bodyProperties(f1);
check("panels: built", !r1.errors.length, r1.errors.map((e) => e.message));
check("…3 pieces, named Panel 2, 3 after the first", r1.bodies.length === 3 && r1.bodies.some((b: any) => b.name === "Panel 3"), r1.bodies.map((b: any) => b.name));
check("…each 1000 × 1500 (alike), nothing lost", p1.length === 3 && p1.every((p) => Math.abs(p.volume - 1000 * 1500 * 18) < 1), p1.map((p) => p.volume));
const fFull = [...panel, { id: "C", name: "C", type: "bodyCut", body: "P", mode: "panels", sheetW: 2440, sheetH: 1220, equal: false } as Feature];
const pf = (await bodyProperties(fFull)).map((p) => Math.round(p.volume / 18 / 1500)).sort((a, b) => b - a);
check("full sheets: 1220, 1220 and the 560 left", pf.join() === "1220,1220,560", pf);

// A cone 40 tall, radius 30 at the bottom: layers of 10.
const circ = [{ id: "c", kind: "circle", center: [0, 0], radius: 30 }];
const cone: Feature[] = [sk("cs", circ), { ...ext("K", "cs", circ, 40), taper: -Math.atan(30 / 40) * 180 / Math.PI } as Feature];
const rk = await regenerate(cone);
const flat = [...cone, { id: "L", name: "L", type: "bodyCut", body: "K", mode: "slices", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, thick: 10, flat: true } as Feature];
const r2 = await regenerate(flat);
const p2 = await bodyProperties(flat);
const vols = ["K", "L:2", "L:3", "L:4"].map((id) => p2.find((p) => p.id === id)?.volume ?? NaN);
// At the middles (5, 15, 25, 35) the radius is 30 - 0.75 z: 26.25, 18.75, 11.25, 3.75.
const want = [26.25, 18.75, 11.25, 3.75].map((r) => Math.PI * r * r * 10);
check("layers (to cut from sheet): the cone was built", !rk.errors.length, rk.errors.map((e) => e.message));
check("…4 layers, each straight-sided, the cone's outline at its middle", !r2.errors.length && vols.every((v, i) => Math.abs(v - want[i]) / want[i] < 0.01), [vols, want, r2.errors.map((e) => e.message)]);
const asIs = [...cone, { id: "L", name: "L", type: "bodyCut", body: "K", mode: "slices", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, thick: 10, flat: false } as Feature];
const p3 = await bodyProperties(asIs);
const total = p3.reduce((s, p) => s + p.volume, 0);
check("layers as the body is: together the whole cone", Math.abs(total - (Math.PI * 900 * 40) / 3) < 1, total);
done();
