// Render: a picture of the model as a photograph - real materials (metal shines, plastic is satin, glass lets
// light through), a studio's light all round, soft shadows on the floor and in the corners.
//
// How: the model is drawn many times, each time with the sun moved a little within its disc (soft shadows), a
// second light from a random place in the sky (light reaching into the corners less than onto the open faces -
// ambient occlusion) and the camera moved by less than a pixel (smooth edges); the pictures are averaged.

import {
  ACESFilmicToneMapping,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  OrthographicCamera,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { MaterialDef } from "../doc/types";

export type Finish = "auto" | "polished" | "satin" | "matte";
export type Backdrop = "studio" | "white" | "dark" | "transparent";

export interface Look {
  color: string;
  metalness: number;
  roughness: number;
  /** Light through it (glass, clear plastic), 0-1. */
  transmission: number;
  opacity: number;
  clearcoat: number;
}

/** How a body looks rendered: from its material (a class's usual surface), or its colour alone; the finish over it. */
export function lookOf(color: string, opacity: number, mat: MaterialDef | undefined, finish: Finish = "auto"): Look {
  const cat = mat?.category ?? "";
  const metal = cat === "Metal";
  const glass = cat === "Glass & stone" && /glass/i.test(mat?.name ?? "");
  const clear = (mat?.opacity ?? opacity) < 0.95;
  let roughness = metal ? (/cast|iron/i.test(mat?.name ?? "") ? 0.55 : 0.3) : cat === "Plastic" ? 0.42 : cat === "Wood" ? 0.7 : cat.startsWith("Concrete") || cat.startsWith("Insulation") ? 0.9 : glass ? 0.04 : 0.5;
  if (finish === "polished") roughness = metal ? 0.08 : 0.15;
  else if (finish === "satin") roughness = 0.45;
  else if (finish === "matte") roughness = 0.85;
  return {
    color: mat?.color ?? color,
    metalness: metal ? 1 : 0,
    roughness,
    transmission: glass || clear ? 0.9 : 0,
    opacity: glass || clear ? 1 : opacity,
    clearcoat: !metal && finish === "polished" ? 0.6 : cat === "Plastic" && finish === "auto" ? 0.15 : 0,
  };
}

export interface RenderPart {
  geometry: BufferGeometry;
  matrix: Matrix4;
  look: Look;
}

export interface RenderOptions {
  width: number;
  height: number;
  samples: number;
  backdrop: Backdrop;
  /** Shadows on a floor under the model. */
  floor: boolean;
  /** The view's camera (copied, its shape made the picture's). */
  camera: PerspectiveCamera | OrthographicCamera;
  /** Way of the light (from the model to the sun), and how bright the room is. */
  sun?: [number, number, number];
  exposure?: number;
  /** Called after each sample (0-1); returning false stops it (the picture so far is kept). */
  progress?: (done: number) => boolean | void;
}

/** A point within a unit disc (even spread). */
function inDisc(r1: number, r2: number): [number, number] {
  const r = Math.sqrt(r1);
  return [r * Math.cos(2 * Math.PI * r2), r * Math.sin(2 * Math.PI * r2)];
}

/** Halton sequence (a low-discrepancy spread of samples). */
export function halton(i: number, base: number): number {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

/** The picture (a canvas). */
export async function renderPicture(parts: RenderPart[], o: RenderOptions): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = o.width;
  canvas.height = o.height;
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(o.width, o.height, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.exposure ?? 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.6;
  const bg = o.backdrop === "white" ? "#ffffff" : o.backdrop === "dark" ? "#16181c" : o.backdrop === "studio" ? "#d9dce1" : null;
  scene.background = bg ? new Color(bg) : null;

  const box = new Box3();
  const mats: MeshPhysicalMaterial[] = [];
  for (const p of parts) {
    const l = p.look;
    const mat = new MeshPhysicalMaterial({
      color: new Color(l.color),
      metalness: l.metalness,
      roughness: l.roughness,
      transmission: l.transmission,
      thickness: l.transmission ? 2 : 0,
      ior: 1.5,
      clearcoat: l.clearcoat,
      clearcoatRoughness: 0.2,
      transparent: l.opacity < 1,
      opacity: l.opacity,
    });
    mats.push(mat);
    const m = new Mesh(p.geometry, mat);
    m.matrixAutoUpdate = false;
    m.matrix.copy(p.matrix);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    m.updateMatrixWorld(true);
    box.expandByObject(m);
  }
  if (box.isEmpty()) box.set(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
  const centre = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());
  const radius = Math.max(size.length() / 2, 1e-3);

  // The floor: shadows only (the backdrop shows through), a hair under the model.
  let floor: Mesh | null = null;
  if (o.floor) {
    floor = new Mesh(new PlaneGeometry(radius * 12, radius * 12), new ShadowMaterial({ opacity: o.backdrop === "dark" ? 0.6 : 0.42 }));
    floor.position.set(centre.x, centre.y, box.min.z - radius * 1e-3);
    floor.receiveShadow = true;
    scene.add(floor);
  }

  const shadowLight = (intensity: number) => {
    const l = new DirectionalLight(0xffffff, intensity);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    const c = l.shadow.camera;
    c.left = c.bottom = -radius * 1.6;
    c.right = c.top = radius * 1.6;
    c.near = radius * 0.1;
    c.far = radius * 8;
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = radius * 0.004;
    l.target.position.copy(centre);
    scene.add(l, l.target);
    return l;
  };
  const sun = shadowLight(2.2);
  const sky = shadowLight(0.45);
  const sunDir = new Vector3(...(o.sun ?? [0.45, -0.6, 1])).normalize();
  // Two ways square to the sun's, for its disc.
  const u = new Vector3().crossVectors(sunDir, Math.abs(sunDir.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)).normalize();
  const v = new Vector3().crossVectors(sunDir, u);

  const cam = o.camera.clone() as PerspectiveCamera | OrthographicCamera;
  if ((cam as PerspectiveCamera).isPerspectiveCamera) (cam as PerspectiveCamera).aspect = o.width / o.height;
  else {
    const oc = cam as OrthographicCamera;
    const h = (oc.top - oc.bottom) / 2;
    const midX = (oc.left + oc.right) / 2;
    oc.left = midX - (h * o.width) / o.height;
    oc.right = midX + (h * o.width) / o.height;
  }
  cam.updateProjectionMatrix();
  // The model in the middle of the picture, filling most of it (the view's way of looking kept).
  const dir = new Vector3();
  cam.getWorldDirection(dir);
  if ((cam as PerspectiveCamera).isPerspectiveCamera) {
    const pc = cam as PerspectiveCamera;
    const half = Math.min((pc.fov * Math.PI) / 360, Math.atan(Math.tan((pc.fov * Math.PI) / 360) * pc.aspect));
    const dist = (radius * 1.15) / Math.sin(half);
    pc.position.copy(centre).addScaledVector(dir, -dist);
    pc.near = Math.max(dist - radius * 4, dist * 0.01);
    pc.far = dist + radius * 20;
  } else {
    const oc = cam as OrthographicCamera;
    const dist = oc.position.distanceTo(centre) || radius * 4;
    oc.position.copy(centre).addScaledVector(dir, -dist);
    const h = radius * 1.15;
    oc.zoom = 1;
    oc.top = h;
    oc.bottom = -h;
    oc.left = (-h * o.width) / o.height;
    oc.right = (h * o.width) / o.height;
  }
  cam.lookAt(centre);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const out = document.createElement("canvas");
  out.width = o.width;
  out.height = o.height;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  const sum = new Float32Array(o.width * o.height * 4);
  let taken = 0;
  const n = Math.max(1, Math.round(o.samples));
  for (let i = 0; i < n; i++) {
    // The sun within a disc about 6° wide; the sky light anywhere above the floor.
    const [dx, dy] = inDisc(halton(i + 1, 2), halton(i + 1, 3));
    const sd = sunDir.clone().addScaledVector(u, dx * 0.1).addScaledVector(v, dy * 0.1).normalize();
    sun.position.copy(centre).addScaledVector(sd, radius * 4);
    const z = 0.55 + 0.45 * halton(i + 1, 5);
    const a = 2 * Math.PI * halton(i + 1, 7);
    const r = Math.sqrt(1 - z * z);
    sky.position.copy(centre).add(new Vector3(r * Math.cos(a), r * Math.sin(a), z).multiplyScalar(radius * 4));
    // Less than a pixel's shift: the edges averaged smooth.
    const jx = halton(i + 1, 11) - 0.5;
    const jy = halton(i + 1, 13) - 0.5;
    cam.setViewOffset(o.width, o.height, jx, jy, o.width, o.height);
    renderer.render(scene, cam);
    // Added up (each sample alike), averaged at the end.
    g.clearRect(0, 0, o.width, o.height);
    g.drawImage(canvas, 0, 0);
    const px = g.getImageData(0, 0, o.width, o.height).data;
    for (let k = 0; k < px.length; k++) sum[k] += px[k];
    taken++;
    if (o.progress?.((i + 1) / n) === false) break;
    // (A breath between samples: the page stays alive.)
    if (i % 4 === 3) await new Promise((res) => setTimeout(res, 0));
  }
  const img = g.createImageData(o.width, o.height);
  for (let k = 0; k < sum.length; k++) img.data[k] = Math.round(sum[k] / Math.max(1, taken));
  g.putImageData(img, 0, 0);
  cam.clearViewOffset();
  // Freed: the picture is what is kept.
  for (const m of mats) m.dispose();
  floor?.geometry.dispose();
  env.dispose();
  pmrem.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
