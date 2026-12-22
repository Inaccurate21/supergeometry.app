// Run: npx tsx tests/repairhollow.test.ts - Repair on a hollow mesh whose corners don't quite meet: one solid with its
// hollow kept. (It came out as 24 flat bodies of no volume, or was refused.)
import { after, bodies, check, done, near, volume } from "./kit";
import type { Feature } from "../src/doc/types";

type P = [number, number, number];
/** A box as 12 triangles (`inward`: the wall of a hollow). */
const box = (a: P, b: P, inward = false): P[][] => {
  const v = (i: number): P => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]];
  const quads = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const t = quads.flatMap(([p, q, r, s]) => [[v(p), v(q), v(r)], [v(p), v(r), v(s)]]);
  return inward ? t.map((x) => [x[0], x[2], x[1]]) : t;
};
/** An STL file with every corner off by up to half of `off`. */
const stl = (tris: P[][], off: number): string => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647 - 0.5);
  const buf = new ArrayBuffer(84 + tris.length * 50);
  const dv = new DataView(buf);
  dv.setUint32(80, tris.length, true);
  tris.forEach((t, k) => t.flat().forEach((x, i) => dv.setFloat32(84 + k * 50 + 12 + 4 * i, x + off * rnd(), true)));
  return Buffer.from(buf).toString("base64");
};
const build = async (tris: P[][], off: number) => {
  const fs = [{ id: "I", name: "I", type: "import", format: "stl", fileName: "x.stl", data: stl(tris, off) }, { id: "fix", name: "Repair", type: "repair", bodies: ["I"] }];
  const { errors } = await after(fs as unknown as Feature[]);
  return { errors, vols: [...bodies().values()].map((b) => volume(b)).sort((a, b) => b - a) };
};
const cube = box([0, 0, 0], [40, 40, 40]);
const hollow = [...cube, ...box([5, 5, 5], [35, 35, 35], true)];
for (const off of [1e-5, 1e-4, 1e-3, 1e-2]) {
  const r = await build(hollow, off);
  check(`a hollow cube, corners off by ${off}: one body, still hollow`, !r.errors.length && r.vols.length === 1 && near(r.vols[0], 37000, 20), r);
}
{
  const r = await build([...hollow, ...box([15, 15, 15], [25, 25, 25])], 1e-3);
  check("a small cube loose in the hollow: a solid too", !r.errors.length && near(r.vols.reduce((a, b) => a + b, 0), 38000, 20), r);
  const solid = await build(cube, 1e-3);
  check("a plain cube: as it was", !solid.errors.length && solid.vols.length === 1 && near(solid.vols[0], 64000, 20), solid);
  const two = await build([...cube, ...box([60, 0, 0], [90, 30, 30])], 1e-3);
  check("two cubes apart: both", !two.errors.length && near(two.vols.reduce((a, b) => a + b, 0), 91000, 30), two);
}
done();
