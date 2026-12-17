// Run: npx tsx tests/limits.test.ts
// Values a person might type by mistake: each step stops at once with a
// message that says what is wrong (or works), never a freeze or a mystery.
import "./clock";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { regenerate } from "../src/kernel/engine";
setOC(await (opencascade as unknown as () => Promise<any>)());

const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const FRONT = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] };
const sk = (id: string, entities: any[], plane: any = XY) => ({ id, name: id, type: "sketch", plane, entities, constraints: [] });
const box = [sk("s", [{ id: "r", kind: "rect", center: [0, 0], w: 40, h: 30, rotation: 0 }]), { id: "b", name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: "s", regions: [{ c: [0, 0], a: 1200 }] }, distance: 20, mode: "new" }];
const cyl = [sk("c", [{ id: "k", kind: "circle", center: [0, 0], radius: 10 }]), { id: "y", name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: "c", regions: [{ c: [0, 0], a: 314.159 }] }, distance: 30, mode: "new" }];
const side = { body: "y", center: [0, 0, 15], normal: [-1, 0, 0], area: 1884.955592153876 };
const T = (op: any) => ({ id: "t", name: "T", type: "transform", bodies: ["b"], copy: false, op });
const rev = (cx: number) => [sk("s", [{ id: "r", kind: "rect", center: [cx, 5], w: 10, h: 10, rotation: 0 }], FRONT), { id: "v", name: "R", type: "revolve", source: { kind: "profile", sketch: "s", regions: [{ c: [cx, 5], a: 100 }] }, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" }];

// [name, steps, the message wanted (a part of it), or "" for "works"]
const cases: [string, any[], string][] = [
  ["pattern of 30000 (a typo for 30)", [...box, T({ kind: "linear", dir: [1, 0, 0], spacing: 50, count: 30000 })], "too many"],
  ["pattern spacing 0", [...box, T({ kind: "linear", dir: [1, 0, 0], spacing: 0, count: 5 })], "spacing is zero"],
  ["pattern spacing 1e-6 mm (copies on top of each other)", [...box, T({ kind: "linear", dir: [1, 0, 0], spacing: 1e-6, count: 3 })], "spacing of 0.000001 mm puts the copies on top of each other"],
  ["... the same step saved before builds as it did", [...box, { ...T({ kind: "linear", dir: [1, 0, 0], spacing: 1e-6, count: 3 }), gen: 2 }], ""],
  ["pattern count 1 with a spacing of 0.00005 (no copies to pile up): builds", [...box, T({ kind: "linear", dir: [1, 0, 0], spacing: 5e-5, count: 1 })], ""],
  ["circular pattern 20 copies over 0.00001 degrees", [...box, T({ kind: "circular", axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, count: 20, angle: 1e-5 })], "puts them on top of each other"],
  ["circular pattern angle 0", [...box, T({ kind: "circular", axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, count: 4, angle: 0 })], "angle is zero"],
  ["pattern of 5 works", [...box, T({ kind: "linear", dir: [1, 0, 0], spacing: 50, count: 5 })], ""],
  ["revolve across the axis", rev(0), "crosses the axis"],
  ["revolve touching the axis works", rev(5), ""],
  ["revolve by a hair more than a whole turn (360.0000001, from a formula) works as a whole turn", rev(5).map((f: any) => (f.type === "revolve" ? { ...f, angle: 360.0000001 } : f)), ""],
  ["the same step saved before is built as it was then (refused)", rev(5).map((f: any) => (f.type === "revolve" ? { ...f, angle: 360.0000001, gen: 2 } : f)), "hair-thin"],
  ["revolve round an axis square to the shape (drawn on the floor, axis up Z)", [sk("f", [{ id: "r", kind: "rect", center: [20, 0], w: 10, h: 10, rotation: 0 }]), { id: "v", name: "R", type: "revolve", source: { kind: "profile", sketch: "f", regions: [{ c: [20, 0], a: 100 }] }, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 90, mode: "new" }], "square to the shape's plane"],
  ["revolve with no shape picked: said so (not that the axis stands square)", [sk("f", [{ id: "r", kind: "rect", center: [20, 0], w: 10, h: 10, rotation: 0 }]), { id: "v", name: "R", type: "revolve", source: { kind: "profile", sketch: "f", regions: [] }, axis: { origin: [0, 0, 0], dir: [0, 1, 0] }, angle: 90, mode: "new" }], "no shape is picked"],
  ["thread pitch 0.05", [...cyl, { id: "th", name: "Th", type: "thread", face: side, pitch: 0.05 }], "too fine"],
  ["thread pitch 0", [...cyl, { id: "th", name: "Th", type: "thread", face: side, pitch: 0 }], "more than 0"],
  // Numbers that cannot be built, from a formula, a typo or a file: said in words naming the number, at once. (They
  // broke the engine down, never finished, or got the kernel's own "could not compute".)
  ["a round 0.000000000000001 on a block's edge", [...box, { id: "f", name: "F", type: "fillet", edges: [{ body: "b", mid: [0, -15, 20], dir: [1, 0, 0], length: 40 }], radius: 1e-15 }], "radius is too small to build"],
  ["a round 0.000002 on a block's edge in an older project builds as it did", [...box, { id: "f", name: "F", type: "fillet", edges: [{ body: "b", mid: [0, -15, 20], dir: [1, 0, 0], length: 40 }], radius: 2e-6, gen: 3 }], ""],
  ["a round 0.000002 on a block's edge says it is too small", [...box, { id: "f", name: "F", type: "fillet", edges: [{ body: "b", mid: [0, -15, 20], dir: [1, 0, 0], length: 40 }], radius: 2e-6 }], "too small to make"],
  ["shell of infinite thickness", [...box, { id: "h", name: "H", type: "shell", body: "b", faces: [{ body: "b", center: [0, 0, 20], normal: [0, 0, 1], area: 1200 }], thickness: Infinity }], "thickness is not a number"],
  ["a hollow box shelled again 1e15 thick", [...box, { id: "h", name: "H", type: "shell", body: "b", faces: [{ body: "b", center: [0, 0, 20], normal: [0, 0, 1], area: 1200 }], thickness: 2 }, { id: "h2", name: "H2", type: "shell", body: "b", faces: [], thickness: 1e15 }], "thickness of 10 km or more"],
  ["thicken a cylinder's top 1e15", [...cyl, { id: "k", name: "K", type: "thicken", body: "y", faces: [{ body: "y", center: [0, 0, 30], normal: [0, 0, 1], area: 314.159 }], thickness: 1e15 }], "thickness of 10 km or more"],
  ["subtract with a clearance of 1e15", [...box, ...cyl.map((f: any) => (f.type === "sketch" ? { ...f, plane: { ...XY, origin: [0, 0, 10] } } : f)), { id: "c", name: "C", type: "boolean", op: "subtract", target: "b", tools: ["y"], clearance: 1e15 }], "clearance of 10 km or more"],
  ["revolve by an angle that is not a number", rev(5).map((f: any) => (f.type === "revolve" ? { ...f, angle: NaN } : f)), "angle is not a number"],
  ["scale by a factor that is not a number", [...box, T({ kind: "scale", center: [0, 0, 0], factor: NaN })], "scale is not a number"],
  ["turn by an infinite angle", [...box, T({ kind: "move", translate: [0, 0, 0], rotate: { origin: [-10, 0, 0], axis: [0, 0, 1], angle: Infinity } })], "angle is not a number"],
  ["move a face 1e9 mm", [...box, { id: "m", name: "M", type: "moveFace", face: { body: "b", center: [0, 0, 20], normal: [0, 0, 1], area: 1200 }, translate: [0, 0, 1e9] }], "move of 10 km or more"],
  ["a hole 0.000000001 across", [...box, { id: "o", name: "O", type: "hole", face: { body: "b", center: [0, 0, 20], normal: [0, 0, 1], area: 1200 }, at: [0, 0, 20], diameter: 1e-9, through: true, depth: 0, head: "none", headDiameter: 0, headDepth: 0 }], "diameter is too small to build"],
  ["a hole 1e15 deep goes right through", [...box, { id: "o", name: "O", type: "hole", face: { body: "b", center: [0, 0, 20], normal: [0, 0, 1], area: 1200 }, at: [0, 0, 20], diameter: 5, through: false, depth: 1e15, head: "none", headDiameter: 0, headDepth: 0 }], ""],
  ["a snap hook's arm 0.000000001 long", [...box, { id: "n", name: "N", type: "snap", face: { body: "b", center: [0, 0, 20], normal: [0, 0, 1], area: 1200 }, at: [0, 0, 20], kind: "hook", length: 1e-9, width: 5, thickness: 1.6, overhang: 1.2, hookHeight: 2, angle: 0, clearance: 0.2 }], "arm's length is too small to build"],
  ["wrap sunk an infinite depth", [...cyl, sk("w", [{ id: "q", kind: "rect", center: [0, 15], w: 6, h: 6, rotation: 0 }], { origin: [0, -10, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }), { id: "w", name: "W", type: "wrap", source: { kind: "profile", sketch: "w", regions: [{ c: [0, 15], a: 36 }] }, face: side, height: -Infinity }], "height is not a number"],
  ["split a block 0.00001 above its floor", [...box, { id: "p", name: "P", type: "split", body: "b", plane: { origin: [0, 0, 1e-5], normal: [0, 0, 1], xDir: [1, 0, 0] } }], "only a sliver too thin to keep"],
  ["... the same step saved before builds as it did", [...box, { id: "p", name: "P", type: "split", body: "b", plane: { origin: [0, 0, 1e-5], normal: [0, 0, 1], xDir: [1, 0, 0] }, gen: 3 }], ""],
  ["a block's top put 0.00001 above its floor", [...box, { id: "m", name: "M", type: "replaceFace", face: { body: "b", center: [0, 0, 20], normal: [0, 0, 1], area: 1200 }, plane: { origin: [0, 0, 1e-5], normal: [0, 0, 1], xDir: [1, 0, 0] } }], "only a sliver of the body"],
  ["circular pattern over 0.000001 degrees: said without exponents", [...box, T({ kind: "circular", axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, count: 3, angle: 1e-6 })], "an angle of less than 0.000001°"],
];

let failed = 0;
for (const [name, feats, want] of cases) {
  const t0 = performance.now();
  const r: any = await regenerate(feats as any);
  const msg = r.errors.map((e: any) => e.message).join("; ");
  const ok = (want ? msg.toLowerCase().includes(want) : !msg) && performance.now() - t0 < 5000;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, msg ? `- "${msg}"` : "", `${Math.round(performance.now() - t0)}ms`);
}
process.exit(failed ? 1 : 0);
