// Ray tracing, what the raster render had and the tracer did not: depth of field (a thin lens).
import { buildBVH, develop, radiance, rng, samplePass, type PTCamera, type PTMat, type PTScene } from "../src/render/pathtrace";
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

// A decal on a grey square facing up (z = 0, 0..10 both ways), lifted a hair: its picture 2 × 1, the left pixel red
// and solid, the right one clear. Seen straight down: red on the left half, the grey under it on the right; the sun
// overhead lights the grey through the decal's clear part (a face's look casts no shadow).
{
  const grey: PTMat = { color: [0.5, 0.5, 0.5], metal: 0, rough: 0.9, trans: 0, glow: 0, coat: 0 };
  const decal: PTMat = { color: [1, 1, 1], metal: 0, rough: 0.9, trans: 0, glow: 0, coat: 0, overlay: true, tex: 0 };
  const sq = (z: number) => [0, 0, z, 10, 0, z, 10, 10, z, 0, 0, z, 10, 10, z, 0, 10, z];
  const t = new Float32Array([...sq(0), ...sq(0.002)]);
  const uvs = new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, /* decal */ 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]);
  const texs = [{ w: 2, h: 1, data: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 0]) }];
  const sc: PTScene = { tris: t, triMat: Uint16Array.from([0, 0, 1, 1]), mats: [grey, decal], floorZ: null, shadow: 0.5, backdrop: [0, 0, 0], skyTop: [0.2, 0.2, 0.2], skyBottom: [0.2, 0.2, 0.2], sunDir: [0, 0, 1], sun: [3, 3, 3], sunSpread: 0.01, depth: 2, texs, uvs };
  const bv = buildBVH(t);
  const avg = (x: number) => {
    const r = rng(5);
    const acc = [0, 0, 0];
    for (let i = 0; i < 200; i++) {
      const c = radiance(sc, bv, [x, 5, 20], [0, 0, -1], r, 1e-4);
      for (let k = 0; k < 3; k++) acc[k] += c[k] / 200;
    }
    return acc.map((v) => +v.toFixed(3));
  };
  const left = avg(2.5), right = avg(7.5);
  check(`the decal's solid half red (${left}), the clear half shows the grey under it (${right})`, left[0] > 3 * left[2] && left[0] > 0.2 && Math.abs(right[0] - right[2]) < 0.02 && right[0] > 0.2);
  // The same grey with no decal at all: as bright as through the decal's clear half (no shadow from it).
  const bare: PTScene = { ...sc, tris: new Float32Array(sq(0)), triMat: Uint16Array.from([0, 0]), uvs: undefined, texs: undefined };
  const bb = buildBVH(bare.tris);
  const r = rng(5);
  let g = 0;
  for (let i = 0; i < 200; i++) g += radiance(bare, bb, [7.5, 5, 20], [0, 0, -1], r, 1e-4)[0] / 200;
  check(`no shadow from the decal: the grey ${right[0]} with it, ${g.toFixed(3)} without`, Math.abs(right[0] - g) < 0.03);
}

done();
