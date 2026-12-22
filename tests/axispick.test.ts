// Run: npx tsx tests/axispick.test.ts - with perspective on, an axis or a long edge with one end behind the eye can be
// tapped where it is seen; and the zoom goes to what is on screen, not to a hidden body.
import { check, done } from "./kit";
const stub: any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : stub), apply: () => stub, construct: () => stub, set: () => true });
for (const k of ["document", "window", "localStorage", "navigator", "matchMedia", "requestAnimationFrame", "HTMLElement", "getComputedStyle", "self", "location"]) if (!(k in globalThis)) (globalThis as any)[k] = stub;
const { BoxGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } = await import("three");
const { Viewport } = await import("../src/view/viewport");
const { CameraController, seenPart } = await import("../src/view/camera");

const make = (ortho: boolean) => {
  const cam = new CameraController(1.5);
  (cam as any).animate = false;
  cam.setOrtho(ortho);
  cam.lookAlong([-1, 1, -0.8] as any);
  const L = 1e4;
  const axis = (id: string, d: number[]) => ({ id, a: new Vector3(...d).multiplyScalar(-L), b: new Vector3(...d).multiplyScalar(L) });
  const v: any = Object.create(Viewport.prototype);
  Object.assign(v, { cam, raycaster: new Raycaster(), cpoints: [], bodies: new Map(), hiddenIds: new Set(), poses: null, clip: null, planeMeshes: [], imageMeshes: [], profileMeshes: [], sketchPoints: [], selectThrough: false, axisLines: [axis("x", [1, 0, 0]), axis("y", [0, 1, 0]), axis("z", [0, 0, 1])] });
  Object.defineProperty(v, "width", { value: 1500 });
  Object.defineProperty(v, "height", { value: 1000 });
  cam.camera.updateMatrixWorld();
  return { v, cam };
};
for (const ortho of [true, false]) {
  const { v, cam } = make(ortho);
  const step = cam.distance * 0.2;
  const got = [["x", [1, 0, 0]], ["y", [0, 1, 0]], ["z", [0, 0, 1]]].map(([id, d]) => {
    const s = v.toScreen(new Vector3(...(d as [number, number, number])).multiplyScalar(step));
    return [id, v.pick(s[0], s[1], { bodies: false, planes: false, profiles: false, curves: false, axes: true, edgeTolPx: 8 })?.id];
  });
  check(`${ortho ? "flat view" : "perspective"}: each of three axes 20 m long tapped where it is seen: that one`, got.every(([a, b]) => a === b), got);
}
{
  const { v, cam } = make(false);
  const a = new Vector3(-1e4, 0, 0), b = new Vector3(1e4, 0, 0);
  const part = seenPart(cam.camera as any, a, b)!;
  const [sa, sb] = [v.toScreen(part.a), v.toScreen(part.b)];
  const want = new Vector3(cam.distance * 0.1, 0, 0);
  const s = v.toScreen(want);
  const t = Math.hypot(s[0] - sa[0], s[1] - sa[1]) / Math.hypot(sb[0] - sa[0], sb[1] - sa[1]);
  const p = part.a.clone().lerp(part.b, part.along(t));
  check("a point of its seen part, from where it is on the screen: that point", p.distanceTo(want) < cam.distance * 1e-3, [p.toArray(), want.toArray()]);
  const eye = cam.camera.position, back = eye.clone().multiplyScalar(2);
  check("a line wholly behind the eye: none of it", seenPart(cam.camera as any, back, back.clone().multiplyScalar(2)) === null);
}
{
  const { v, cam } = make(true);
  const box = (at: number) => {
    const mesh = new Mesh(new BoxGeometry(10, 10, 10), new MeshBasicMaterial());
    mesh.position.copy(cam.camera.position.clone().normalize().multiplyScalar(at));
    mesh.updateMatrixWorld(true);
    return { mesh };
  };
  v.bodies = new Map([["back", box(0)], ["front", box(40)]]);
  const s = v.toScreen(new Vector3(0, 0, 0));
  const shown = v.worldUnder(s[0], s[1]);
  v.hiddenIds = new Set(["front"]);
  const hidden = v.worldUnder(s[0], s[1]);
  check("the zoom's point: on the nearer body, and on the one behind once that is hidden", shown.length() > 25 && hidden.length() < 15, [shown.length(), hidden.length()]);
}
done();
