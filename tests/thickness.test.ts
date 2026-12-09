// Wall thickness from a mesh: a box 10 thick, a tube's wall, rays that hit nothing.
import { thicknessOf } from "../src/view/analysis";
import { check, done } from "./kit";

// A 40 × 20 × 10 box as twelve triangles (outward normals per face, corners repeated per face as a mesh has them).
function box(w: number, d: number, h: number) {
  const P: number[] = [];
  const N: number[] = [];
  const I: number[] = [];
  const quad = (a: number[], b: number[], c: number[], e: number[], n: number[]) => {
    const i = P.length / 3;
    P.push(...a, ...b, ...c, ...e);
    for (let k = 0; k < 4; k++) N.push(...n);
    I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  quad([0, 0, 0], [0, d, 0], [w, d, 0], [w, 0, 0], [0, 0, -1]);
  quad([0, 0, h], [w, 0, h], [w, d, h], [0, d, h], [0, 0, 1]);
  quad([0, 0, 0], [w, 0, 0], [w, 0, h], [0, 0, h], [0, -1, 0]);
  quad([0, d, 0], [0, d, h], [w, d, h], [w, d, 0], [0, 1, 0]);
  quad([0, 0, 0], [0, 0, h], [0, d, h], [0, d, 0], [-1, 0, 0]);
  quad([w, 0, 0], [w, d, 0], [w, d, h], [w, 0, h], [1, 0, 0]);
  return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint32Array(I) };
}
const b = box(40, 20, 10);
const t = thicknessOf(b.P, b.N, b.I);
check("box: top and bottom 10 thick", Math.abs(t[0] - 10) < 1e-3 && Math.abs(t[4] - 10) < 1e-3, [t[0], t[4]]);
check("…front and back 20, ends 40", Math.abs(t[8] - 20) < 1e-3 && Math.abs(t[16] - 40) < 1e-3, [t[8], t[16]]);
// One face alone (an open surface): nothing behind it.
const one = { P: b.P.slice(0, 12), N: b.N.slice(0, 12), I: new Uint32Array([0, 1, 2, 0, 2, 3]) };
check("open surface: nothing behind it (-1)", thicknessOf(one.P, one.N, one.I)[0] === -1);
done();
