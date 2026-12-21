// Run: npx tsx tests/stretch.test.ts - Scale X / Y / Z on ordinary bodies
// (not just freeforms): a box, a cylinder, a filleted box, a box with a hole
// through it, a sphere - each one clean solid, its size and volume stretched.
import "./clock";
import opencascade from "replicad-opencascadejs";
import { getOC, makeBaseBox, makeCylinder, makeSphere, setOC } from "replicad";
import { stretchShape } from "../src/kernel/stretch";
import { healthOf, isHealthy } from "../src/kernel/repair";
import { debugBodies, regenerate as regenerateNow } from "../src/kernel/engine";
import { arrangement, regionRef } from "../src/sketch/regions";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const regenerate = ((fs: any, ...rest: any[]) => (regenerateNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof regenerateNow;

setOC(await (opencascade as unknown as () => Promise<any>)());
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};

const vol = (s: any) => {
  const oc: any = getOC();
  const p = new oc.GProp_GProps();
  oc.BRepGProp.VolumeProperties(s.wrapped, p, 1e-6, true, false);
  return p.Mass();
};
const cases: [string, () => any, [number, number, number]?][] = [
  ["hole stretched across (elliptic)", () => makeBaseBox(20, 10, 6).cut(makeCylinder(2, 30, [-15, 0, 3], [1, 0, 0])), [1, 1, 2]],
  ["cylinder cut at a slant (trimmed round face)", () => makeCylinder(5, 12).cut(makeBaseBox(30, 30, 30).rotate(30, [0, 0, 0], [1, 0, 0]).translate([0, 0, 10])), [1.7, 1, 1]],
  ["filleted box, stretched along X", () => makeBaseBox(20, 10, 6).fillet(2), [3, 1, 1]],
  ["box", () => makeBaseBox(20, 10, 6)],
  ["cylinder", () => makeCylinder(5, 12)],
  ["cylinder lying down", () => makeCylinder(5, 12, [0, 0, 0], [1, 0, 0])],
  // (Made wider across its seam - the seam then on the ellipse's narrow end: "its faces didn't close up".)
  ["cylinder made wider along Y", () => makeCylinder(8, 20), [1, 2, 1]],
  ["cylinder made narrower along X", () => makeCylinder(8, 20), [0.5, 1, 1]],
  ["cylinder made a tenth as wide along X", () => makeCylinder(8, 20), [0.1, 1, 1]],
  ["filleted box", () => makeBaseBox(20, 10, 6).fillet(2)],
  ["box with a hole", () => makeBaseBox(20, 10, 6).cut(makeCylinder(2, 20, [0, 0, -5]))],
  ["sphere", () => makeSphere(5)],
];
for (const [name, make, k] of cases) {
  const K = k ?? ([1, 1, 2.5] as [number, number, number]);
  const s = make();
  const v0 = Math.abs(vol(s));
  const b0 = s.boundingBox.bounds;
  const t = Date.now();
  try {
    const out = stretchShape(s, [0, 0, 0], K);
    const v1 = Math.abs(vol(out));
    const b1 = out.boundingBox.bounds;
    const sizes = [0, 1, 2].map((i) => (b1[1][i] - b1[0][i]) / (b0[1][i] - b0[0][i]));
    const okSize = sizes.every((r, i) => Math.abs(r - K[i]) < 2e-3);
    check(`${name} stretched ×${K.join("/")}`, isHealthy(healthOf(out)) && Math.abs(v1 - v0 * K[0] * K[1] * K[2]) < v0 * 2e-3 && okSize, `volume ${v0.toFixed(2)} → ${v1.toFixed(2)}, sizes ×${sizes.map((r) => r.toFixed(4)).join("/")}, ${out.faces.length} faces, ${Date.now() - t} ms`);
  } catch (e) {
    check(`${name} stretched`, false, String((e as Error).message));
  }
}
{
  // A threaded rod (a thread's twisted faces), through the app's own steps:
  // stretched along its length and across it.
  const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
  const c = [{ id: "c", kind: "circle", center: [0, 0], radius: 5 }];
  const rod: any[] = [
    { id: "s", name: "S", type: "sketch", plane: XY, entities: c },
    { id: "b", name: "Rod", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(c as any).regions.map(regionRef) }, distance: 20, mode: "new" },
  ];
  const r0: any = await regenerate(rod);
  const side = r0.bodies[0].faces.find((f: any) => f.type === "CYLINDRE");
  const r1: any = await regenerate([...rod, { id: "t", name: "Thread", type: "thread", face: { body: "b", center: side.center, normal: side.normal, area: side.area }, pitch: 1.5 }]);
  const threaded = debugBodies().get("b")!;
  for (const K of [[1, 1, 1.5], [1.4, 1, 1]] as [number, number, number][]) {
    const t = Date.now();
    try {
      const v0 = vol(threaded);
      const out = stretchShape(threaded, [0, 0, 0], K);
      const v1 = vol(out);
      check(`threaded rod stretched ×${K.join("/")}`, !r1.errors.length && isHealthy(healthOf(out)) && Math.abs(v1 - v0 * K[0] * K[1] * K[2]) < v0 * 2e-3, `${v0.toFixed(1)} → ${v1.toFixed(1)}, ${threaded.faces.length} → ${out.faces.length} faces, ${Date.now() - t} ms`);
    } catch (e) {
      check(`threaded rod stretched ×${K.join("/")}`, false, String((e as Error).message));
    }
  }
}
{
  // Shell after a Scale with different X, Y, Z on a round bar: refused, and it said the walls didn't fit (a hole
  // near a side...). Now it says what it is and what to do: shell it before the Scale - which works.
  const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
  const c = [{ id: "c", kind: "circle", center: [0, 0], radius: 10 }];
  const bar: any[] = [
    { id: "s", name: "S", type: "sketch", plane: XY, entities: c },
    { id: "b", name: "Bar", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(c as any).regions.map(regionRef) }, distance: 20, mode: "new" },
  ];
  const stretch = { id: "x", name: "Scale XYZ", type: "transform", bodies: ["b"], copy: false, op: { kind: "scaleXYZ", center: [0, 0, 0], factors: [1.5, 1, 1] } };
  const shell = (area: number) => ({ id: "h", name: "Shell", type: "shell", body: "b", faces: [{ body: "b", center: [0, 0, 20], normal: [0, 0, 1], area }], thickness: 1 });
  const after: any = await regenerate([...bar, stretch, shell(Math.PI * 150)]);
  const msg = after.errors.map((e: any) => e.message).join(" | ");
  check("shell after an uneven Scale of a round bar: says it was stretched, and to shell first", /stretched unevenly/.test(msg) && /before the Scale/.test(msg), msg);
  const before: any = await regenerate([...bar, shell(Math.PI * 100), stretch]);
  const v = vol(debugBodies().get("b"));
  const want = Math.PI * (100 * 20 - 81 * 19) * 1.5;
  check("... shelled before the Scale: hollow, stretched", !before.errors.length && Math.abs(v - want) < want * 2e-3, `${v.toFixed(1)} want ${want.toFixed(1)} ${before.errors.map((e: any) => e.message)}`);
  // (It said to move Shell above the Scale in History, which cannot be done: steps are not moved. It says how.)
  check("... and how to put it before the Scale: with a breakpoint", /Insert Breakpoint After/.test(msg) && !/move Shell above/.test(msg), msg);
  // A ball stretched unevenly, then shelled, broke the engine: refused after the restart, it said to look for a value
  // far too big or too small. It says it was stretched, as above.
  const XZ = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] };
  const bes = [{ id: "c", kind: "circle", center: [0, 0], radius: 10 }, { id: "l", kind: "line", a: [-25, 0], b: [25, 0] }];
  const ball: any[] = [
    { id: "bs", name: "S", type: "sketch", plane: XZ, entities: bes },
    { id: "b", name: "Ball", type: "revolve", source: { kind: "profile", sketch: "bs", regions: arrangement(bes as any).regions.map(regionRef).filter((r: any) => r.c[1] > 0) }, axis: { origin: [0, 0, 0], dir: [1, 0, 0] }, angle: 360, mode: "new" },
  ];
  const refused: any = await regenerate([...ball, stretch, shell(1)], false, ["h"]);
  const said = refused.errors.map((e: any) => e.message).join(" | ");
  check("a stretched ball's Shell that broke the engine: refused saying it was stretched", /stretched unevenly/.test(said) && !/far too big/.test(said), said);
  // One of its two faces opened: refused before the engine is asked (it broke the engine, which was restarted first).
  const halves: any = await regenerate([...ball, stretch]);
  const half = halves.bodies.find((x: any) => x.id === "b").faces[0];
  let opened = "";
  try {
    const got: any = await regenerate([...ball, stretch, { ...shell(1), faces: [{ body: "b", center: half.center, normal: half.normal, area: half.area }] }]);
    opened = got.errors.map((e: any) => e.message).join(" | ");
  } catch (e) {
    opened = `broke the engine: ${(e as Error).message}`;
  }
  check("a stretched ball with a face opened: refused at once saying it was stretched, the engine not broken", /stretched unevenly/.test(opened) && !/broke/.test(opened), opened);
}
{
  // A closed box shelled (a void inside: two skins), and a plate cut in two by a slot (two pieces in one body):
  // stretched, each skin and each piece kept. (Both were refused: "its faces didn't close up".)
  const sq = [{ id: "r", kind: "polyline", points: [[0, 0], [20, 0], [20, 20], [0, 20]], closed: true }];
  const box = [
    { id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: sq },
    { id: "b", name: "b", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(sq as any).regions.map(regionRef) }, distance: 10, mode: "new" },
  ];
  const xyz = (factors: number[]) => ({ id: "x", name: "Scale XYZ", type: "transform", bodies: ["b"], copy: false, op: { kind: "scaleXYZ", center: [1, 2, 3], factors } });
  const hollow: any = await regenerate([...box, { id: "h", name: "Shell", type: "shell", body: "b", faces: [], thickness: 1 }, xyz([2, 0.5, 3])]);
  const hb = debugBodies().get("b");
  const hh = hb && healthOf(hb);
  const hw = (4000 - 18 * 18 * 8) * 3;
  check("a closed box shelled, stretched 2, 0.5, 3: still hollow, its volume times 3", !hollow.errors.length && !!hh && isHealthy(hh) && hh.shells === 2 && Math.abs(vol(hb) - hw) < hw * 1e-6, `${hb ? vol(hb).toFixed(3) : ""} want ${hw} ${hollow.errors.map((e: any) => e.message)}`);
  const slotEs = [{ id: "q", kind: "polyline", points: [[9, -1], [11, -1], [11, 21], [9, 21]], closed: true }];
  const slot = [
    { id: "t", name: "t", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: slotEs },
    { id: "c", name: "c", type: "extrude", source: { kind: "profile", sketch: "t", regions: arrangement(slotEs as any).regions.map(regionRef) }, distance: 10, mode: "cut" },
  ];
  const two: any = await regenerate([...box, ...slot, xyz([1, 2, 1])]);
  const tb = debugBodies().get("b");
  check("a box cut in two by a slot, stretched 2 along Y: both pieces, twice the volume", !two.errors.length && !!tb && healthOf(tb).solids === 2 && Math.abs(vol(tb) - 7200) < 1e-3, `${tb ? vol(tb).toFixed(3) : ""} ${two.errors.map((e: any) => e.message)}`);
}
{
  // A mesh brought in (a ball of 9,360 triangles, each a face), stretched: each edge looked up once, not against
  // every edge done before - it took minutes on a mesh of 20,000.
  const { stlOfTriangles } = await import("../src/io/moreFormats");
  const P = (i: number, j: number) => {
    const th = (Math.PI * j) / 40, ph = (2 * Math.PI * i) / 120;
    return [20 * Math.sin(th) * Math.cos(ph), 20 * Math.sin(th) * Math.sin(ph), 20 * Math.cos(th)];
  };
  const tris: number[][][] = [];
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 120; i++) {
      if (j > 0) tris.push([P(i, j), P(i, j + 1), P(i + 1, j)]);
      if (j < 39) tris.push([P(i + 1, j), P(i, j + 1), P(i + 1, j + 1)]);
    }
  const data = Buffer.from(stlOfTriangles(tris)).toString("base64");
  const ball = { id: "m", name: "m", type: "import", format: "stl", fileName: "ball.stl", data, apart: true };
  const r0: any = await regenerate([ball] as any);
  const v0 = vol(debugBodies().get("m"));
  const t = performance.now();
  const r1: any = await regenerate([ball, { id: "t", name: "t", type: "transform", bodies: ["m"], copy: false, op: { kind: "scaleXYZ", center: [0, 0, 0], factors: [1, 2, 3] } }] as any);
  const ms = performance.now() - t;
  const m = debugBodies().get("m");
  check("a mesh ball of 9,360 triangles stretched 1 x 2 x 3: six times the volume, in seconds", !r0.errors.length && !r1.errors.length && !!m && isHealthy(healthOf(m)) && Math.abs(vol(m) - 6 * v0) < 6 * v0 * 1e-6 && ms < 20000, `${tris.length} ${m ? vol(m) / v0 : ""} ${ms.toFixed(0)} ms ${r1.errors.map((e: any) => e.message)}`);
}
{
  // Text extruded (three letters, Roboto bold), stretched 2 along X and 1, 0.5, 3: each letter twice (1.5 times) its
  // volume, sound. (Every letter was refused: the side of an extruded spline was measured 2 to 10% out, so a letter
  // stretched right did not match it; and two letters' sides did not meet their stretched outlines.) Something that
  // cannot be stretched is refused in plain words, not with the figures of what went wrong inside.
  const { readFileSync } = await import("node:fs");
  const opentype: any = await import("opentype.js");
  const { textOutlines } = await import("../src/sketch/textLayout");
  const { measureVolume } = await import("../src/kernel/ocFree");
  const b = readFileSync(new URL("../node_modules/@fontsource/roboto/files/roboto-latin-700-normal.woff", import.meta.url));
  const font = (opentype.default ?? opentype).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const letters = textOutlines(font, "SG8", [0, 0], 20, 0, "center").map((e: any, i: number) => ({ ...e, id: `t${i}` }));
  const text = [
    { id: "s", name: "s", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: letters },
    { id: "b", name: "b", type: "extrude", source: { kind: "profile", sketch: "s", regions: arrangement(letters as any).regions.map(regionRef) }, distance: 5, mode: "new" },
  ];
  await regenerate(text as any);
  const v0 = measureVolume(debugBodies().get("b")!);
  for (const factors of [[2, 1, 1], [1, 0.5, 3]]) {
    const r: any = await regenerate([...text, { id: "x", name: "Scale XYZ", type: "transform", bodies: ["b"], copy: false, op: { kind: "scaleXYZ", center: [0, 0, 0], factors } }] as any);
    const s = debugBodies().get("b");
    const want = v0 * factors[0] * factors[1] * factors[2];
    const h = s && healthOf(s);
    check(`text stretched ${factors.join(" x ")}: every letter there, sound, its volume times ${want / v0}`, !r.errors.length && !!h && isHealthy(h) && h.solids === 3 && Math.abs(measureVolume(s!) - want) < want * 1e-3, `${s ? measureVolume(s) : ""} want ${want} ${r.errors.map((e: any) => e.message)}`);
  }
  // The letters' flat tops stretched exactly: each one's area twice what it was. (Fitted through points first, they
  // came out 6e-4 too big; the splines' control points stretched give them to the last digit. Steps saved before
  // stretch as they did.)
  const { measureArea } = await import("replicad");
  const tops = (s: any) => s.faces.filter((g: any) => g.geomType === "PLANE" && g.normalAt().z > 0.999).map((g: any) => measureArea(g)).sort((a: number, b: number) => a - b);
  await regenerate(text as any);
  const t0 = tops(debugBodies().get("b")!);
  for (const gen of [3, 2]) {
    await regenerate([...text, { id: "x", name: "Scale XYZ", type: "transform", gen, bodies: ["b"], copy: false, op: { kind: "scaleXYZ", center: [0, 0, 0], factors: [2, 1, 1] } }] as any);
    const t1 = tops(debugBodies().get("b")!);
    const off = Math.max(...t0.map((a: number, i: number) => Math.abs(t1[i] / (2 * a) - 1)));
    check(gen === 3 ? "text stretched 2 x 1 x 1: each letter's top exactly twice its area" : "... a step saved before: fitted as it was", t1.length === 3 && (gen === 3 ? off < 1e-12 : off > 1e-5), `${off}`);
  }
  const shaft = makeCylinder(5, 10).fuse(makeCylinder(8, 4, [0, 0, 10]));
  let say = "";
  try {
    stretchShape(shaft, [0, 0, 0], [1e9, 1, 1e-9]);
  } catch (e: any) {
    say = e.message;
  }
  check("a stretch that cannot be made says so in plain words, no figures", !say || (/scale it evenly/.test(say) && !/\d/.test(say)), say);
}
{
  // A revolved shaft with steps (radius 12, a waist of 8, 6 at the top) and a flat, stretched 2 along X and 1, 0.5, 3:
  // sound, its volume times 2 and 1.5. (A step's underside came out a disc with its hole added on, not taken out, and
  // the stretch was refused.)
  const { PARTS } = await import("./blendparts");
  const { measureVolume } = await import("../src/kernel/ocFree");
  const shaft = PARTS.shaft();
  await regenerate(structuredClone(shaft) as any);
  const v0 = measureVolume(debugBodies().get("E")!);
  for (const factors of [[2, 1, 1], [1, 0.5, 3]]) {
    const r: any = await regenerate([...structuredClone(shaft), { id: "x", name: "Scale XYZ", type: "transform", bodies: ["E"], copy: false, op: { kind: "scaleXYZ", center: [0, 0, 0], factors } }] as any);
    const s = debugBodies().get("E");
    const want = v0 * factors[0] * factors[1] * factors[2];
    const h = s && healthOf(s);
    check(`a stepped shaft stretched ${factors.join(" x ")}: sound, its volume times ${want / v0}`, !r.errors.length && !!h && isHealthy(h) && Math.abs(measureVolume(s!) - want) < want * 1e-4, `${s ? measureVolume(s) : ""} want ${want} ${r.errors.map((e: any) => e.message)}`);
  }
}
process.exit(failed ? 1 : 0);
