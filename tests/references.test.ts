// Run: npx tsx tests/references.test.ts
// Faces and edges picked the way a tap picks them (with the step that made
// them), then earlier steps resized, edited and switched off: a step follows
// its face or edge when it's still there, and says it's gone when it isn't -
// it never quietly takes another one.
import "./clock";
import opencascade from "replicad-opencascadejs";
import { setOC, measureVolume } from "replicad";
import { debugBodies, regenerate } from "../src/kernel/engine";
import { resolveDoc } from "../src/doc/params";
import { arrangement, regionRef } from "../src/sketch/regions";
setOC(await (opencascade as unknown as () => Promise<any>)());

const XY = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const regs = (es: any[], pick?: (r: any) => boolean) => arrangement(es).regions.filter((r) => !pick || pick(r)).map(regionRef);
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const vol = (id: string) => {
  const b = debugBodies().get(id);
  return b ? Math.abs(measureVolume(b as any)) : NaN;
};
// A tap: what the app stores (tool.ts faceRefOf / edgeRefOf).
const faceTap = (r: any, body: string, pred: (f: any) => boolean) => {
  const hits = r.bodies.find((b: any) => b.id === body).faces.filter(pred);
  if (hits.length !== 1) throw new Error(`face tap on ${body}: ${hits.length} faces`);
  const f = hits[0];
  return { body, center: f.center, normal: f.normal, area: f.area, ...(f.step ? { step: f.step } : {}) };
};
const edgeTaps = (r: any, body: string, pred: (e: any) => boolean) =>
  r.bodies.find((b: any) => b.id === body).edges.filter(pred).map((e: any) => ({ body, mid: e.mid, dir: e.dir, length: e.length, ...(e.steps ? { steps: e.steps } : {}), ...(e.curves ? { curves: e.curves } : {}) }));

// The part, made step by step with taps, sizes from variables.
const doc: any = { variables: [{ name: "W", expr: "80" }, { name: "D", expr: "50" }, { name: "H", expr: "30" }], features: [] };
const add = async (f: any) => {
  doc.features.push(f);
  resolveDoc(doc);
  const r: any = await regenerate(doc.features);
  if (r.errors.length) throw new Error(`${f.id}: ${r.errors.map((e: any) => e.message).join()}`);
  return r;
};
const rect = [{ id: "r", kind: "rect", center: [0, 0], w: 80, h: 50, rotation: 0 }];
await add({ id: "s1", name: "Sketch 01", type: "sketch", plane: XY, entities: rect, constraints: [], exprs: { "entities.0.w": "W", "entities.0.h": "D" } });
let r = await add({ id: "box", name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: "s1", regions: regs(rect) }, distance: 30, mode: "new", exprs: { distance: "H" } });
r = await add({ id: "f1", name: "Fillet 01", type: "fillet", radius: 6, edges: edgeTaps(r, "box", (e) => Math.abs(e.dir[2]) > 0.99) });
r = await add({ id: "sh", name: "Shell 01", type: "shell", body: "box", faces: [faceTap(r, "box", (f) => f.normal[2] > 0.99)], thickness: 2 });
const floor = faceTap(r, "box", (f) => f.normal[2] > 0.99 && f.center[2] < 5);
check("the floor is tapped as the shell's face", floor.step === "sh", floor.step);
const bosses = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy], i) => ({ id: `b${i}`, kind: "circle", center: [sx * 31, sy * 16], radius: 3.5 }));
await add({ id: "s2", name: "Sketch 02", type: "sketch", plane: { origin: floor.center, xDir: [1, 0, 0], normal: [0, 0, 1] }, attachedTo: floor, entities: bosses, constraints: [] });
r = await add({ id: "e2", name: "Extrude 02", type: "extrude", source: { kind: "profile", sketch: "s2", regions: regs(bosses) }, distance: 15, mode: "join", target: "box" });
const feet = edgeTaps(r, "box", (e) => e.type === "CIRCLE" && Math.abs(e.mid[2] - 2) < 0.01 && Math.abs(e.length - 7 * Math.PI) < 0.01);
check("the bosses' feet: 4 edges between the bosses and the floor", feet.length === 4 && feet.every((e: any) => e.steps?.join() === "e2,sh"), feet.map((e: any) => e.steps?.join("+")).join(" "));
r = await add({ id: "f2", name: "Fillet 02", type: "fillet", radius: 1, edges: feet });
const lip = faceTap(r, "box", (f) => f.normal[2] > 0.99 && Math.abs(f.center[2] - 30) < 0.01);
const ls = [{ id: "c", kind: "circle", center: [-30, 0], radius: 0.6 }];
await add({ id: "s3", name: "Sketch 03", type: "sketch", plane: { origin: lip.center, xDir: [1, 0, 0], normal: [0, 0, 1] }, attachedTo: lip, entities: [{ id: "c", kind: "circle", center: [lip.center[0] - 39, lip.center[1]], radius: 0.6 }], constraints: [] });
const base = JSON.parse(JSON.stringify(doc));
const v0 = vol("box");

const run = async (label: string, edit: (d: any) => void) => {
  const d = JSON.parse(JSON.stringify(base));
  edit(d);
  resolveDoc(d);
  const t = performance.now();
  const res: any = await regenerate(d.features);
  return { msg: res.errors.map((e: any) => `${e.featureId}: ${e.message}`).join(" | "), notes: (res.notes ?? []).map((e: any) => `${e.featureId}: ${e.message}`).join(" | "), ms: performance.now() - t, label };
};

// Sizes changed: every tap still finds its face or edge (no false "gone").
for (const [k, v] of [["W", "120"], ["W", "100"], ["D", "80"], ["H", "60"], ["H", "18"]]) {
  const o = await run(`${k}=${v}`, (d) => (d.variables.find((x: any) => x.name === k).expr = v));
  check(`${k} = ${v}: every step still builds`, !o.msg && !o.notes, o.msg + o.notes);
}
// A step's own value changed.
let o = await run("fillet 12", (d) => (d.features.find((f: any) => f.id === "f1").radius = 12));
check("corner fillet made 12: the rest follows", !o.msg && !o.notes, o.msg + o.notes);
o = await run("shell 4", (d) => (d.features.find((f: any) => f.id === "sh").thickness = 4));
check("walls made 4 thick: the bosses stay on the floor", !o.msg && !o.notes, o.msg + o.notes);

// Switched off: whatever was built on what's gone says so, the rest carries on.
o = await run("shell off", (d) => (d.features.find((f: any) => f.id === "sh").suppressed = true));
check("shell off: the boss sketch stays where it was, with a note (it used to jump to the top face)", /s2: The face this sketch was drawn on was made by a step that is switched off: it stays where it was/.test(o.notes), o.notes);
check("…the bosses' fillet says its edges are gone, made by a step switched off (it used to round other edges)", /f2: An edge it was built on was made by a step that is switched off - turn that step back on/.test(o.msg), o.msg);
o = await run("bosses off", (d) => (d.features.find((f: any) => f.id === "e2").suppressed = true));
check("bosses off: the fillet round their feet says its edges are gone, made by a step switched off", /f2: An edge it was built on was made by a step that is switched off - turn that step back on/.test(o.msg) && !/s2|s3/.test(o.msg + o.notes), o.msg + o.notes);
o = await run("corners off", (d) => (d.features.find((f: any) => f.id === "f1").suppressed = true));
check("corner fillet off: everything after it still builds", !o.msg && !o.notes, o.msg + o.notes);

// A step put in before: a notch cut away one of the four corners the first fillet rounds. That corner is gone and
// the fillet says so (it went to another corner, already rounded: three rounded, nothing said). The other three are
// rounded, with a note (the whole step was refused).
o = await run("notch before", (d) => {
  const nk = [{ id: "nk", kind: "rect", center: [40, 25], w: 10, h: 10, rotation: 0 }];
  d.features.splice(2, 0, { id: "s0", name: "Sketch 00", type: "sketch", plane: XY, entities: nk, constraints: [] }, { id: "e0", name: "Extrude 00", type: "extrude", source: { kind: "profile", sketch: "s0", regions: regs(nk) }, distance: 40, mode: "cut", target: "box" });
});
check("a corner notched away before the fillet: the fillet says its edge is gone, the other three rounded", !/f1/.test(o.msg) && /f1: 1 of the 4 edges this was made on is no longer there; the other 3 are rounded/.test(o.notes), o.msg + o.notes);

// Old projects (taps stored before steps were remembered) work as they did.
o = await run("old taps", (d) => {
  const strip = (v: any): any => (Array.isArray(v) ? v.map(strip) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "step" && k !== "steps").map(([k, x]) => [k, strip(x)])) : v);
  d.features = strip(d.features);
});
check("taps without steps (older projects) still build", !o.msg && Math.abs(vol("box") - v0) < 1e-6 * v0, o.msg);

// A bevel on the top edge of a corner round, then the whole part made 5 times smaller (the round with it): the
// bevel stays on that edge (it said the edge was gone).
{
  const cube: any = { variables: [{ name: "W", expr: "100" }], features: [] };
  const sq = [{ id: "r", kind: "rect", center: [0, 0], w: 100, h: 100, rotation: 0 }];
  const put = async (f: any) => {
    cube.features.push(f);
    resolveDoc(cube);
    return (await regenerate(cube.features)) as any;
  };
  await put({ id: "q1", name: "Sketch 01", type: "sketch", plane: XY, entities: sq, constraints: [], exprs: { "entities.0.w": "W", "entities.0.h": "W" } });
  let q = await put({ id: "cb", name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: "q1", regions: regs(sq) }, distance: 100, mode: "new", exprs: { distance: "W" } });
  q = await put({ id: "rd", name: "Fillet 01", type: "fillet", radius: 10, exprs: { radius: "W/10" }, edges: edgeTaps(q, "cb", (e) => Math.abs(e.dir[2]) > 0.99 && e.mid[0] > 0 && e.mid[1] > 0) });
  q = await put({ id: "bv", name: "Chamfer 01", type: "chamfer", radius: 0.5, edges: edgeTaps(q, "cb", (e) => e.steps?.includes("rd") && e.type === "CIRCLE" && Math.abs(e.mid[2] - 100) < 1e-6) });
  cube.variables[0].expr = "20";
  resolveDoc(cube);
  q = await regenerate(cube.features);
  const msg = q.errors.map((e: any) => `${e.featureId}: ${e.message}`).join(" | ");
  const top = q.bodies.find((b: any) => b.id === "cb").faces.filter((f: any) => f.step === "bv");
  check("a bevel on a round's top edge, the part made 5 times smaller: still on that top edge", !msg && top.length > 0 && top.every((f: any) => f.center[2] > 19), msg || JSON.stringify(top.map((f: any) => f.center)));
}

// The hand-built lid (tests/fixtures/lid-hand.json), its rectangle swapped
// for a circle: the corner fillet's 3 mm upright edges are gone - not the
// cylinder's seam (also 3 mm and upright) or its rim circles.
{
  const { readFileSync } = await import("node:fs");
  const hand = JSON.parse(readFileSync(new URL("./fixtures/lid-hand.json", import.meta.url), "utf8"));
  hand.features[0].entities = [{ id: "c1", kind: "circle", center: [0, 0], radius: 40 }];
  hand.features[1].source.regions = regs(hand.features[0].entities);
  resolveDoc(hand);
  const r: any = await regenerate(hand.features);
  const msg = r.errors.map((e: any) => `${e.featureId}: ${e.message}`).join(" | ");
  const want = Math.PI * 1600 * 3 + Math.PI * (38 ** 2 - 36 ** 2) * 4;
  const v = vol("extrude-mw9gghgi-u7ha");
  check("lid made round: its corner fillet says the edges are gone (it rounded the seam: 'radius too big')", r.errors.length === 1 && /fillet-mw9gjf18-wv70: An edge it was built on is gone/.test(msg), msg);
  check("…and the lip follows the circle", Math.abs(v - want) < 0.5, `${v.toFixed(1)} want ${want.toFixed(1)}`);
}

// A step put in before that cuts a picked edge in two (a notch 4 wide across a 40 x 30 x 20 block's top front edge,
// 5 deep and 5 down): the round goes on both pieces, 36 of the 40 (it went on the piece by the edge's old middle
// alone, and nothing said so). The same for a bevel.
{
  const blk = [{ id: "r", kind: "rect", center: [20, 15], w: 40, h: 30, rotation: 0 }];
  const nk = [{ id: "n", kind: "rect", center: [0, 2], w: 4, h: 6, rotation: 0 }];
  const steps = (notch: boolean, x: number) => [
    { id: "s", name: "s", type: "sketch", plane: XY, entities: blk },
    { id: "b", name: "b", type: "extrude", source: { kind: "profile", sketch: "s", regions: regs(blk) }, distance: 20, mode: "new" },
    ...(notch ? [{ id: "ns", name: "ns", type: "sketch", plane: { ...XY, origin: [0, 0, 15] }, entities: [{ ...nk[0], center: [x, 2] }] }, { id: "n", name: "n", type: "extrude", source: { kind: "profile", sketch: "ns", regions: regs([{ ...nk[0], center: [x, 2] }]) }, distance: 6, mode: "cut", target: "b" }] : []),
  ];
  const r0: any = await regenerate(steps(false, 0) as any);
  const top = edgeTaps(r0, "b", (e) => Math.abs(e.mid[2] - 20) < 1e-6 && Math.abs(e.mid[1]) < 1e-6);
  const notched = 24000 - 4 * 5 * 5;
  for (const [kind, x, take] of [["fillet", 20, 9 * (1 - Math.PI / 4)], ["fillet", 7, 9 * (1 - Math.PI / 4)], ["chamfer", 20, 4.5]] as [string, number, number][]) {
    const res: any = await regenerate([...steps(true, x), { id: "f", name: "f", type: kind, edges: top, radius: 3 }] as any);
    const v = vol("b");
    check(`a notch at x ${x} put in before a ${kind} of the edge it cuts: both pieces done`, !res.errors.length && Math.abs(v - (notched - take * 36)) < 1e-3, `${res.errors.map((e: any) => e.message)} ${v.toFixed(3)} want ${(notched - take * 36).toFixed(3)}`);
  }
}


// A sketch drawn on a construction plane that follows a face: the plane switched off or deleted, the sketch stays where
// it was drawn - said in a note (it was quiet, and a block made taller since left the sketch inside it).
{
  const sq = [{ id: "q", kind: "polyline", points: [[0, 0], [40, 0], [40, 30], [0, 30]], closed: true }];
  const ci = [{ id: "c", kind: "circle", center: [20, 15], radius: 5 }];
  const P1 = { id: "P1", name: "Plane 01", type: "plane", plane: { ...XY, origin: [0, 0, 10] }, face: { body: "b", center: [20, 15, 10], normal: [0, 0, 1], area: 1200 }, offset: 5 };
  const steps = (plane: any[]) => [
    { id: "s1", name: "Sketch 01", type: "sketch", plane: XY, entities: sq },
    { id: "b", name: "Extrude 01", type: "extrude", source: { kind: "profile", sketch: "s1", regions: regs(sq) }, distance: 20, mode: "new" },
    ...plane,
    { id: "s2", name: "Sketch 02", type: "sketch", plane: { ...XY, origin: [0, 0, 15] }, onPlane: "P1", entities: ci },
  ];
  const said = (r: any) => (r.notes ?? []).filter((n: any) => n.featureId === "s2").map((n: any) => n.message).join(" ");
  const on = await regenerate(steps([P1]) as any);
  const off = await regenerate(steps([{ ...P1, suppressed: true }]) as any);
  const gone = await regenerate(steps([]) as any);
  check("a sketch on a plane: on, no note; plane off or deleted, a note says it stays where it was drawn", !said(on) && /plane this sketch was drawn on is switched off/.test(said(off)) && /plane this sketch was drawn on is gone/.test(said(gone)), [said(on), said(off), said(gone)].join(" | "));
  // The plane's own face: its body switched off, the plane stays where it was made - said too.
  const saidP = (r: any) => (r.notes ?? []).filter((n: any) => n.featureId === "P1").map((n: any) => n.message).join(" ");
  const bodyOff = await regenerate(steps([P1]).map((f: any) => (f.id === "b" ? { ...f, suppressed: true } : f)) as any);
  check("a plane on a face: the face's body switched off, a note says the plane stays where it was made", !saidP(on) && /body of the face this plane was made from is switched off/.test(saidP(bodyOff)), saidP(bodyOff));
  // A sketch drawn on the block's top: the block switched off or deleted, said as a face that is gone is.
  const onFace = (body: any[]) => [...body, { id: "s3", name: "Sketch 03", type: "sketch", plane: { ...XY, origin: [0, 0, 10] }, attachedTo: { body: "b", center: [20, 15, 10], normal: [0, 0, 1], area: 1200 }, entities: ci }];
  const saidS = (r: any) => (r.notes ?? []).filter((n: any) => n.featureId === "s3").map((n: any) => n.message).join(" ");
  const fOn = await regenerate(onFace(steps([]).slice(0, 2)) as any);
  const fOff = await regenerate(onFace(steps([]).slice(0, 2).map((f: any) => (f.id === "b" ? { ...f, suppressed: true } : f))) as any);
  const fGone = await regenerate(onFace(steps([]).slice(0, 1)) as any);
  check("a sketch on a face: its body switched off or deleted, a note says so", !saidS(fOn) && /switched off: it stays where it was/.test(saidS(fOff)) && /drawn on is gone: it stays where it was/.test(saidS(fGone)), [saidS(fOn), saidS(fOff), saidS(fGone)].join(" | "));
}
// A rib's lines, a sweep's path and a cut's body switched off in History: each step says switched off (they said the
// sketch was deleted, or that there were no bodies yet and to set a Distance).
{
  const sq = [{ id: "q", kind: "polyline", closed: true, points: [[-20, -20], [20, -20], [20, 20], [-20, 20]] }];
  const ring = [{ id: "c", kind: "circle", center: [0, 0], radius: 2 }];
  const steps = [
    { id: "s", name: "S", type: "sketch", plane: XY, entities: sq },
    { id: "b", name: "Block", type: "extrude", source: { kind: "profile", sketch: "s", regions: regs(sq) }, distance: 10, mode: "new" },
    { id: "rs", name: "RS", type: "sketch", plane: { ...XY, origin: [0, 0, 10] }, entities: [{ id: "l", kind: "line", a: [-10, 0], b: [10, 0] }] },
    { id: "r", name: "Rib", type: "rib", path: { kind: "sketch", sketch: "rs", entities: ["l"] }, thickness: 2, height: 5 },
    { id: "ps", name: "PS", type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, entities: [{ id: "pl", kind: "line", a: [30, 0], b: [30, 40] }] },
    { id: "gs", name: "GS", type: "sketch", plane: XY, entities: [{ ...ring[0], center: [30, 0] }] },
    { id: "w", name: "Sweep", type: "sweep", source: { kind: "profile", sketch: "gs", regions: regs([{ ...ring[0], center: [30, 0] }]) }, path: { kind: "sketch", sketch: "ps", entities: ["pl"] }, mode: "new" },
    { id: "hs", name: "HS", type: "sketch", plane: { ...XY, origin: [0, 0, 10] }, entities: [{ ...ring[0], center: [10, 10] }] },
    { id: "h", name: "Hole", type: "extrude", source: { kind: "profile", sketch: "hs", regions: regs([{ ...ring[0], center: [10, 10] }]) }, distance: -1, extent: "through", mode: "cut", target: "b" },
  ];
  const off = (...ids: string[]) => steps.map((f) => (ids.includes(f.id) ? { ...f, suppressed: true } : f));
  const msg = (r: any, id: string) => r.errors.find((e: any) => e.featureId === id)?.message ?? "";
  const on = await regenerate(steps as any);
  check("rib, sweep and through cut built", on.errors.length === 0, JSON.stringify(on.errors));
  const a = await regenerate(off("rs", "ps") as any);
  check("the rib's lines and the sweep's path switched off: said switched off", /rib's sketch is switched off - turn it back on/.test(msg(a, "r")) && /path sketch is switched off - turn it back on/.test(msg(a, "w")), JSON.stringify(a.errors));
  const b = await regenerate(off("b", "ps") as any);
  check("the block switched off, no other body: the through cut says its body is switched off", /A body it uses is switched off/.test(msg(b, "h")), JSON.stringify(b.errors));
  const c = await regenerate(steps.filter((f) => f.id !== "rs" && f.id !== "ps") as any);
  check("... deleted: still said deleted", /rib's sketch was deleted/.test(msg(c, "r")) && /path sketch was deleted/.test(msg(c, "w")), JSON.stringify(c.errors));
}

process.exit(failed ? 1 : 0);
