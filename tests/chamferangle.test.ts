// Run: npx tsx tests/chamferangle.test.ts
// Chamfer by distance and angle: the distance runs along the first face, the bevel leans at the angle from it,
// so on a square corner the other face loses distance·tan(angle). Flip changes which face; 45° is an equal bevel.
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, chamferAngle, regenerate } from "../src/kernel/engine";
import { arrangement, regionRef } from "../src/sketch/regions";
import type { Feature } from "../src/doc/types";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const es = [{ id: "p", kind: "polyline", points: [[0, 0], [10, 0], [10, 20], [0, 20]], closed: true }];
const base: Feature[] = [
  { id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: es } as Feature,
  { id: "A", name: "A", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(es as any).regions.map(regionRef) }, distance: 30, mode: "new" } as Feature,
];
const edge = { body: "A", mid: [10, 0, 15], dir: [0, 0, 1], length: 30 };
const bevel = (extra: object): Feature => ({ id: "C", name: "C", type: "chamfer", edges: [edge], radius: 2, ...extra }) as Feature;
const near = (a: number, b: number, tol = 1e-3) => Math.abs(a - b) <= tol;

/** The bevel's two legs: how far it cuts back along x (on the y = 0 face) and along y (on the x = 10 face). */
const legs = async (f: Feature) => {
  const r = await regenerate([...base, f]);
  const b = r.bodies[0];
  let x = 10, y = 0;
  for (let i = 0; i < b.positions.length; i += 3) {
    const [px, py] = [b.positions[i], b.positions[i + 1]];
    if (Math.abs(py) < 1e-4) x = Math.min(x, px > 5 ? px : 10);
    if (Math.abs(px - 10) < 1e-4) y = Math.max(y, py < 5 ? py : 0);
  }
  const [p] = await bodyProperties([...base, f]);
  return { errors: r.errors, cutX: 10 - x, cutY: y, volume: p.volume };
};

check("only an angle strictly between 0 and 90 makes it angled", chamferAngle({ type: "chamfer", angle: 30 }) === 30 && chamferAngle({ type: "chamfer", angle: 90 }) === null && chamferAngle({ type: "fillet", angle: 30 }) === null);
const t30 = Math.tan(Math.PI / 6);
const a = await legs(bevel({ angle: 30 }));
check("2 mm at 30°: built without an error", !a.errors.length, a.errors.map((e) => e.message).join());
check("…one leg 2, the other 2·tan 30° = 1.155", (near(a.cutX, 2) && near(a.cutY, 2 * t30)) || (near(a.cutY, 2) && near(a.cutX, 2 * t30)), `${a.cutX} ${a.cutY}`);
check("…the volume cut away is the triangle times the length", near(a.volume, 6000 - 0.5 * 2 * 2 * t30 * 30, 1e-2), String(a.volume));
const b = await legs(bevel({ angle: 30, flip: true }));
check("Flip sides: the legs change faces", near(b.cutX, a.cutY) && near(b.cutY, a.cutX), `${b.cutX} ${b.cutY}`);
const c = await legs(bevel({ angle: 45 }));
check("45° is an equal bevel", near(c.cutX, 2) && near(c.cutY, 2) && near(c.volume, 6000 - 60, 1e-2), `${c.cutX} ${c.cutY}`);
const d = await legs(bevel({ angle: 60 }));
check("60°: the other leg 2·tan 60° = 3.464", near(Math.max(d.cutX, d.cutY), 2 * Math.tan(Math.PI / 3)), `${d.cutX} ${d.cutY}`);
done();
