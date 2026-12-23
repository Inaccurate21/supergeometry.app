// Render: a picture of the model as a photograph - real materials (metal shines, plastic is satin, glass lets
// light through), a studio's light all round, soft shadows on the floor and in the corners.
//
// How: the model is drawn many times, each time with the sun moved a little within its disc (soft shadows), a
// second light from a random place in the sky (light reaching into the corners less than onto the open faces -
// ambient occlusion), the camera moved by less than a pixel (smooth edges) and, for a depth of field, across its
// lens's opening (what is off the focus blurs); the pictures are averaged.

import {
  ACESFilmicToneMapping,
  Box3,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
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
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { MaterialDef } from "../doc/types";

export type Finish = "auto" | "polished" | "satin" | "matte";
export type Backdrop = "studio" | "white" | "dark" | "transparent" | "colour" | "gradient";
/** Photo: as it would look. Clay: every body one plain matte white (the shape alone). Edges: the photo with its edges
 *  drawn. Technical: clay with its edges drawn - an illustration. */
export type RenderStyle = "photo" | "clay" | "edges" | "technical";

export interface Look {
  color: string;
  metalness: number;
  roughness: number;
  /** Light through it (glass, clear plastic), 0-1. */
  transmission: number;
  opacity: number;
  clearcoat: number;
  /** A glow of its own colour (a lamp, a screen), 0-1. */
  glow?: number;
  /** A sheen of soft fibres (rubber, cloth), 0-1. */
  sheen?: number;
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

/** The looks a body can be given in Render (beside "by its material"), each a surface of its own. */
export const LOOKS: { id: string; name: string; look: Omit<Look, "color" | "opacity"> & { color?: string } }[] = [
  { id: "polishedMetal", name: "Polished metal", look: { metalness: 1, roughness: 0.08, transmission: 0, clearcoat: 0, color: "#c9ccd1" } },
  { id: "brushedMetal", name: "Brushed metal", look: { metalness: 1, roughness: 0.38, transmission: 0, clearcoat: 0, color: "#b9bdc4" } },
  { id: "chrome", name: "Chrome", look: { metalness: 1, roughness: 0.02, transmission: 0, clearcoat: 0, color: "#f2f4f7" } },
  { id: "gold", name: "Gold", look: { metalness: 1, roughness: 0.18, transmission: 0, clearcoat: 0, color: "#e3b53e" } },
  { id: "copper", name: "Copper", look: { metalness: 1, roughness: 0.25, transmission: 0, clearcoat: 0, color: "#c8794e" } },
  { id: "anodized", name: "Anodized aluminium", look: { metalness: 0.85, roughness: 0.35, transmission: 0, clearcoat: 0.2 } },
  { id: "glossPlastic", name: "Gloss plastic", look: { metalness: 0, roughness: 0.12, transmission: 0, clearcoat: 0.8 } },
  { id: "satinPlastic", name: "Satin plastic", look: { metalness: 0, roughness: 0.42, transmission: 0, clearcoat: 0.1 } },
  { id: "matte", name: "Matte", look: { metalness: 0, roughness: 0.9, transmission: 0, clearcoat: 0 } },
  { id: "printed", name: "3D print", look: { metalness: 0, roughness: 0.6, transmission: 0, clearcoat: 0.05, sheen: 0.3 } },
  { id: "rubber", name: "Rubber", look: { metalness: 0, roughness: 0.95, transmission: 0, clearcoat: 0, sheen: 0.6, color: "#2b2d30" } },
  { id: "glass", name: "Clear glass", look: { metalness: 0, roughness: 0.02, transmission: 0.95, clearcoat: 0, color: "#ffffff" } },
  { id: "frosted", name: "Frosted glass", look: { metalness: 0, roughness: 0.45, transmission: 0.9, clearcoat: 0, color: "#f4f7fa" } },
  { id: "tinted", name: "Tinted clear plastic", look: { metalness: 0, roughness: 0.08, transmission: 0.75, clearcoat: 0.3 } },
  { id: "ceramic", name: "Ceramic", look: { metalness: 0, roughness: 0.2, transmission: 0, clearcoat: 0.9, color: "#f4f1ea" } },
  { id: "wood", name: "Varnished wood", look: { metalness: 0, roughness: 0.5, transmission: 0, clearcoat: 0.5, color: "#a8743f" } },
  { id: "paint", name: "Car paint", look: { metalness: 0.4, roughness: 0.3, transmission: 0, clearcoat: 1 } },
  { id: "concrete", name: "Concrete", look: { metalness: 0, roughness: 0.95, transmission: 0, clearcoat: 0, color: "#9c9a95" } },
  { id: "glow", name: "Glowing", look: { metalness: 0, roughness: 0.5, transmission: 0, clearcoat: 0, glow: 1 } },
];

/** A look from the list on a body of this colour (its own colour, unless the look has one or `color` is given). */
export function namedLook(id: string, bodyColor: string, opacity: number, color?: string): Look | null {
  const l = LOOKS.find((x) => x.id === id);
  if (!l) return null;
  return { ...l.look, color: color ?? l.look.color ?? bodyColor, opacity: l.look.transmission ? 1 : opacity };
}

/** Light all round: the sun, the sky, the room's own light. */
export interface Lighting {
  /** Where the sun is: around (degrees; 0 is behind the camera, + to its right when `withCamera`) and how high. */
  sunAzimuth: number;
  sunElevation: number;
  /** How wide the sun is: 0.02 (a hard shadow) to 0.6 (a cloudy day's). */
  softness: number;
  sunColor: string;
  sunPower: number;
  skyColor: string;
  skyPower: number;
  /** The room's light reflected in everything (glossy surfaces show it). */
  roomPower: number;
  exposure: number;
  /** The sun keeps its place relative to the camera (each shot lit alike), or stays where it is in the world. */
  withCamera: boolean;
}

export const LIGHTS: { id: string; name: string; light: Omit<Lighting, "withCamera" | "exposure"> }[] = [
  { id: "studio", name: "Studio", light: { sunAzimuth: 35, sunElevation: 50, softness: 0.1, sunColor: "#ffffff", sunPower: 2.2, skyColor: "#ffffff", skyPower: 0.45, roomPower: 0.6 } },
  { id: "softbox", name: "Soft box", light: { sunAzimuth: 25, sunElevation: 60, softness: 0.45, sunColor: "#ffffff", sunPower: 2, skyColor: "#ffffff", skyPower: 0.6, roomPower: 0.75 } },
  { id: "daylight", name: "Daylight", light: { sunAzimuth: 50, sunElevation: 55, softness: 0.05, sunColor: "#fff4e0", sunPower: 2.8, skyColor: "#d7e5ff", skyPower: 0.6, roomPower: 0.7 } },
  { id: "overcast", name: "Overcast", light: { sunAzimuth: 30, sunElevation: 70, softness: 0.6, sunColor: "#f3f6fa", sunPower: 0.9, skyColor: "#eef2f8", skyPower: 1.1, roomPower: 1 } },
  { id: "sunset", name: "Sunset", light: { sunAzimuth: 70, sunElevation: 12, softness: 0.06, sunColor: "#ffb067", sunPower: 2.6, skyColor: "#93a8ff", skyPower: 0.35, roomPower: 0.35 } },
  { id: "dramatic", name: "Dramatic", light: { sunAzimuth: 110, sunElevation: 25, softness: 0.04, sunColor: "#ffffff", sunPower: 3.2, skyColor: "#ffffff", skyPower: 0.1, roomPower: 0.15 } },
  { id: "rim", name: "Back light", light: { sunAzimuth: 170, sunElevation: 30, softness: 0.08, sunColor: "#ffffff", sunPower: 3, skyColor: "#e6ecff", skyPower: 0.35, roomPower: 0.45 } },
  { id: "night", name: "Night", light: { sunAzimuth: 40, sunElevation: 40, softness: 0.15, sunColor: "#b9ccff", sunPower: 0.9, skyColor: "#2c3a66", skyPower: 0.25, roomPower: 0.12 } },
];

export interface RenderPart {
  geometry: BufferGeometry;
  matrix: Matrix4;
  look: Look;
  /** A face's own look laid on its body (drawn just over it, casting no shadow of its own): a decal's picture, by
   *  the geometry's uv (where it is clear, the body shows through). */
  overlay?: { image: HTMLCanvasElement | null };
}

export interface RenderOptions {
  width: number;
  height: number;
  samples: number;
  backdrop: Backdrop;
  /** The backdrop's colour ("colour"), and the bottom's ("gradient": `background` at the top). */
  background?: string;
  background2?: string;
  /** Shadows on a floor under the model. */
  floor: boolean;
  /** The model mirrored in the floor, 0 (none) to 1. */
  reflection?: number;
  /** The camera (copied): its way of looking and its shape - the picture is the largest one of its own shape inside it. */
  camera: PerspectiveCamera | OrthographicCamera;
  /** The model fitted in the picture (with `margin` round it, 0.15 = 15 %) rather than as the camera has it. */
  fit?: boolean;
  margin?: number;
  /** A lens of its own (degrees up and down); missing: the camera's. */
  fov?: number;
  style?: RenderStyle;
  light?: Lighting;
  /** Depth of field: 0 (all sharp) to 1 (a wide-open lens); `focus` moves the sharp plane from the model's middle,
   *  -1 (its near side) to 1 (its far side). */
  aperture?: number;
  focus?: number;
  /** Written into the bottom left corner. */
  caption?: string;
  /** Without `light`: the sun's way and the exposure. */
  sun?: [number, number, number];
  exposure?: number;
  /** Called after each sample (0-1); returning false stops it (the picture so far is kept). */
  progress?: (done: number) => boolean | void;
  /** The picture so far, now and then (every few samples): shown while it renders. */
  preview?: (picture: HTMLCanvasElement, done: number) => void;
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

/** A lens (mm, on 35 mm film: 24 mm high) as the camera's angle up and down, degrees. */
export function lensFov(mm: number): number {
  return (2 * Math.atan(12 / Math.max(1, mm)) * 180) / Math.PI;
}
/** The other way: the lens of an angle up and down. */
export function fovLens(fov: number): number {
  return 12 / Math.tan((fov * Math.PI) / 360);
}

/**
 * The angle up and down a picture of shape `picture` (width / height) needs to be the largest one of that shape inside
 * a view of shape `view` looking with `fov`: as tall as the view where it is narrower, less tall where it is wider.
 */
export function frameFov(fov: number, view: number, picture: number): number {
  if (picture <= view) return fov;
  const t = (Math.tan((fov * Math.PI) / 360) * view) / picture;
  return (2 * Math.atan(t) * 180) / Math.PI;
}

/** Where the picture sits in a view of `vw` × `vh` px: the largest rectangle of the picture's shape in its middle. */
export function frameIn(vw: number, vh: number, picture: number): { x: number; y: number; w: number; h: number } {
  const w = Math.min(vw, vh * picture);
  const h = w / picture;
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
}

/** The way from the model to the sun, for these lights seen from a camera looking along `look`. */
export function sunWay(l: Pick<Lighting, "sunAzimuth" | "sunElevation" | "withCamera">, look: Vector3): Vector3 {
  // Around: from behind the camera (0°), turning to its right; or from the world's -Y (0°) round Z.
  const back = l.withCamera ? Math.atan2(-look.y, -look.x) : -Math.PI / 2;
  const az = back - (l.sunAzimuth * Math.PI) / 180;
  const el = (Math.max(2, Math.min(89, l.sunElevation)) * Math.PI) / 180;
  return new Vector3(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)).normalize();
}

const lightness = (c: string) => new Color(c).getHSL({ h: 0, s: 0, l: 0 }).l;

/** The picture (a canvas). */
export async function renderPicture(parts: RenderPart[], o: RenderOptions): Promise<HTMLCanvasElement> {
  const style = o.style ?? "photo";
  const clay = style === "clay" || style === "technical";
  const lined = style === "edges" || style === "technical";
  const light: Lighting = o.light ?? { ...LIGHTS[0].light, exposure: o.exposure ?? 1, withCamera: false, sunAzimuth: 0, sunElevation: 0 };
  const canvas = document.createElement("canvas");
  canvas.width = o.width;
  canvas.height = o.height;
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(o.width, o.height, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = o.light ? light.exposure : (o.exposure ?? 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = o.light ? light.roomPower : 0.6;
  // (A gradient, a transparent picture: drawn with nothing behind, the backdrop put under it at the end.)
  const bg = o.backdrop === "white" ? "#ffffff" : o.backdrop === "dark" ? "#16181c" : o.backdrop === "studio" ? "#d9dce1" : o.backdrop === "colour" ? (o.background ?? "#d9dce1") : null;
  scene.background = bg ? new Color(bg) : null;
  const darkBack = bg ? lightness(bg) < 0.3 : o.backdrop === "gradient" ? lightness(o.background2 ?? "#9aa1ab") < 0.3 : false;

  const box = new Box3();
  const disposables: { dispose(): void }[] = [];
  const reflect = Math.max(0, Math.min(1, o.reflection ?? 0));
  const meshes: Mesh[] = [];
  for (const p of parts) {
    // (Clay is the shape alone: no face colours, no decals.)
    if (clay && p.overlay) continue;
    const l: Look = clay ? { color: "#eceae5", metalness: 0, roughness: 0.62, transmission: 0, opacity: 1, clearcoat: 0 } : p.look;
    const mat = new MeshPhysicalMaterial({
      color: new Color(l.color),
      metalness: l.metalness,
      roughness: l.roughness,
      transmission: l.transmission,
      thickness: l.transmission ? 2 : 0,
      ior: 1.5,
      clearcoat: l.clearcoat,
      clearcoatRoughness: 0.2,
      sheen: l.sheen ?? 0,
      sheenRoughness: 0.8,
      sheenColor: new Color(l.color),
      emissive: new Color(l.glow ? l.color : "#000000"),
      emissiveIntensity: l.glow ?? 0,
      transparent: l.opacity < 1,
      opacity: l.opacity,
    });
    disposables.push(mat);
    if (p.overlay) {
      // Over its body: pulled toward the camera, nothing of it hidden by the face it lies on.
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -2;
      if (p.overlay.image) {
        const tex = new CanvasTexture(p.overlay.image);
        tex.colorSpace = SRGBColorSpace;
        disposables.push(tex);
        mat.map = tex;
        mat.transparent = true;
        mat.depthWrite = false;
      }
    }
    const m = new Mesh(p.geometry, mat);
    m.matrixAutoUpdate = false;
    m.matrix.copy(p.matrix);
    m.castShadow = !p.overlay;
    m.receiveShadow = true;
    scene.add(m);
    m.updateMatrixWorld(true);
    // (A face's look is not a shape of its own: no edges, no mirrored copy, no part in the framing.)
    if (p.overlay) continue;
    box.expandByObject(m);
    meshes.push(m);
  }
  if (box.isEmpty()) box.set(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
  const centre = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());
  const radius = Math.max(size.length() / 2, 1e-3);
  const floorZ = box.min.z - radius * 1e-3;

  // Edges: the shape's creases (over 25°), drawn as lines about a thousandth of the picture wide.
  if (lined)
    for (const m of meshes) {
      const eg = new EdgesGeometry(m.geometry, 25);
      const lg = new LineSegmentsGeometry().fromEdgesGeometry(eg);
      eg.dispose();
      const lm = new LineMaterial({ color: 0x1b1d21, linewidth: Math.max(1, Math.min(o.width, o.height) / 900), worldUnits: false, transparent: style !== "technical", opacity: style === "technical" ? 1 : 0.7 });
      lm.resolution.set(o.width, o.height);
      const line = new LineSegments2(lg, lm);
      line.matrixAutoUpdate = false;
      line.matrix.copy(m.matrix);
      line.renderOrder = 2;
      scene.add(line);
      disposables.push(lg, lm);
    }

  // The model in the floor, as on a shiny table: a mirrored copy, faded.
  if (reflect > 0 && o.floor)
    for (const m of meshes) {
      const mat = (m.material as MeshPhysicalMaterial).clone();
      mat.transparent = true;
      mat.opacity = (m.material as MeshPhysicalMaterial).opacity * reflect * 0.55;
      mat.side = DoubleSide;
      mat.depthWrite = false;
      disposables.push(mat);
      const r = new Mesh(m.geometry, mat);
      r.matrixAutoUpdate = false;
      // Mirrored in the plane z = floorZ: z → 2·floorZ − z.
      r.matrix.copy(new Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 2 * floorZ, 0, 0, 0, 1).multiply(m.matrix));
      r.renderOrder = -1;
      scene.add(r);
    }

  // The floor: shadows only (the backdrop shows through), a hair under the model.
  if (o.floor) {
    const fg = new PlaneGeometry(radius * 12, radius * 12);
    const fm = new ShadowMaterial({ opacity: darkBack ? 0.6 : 0.42 });
    disposables.push(fg, fm);
    const floor = new Mesh(fg, fm);
    floor.position.set(centre.x, centre.y, floorZ);
    floor.receiveShadow = true;
    scene.add(floor);
  }

  const shadowLight = (intensity: number, color: string) => {
    const l = new DirectionalLight(new Color(color), intensity);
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
  const sun = shadowLight(o.light ? light.sunPower : 2.2, o.light ? light.sunColor : "#ffffff");
  const sky = shadowLight(o.light ? light.skyPower : 0.45, o.light ? light.skyColor : "#ffffff");

  const cam = o.camera.clone() as PerspectiveCamera | OrthographicCamera;
  const persp = (cam as PerspectiveCamera).isPerspectiveCamera;
  const aspect = o.width / o.height;
  if (persp) {
    const pc = cam as PerspectiveCamera;
    // The picture: the largest one of its shape inside the camera's view (what the frame on the view shows).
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
    // The model in the middle of the picture, filling it but for the margin (the way of looking kept).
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
  }
  const d0 = cam.position.distanceTo(centre);
  if (persp) {
    cam.near = Math.max(d0 - radius * 4, d0 * 0.01, 1e-4);
    cam.far = d0 + radius * 20;
  } else {
    cam.near = -d0 - radius * 20;
    cam.far = d0 + radius * 20;
  }
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  // The sun's way, and two ways square to it for its disc.
  cam.getWorldDirection(dir);
  const sunDir = o.light ? sunWay(light, dir) : new Vector3(...(o.sun ?? [0.45, -0.6, 1])).normalize();
  const u = new Vector3().crossVectors(sunDir, Math.abs(sunDir.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)).normalize();
  const v = new Vector3().crossVectors(sunDir, u);
  const spread = o.light ? Math.max(0.01, Math.min(0.8, light.softness)) : 0.1;

  // Depth of field: the camera moved across its lens's opening, still looking at the same point on the sharp plane.
  const aperture = persp ? Math.max(0, Math.min(1, o.aperture ?? 0)) * radius * 0.12 : 0;
  const camPos = cam.position.clone();
  const camQuat = cam.quaternion.clone();
  const camUp0 = cam.up.clone();
  const camRight = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  const camUp = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
  const focusAt = centre.clone().addScaledVector(dir, Math.max(-1, Math.min(1, o.focus ?? 0)) * radius);
  const focusPoint = camPos.clone().addScaledVector(dir, Math.max(1e-6, focusAt.clone().sub(camPos).dot(dir)));

  const out = document.createElement("canvas");
  out.width = o.width;
  out.height = o.height;
  const g = out.getContext("2d", { willReadFrequently: true })!;
  // Added up as light (each colour weighed by how much of it is there), averaged at the end: edges against nothing
  // keep their colour (no dark fringe on a transparent picture).
  const sum = new Float32Array(o.width * o.height * 4);
  let taken = 0;
  const n = Math.max(1, Math.round(o.samples));
  const every = Math.max(4, Math.round(n / 8));
  const average = () => {
    const img = g.createImageData(o.width, o.height);
    const d = img.data;
    const k = 1 / Math.max(1, taken);
    for (let p = 0; p < d.length; p += 4) {
      const a = sum[p + 3];
      if (a <= 0) continue;
      d[p] = Math.round(sum[p] / a);
      d[p + 1] = Math.round(sum[p + 1] / a);
      d[p + 2] = Math.round(sum[p + 2] / a);
      d[p + 3] = Math.round(a * k);
    }
    return img;
  };
  for (let i = 0; i < n; i++) {
    // The sun within its disc; the sky light anywhere above the floor.
    const [dx, dy] = inDisc(halton(i + 1, 2), halton(i + 1, 3));
    const sd = sunDir.clone().addScaledVector(u, dx * spread).addScaledVector(v, dy * spread).normalize();
    sun.position.copy(centre).addScaledVector(sd, radius * 4);
    const z = 0.55 + 0.45 * halton(i + 1, 5);
    const a = 2 * Math.PI * halton(i + 1, 7);
    const r = Math.sqrt(1 - z * z);
    sky.position.copy(centre).add(new Vector3(r * Math.cos(a), r * Math.sin(a), z).multiplyScalar(radius * 4));
    if (aperture > 0) {
      const [ax, ay] = inDisc(halton(i + 1, 17), halton(i + 1, 19));
      cam.position.copy(camPos).addScaledVector(camRight, ax * aperture).addScaledVector(camUp, ay * aperture);
      cam.up.copy(camUp);
      cam.lookAt(focusPoint);
      cam.updateMatrixWorld(true);
    }
    // Less than a pixel's shift: the edges averaged smooth.
    const jx = halton(i + 1, 11) - 0.5;
    const jy = halton(i + 1, 13) - 0.5;
    cam.setViewOffset(o.width, o.height, jx, jy, o.width, o.height);
    renderer.render(scene, cam);
    g.clearRect(0, 0, o.width, o.height);
    g.drawImage(canvas, 0, 0);
    const px = g.getImageData(0, 0, o.width, o.height).data;
    for (let k = 0; k < px.length; k += 4) {
      const al = px[k + 3];
      if (!al) continue;
      sum[k] += px[k] * al;
      sum[k + 1] += px[k + 1] * al;
      sum[k + 2] += px[k + 2] * al;
      sum[k + 3] += al;
    }
    taken++;
    if (o.progress?.((i + 1) / n) === false) break;
    if (o.preview && (i + 1) % every === 0 && i + 1 < n) {
      g.putImageData(average(), 0, 0);
      o.preview(out, (i + 1) / n);
    }
    // (A breath between samples: the page stays alive.)
    if (i % 4 === 3) await new Promise((res) => setTimeout(res, 0));
  }
  cam.position.copy(camPos);
  cam.quaternion.copy(camQuat);
  cam.up.copy(camUp0);
  cam.clearViewOffset();
  g.clearRect(0, 0, o.width, o.height);
  g.putImageData(average(), 0, 0);
  finishPicture(out, o, darkBack);
  // Freed: the picture is what is kept.
  for (const d of disposables) d.dispose();
  env.dispose();
  pmrem.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}

/**
 * The edges alone (the "Edges" and "Technical" styles), drawn as the raster render draws them - creases over 25°, a
 * thousandth of the picture wide, hidden where the model is in front - on a clear picture, through `camera`: put over
 * a picture made another way (ray traced).
 */
export function edgesLayer(parts: RenderPart[], o: RenderOptions, camera: PerspectiveCamera | OrthographicCamera): HTMLCanvasElement {
  const style = o.style ?? "photo";
  const canvas = document.createElement("canvas");
  canvas.width = o.width;
  canvas.height = o.height;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(o.width, o.height, false);
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const disposables: { dispose(): void }[] = [];
  // The model in the depth only (nothing drawn of it), pushed back a little so its own edges stay in front.
  const hide = new MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: DoubleSide });
  disposables.push(hide);
  for (const p of parts) {
    if (p.overlay) continue;
    const m = new Mesh(p.geometry, hide);
    m.matrixAutoUpdate = false;
    m.matrix.copy(p.matrix);
    scene.add(m);
    const eg = new EdgesGeometry(p.geometry, 25);
    const lg = new LineSegmentsGeometry().fromEdgesGeometry(eg);
    eg.dispose();
    const lm = new LineMaterial({ color: 0x1b1d21, linewidth: Math.max(1, Math.min(o.width, o.height) / 900), worldUnits: false, transparent: style !== "technical", opacity: style === "technical" ? 1 : 0.7 });
    lm.resolution.set(o.width, o.height);
    const line = new LineSegments2(lg, lm);
    line.matrixAutoUpdate = false;
    line.matrix.copy(p.matrix);
    line.renderOrder = 2;
    scene.add(line);
    disposables.push(lg, lm);
  }
  scene.updateMatrixWorld(true);
  renderer.render(scene, camera);
  const out = document.createElement("canvas");
  out.width = o.width;
  out.height = o.height;
  out.getContext("2d")!.drawImage(canvas, 0, 0);
  for (const d of disposables) d.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}

/** A gradient backdrop put under the picture (drawn with nothing behind it), and the caption written on it. */
export function finishPicture(out: HTMLCanvasElement, o: RenderOptions, darkBack: boolean): void {
  const g = out.getContext("2d")!;
  // A gradient behind: put under the picture (drawn with nothing behind it).
  if (o.backdrop === "gradient") {
    const under = document.createElement("canvas");
    under.width = o.width;
    under.height = o.height;
    const ug = under.getContext("2d")!;
    const grad = ug.createLinearGradient(0, 0, 0, o.height);
    grad.addColorStop(0, o.background ?? "#f1f3f6");
    grad.addColorStop(1, o.background2 ?? "#9aa1ab");
    ug.fillStyle = grad;
    ug.fillRect(0, 0, o.width, o.height);
    ug.drawImage(out, 0, 0);
    g.clearRect(0, 0, o.width, o.height);
    g.drawImage(under, 0, 0);
  }
  if (o.caption?.trim()) {
    const fs = Math.max(12, Math.round(Math.min(o.width, o.height) / 40));
    g.font = `600 ${fs}px system-ui, sans-serif`;
    g.textBaseline = "bottom";
    g.fillStyle = darkBack ? "rgba(255,255,255,0.85)" : "rgba(20,22,26,0.8)";
    g.fillText(o.caption.trim(), Math.round(fs * 0.9), Math.round(o.height - fs * 0.7));
  }
}
