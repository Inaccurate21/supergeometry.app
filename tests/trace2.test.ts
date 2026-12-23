// Ray tracing, what the raster render had and the tracer did not: depth of field (a thin lens).
import { buildBVH, develop, samplePass, type PTCamera, type PTMat, type PTScene } from "../src/render/pathtrace";
import { check, done } from "./kit";

const dark: PTMat = { color: [0.02, 0.02, 0.02], metal: 0, rough: 0.9, trans: 0, glow: 0, coat: 0 };

/** A square facing the camera (in the plane y), from x0 to x0 + s, z0 to z0 + s: no sides to be seen. */
const plate = (x0: number, y: number, z0: number, s: number): number[] => [x0, y, z0, x0 + s, y, z0, x0 + s, y, z0 + s, x0, y, z0, x0 + s, y, z0 + s, x0, y, z0 + s];
// Two dark squares on a light backdrop, seen along +Y: one 50 mm ahead (its left side at x = -10), one 300 mm ahead
// (its left side at x = 20); the camera at the origin.
const tris = new Float32Array([...plate(-10, 50, -5, 10), ...plate(20, 300, -30, 60)]);
const scene: PTScene = { tris, triMat: new Uint16Array(tris.length / 9), mats: [dark], floorZ: null, shadow: 0.5, backdrop: [0.8, 0.8, 0.8], skyTop: [0.6, 0.6, 0.6], skyBottom: [0.3, 0.3, 0.3], sunDir: [0, -1, 0], sun: [0, 0, 0], sunSpread: 0.02, depth: 2 };
const bvh = buildBVH(tris);
const W = 160, H = 40;
const base: PTCamera = { pos: [0, 0, 0], fwd: [0, 1, 0], right: [1, 0, 0], up: [0, 0, 1], halfW: 0.4, halfH: 0.1, ortho: false };

/** The picture's middle row, as grey 0-255. */
function row(cam: PTCamera, n = 48): number[] {
  const sum = new Float32Array(W * H * 4);
  for (let k = 0; k < n; k++) samplePass(scene, bvh, cam, W, H, 1 + k * 7919, sum, 1e-4);
  const px = new Uint8ClampedArray(W * H * 4);
  develop(sum, n, 1, px);
  const y = H / 2;
  return Array.from({ length: W }, (_, x) => px[(y * W + x) * 4]);
}
/** How many pixels a dark-to-light step takes across x0..x1 (those clearly between the two). */
function blur(r: number[], x0: number, x1: number): number {
  const seg = r.slice(x0, x1);
  const lo = Math.min(...seg), hi = Math.max(...seg);
  return seg.filter((v) => v > lo + 0.15 * (hi - lo) && v < hi - 0.15 * (hi - lo)).length;
}
// Where the sides fall in the picture: x = -10 at 50 ahead → -0.2 / 0.4 → pixel 40; x = 20 at 300 ahead → pixel 90.
const sharp = row(base);
const lens = row({ ...base, lens: 3, focus: 50 });
const nearSharp = blur(sharp, 30, 50), farSharp = blur(sharp, 80, 100);
const nearLens = blur(lens, 30, 50), farLens = blur(lens, 80, 100);
check(`no lens: both sides sharp (near ${nearSharp} px, far ${farSharp} px)`, nearSharp <= 2 && farSharp <= 2);
check(`a lens focused 50 ahead: the near cube's side sharp (${nearLens} px), the far one's spread (${farLens} px)`, nearLens <= 2 && farLens >= 4);
const lensFar = row({ ...base, lens: 3, focus: 300 });
check(`focused 300 ahead: the other way round (near ${blur(lensFar, 30, 50)} px, far ${blur(lensFar, 80, 100)} px)`, blur(lensFar, 30, 50) >= 4 && blur(lensFar, 80, 100) <= 2);

done();
