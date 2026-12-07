// Run: npx tsx tests/faceedit.test.ts - direct face edits on real OpenCascade solids.
import opencascade from "replicad-opencascadejs";
import { basicFaceExtrusion, makeCylinder, makeBox, measureVolume, setOC, Vector, type Shape3D } from "replicad";
import { deleteFace, offsetFace, replaceFacePlane } from "../src/kernel/faceEdit";
import { regionFaces } from "../src/kernel/sketchGeom";
import { shapeValid } from "../src/kernel/health";
import { arrangement, regionRef } from "../src/sketch/regions";

setOC(await (opencascade as unknown as () => Promise<any>)());
const XY = { origin: [0, 0, 0] as [number, number, number], xDir: [1, 0, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number] };
const near = (a: number, b: number, tol = 1e-3) => Math.abs(a - b) < tol * Math.max(1, Math.abs(b));
const faceWith = (s: Shape3D, pred: (n: number[], c: number[], t: string) => boolean) =>
  s.faces.find((f) => pred(f.normalAt().toTuple(), f.center.toTuple(), f.geomType))!;

const checks: [string, () => string][] = [
  ["box: offset top +5 keeps a box", () => {
    const box = makeBox([0, 0, 0], [20, 10, 10]) as Shape3D;
    const r = offsetFace(box, faceWith(box, (n) => n[2] > 0.9), 5);
    if (!near(measureVolume(r), 20 * 10 * 15) || r.faces.length !== 6) throw new Error(`vol ${measureVolume(r)} faces ${r.faces.length}`);
    return `vol ${measureVolume(r).toFixed(1)}, ${r.faces.length} faces`;
  }],
  ["D-shape: flat face pushed out extends the round side", () => {
    // Half disc (radius 10) extruded; push the flat side outward by 3.
    const es: any[] = [{ id: "l", kind: "line", a: [-10, 0], b: [10, 0] }, { id: "a", kind: "arc", a: [10, 0], m: [0, 10], b: [-10, 0] }];
    const f = regionFaces(es, XY, arrangement(es).regions.map(regionRef))[0];
    const d = basicFaceExtrusion(f, new Vector([0, 0, 5])) as Shape3D;
    const flat = faceWith(d, (n, _c, t) => t === "PLANE" && n[1] < -0.9);
    const r = offsetFace(d, flat, 3);
    // Extending the arc downward by 3 (not a prism): faces stay 4, and the round face continues the circle.
    const round = r.faces.filter((x) => x.geomType === "CYLINDRE");
    if (r.faces.length !== 4 || round.length !== 1) throw new Error(`${r.faces.length} faces, ${round.length} round`);
    return `${r.faces.length} faces, vol ${measureVolume(r).toFixed(1)}`;
  }],
  ["cylinder radius 5 → 7", () => {
    const c = makeCylinder(5, 10) as Shape3D;
    const r = offsetFace(c, faceWith(c, (_n, _c, t) => t === "CYLINDRE"), 2);
    if (!near(measureVolume(r), Math.PI * 49 * 10, 2e-3)) throw new Error(`vol ${measureVolume(r)}`);
    return `vol ${measureVolume(r).toFixed(1)}`;
  }],
  ["hole radius 3 → 2 (offset +1 adds material)", () => {
    const plate = (makeBox([-10, -10, 0], [10, 10, 4]) as Shape3D).cut(makeCylinder(3, 4) as Shape3D);
    const wall = faceWith(plate, (_n, _c, t) => t === "CYLINDRE");
    const r = offsetFace(plate, wall, 1);
    if (!near(measureVolume(r), 400 * 4 - Math.PI * 4 * 4, 2e-3)) throw new Error(`vol ${measureVolume(r)}`);
    return `vol ${measureVolume(r).toFixed(1)}`;
  }],
  ["delete a fillet face → sharp box", () => {
    const box = makeBox([0, 0, 0], [20, 10, 10]) as Shape3D;
    const fil = box.fillet(2, (e) => e.inDirection("Y").ofCurveType("LINE").containsPoint([20, 5, 10]));
    const ff = faceWith(fil, (_n, _c, t) => t === "CYLINDRE");
    const r = deleteFace(fil, ff);
    if (!near(measureVolume(r), 2000)) throw new Error(`vol ${measureVolume(r)}, faces ${r.faces.length}`);
    return `vol ${measureVolume(r).toFixed(1)}, ${r.faces.length} faces`;
  }],
  ["delete an inside-corner fillet → sharp L again (no extra block)", () => {
    // L-shape: a 20×20×10 block with a 10×10 notch out of one corner, inner edge filleted.
    const L = (makeBox([0, 0, 0], [20, 20, 10]) as Shape3D).cut(makeBox([10, 10, -1], [21, 21, 11]) as Shape3D);
    const fil = L.fillet(3, (e) => e.inDirection("Z").containsPoint([10, 10, 5]));
    const before = measureVolume(L);
    const ff = faceWith(fil, (_n, _c, t) => t === "CYLINDRE");
    const r = deleteFace(fil, ff);
    if (!near(measureVolume(r), before)) throw new Error(`vol ${measureVolume(r)} vs ${before} (filleted ${measureVolume(fil)})`);
    return `vol ${measureVolume(r).toFixed(1)}, ${r.faces.length} faces`;
  }],
  ["delete a hole wall → solid plate", () => {
    const plate = (makeBox([-10, -10, 0], [10, 10, 4]) as Shape3D).cut(makeCylinder(3, 4) as Shape3D);
    const r = deleteFace(plate, faceWith(plate, (_n, _c, t) => t === "CYLINDRE"));
    if (!near(measureVolume(r), 1600)) throw new Error(`vol ${measureVolume(r)}`);
    return `vol ${measureVolume(r).toFixed(1)}`;
  }],
  ["tilt the top face 10° about its edge", () => {
    const box = makeBox([0, 0, 0], [20, 10, 10]) as Shape3D;
    const a = (10 * Math.PI) / 180;
    // Plane through the top edge at x=0, tilted down towards +x.
    const r = replaceFacePlane(box, faceWith(box, (n) => n[2] > 0.9), { origin: [0, 5, 10], normal: [Math.sin(a), 0, Math.cos(a)], xDir: [1, 0, 0] });
    const expect = 20 * 10 * 10 - 0.5 * 20 * (20 * Math.tan(a)) * 10;
    if (!near(measureVolume(r), expect, 2e-3)) throw new Error(`vol ${measureVolume(r)} vs ${expect}`);
    return `vol ${measureVolume(r).toFixed(1)}, ${r.faces.length} faces`;
  }],
  ["zigzag (inward corners): top offset ±3 and moved up 4 keep the whole outline", () => {
    const L = (id: string, a: number[], b: number[]) => ({ id, kind: "line", a, b });
    const es: any[] = [L("1", [0, 0], [0, 50]), L("2", [0, 50], [20, 50]), L("3", [20, 50], [10, 40]), L("4", [10, 40], [20, 30]), L("5", [20, 30], [10, 20]), L("6", [10, 20], [20, 10]), L("7", [20, 10], [20, 0]), L("8", [20, 0], [0, 0])];
    const f = regionFaces(es, XY, arrangement(es).regions.map(regionRef))[0];
    const z = basicFaceExtrusion(f, new Vector([0, 0, 43])) as Shape3D;
    const top = () => faceWith(z, (n) => n[2] > 0.9);
    const up = offsetFace(z, top(), 3);
    const down = offsetFace(z, top(), -3);
    const moved = replaceFacePlane(z, top(), { origin: [0, 0, 47], xDir: [1, 0, 0], normal: [0, 0, 1] });
    const v = [up, down, moved].map((x) => measureVolume(x));
    if (!near(v[0], 800 * 46) || !near(v[1], 800 * 40) || !near(v[2], 800 * 47)) throw new Error(`volumes ${v.map((x) => x.toFixed(0))}`);
    return `volumes ${v.map((x) => x.toFixed(0)).join(" / ")}`;
  }],
  ["every top edge rounded 3: the top moved up 5 and down 2, the rounds going with it", () => {
    // (The rounds run into each other at the corners: the move was refused, "can't be moved cleanly around its
    // fillet".)
    const box = (makeBox([0, 0, 0], [40, 30, 20]) as Shape3D).fillet(3, (e) => e.inPlane("XY", 20));
    const v0 = measureVolume(box);
    const top = () => faceWith(box, (n, c) => n[2] > 0.999 && c[2] > 19.99);
    const up = replaceFacePlane(box, top(), { origin: [0, 0, 25], xDir: [1, 0, 0], normal: [0, 0, 1] });
    const down = replaceFacePlane(box, top(), { origin: [0, 0, 18], xDir: [1, 0, 0], normal: [0, 0, 1] });
    const v = [up, down].map((x) => measureVolume(x));
    const rounds = (s: Shape3D) => s.faces.filter((f) => f.geomType === "CYLINDRE").length;
    if (!near(v[0], v0 + 6000, 1e-5) || !near(v[1], v0 - 2400, 1e-5) || rounds(up) !== 4 || rounds(down) !== 4) throw new Error(`volumes ${v.map((x) => (x - v0).toFixed(2))} more, rounds ${rounds(up)} / ${rounds(down)}`);
    return `volumes ${v.map((x) => x.toFixed(0)).join(" / ")}`;
  }],
  ["a blind hole 10 deep: the top moved down past its floor leaves a plain block, part way a shallower hole", () => {
    // (A post was left standing where the hole had been, as tall as the top went past the floor.)
    const box = (makeBox([0, 0, 0], [40, 30, 20]) as Shape3D).cut(makeCylinder(4, 20, [20, 15, 10]) as Shape3D);
    const top = () => faceWith(box, (n, c) => n[2] > 0.999 && c[2] > 19.99);
    const to = (z: number) => replaceFacePlane(box, top(), { origin: [0, 0, z], xDir: [1, 0, 0], normal: [0, 0, 1] });
    const v = [8, 2, 12].map((z) => measureVolume(to(z)));
    if (!near(v[0], 1200 * 8, 1e-6) || !near(v[1], 1200 * 2, 1e-6) || !near(v[2], 1200 * 12 - Math.PI * 16 * 2, 1e-6)) throw new Error(`volumes ${v.map((x) => x.toFixed(2))}`);
    return `volumes ${v.map((x) => x.toFixed(0)).join(" / ")}`;
  }],
  ["a post standing on the top: the top moved down, the post goes down with it to the new top", () => {
    const box = (makeBox([0, 0, 0], [40, 30, 20]) as Shape3D).fuse(makeCylinder(4, 10, [20, 15, 20]) as Shape3D);
    const top = faceWith(box, (n, c) => n[2] > 0.999 && Math.abs(c[2] - 20) < 1e-6);
    const v = measureVolume(replaceFacePlane(box, top, { origin: [0, 0, 15], xDir: [1, 0, 0], normal: [0, 0, 1] }));
    if (!near(v, 1200 * 15 + Math.PI * 16 * 15, 1e-6)) throw new Error(`volume ${v.toFixed(2)}`);
    return `volume ${v.toFixed(0)}`;
  }],
  ["cylinder: top tilted 40 either way about a line across its middle (the side its seam is on rising too)", () => {
    const out: string[] = [];
    for (const a of [40, -40, -30, -60]) {
      // (Drawn as a sketch circle is: a kernel-made cylinder has its seam elsewhere.)
      const es: any[] = [{ id: "c", kind: "circle", center: [0, 0], radius: 10 }];
      const cyl = basicFaceExtrusion(regionFaces(es, XY, arrangement(es).regions.map(regionRef))[0], new Vector([0, 0, 20])) as Shape3D;
      const t = (a * Math.PI) / 180;
      const r = replaceFacePlane(cyl, faceWith(cyl, (n) => n[2] > 0.9), { origin: [0, 0, 20], normal: [Math.sin(t), 0, Math.cos(t)], xDir: [Math.cos(t), 0, -Math.sin(t)] });
      if (!shapeValid(r) || r.faces.length !== 3 || !near(measureVolume(r), Math.PI * 100 * 20, 1e-6)) throw new Error(`${a}: valid ${shapeValid(r)}, ${r.faces.length} faces, vol ${measureVolume(r).toFixed(2)}`);
      out.push(`${a}: ok`);
    }
    return out.join(", ");
  }],
];

let failed = 0;
for (const [name, fn] of checks) {
  try {
    console.log("ok  ", name, "-", fn());
  } catch (e) {
    failed++;
    console.log("FAIL", name, "-", e instanceof Error ? e.message : e);
  }
}
process.exit(failed ? 1 : 0);
