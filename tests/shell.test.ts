// Run: npx tsx tests/shell.test.ts - Shell on shapes with many faces.
import opencascade from "replicad-opencascadejs";
import { getOC, setOC } from "replicad";
import type { Feature, PlaneDef } from "../src/doc/types";
import { regenerate as regenerateNow } from "../src/kernel/engine";
import type { BodyMesh } from "../src/kernel/protocol";
import { arrangement, regionRef } from "../src/sketch/regions";
// Its steps are built as steps made before a body's separate pieces became bodies of their own: what is measured
// here is one body, pieces and all (tests/apartbodies.test.ts has the pieces as bodies).
const regenerate = ((fs: any, ...rest: any[]) => (regenerateNow as any)(fs.map((f: any) => (typeof f.gen === "number" ? f : { ...f, gen: 8 })), ...rest)) as typeof regenerateNow;

setOC(await (opencascade as unknown as () => Promise<any>)());

const XY: PlaneDef = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const sketch = (id: string, entities: any[], p = XY): Feature => ({ id, name: id, type: "sketch", plane: p, entities });
const extrude = (id: string, sk: string, entities: any[], d: number, mode: "new" | "auto" = "new"): Feature => ({ id, name: id, type: "extrude", source: { kind: "profile", sketch: sk, regions: arrangement(entities).regions.map(regionRef) }, distance: d, mode });

function volume(b: BodyMesh): number {
  const p = b.positions;
  const ix = b.indices;
  let v = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const [a, c, d] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3];
    v += (p[a] * (p[c + 1] * p[d + 2] - p[c + 2] * p[d + 1]) - p[a + 1] * (p[c] * p[d + 2] - p[c + 2] * p[d]) + p[a + 2] * (p[c] * p[d + 1] - p[c + 1] * p[d])) / 6;
  }
  return v;
}

let failed = 0;
/** Shell the body's top-most face and check it hollowed (volume went well down) and stayed closed. */
async function check(name: string, feats: Feature[], body: string, t = 1): Promise<void> {
  const r0 = await regenerate(feats);
  const b0 = r0.bodies.find((b) => b.id === body)!;
  // The biggest upward face (the lid you'd open).
  const top = b0.faces.reduce((bi, f, i) => (f.normal[2] > 0.99 && (b0.faces[bi].normal[2] <= 0.99 || f.area > b0.faces[bi].area) ? i : bi), 0);
  const f = b0.faces[top];
  const r = await regenerate([...feats, { id: "sh", name: "Shell", type: "shell", body, faces: [{ body, center: f.center, normal: f.normal, area: f.area }], thickness: t }]);
  const b = r.bodies.find((x) => x.id === body);
  const v0 = volume(b0);
  const v = b ? volume(b) : NaN;
  const ok = !r.errors.length && !!b && v < v0 * 0.8 && v > 0 && b.openEdges.length === 0;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, `${b0.faces.length} faces, vol ${v0.toFixed(0)} → ${v.toFixed(0)}`, r.errors.map((e) => e.message).join("; "));
}

const box = [{ id: "r", kind: "rect", center: [0, 0], w: 40, h: 30, rotation: 0 }];
const base = [sketch("s", box), extrude("b", "s", box, 20)];
const edgesOfBox = (z: number) => [
  { body: "b", mid: [0, -15, z], dir: [1, 0, 0], length: 40 }, { body: "b", mid: [0, 15, z], dir: [1, 0, 0], length: 40 },
  { body: "b", mid: [-20, 0, z], dir: [0, 1, 0], length: 30 }, { body: "b", mid: [20, 0, z], dir: [0, 1, 0], length: 30 },
];
const verticals = [[-20, -15], [20, -15], [20, 15], [-20, 15]].map(([x, y]) => ({ body: "b", mid: [x, y, 10], dir: [0, 0, 1], length: 20 }));

await check("plain box", base, "b");
await check("box, vertical edges rounded", [...base, { id: "f", name: "f", type: "fillet", edges: verticals as any, radius: 4 }], "b");
await check("box, every edge rounded", [...base, { id: "f1", name: "f", type: "fillet", edges: verticals as any, radius: 4 }, { id: "f2", name: "f", type: "fillet", edges: [{ body: "b", mid: [0, -15, 0], dir: [1, 0, 0], length: 32 }] as any, radius: 2 }], "b");
await check("box, bottom edges chamfered", [...base, { id: "c", name: "c", type: "chamfer", edges: edgesOfBox(0) as any, radius: 2 }], "b");
// Many small faces: a box with ribs joined on top, then a 24-sided column.
const ribs = Array.from({ length: 6 }, (_, i) => ({ id: `k${i}`, kind: "rect", center: [-15 + i * 6, 0], w: 2, h: 30, rotation: 0 }));
await check("box with 6 ribs joined", [...base, sketch("s2", ribs, { ...XY, origin: [0, 0, 20] }), { ...extrude("j", "s2", ribs, 5, "auto"), target: "b" } as any], "b");
const poly = [{ id: "p", kind: "polygon", center: [0, 0], radius: 20, sides: 24, angle: 0 }];
await check("24-sided prism", [sketch("s", poly), extrude("b", "s", poly, 20)], "b");
const star = [{ id: "st", kind: "polyline", closed: true, points: Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; const r = i % 2 ? 9 : 20; return [r * Math.cos(a), r * Math.sin(a)]; }) }];
await check("10-point star prism", [sketch("s", star), extrude("b", "s", star, 15)], "b", 0.8);

// A ball tapped and shelled: its one round face picked leaves no wall, so it's hollowed sealed, with a note (it said "try a smaller thickness").
{
  const XZ: PlaneDef = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] };
  const es = [{ id: "c", kind: "circle", center: [0, 0], radius: 15.8 }, { id: "l", kind: "line", a: [-35, 0], b: [35, 0] }];
  const up = arrangement(es as any).regions.map(regionRef).filter((r: any) => r.c[1] > 0);
  const ball: Feature[] = [sketch("s", es, XZ), { id: "b", name: "b", type: "revolve", source: { kind: "profile", sketch: "s", regions: up }, axis: { origin: [0, 0, 0], dir: [1, 0, 0] }, angle: 360, mode: "new" } as any];
  const r0 = await regenerate(ball);
  const f = r0.bodies[0].faces[0];
  const r = await regenerate([...ball, { id: "sh", name: "Shell", type: "shell", body: "b", faces: [{ body: "b", center: f.center, normal: f.normal, area: f.area }], thickness: 1 }]);
  const v = volume(r.bodies[0]);
  const want = (4 / 3) * Math.PI * (15.8 ** 3 - 14.8 ** 3);
  const ok = !r.errors.length && r0.bodies[0].faces.length === 1 && Math.abs(v - want) < want * 0.01 && (r as any).notes?.some((n: any) => n.featureId === "sh");
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "ball with its one face picked: hollow, sealed, with a note", `vol ${v.toFixed(0)} (${want.toFixed(0)})`, r.errors.map((e) => e.message).join("; "));
}

// A box 20 x 20 x 10 hollowed with its top open, and its inside corner at (20, 20) rounded. The box made 60 x 60 (or
// moved along): the round stays in that corner. (Found by where it had been, it went to the corner at the origin.)
{
  const box = (w: number, x0 = 0) => {
    const es = [{ id: "r", kind: "polyline", points: [[x0, 0], [x0 + w, 0], [x0 + w, w], [x0, w]], closed: true }];
    return [sketch("s", es), extrude("E", "s", es, 10)];
  };
  let r = await regenerate(box(20));
  const top = r.bodies[0].faces.find((f) => f.normal[2] > 0.99)!;
  const sh = { id: "sh", name: "sh", type: "shell", body: "E", faces: [{ body: "E", center: top.center, normal: top.normal, area: top.area, step: top.step, curve: top.curve }], thickness: 2 } as Feature;
  r = await regenerate([...box(20), sh]);
  const e = r.bodies[0].edges.find((x) => x.steps?.join() === "sh" && Math.abs(x.dir[2]) > 0.99 && x.mid[0] > 15 && x.mid[1] > 15)!;
  const round = { id: "f", name: "f", type: "fillet", radius: 1, edges: [{ body: "E", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }] } as Feature;
  for (const [w, x0] of [[60, 0], [20, 30]]) {
    r = await regenerate([...box(w, x0), sh, round]);
    const at = r.bodies[0].faces.filter((f) => f.step === "f").map((f) => f.center);
    const ok = !r.errors.length && at.length === 1 && at[0][0] > x0 + w - 4 && at[0][1] > w - 4;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `box ${w} wide at x ${x0}: the inside round is still in the corner at (${x0 + w}, ${w})`, JSON.stringify(at), r.errors.map((x) => x.message).join("; "));
  }
}

// A block with all four sides opened: the top and the bottom plates, each as thick as the wall, and nothing between
// them (a post was left at each corner, joining them). A hexagon's six sides the same.
{
  const cases: [string, any[], number][] = [
    ["block 40 x 30 x 20, walls 2", [{ id: "r", kind: "polyline", points: [[0, 0], [40, 0], [40, 30], [0, 30]], closed: true }], 2 * 40 * 30 * 2],
    ["block 10 x 10 x 20, walls 1", [{ id: "r", kind: "polyline", points: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true }], 2 * 10 * 10 * 1],
    ["hexagon 20 across, walls 2", [{ id: "p", kind: "polygon", center: [0, 0], radius: 10, sides: 6, angle: 0 }], 2 * ((3 * Math.sqrt(3)) / 2) * 100 * 2],
  ];
  for (const [name, es, want] of cases) {
    const feats = [sketch("s", es), extrude("E", "s", es, 20)];
    const r0 = await regenerate(feats);
    const sides = r0.bodies[0].faces.filter((f) => Math.abs(f.normal[2]) < 1e-6).map((f) => ({ body: "E", center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve }));
    const t = name.includes("walls 1") ? 1 : 2;
    const r = await regenerate([...feats, { id: "sh", name: "sh", type: "shell", body: "E", faces: sides, thickness: t } as Feature]);
    const b = r.bodies.find((x) => x.id === "E");
    const v = b ? volume(b) : NaN;
    const ok = !r.errors.length && Math.abs(v - want) < want * 1e-3 && !!b && b.openEdges.length === 0;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `${name}, every side opened: two plates, no corner posts`, `${v.toFixed(1)} for ${want.toFixed(1)}`, r.errors.map((x) => x.message).join("; "));
  }
}

// A block 40 long with slanted ends opened top, bottom, front and back: the two slanted end walls, whole (a notch was
// cut from a corner of each, top and bottom). A parallelogram block with every side opened: whatever is left is sound
// (pieces of its corner posts were left touching the plates along an edge only).
{
  const { debugBodies, healthReport } = await import("../src/kernel/engine");
  const es = [{ id: "r", kind: "polyline", points: [[0, 0], [40, 0], [50, 20], [10, 20]], closed: true }];
  const feats = [sketch("s", es), extrude("E", "s", es, 10)];
  const r0 = await regenerate(feats);
  const ref = (f: any) => ({ body: "E", center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve });
  const cases: [string, (f: any) => boolean, number][] = [
    ["slanted ends kept, the rest opened: the two end walls whole", (f) => Math.abs(f.normal[2]) > 0.99 || Math.abs(Math.abs(f.normal[1]) - 1) < 1e-9, 2 * 20 * Math.sqrt(5) * 10],
    ["every side of a parallelogram block opened: a sound body", (f) => Math.abs(f.normal[2]) < 1e-6, 0],
  ];
  for (const [name, open, want] of cases) {
    const r = await regenerate([...feats, { id: "sh", name: "sh", type: "shell", body: "E", faces: r0.bodies[0].faces.filter(open).map(ref), thickness: 2 } as Feature]);
    const b = r.bodies.find((x) => x.id === "E");
    const h = healthReport("E", "E", debugBodies().get("E")!);
    const v = b ? volume(b) : NaN;
    const ok = !r.errors.length && h.healthy && (!want || Math.abs(v - want) < want * 1e-4);
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", name, `${v.toFixed(2)}${want ? ` for ${want.toFixed(2)}` : ""}`, `pinched ${h.pinched}`, r.errors.map((x) => x.message).join("; "));
  }
}

// Every side opened of a body with round sides (a cylinder, a D, a block with rounded corners): the top and bottom
// plates, as a block's are. They were refused as if something cut into the body would be left loose. A step made
// before this (generation 1) is refused as it was, in words that say what happens.
{
  const { debugBodies, healthReport } = await import("../src/kernel/engine");
  const D = [
    { id: "a", kind: "arc", a: [0, -15], m: [15, 0], b: [0, 15] },
    { id: "l", kind: "polyline", points: [[0, 15], [-20, 15], [-20, -15], [0, -15]], closed: false },
  ];
  const cases: [string, any[], number][] = [
    ["a cylinder 15 round", [{ id: "c", kind: "circle", center: [0, 0], radius: 15 }], Math.PI * 225],
    ["a D, half round", D, (Math.PI * 225) / 2 + 600],
  ];
  for (const [name, es, area] of cases) {
    const feats = [sketch("s", es), extrude("E", "s", es, 12)];
    const r0 = await regenerate(feats);
    const sides = r0.bodies[0].faces.filter((f) => Math.abs(f.normal[2]) < 1e-6).map((f) => ({ body: "E", center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve }));
    const want = 2 * area * 2;
    const r = await regenerate([...feats, { id: "sh", name: "sh", type: "shell", body: "E", faces: sides, thickness: 2, gen: 2 } as Feature]);
    const h = healthReport("E", "E", debugBodies().get("E")!);
    const ok = !r.errors.length && h.healthy && Math.abs(h.volume - want) < want * 1e-6;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `${name}, every side opened: the two plates`, `${h.volume.toFixed(2)} for ${want.toFixed(2)}`, r.errors.map((x) => x.message).join("; "));
    const old = await regenerate([...feats, { id: "sh", name: "sh", type: "shell", body: "E", faces: sides, thickness: 2, gen: 1 } as Feature]);
    const said = old.errors.map((x) => x.message).join("; ");
    const ok1 = /two loose plates/.test(said);
    if (!ok1) failed++;
    console.log(ok1 ? "ok  " : "FAIL", `${name}, the same step made before: refused as it was, saying the plates come apart`, said);
  }
}

// A box 60 x 40 x 25 with walls of 3, two ribs and a boss inside, opened at its rim with walls of 1.2: the walls do not
// fit by the ribs, and every way of making it comes out unsound. Once the plain hollow and the first two a hair thicker
// all did, the last of those and carrying the body out first are not tried: they never made a sound one after that.
// The same refusal, sooner. (Made before: every way tried, as it was.)
{
  const rect = (id: string, x0: number, y0: number, x1: number, y1: number) => ({ id, kind: "polyline", closed: true, points: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
  const at = (z: number): PlaneDef => ({ ...XY, origin: [0, 0, z] });
  const s = [rect("r", 0, 0, 60, 40)];
  const p = [rect("p", 3, 3, 57, 37)];
  const ribs = [rect("a", 20, 3, 22, 37), rect("b", 38, 3, 40, 37), { id: "c", kind: "circle", center: [10, 20], radius: 4 }];
  const box: Feature[] = [
    sketch("s", s), extrude("E", "s", s, 25),
    sketch("p", p, at(25)), { ...extrude("P", "p", p, -22), mode: "cut", target: "E" } as Feature,
    sketch("r", ribs, at(3)), { ...extrude("R", "r", ribs, 12), mode: "join", target: "E" } as Feature,
  ];
  const r0 = await regenerate(box);
  const b0 = r0.bodies.find((b) => b.id === "E")!;
  const rim = b0.faces.filter((g) => g.normal[2] > 0.99).sort((a, b) => b.center[2] - a.center[2])[0];
  const oc = getOC() as any;
  const Offset = oc.BRepOffsetAPI_MakeOffsetShape;
  let tries = 0;
  oc.BRepOffsetAPI_MakeOffsetShape = new Proxy(Offset, { construct: (k, a) => (tries++, new k(...a)) });
  const shell = async (gen: number) => {
    tries = 0;
    const r = await regenerate([...box, { id: "sh", name: "Shell", type: "shell", body: "E", faces: [{ body: "E", center: rim.center, normal: rim.normal, area: rim.area }], thickness: 1.2, gen } as Feature]);
    return { said: r.errors.map((e) => e.message).join("; "), tries };
  };
  const [now, before] = [await shell(5), await shell(4)];
  oc.BRepOffsetAPI_MakeOffsetShape = Offset;
  const ok = /don't fit everywhere/.test(now.said) && now.said === before.said && now.tries > 0 && now.tries <= before.tries - 2;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "a ribbed box shelled 1.2 thick: refused as before, with fewer ways tried", now, before);
}

process.exit(failed ? 1 : 0);
