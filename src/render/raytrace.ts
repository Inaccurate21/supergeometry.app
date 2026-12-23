// Ray tracing in the browser: the scene from the render's parts, the camera framed as the raster render frames it,
// sample passes spread over workers (one per core but one, at most 6) and added up, the picture shown as it clears.

import { Box3, Color, Matrix4, OrthographicCamera, PerspectiveCamera, Vector3 } from "three";
import { edgesLayer, finishPicture, frameFov, LIGHTS, sunWay, type Lighting, type RenderOptions, type RenderPart } from "../view/render";
import { acesInverse, develop, linearOf, type PTCamera, type PTMat, type PTScene, type PTTex, type RGB } from "./pathtrace";

/** A decal's picture as bytes for the tracer (no bigger than 1024 across: it is copied to every worker). */
function texOf(image: HTMLCanvasElement): PTTex {
  const k = Math.min(1, 1024 / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * k));
  const h = Math.max(1, Math.round(image.height * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.drawImage(image, 0, 0, w, h);
  return { w, h, data: g.getImageData(0, 0, w, h).data };
}

/** The parts as triangles in the world, each with its material; faces' own looks lifted a hair off their bodies. */
export function sceneTriangles(parts: RenderPart[], clay: boolean): { tris: Float32Array; triMat: Uint16Array; mats: PTMat[]; box: Box3; texs: PTTex[]; uvs: Float32Array | null } {
  const all: number[] = [];
  const which: number[] = [];
  const mats: PTMat[] = [];
  const texs: PTTex[] = [];
  const uvAll: number[] = [];
  const box = new Box3();
  const v = new Vector3();
  // (The model's size first: how far a face's look is lifted off its face goes by it.)
  const solid = parts.filter((p) => !p.overlay);
  for (const p of solid) {
    const g = p.geometry.clone().applyMatrix4(p.matrix);
    g.computeBoundingBox();
    if (g.boundingBox) box.union(g.boundingBox);
    g.dispose();
  }
  const lift = box.isEmpty() ? 1e-4 : box.getSize(new Vector3()).length() * 2e-4;
  const use = clay ? solid : parts;
  let anyTex = false;
  use.forEach((p, k) => {
    const l = clay ? { color: "#eceae5", metalness: 0, roughness: 0.62, transmission: 0, clearcoat: 0, glow: 0 } : p.look;
    const mat: PTMat = { color: linearOf(l.color), metal: l.metalness, rough: l.roughness, trans: l.transmission, glow: l.glow ?? 0, coat: l.clearcoat };
    const pos = p.geometry.getAttribute("position");
    const uv = p.geometry.getAttribute("uv");
    if (p.overlay) {
      mat.overlay = true;
      if (p.overlay.image && uv) {
        mat.tex = texs.length;
        texs.push(texOf(p.overlay.image));
        anyTex = true;
      }
    }
    mats.push(mat);
    const idx = p.geometry.getIndex();
    const m = new Matrix4().copy(p.matrix);
    const count = idx ? idx.count : pos.count;
    const tri: Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const j = idx ? idx.getX(i) : i;
      tri.push(v.fromBufferAttribute(pos, j).applyMatrix4(m).clone());
      uvAll.push(mat.tex !== undefined ? uv.getX(j) : 0, mat.tex !== undefined ? uv.getY(j) : 0);
      if (i % 3 !== 2) continue;
      if (p.overlay) {
        // Lifted along its own normal: met before the face it lies on.
        const n = new Vector3().subVectors(tri[1], tri[0]).cross(new Vector3().subVectors(tri[2], tri[0])).normalize().multiplyScalar(lift);
        for (const t of tri) t.add(n);
      } else for (const t of tri) box.expandByPoint(t);
      for (const t of tri) all.push(t.x, t.y, t.z);
      which.push(k);
      tri.length = 0;
    }
  });
  return { tris: new Float32Array(all), triMat: Uint16Array.from(which), mats, box, texs, uvs: anyTex ? new Float32Array(uvAll) : null };
}

/** The camera, framed as the raster render frames it (the picture's shape, filled to the margin when fit). */
export function framedCamera(o: RenderOptions, centre: Vector3, radius: number): PTCamera {
  return framed(o, centre, radius).pt;
}

/** The framed camera, for the tracer and as a camera of the view's own (to draw the edges through). */
export function framed(o: RenderOptions, centre: Vector3, radius: number): { pt: PTCamera; three: PerspectiveCamera | OrthographicCamera } {
  const cam = o.camera.clone() as PerspectiveCamera | OrthographicCamera;
  const persp = (cam as PerspectiveCamera).isPerspectiveCamera;
  const aspect = o.width / o.height;
  if (persp) {
    const pc = cam as PerspectiveCamera;
    pc.fov = frameFov(o.fov ?? pc.fov, pc.aspect, aspect);
    pc.aspect = aspect;
  } else {
    const oc = cam as OrthographicCamera;
    const vw = (oc.right - oc.left) / oc.zoom;
    const vh = (oc.top - oc.bottom) / oc.zoom;
    const fw = Math.min(vw, vh * aspect);
    const fh = fw / aspect;
    const mx = (oc.left + oc.right) / 2 / oc.zoom;
    const my = (oc.top + oc.bottom) / 2 / oc.zoom;
    oc.left = mx - fw / 2;
    oc.right = mx + fw / 2;
    oc.top = my + fh / 2;
    oc.bottom = my - fh / 2;
    oc.zoom = 1;
  }
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  const dir = new Vector3();
  cam.getWorldDirection(dir);
  if (o.fit) {
    const fill = 1 + Math.max(0, o.margin ?? 0.15);
    if (persp) {
      const pc = cam as PerspectiveCamera;
      const half = Math.min((pc.fov * Math.PI) / 360, Math.atan(Math.tan((pc.fov * Math.PI) / 360) * pc.aspect));
      pc.position.copy(centre).addScaledVector(dir, -(radius * fill) / Math.sin(half));
    } else {
      const oc = cam as OrthographicCamera;
      oc.position.copy(centre).addScaledVector(dir, -radius * 4);
      const h = radius * fill;
      oc.top = h;
      oc.bottom = -h;
      oc.left = -h * aspect;
      oc.right = h * aspect;
    }
    cam.lookAt(centre);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
  }
  cam.getWorldDirection(dir);
  const right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
  const up = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1).normalize();
  const xyz = (w: Vector3): RGB => [w.x, w.y, w.z];
  if (persp) {
    const pc = cam as PerspectiveCamera;
    const th = Math.tan((pc.fov * Math.PI) / 360);
    // Depth of field as the raster render has it: the lens's opening a share of the model's size, the sharp plane
    // through the model's middle moved by `focus` (-1 its near side, 1 its far side).
    const lens = Math.max(0, Math.min(1, o.aperture ?? 0)) * radius * 0.12;
    const focusAt = centre.clone().addScaledVector(dir, Math.max(-1, Math.min(1, o.focus ?? 0)) * radius);
    const focus = Math.max(1e-6, focusAt.sub(pc.position).dot(dir));
    return { pt: { pos: xyz(pc.position), fwd: xyz(dir), right: xyz(right), up: xyz(up), halfW: th * aspect, halfH: th, ortho: false, ...(lens > 0 ? { lens, focus } : {}) }, three: cam };
  }
  const oc = cam as OrthographicCamera;
  // (The rays start well behind, from the plane through the camera's middle, moved to the frame's own middle.)
  const mid = new Vector3((oc.left + oc.right) / 2, (oc.top + oc.bottom) / 2, 0);
  const start = oc.position.clone().addScaledVector(right, mid.x).addScaledVector(up, mid.y).addScaledVector(dir, -radius * 20);
  return { pt: { pos: xyz(start), fwd: xyz(dir), right: xyz(right), up: xyz(up), halfW: (oc.right - oc.left) / 2, halfH: (oc.top - oc.bottom) / 2, ortho: true }, three: cam };
}

/** The backdrop's colour, or null: nothing behind (transparent, or a gradient put under afterwards). */
export const backHex = (o: RenderOptions): string | null =>
  o.backdrop === "white" ? "#ffffff" : o.backdrop === "dark" ? "#16181c" : o.backdrop === "studio" ? "#d9dce1" : o.backdrop === "colour" ? (o.background ?? "#d9dce1") : null;

/** The scene for the tracer: triangles, materials, floor, backdrop, sky and sun from the render's options. */
export function traceScene(parts: RenderPart[], o: RenderOptions): { scene: PTScene; cam: PTCamera; eps: number; three: PerspectiveCamera | OrthographicCamera } {
  const style = o.style ?? "photo";
  const clay = style === "clay" || style === "technical";
  const { tris, triMat, mats, box, texs, uvs } = sceneTriangles(parts, clay);
  if (box.isEmpty()) box.set(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
  const centre = box.getCenter(new Vector3());
  const radius = Math.max(box.getSize(new Vector3()).length() / 2, 1e-3);
  const light: Lighting = o.light ?? { ...LIGHTS[0].light, exposure: o.exposure ?? 1, withCamera: false, sunAzimuth: 0, sunElevation: 0 };
  const { pt: cam, three } = framed(o, centre, radius);
  const look = new Vector3(...cam.fwd);
  const sunDir = o.light ? sunWay(light, look) : new Vector3(...(o.sun ?? [0.45, -0.6, 1])).normalize();
  // (A gradient: traced with nothing behind and put under at the end, as the raster render does.)
  const bgHex = backHex(o);
  const sunC = linearOf(o.light ? light.sunColor : "#ffffff");
  const skyC = linearOf(o.light ? light.skyColor : "#ffffff");
  // (As the raster render's lights: the sun a directional light of its power, the light all round its room's
  // light with a little of the sky light, which there comes from a random way each pass.)
  const sunP = o.light ? light.sunPower : 2.2;
  const skyP = (o.light ? light.roomPower : 0.6) * 0.9 + (o.light ? light.skyPower : 0.45) * 0.25;
  const exposure = o.light?.exposure ?? o.exposure ?? 1;
  // The backdrop shown as its colour after the tone curve (the raster render draws it as it is, not tone-mapped).
  const shown = (hex: string): RGB => linearOf(hex).map((c) => acesInverse(c) / exposure) as RGB;
  const scene: PTScene = {
    tris,
    triMat,
    mats,
    ...(uvs ? { texs, uvs } : {}),
    floorZ: o.floor ? box.min.z - radius * 1e-3 : null,
    shadow: bgHex && parseInt(bgHex.slice(1, 3), 16) < 80 ? 0.6 : 0.42,
    // (Lit as the raster render's backdrop: shown as its colour, not darkened by the tone curve.)
    backdrop: bgHex ? shown(bgHex) : null,
    skyTop: skyC.map((x) => x * skyP) as RGB,
    skyBottom: skyC.map((x) => x * skyP * 0.35) as RGB,
    sunDir: [sunDir.x, sunDir.y, sunDir.z],
    sun: sunC.map((x) => x * sunP) as RGB,
    sunSpread: (o.light ? Math.max(0.01, Math.min(0.8, light.softness)) : 0.1) * 0.5,
    depth: 6,
  };
  return { scene, cam, eps: radius * 2e-5, three };
}

/** The picture, ray traced: `o.samples` samples a pixel, shown now and then as it clears; stopped by progress(). */
export async function raytracePicture(parts: RenderPart[], o: RenderOptions): Promise<HTMLCanvasElement> {
  const { scene, cam, eps, three } = traceScene(parts, o);
  const w = o.width;
  const h = o.height;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const g = out.getContext("2d")!;
  const sum = new Float32Array(w * h * 4);
  const n = Math.max(1, Math.round(o.samples));
  const exposure = o.light?.exposure ?? o.exposure ?? 1;
  const count = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1, n));
  const workers = Array.from({ length: count }, () => new Worker(new URL("./ptWorker.ts", import.meta.url), { type: "module" }));
  const img = g.createImageData(w, h);
  let done = 0;
  let asked = 0;
  let stopped = false;
  const show = () => {
    develop(sum, done, exposure, img.data);
    g.putImageData(img, 0, 0);
  };
  try {
    await Promise.all(
      workers.map(
        (wk) =>
          new Promise<void>((resolve, reject) => {
            wk.onerror = (e) => reject(new Error(e.message || "The ray tracer failed"));
            wk.onmessage = (e) => e.data.type === "ready" && resolve();
            wk.postMessage({ type: "scene", scene, cam, width: w, height: h, eps });
          }),
      ),
    );
    let last = performance.now();
    await Promise.all(
      workers.map(
        (wk) =>
          new Promise<void>((resolve, reject) => {
            const ask = () => {
              if (stopped || asked >= n) return resolve();
              asked++;
              wk.postMessage({ type: "pass", seed: (asked * 2654435761) >>> 0 });
            };
            wk.onerror = (e) => reject(new Error(e.message || "The ray tracer failed"));
            wk.onmessage = (e) => {
              if (e.data.type !== "pass") return;
              const s = e.data.sum as Float32Array;
              for (let i = 0; i < s.length; i++) sum[i] += s[i];
              done++;
              if (o.progress?.(done / n) === false) stopped = true;
              const now = performance.now();
              if (o.preview && (now - last > 700 || done === n)) {
                last = now;
                show();
                o.preview(out, done / n);
              }
              ask();
            };
            ask();
          }),
      ),
    );
  } finally {
    for (const wk of workers) wk.terminate();
  }
  show();
  // The "Edges" and "Technical" styles: the edges drawn as the raster render draws them, over the traced picture.
  const style = o.style ?? "photo";
  if (style === "edges" || style === "technical") g.drawImage(edgesLayer(parts, o, three), 0, 0);
  const bg = backHex(o) ?? (o.backdrop === "gradient" ? (o.background2 ?? "#9aa1ab") : null);
  finishPicture(out, o, !!bg && lum(bg) < 0.3);
  return out;
}

/** (As the raster render judges a dark backdrop: by its lightness.) */
const lum = (hex: string) => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l;
