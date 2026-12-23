// A ray-tracing worker: given the scene once, then sample passes on request, each sent back as sums.
import { buildBVH, samplePass, type BVH, type PTCamera, type PTScene } from "./pathtrace";

let scene: PTScene | null = null;
let bvh: BVH | null = null;
let cam: PTCamera | null = null;
let size = [1, 1];
let eps = 1e-4;

self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.type === "scene") {
    scene = m.scene;
    cam = m.cam;
    size = [m.width, m.height];
    eps = m.eps;
    bvh = buildBVH(scene!.tris);
    (self as unknown as Worker).postMessage({ type: "ready" });
  } else if (m.type === "pass" && scene && bvh && cam) {
    const sum = new Float32Array(size[0] * size[1] * 4);
    samplePass(scene, bvh, cam, size[0], size[1], m.seed, sum, eps);
    (self as unknown as Worker).postMessage({ type: "pass", sum }, [sum.buffer]);
  }
};
