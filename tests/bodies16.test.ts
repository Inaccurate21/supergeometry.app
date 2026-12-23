// Run: npx tsx tests/bodies16.test.ts
// Etap 16 (bodies and assemblies 2):
// - L51 bend: a mesh bent round an axis keeps its length along the middle, ends at the angle asked; a bent STL builds;
// - L56 clone: a copy built after what is done to its original later on (a hole cut later is in the clone too);
//   a step that works on the clone itself keeps it before that step;
// - L57 align to a body: the move puts a face against another (facing it, or the same way), its middle on the other's;
// - L54 cell grid of rods: distances to the struts (cubic and with diagonals); the infill makes a closed lattice;
// - L84 motion chart: an SVG line of the speed (or X, Y, Z) over time, with its ends written;
// - L86 falling with bounces: lands where the drop lands, bounces fewer times the less bouncy, rests;
// - L87 rigid components: their joints locked where they are, their loose bodies held to the first; flexible ones not;
// - L88 a component's bodies (subfolders too, a step's second body too).
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, placeClones, regenerate } from "../src/kernel/engine";
import type { Feature, ItemFolder, SketchEntity, Vec3 } from "../src/doc/types";
import { arrangement, materialRegions, regionRef } from "../src/sketch/regions";
import { alignMove, bendMesh, subdivide } from "../src/tools/bodies16";
import { stlOf } from "../src/io/decimate";
import { infilled, latticeDistance, strutDistance, volumeOf } from "../src/io/infill";
import { componentBodies, componentItems, fall, rigidComponents, traceChart } from "../src/assembly/assembly16";
import { dropDistance, tracePath } from "../src/assembly/assembly9";
import type { Joint } from "../src/assembly/joints";
import { check, done } from "./kit";

setOC(await (opencascade as unknown as () => Promise<any>)());
const GROUND = { origin: [0, 0, 0] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3 };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

/** A box w × h × t on the ground (a sketch and its extrude), and its mesh as triangles. */
function boxSteps(id: string, w: number, h: number, t: number, at: [number, number] = [w / 2, h / 2]): Feature[] {
  const entities: SketchEntity[] = [{ id: `${id}-r`, kind: "rect", center: at, w, h, rotation: 0 } as SketchEntity];
  const regions = materialRegions(arrangement(entities)).map(regionRef);
  return [
    { id: `${id}-s`, name: "Sketch", type: "sketch", plane: GROUND, entities } as unknown as Feature,
    { id, name: "Extrude", type: "extrude", source: { kind: "profile", sketch: `${id}-s`, regions }, distance: t, mode: "new" } as unknown as Feature,
  ];
}

/** A closed box mesh (12 triangles) from lo to hi. */
function boxMesh(lo: Vec3, hi: Vec3): { positions: number[]; indices: number[] } {
  const P: number[] = [];
  for (let i = 0; i < 8; i++) P.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  // Faces wound outward.
  const F = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
  return { positions: P, indices: F };
}

// ---- L51: bend ----
{
  const m = subdivide(boxMesh([0, 0, 0], [100, 10, 4]), 2);
  check("bend: the box made fine (no edge longer than 2 mm)", m.indices.length / 3 > 1000, m.indices.length / 3);
  const b = bendMesh(m, { along: [1, 0, 0], toward: [0, 0, 1], angle: 90 });
  check("bend: the radius is length / angle (100 / (π/2))", near(b.radius, 100 / (Math.PI / 2), 1e-6), b.radius);
  // The middle line (z = 2) ends at the quarter circle's end: x = R, z = 2 + R.
  const R = b.radius;
  let endOk = false;
  let startOk = false;
  for (let i = 0; i < b.positions.length; i += 3) {
    const [x0, , z0] = [m.positions[i], m.positions[i + 1], m.positions[i + 2]];
    const [x, , z] = [b.positions[i], b.positions[i + 1], b.positions[i + 2]];
    if (near(x0, 100) && near(z0, 2)) endOk = near(x, R, 1e-6) && near(z, 2 + R, 1e-6);
    if (near(x0, 0) && near(z0, 4)) startOk = near(x, 0) && near(z, 4);
  }
  check("bend: the far end of the middle line lands at (R, 2+R): turned 90°", endOk);
  check("bend: the start stays where it was", startOk);
  // Volume kept (to within the facets): the middle line keeps its length.
  const v0 = volumeOf(m.positions, m.indices);
  const v1 = volumeOf(b.positions, b.indices);
  check("bend: the volume kept (within 1%)", Math.abs(v1 - v0) / v0 < 0.01, [v0, v1]);
  // A part bent only between 40 and 60 mm: before stays, after carries on straight upward.
  const part = bendMesh(m, { along: [1, 0, 0], toward: [0, 0, 1], angle: 90, from: 40, to: 60 });
  let flatOk = true;
  let upOk = true;
  for (let i = 0; i < part.positions.length; i += 3) {
    const x0 = m.positions[i];
    if (x0 <= 40 && !(near(part.positions[i], x0) && near(part.positions[i + 2], m.positions[i + 2]))) flatOk = false;
    // Past 60 on the middle line: x stays at 40 + R2 (vertical), z grows by what is past.
    if (x0 >= 60 && near(m.positions[i + 2], 2)) {
      const R2 = 20 / (Math.PI / 2);
      if (!near(part.positions[i], 40 + R2, 1e-6) || !near(part.positions[i + 2], 2 + R2 + (x0 - 60), 1e-6)) upOk = false;
    }
  }
  check("bend from 40 to 60: before 40 untouched", flatOk);
  check("bend from 40 to 60: past 60 it goes straight up", upOk);
  // The bent mesh as STL brought in builds a body.
  const stl = stlOf([b]);
  let s = "";
  for (let i = 0; i < stl.length; i += 0x8000) s += String.fromCharCode(...stl.subarray(i, i + 0x8000));
  const fs: Feature[] = [{ id: "imp", name: "Bent", type: "import", format: "stl", fileName: "bent", data: btoa(s) } as unknown as Feature];
  const r = await regenerate(fs);
  check("bend: the bent STL builds a body", r.bodies.length === 1 && !r.errors.length, r.errors);
}

// ---- L56: clone ----
{
  const fs: Feature[] = [
    ...boxSteps("a", 20, 20, 10),
    { id: "cl", name: "Clone", type: "transform", bodies: ["a"], copy: true, clone: true, op: { kind: "move", translate: [30, 0, 0] } } as unknown as Feature,
    // A hole cut in the original after the clone was made.
    { id: "h-s", name: "Sketch", type: "sketch", plane: { ...GROUND, origin: [0, 0, 10] }, entities: [{ id: "c", kind: "circle", center: [10, 10], radius: 4 }] } as unknown as Feature,
  ];
  const hole = materialRegions(arrangement((fs[3] as any).entities)).map(regionRef);
  fs.push({ id: "h", name: "Hole", type: "extrude", source: { kind: "profile", sketch: "h-s", regions: hole }, distance: -10, mode: "cut", target: "a" } as unknown as Feature);
  const order = placeClones(fs).map((f) => f.id);
  check("clone: moved after the later steps", order.join() === "a-s,a,h-s,h,cl", order);
  const p = await bodyProperties(fs);
  const full = 20 * 20 * 10;
  const cut = full - Math.PI * 16 * 10;
  const orig = p.find((b) => b.id === "a");
  const copy = p.find((b) => b.id !== "a");
  check("clone: the original has the hole", !!orig && near(orig.volume, cut, 1), orig?.volume);
  check("clone: the clone has the hole too (made later on the original)", !!copy && near(copy.volume, cut, 1), copy?.volume);
  check("clone: 30 mm along X", !!copy && near(copy.box[0][0], 30, 1e-3), copy?.box);
  // A plain copy (not a clone): without the hole.
  const plain = fs.map((f) => (f.id === "cl" ? ({ ...f, clone: undefined } as Feature) : f));
  const pp = await bodyProperties(plain);
  check("a plain copy keeps the body as it was then (no hole)", near(pp.find((b) => b.id !== "a")!.volume, full, 1));
  // A step on the clone itself: the clone stays before it.
  const on: Feature[] = [...fs, { id: "mv", name: "Move", type: "transform", bodies: ["cl"], copy: false, op: { kind: "move", translate: [0, 5, 0] } } as unknown as Feature];
  const o2 = placeClones([...fs.slice(0, 3), on[on.length - 1], ...fs.slice(3)]).map((f) => f.id);
  check("clone: kept before a step that works on the clone", o2.indexOf("cl") < o2.indexOf("mv"), o2);
}

// ---- L57: align ----
{
  const m = alignMove({ center: [5, 5, 10], normal: [0, 0, 1] }, { center: [50, 0, 0], normal: [1, 0, 0] });
  // Turned so +Z faces -X: a turn of 90° about +Y... applied to the face's middle stays, then shifted.
  check("align: a turn of 90°", !!m.rotate && near(m.rotate.angle, 90, 1e-9), m);
  check("align: its middle onto the other's", near(m.translate[0], 45) && near(m.translate[1], -5) && near(m.translate[2], -10));
  const rot = (p: Vec3) => {
    const r = m.rotate!;
    const k = r.axis;
    const t = (r.angle * Math.PI) / 180;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const d = k[0] * p[0] + k[1] * p[1] + k[2] * p[2];
    return [0, 1, 2].map((i) => p[i] * c + [k[1] * p[2] - k[2] * p[1], k[2] * p[0] - k[0] * p[2], k[0] * p[1] - k[1] * p[0]][i] * s + k[i] * d * (1 - c)) as Vec3;
  };
  const n = rot([0, 0, 1]);
  check("align: the face now faces the other (normal -X)", near(n[0], -1, 1e-9) && near(n[2], 0, 1e-9), n);
  const same = alignMove({ center: [0, 0, 0], normal: [0, 0, 1] }, { center: [0, 0, 5], normal: [0, 0, 1] }, true);
  check("align the same way, already facing it: no turn, a shift of 5", !same.rotate && near(same.translate[2], 5));
  const flip = alignMove({ center: [0, 0, 0], normal: [0, 0, 1] }, { center: [0, 0, 5], normal: [0, 0, 1] });
  check("align against, both facing up: half a turn", !!flip.rotate && near(flip.rotate.angle, 180, 1e-9));
  // In the kernel: a box's top face against another box's side.
  const fs: Feature[] = [...boxSteps("p", 10, 10, 10), ...boxSteps("q", 10, 10, 10, [40, 5])];
  const mv = alignMove({ center: [5, 5, 10], normal: [0, 0, 1] }, { center: [35, 5, 5], normal: [-1, 0, 0] });
  fs.push({ id: "al", name: "Move", type: "transform", bodies: ["p"], copy: false, op: { kind: "move", ...mv } } as unknown as Feature);
  const pr = await bodyProperties(fs);
  const bp = pr.find((b) => b.id === "p")!;
  check("align in the kernel: the box now ends at X 35, against the other's side", near(bp.box[1][0], 35, 1e-6), bp.box);
  check("align in the kernel: the box lies from X 25 to 35", near(bp.box[0][0], 25, 1e-6));
}

// ---- L54: cell grid of rods ----
{
  check("rods: on a cube edge, distance 0", near(strutDistance("cubic", 10, 0, 0, 3), 0));
  check("rods: in a face's middle, half a cell to the edges", near(strutDistance("cubic", 10, 5, 5, 0), 5));
  check("rods: in the cube's middle, √50 from the edges", near(strutDistance("cubic", 10, 5, 5, 5), Math.sqrt(50)));
  check("rods with diagonals: in the cube's middle, on a diagonal", near(strutDistance("bcc", 10, 5, 5, 5), 0));
  check("rods with diagonals: a point on the diagonal (2,2,2)", near(strutDistance("bcc", 10, 2, 2, 2), 0, 1e-9));
  check("rods: the infill's distance passes it on", near(latticeDistance({ kind: "bcc", cell: 10, wall: 1, shell: 2 }, 5, 5, 5), 0));
  const box = boxMesh([0, 0, 0], [30, 30, 30]);
  const made = infilled(box, { kind: "cubic", cell: 10, wall: 2, shell: 2 }, 200_000);
  const vOut = volumeOf(box.positions, box.indices);
  const v = volumeOf(made.positions, made.indices);
  check("rods infill: hollower than the solid, more than just the skin", v < vOut * 0.9 && v > vOut * 0.2, [v, vOut]);
  // Made a body (as Make it a body does: the mesh brought in as an STL): it builds, its volume the lattice's.
  const stl = stlOf([made]);
  let bin = "";
  for (let i = 0; i < stl.length; i += 0x8000) bin += String.fromCharCode(...stl.subarray(i, i + 0x8000));
  const fl: Feature[] = [{ id: "lat", name: "Lattice", type: "import", format: "stl", fileName: "lattice", data: btoa(bin) } as unknown as Feature];
  const rl = await regenerate(fl);
  const pl = await bodyProperties(fl);
  const vl = pl.reduce((a, b) => a + b.volume, 0);
  check("rods lattice as a body: builds, its volume the lattice's (within 2%)", !rl.errors.length && pl.length >= 1 && Math.abs(vl - v) / v < 0.02, [rl.errors, pl.length, vl, v]);
}

// ---- L84: motion chart ----
{
  const tr = tracePath([0, 0.5, 1, 1.5, 2], (t) => [t * 10, 0, t * t]);
  const c = traceChart(tr, "x");
  check("chart: an SVG with a line", c.svg.startsWith("<svg") && c.svg.includes("<polyline"));
  check("chart of X: from 0 to 20", near(c.lo, 0) && near(c.hi, 20), [c.lo, c.hi]);
  const pts = c.svg.match(/points="([^"]+)"/)![1].split(" ");
  check("chart: one point per moment", pts.length === 5);
  check("chart: the line rises (X grows)", Number(pts[0].split(",")[1]) > Number(pts[4].split(",")[1]));
  const sp = traceChart(tr, "speed");
  check("chart of speed: its top is the trace's top speed", near(sp.hi, tr.topSpeed));
  const flat = traceChart(tracePath([0, 1], () => [1, 1, 1]), "z");
  check("chart of a still point: drawn, not divided by nothing", !flat.svg.includes("NaN"));
}

// ---- L86: falling with bounces ----
{
  // A floor 100 mm below, nothing in the way.
  const f = fall(() => false, 100, { bounce: 0.5 });
  check("fall: rests on the floor (100 mm down)", near(f.rest, 100, 1e-3), f.rest);
  check("fall: bounced at least once", f.bounces >= 1, f.bounces);
  check("fall: never below the floor", Math.max(...f.frames) <= 100 + 1e-6);
  const dead = fall(() => false, 100, { bounce: 0 });
  check("fall with no bounce: no bounces", dead.bounces === 0 && near(dead.rest, 100, 1e-3));
  const lively = fall(() => false, 100, { bounce: 0.8 });
  check("fall: bouncier, more bounces", lively.bounces > f.bounces, [lively.bounces, f.bounces]);
  // A part 30 mm below it: lands on it, where the plain drop lands.
  const hits = (d: number) => d > 30;
  const g = fall(hits, 100, { bounce: 0.3 });
  const plain = dropDistance(hits, 100, 0, 1, 0.001);
  check("fall: lands on the part under it, where the drop does", near(g.rest, plain, 0.01) && near(g.rest, 30, 0.01), [g.rest, plain]);
  // Time to fall 100 mm: √(2h/g).
  check("fall: takes about √(2h/g) to land first", dead.time > 0.13 && dead.time < 0.16, dead.time);
  const none = fall(() => true, 0);
  check("fall: resting already, stays", none.rest === 0 && none.frames.length === 1);
}

// ---- L87 / L88: components ----
{
  const folders: ItemFolder[] = [
    { id: "c1", name: "Arm", items: ["s1", "b2"], component: true, rigid: true, held: { j1: 35 } },
    { id: "c1a", name: "Pin", items: ["b3"], parent: "c1" },
    { id: "c2", name: "Base", items: ["b4", "b5"], component: true },
  ];
  check("component items: with its subfolders", componentItems(folders, "c1").join() === "s1,b2,b3");
  check("component bodies: a step's second body too", componentBodies(folders, "c1", ["s1", "s1:2", "b2", "b3", "b4"]).join() === "s1,s1:2,b2,b3");
  const joints: Joint[] = [
    { id: "j1", name: "Hinge", type: "revolute", a: "s1", b: "b2", origin: [0, 0, 0], axis: [0, 0, 1] },
    { id: "j2", name: "Outside", type: "revolute", a: "b4", b: "s1", origin: [0, 0, 0], axis: [0, 0, 1] },
    { id: "j3", name: "Base's", type: "slider", a: "b4", b: "b5", origin: [0, 0, 0], axis: [1, 0, 0] },
  ];
  const r = rigidComponents(folders, joints, ["s1", "b2", "b3", "b4", "b5"]);
  check("rigid component: its own joint locked where it is (35)", r.locked.get("j1") === 35 && r.locked.size === 1, [...r.locked]);
  check("rigid component: a joint out of it moves as ever", !r.locked.has("j2"));
  check("flexible component: its joint moves", !r.locked.has("j3"));
  check("rigid component: its loose body held to the first", r.extra.length === 1 && r.extra[0].a === "s1" && r.extra[0].b === "b3" && r.extra[0].type === "fixed", r.extra);
  const none = rigidComponents(folders.map((f) => ({ ...f, rigid: undefined })), joints, ["s1", "b2", "b3"]);
  check("no rigid components: nothing locked or added", !none.locked.size && !none.extra.length);
  // A joint added after it was made rigid: held as modelled (0).
  const later = rigidComponents(folders, [...joints, { id: "j9", name: "New", type: "slider", a: "s1", b: "b3", origin: [0, 0, 0], axis: [1, 0, 0] }], ["s1", "b2", "b3"]);
  check("rigid component: a joint made later held at 0, its body no longer loose", later.locked.get("j9") === 0 && !later.extra.length, [[...later.locked], later.extra]);
}

done();
