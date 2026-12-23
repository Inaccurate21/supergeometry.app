// A loft shelled and opened at its ends: the wall is as thick as asked right up to the opening. (It was made straight
// over the last wall's depth: too thick at the wide end, too thin at the narrow one.)
import { after, check, done, volume } from "./kit";
import type { Feature, SketchEntity, Vec3 } from "../src/doc/types";
import { arrangement, regionRef } from "../src/sketch/regions";
import { exportBodies } from "../src/kernel/engine";

const plane = (z: number) => ({ origin: [0, 0, z] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3 });
const sketch = (id: string, e: SketchEntity, z: number) => ({ id, name: id, type: "sketch", plane: plane(z), entities: [e] }) as Feature;
const circle = (radius: number): SketchEntity => ({ id: "c", kind: "circle", center: [0, 0], radius }) as SketchEntity;
const square = (w: number): SketchEntity => ({ id: "r", kind: "rect", center: [0, 0], w, h: w, rotation: 0 }) as SketchEntity;
const source = (id: string, e: SketchEntity) => ({ kind: "profile" as const, sketch: id, regions: [regionRef(arrangement([e]).regions[0])] });
/** Lofted from one shape up to another, hollowed, open at both ends. */
const duct = (a: SketchEntity, b: SketchEntity, h: number, thickness: number, gen?: number): Feature[] => {
  const g = gen === undefined ? {} : { gen };
  const end = (k: number) => ({ body: "L", center: [0, 0, k ? h : 0] as Vec3, normal: [0, 0, k ? 1 : -1] as Vec3, area: 400 });
  return [sketch("s", a, 0), sketch("u", b, h), { id: "L", name: "L", type: "loft", sections: [source("s", a), source("u", b)], ruled: false, mode: "new", ...g } as Feature, { id: "S", name: "S", type: "shell", body: "L", faces: [end(0), end(1)], thickness, ...g } as Feature];
};
/** How much wall a level cut through it shows (mm2). */
async function wallAt(fs: Feature[], z: number): Promise<number> {
  const { positions: P, indices: I } = JSON.parse(await (await exportBodies(fs, "mesh")).text())[0] as { positions: number[]; indices: number[] };
  let area = 0;
  for (let i = 0; i < I.length; i += 3) {
    const T = [0, 1, 2].map((k) => P.slice(3 * I[i + k], 3 * I[i + k] + 3));
    const hit: [number, number, boolean][] = [];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [T[k], T[(k + 1) % 3]];
      if (a[2] < z === b[2] < z) continue;
      const t = (z - a[2]) / (b[2] - a[2]);
      hit.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] < z]);
    }
    if (hit.length !== 2) continue;
    const [u, w] = hit[0][2] ? [hit[1], hit[0]] : hit;
    area += (u[0] * w[1] - u[1] * w[0]) / 2;
  }
  return Math.abs(area);
}

for (const [name, a, b, h, t] of [["a square up to a circle", square(40), circle(15), 40, 2], ["a circle up to a square", circle(12), square(40), 30, 1.5]] as const) {
  const fs = duct(a, b, h, t);
  const { body, err } = await after(fs);
  check(`${name}: hollowed`, !err && volume(body) > 0, err);
  // From just inside the opening to a wall's depth in, the wall changes little by little, with no step.
  for (const end of [0, 1]) {
    const at = (d: number) => wallAt(fs, end ? h - d : d);
    const [rim, one, two] = [await at(0.05), await at(1), await at(t + 0.3)];
    const step = Math.abs(rim - one - ((one - two) * 0.95) / (t - 0.7));
    check(`${name}, end ${end}: no step in the wall at the opening`, step < 0.02 * two, { rim, one, two });
  }
}
// The round end by hand: 2 mm round a circle of 15, a little more for the slant.
const rim = await wallAt(duct(square(40), circle(15), 40, 2), 39.95);
const flat = Math.PI * (15 ** 2 - 13 ** 2);
check("the round end's wall is 2 mm", rim > flat && rim < flat * 1.04, { rim, flat });
// A project saved before keeps the shape it had.
const old = await after(duct(square(40), circle(15), 40, 2, 11));
check("a Shell made before is as it was", Math.abs(volume(old.body) - 9611.1) < 0.1, volume(old.body));
done();
