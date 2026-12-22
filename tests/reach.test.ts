// Tool access from a mesh (src/view/analysis.ts reachOf): a shelf under a roof, cut from above, below or any side.
import { reachOf } from "../src/view/analysis";
import { check, done } from "./kit";

// Boxes as quads (outward normals per face, corners repeated per face as a mesh has them), all in one mesh.
const P: number[] = [];
const N: number[] = [];
const I: number[] = [];
function box(x0: number, y0: number, z0: number, w: number, d: number, h: number): number {
  const first = P.length / 3;
  const quad = (a: number[], b: number[], c: number[], e: number[], n: number[]) => {
    const i = P.length / 3;
    P.push(...a, ...b, ...c, ...e);
    for (let k = 0; k < 4; k++) N.push(...n);
    I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const [x1, y1, z1] = [x0 + w, y0 + d, z0 + h];
  quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1]);
  quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
  quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]);
  quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
  return first;
}
// A shelf (z 0..2) under a bigger roof (z 10..12): the shelf's top is hidden from above, the roof's underside from below.
const shelf = box(2, 2, 0, 6, 6, 2);
const roof = box(0, 0, 10, 10, 10, 2);
const at = (b: number, face: number) => b + face * 4; // a corner of that face (bottom, top, front, back, left, right)
const mid = (r: Float32Array, b: number, face: number) => [0, 1, 2, 3].every((k) => r[at(b, face) + k] === r[at(b, face)]) ? r[at(b, face)] : -9;
const PP = new Float32Array(P);
const NN = new Float32Array(N);
const II = new Uint32Array(I);
const top = reachOf(PP, NN, II, "+z");
check("from above: the roof's top reached", mid(top, roof, 1) === 1);
check("…the shelf's top not (the roof is over it)", mid(top, shelf, 1) === 0, String(mid(top, shelf, 1)));
check("…undersides not (they face away)", mid(top, roof, 0) === 0 && mid(top, shelf, 0) === 0);
check("…the roof's sides reached (upright to the cutter)", mid(top, roof, 2) === 1 && mid(top, roof, 5) === 1);
const below = reachOf(PP, NN, II, "-z");
check("from below: the shelf's underside reached", mid(below, shelf, 0) === 1);
const any = reachOf(PP, NN, II, "any");
check("from any side: the shelf's top reached from the side (the gap under the roof is open)", mid(any, shelf, 1) === 1);
check("…the shelf's sides from the side: yes", mid(any, shelf, 2) === 1 && mid(any, shelf, 4) === 1);
done();
