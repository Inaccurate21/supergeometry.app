// Run: npx tsx tests/refs.test.ts
// A step built on a face or an edge finds it again by the sketch curve the
// face was made from - not by where it used to be. A comb's teeth moved
// apart, holes moved past each other: the boss on the second tooth stays on
// the second tooth, the step on hole a's wall stays on hole a.
import opencascade from "replicad-opencascadejs";
import { setOC, type Shape3D } from "replicad";
import { debugBodies, regenerate } from "../src/kernel/engine";
import { arrangement, regionRef } from "../src/sketch/regions";
import { filletCorner } from "../src/sketch/edit";
import type { Feature, PlaneDef } from "../src/doc/types";

setOC(await (opencascade as unknown as () => Promise<any>)());
let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const XY: PlaneDef = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] };
const XZ: PlaneDef = { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, -1, 0] };
const part = (id: string, es: any[], d: number, plane = XY): Feature[] => [
  { id: `s${id}`, name: `s${id}`, type: "sketch", plane, entities: es } as Feature,
  { id, name: id, type: "extrude", source: { kind: "profile", sketch: `s${id}`, regions: arrangement(es as any).regions.map(regionRef) }, distance: d, mode: "new" } as Feature,
];
/** A face of a body as the app would save a pick of it (from the mesh's own info). */
const pick = (r: any, body: string, like: (f: any) => boolean) => {
  const f = r.bodies.find((b: any) => b.id === body).faces.find(like);
  return f && { body, center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve };
};
const pickEdge = (r: any, body: string, like: (e: any) => boolean) => {
  const e = r.bodies.find((b: any) => b.id === body).edges.find(like);
  return e && { body, mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves };
};
const top = () => (debugBodies().get("A") as Shape3D).boundingBox.bounds[1][2];
const said = (r: any) => r.errors.map((e: any) => e.message).join(" / ");

// A comb seen from the front (drawn on XZ): three teeth 10 wide, their tops at z = 30.
const comb = (pitch: number): [number, number][] => {
  const pts: [number, number][] = [[0, 0]];
  for (let k = 0; k < 3; k++) {
    pts.push([k * pitch, 30], [k * pitch + 10, 30], [k * pitch + 10, 10]);
    if (k < 2) pts.push([(k + 1) * pitch, 10]);
  }
  pts.push([2 * pitch + 10, 0]);
  return pts;
};
const combPart = (pitch: number) => part("A", [{ id: "p", kind: "polyline", points: comb(pitch), closed: true }], 10, XZ);
const toothTop = (x: number) => (f: any) => f.normal[2] > 0.99 && Math.abs(f.center[0] - x) < 0.01 && Math.abs(f.center[2] - 30) < 0.01;
{
  let r: any = await regenerate(combPart(20));
  const tops = r.bodies[0].faces.filter((f: any) => f.normal[2] > 0.99 && Math.abs(f.center[2] - 30) < 0.01);
  check("the comb's tooth tops say which sketch line each came from", tops.length === 3 && new Set(tops.map((f: any) => f.curve)).size === 3 && tops.every((f: any) => /^p:\d+$/.test(f.curve ?? "")), tops.map((f: any) => f.curve).join(" "));
  // A boss pulled up from the middle tooth's top.
  const mid = pick(r, "A", toothTop(25));
  const boss: Feature = { id: "up", name: "up", type: "extrude", source: { kind: "face", face: mid }, distance: 15, mode: "join", target: "A" } as Feature;
  r = await regenerate([...combPart(20), boss]);
  check("a boss on the middle tooth", !r.errors.length && Math.abs(top() - 45) < 0.01, said(r));
  // The teeth moved 50 apart: the first tooth is now the nearest to where the middle one was.
  r = await regenerate([...combPart(50), boss]);
  const high = r.bodies[0].faces.find((f: any) => f.normal[2] > 0.99 && Math.abs(f.center[2] - 45) < 0.01);
  check("teeth moved apart: the boss is still on the middle tooth (not the one nearest where it was)", !r.errors.length && !!high && Math.abs(high.center[0] - 55) < 0.01, `${said(r)} boss at x ${high?.center[0]}`);
  // An edge: the middle tooth's top edge at the front, chamfered.
  r = await regenerate(combPart(20));
  const e = pickEdge(r, "A", (x) => Math.abs(x.mid[0] - 25) < 0.01 && Math.abs(x.mid[2] - 30) < 0.01 && Math.abs(Math.abs(x.dir[0]) - 1) < 0.01);
  const cham: Feature = { id: "ch", name: "ch", type: "chamfer", radius: 2, edges: [e] } as Feature;
  r = await regenerate([...combPart(20), cham]);
  const before = !r.errors.length && !!r.bodies[0].faces.find((f: any) => f.step === "ch" && Math.abs(f.center[0] - 25) < 0.01);
  r = await regenerate([...combPart(50), cham]);
  const slope = r.bodies[0].faces.find((f: any) => f.step === "ch");
  check("...and a chamfer on its edge stays on its edge", before && !r.errors.length && !!slope && Math.abs(slope.center[0] - 55) < 0.01, `${said(r)} chamfer at x ${slope?.center[0]}; saved as between ${e?.curves}`);
}

// A plate with two holes cut by one step; hole a's wall pushed out (the hole made wider), then a moved past b.
{
  const plate = part("A", [{ id: "r", kind: "rect", center: [30, 0], w: 80, h: 30, rotation: 0 }], 5);
  const holes = (ax: number, bx: number): Feature[] => {
    const es = [
      { id: "a", kind: "circle", center: [ax, 0], radius: 3 },
      { id: "b", kind: "circle", center: [bx, 0], radius: 3 },
    ];
    return [
      { id: "sh", name: "sh", type: "sketch", plane: { ...XY, origin: [0, 0, 5] }, entities: es } as Feature,
      { id: "cut", name: "cut", type: "extrude", source: { kind: "profile", sketch: "sh", regions: arrangement(es as any).regions.map(regionRef) }, distance: -5, mode: "cut", target: "A" } as Feature,
    ];
  };
  let r: any = await regenerate([...plate, ...holes(10, 20)]);
  const walls = r.bodies[0].faces.filter((f: any) => f.step === "cut");
  check("two holes of one cut: each wall says which circle it came from", walls.length === 2 && walls.map((f: any) => f.curve).sort().join() === "a:0,b:0", walls.map((f: any) => f.curve).join(" "));
  const wallA = pick(r, "A", (f) => f.step === "cut" && f.curve === "a:0");
  const wider: Feature = { id: "w", name: "w", type: "extrude", source: { kind: "face", face: wallA }, distance: -2, mode: "join", target: "A" } as Feature;
  r = await regenerate([...plate, ...holes(10, 20), wider]);
  const radiusAt = (x: number) => r.bodies[0].faces.find((f: any) => f.round?.hole && Math.abs(f.center[0] - x) < 0.5)?.round.r;
  const first = `${said(r)} a ${radiusAt(10)}, b ${radiusAt(20)}`;
  const changed = !r.errors.length && radiusAt(10) !== undefined && Math.abs(radiusAt(10) - 3) > 0.5 && Math.abs(radiusAt(20) - 3) < 0.01;
  check("hole a's wall offset: a changes size, b doesn't", changed, first);
  // Hole a moved to x = 50, past hole b (which is now the nearer to where a was).
  r = await regenerate([...plate, ...holes(50, 20), wider]);
  check("hole a moved past hole b: the step is still on a's wall", !r.errors.length && radiusAt(50) !== undefined && Math.abs(radiusAt(50) - 3) > 0.5 && Math.abs(radiusAt(20) - 3) < 0.01, `${said(r)} first: ${first}; now a ${radiusAt(50)}, b ${radiusAt(20)}`);
}

// Picks saved before this (no curve with them): found as they were, by where they are.
{
  let r: any = await regenerate(combPart(20));
  const mid = pick(r, "A", toothTop(25));
  delete mid.curve;
  const boss: Feature = { id: "up", name: "up", type: "extrude", source: { kind: "face", face: mid }, distance: 15, mode: "join", target: "A" } as Feature;
  r = await regenerate([...combPart(22), boss]);
  const high = r.bodies[0].faces.find((f: any) => f.normal[2] > 0.99 && Math.abs(f.center[2] - 45) < 0.01);
  check("an older pick (no curve saved): still found by where it is", !r.errors.length && !!high && Math.abs(high.center[0] - 27) < 0.01, `${said(r)} ${high?.center[0]}`);
}

// A block's four upright edges bevelled in one step, and a small bevel on the top rim of the corner at (20, 20). The
// block made taller, or wider: the small bevel stays on that corner's top. (Found by where it had been, it went to the
// bottom rim when the block was made taller, and to another corner when it was made wider.)
{
  const blockAt = (w: number, h: number) => part("A", [{ id: "r", kind: "rect", center: [w / 2, w / 2], w, h: w, rotation: 0 }], h);
  let r: any = await regenerate(blockAt(20, 10));
  const ups = r.bodies[0].edges.filter((e: any) => Math.abs(e.dir[2]) > 0.99).map((e: any) => ({ body: "A", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }));
  const corners: Feature = { id: "k", name: "k", type: "chamfer", radius: 3, edges: ups } as Feature;
  r = await regenerate([...blockAt(20, 10), corners]);
  const rim = pickEdge(r, "A", (e) => e.steps?.includes("k") && Math.abs(e.mid[2] - 10) < 0.01 && e.mid[0] > 15 && e.mid[1] > 15);
  const small: Feature = { id: "s", name: "s", type: "chamfer", radius: 0.5, edges: [rim] } as Feature;
  for (const [w, h] of [[20, 40], [60, 10]]) {
    r = await regenerate([...blockAt(w, h), corners, small]);
    const at = r.bodies[0].faces.filter((f: any) => f.step === "s").map((f: any) => f.center);
    check(`block made ${w} wide, ${h} tall: the small bevel is still on the top of corner (${w}, ${w})`, !r.errors.length && at.length === 1 && at[0][0] > w - 3 && at[0][1] > w - 3 && at[0][2] > h - 1, `${said(r)} ${JSON.stringify(at)}`);
  }
}

// Turned about Z: a washer (a ring 5 to 15 out, 3 thick), and a knob (a body 30 across and 12 tall, a stem on top)
// whose profile's line along the axis was drawn first. A round on the top outer rim; then made taller: the round stays
// on the top rim. (The flat faces square to the axis had no name, or all the axis line's: their rims were told apart
// only by where they had been, and the round went to the bottom rim.)
{
  const turned = (pts: [number, number][], first = 0) => {
    const ls = pts.map((p, i) => ({ id: `l${i}`, kind: "line", a: p, b: pts[(i + 1) % pts.length] }));
    const es = [...ls.slice(first), ...ls.slice(0, first)];
    return [
      { id: "sT", name: "sT", type: "sketch", plane: XZ, entities: es } as Feature,
      { id: "T", name: "T", type: "revolve", source: { kind: "profile", sketch: "sT", regions: arrangement(es as any).regions.map(regionRef) }, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature,
    ];
  };
  const washer = (h: number) => turned([[5, 0], [15, 0], [15, h], [5, h]]);
  const knob = (h: number) => turned([[0, 0], [15, 0], [15, h], [5, h], [5, h + 8], [0, h + 8]], 5);
  for (const [name, part, h0, h1] of [["washer", washer, 3, 10], ["knob", knob, 12, 30]] as const) {
    let r: any = await regenerate(part(h0));
    const rim = pickEdge(r, "T", (e) => Math.abs(e.mid[2] - h0) < 0.01 && e.length > 60);
    const round: Feature = { id: "rr", name: "rr", type: "fillet", radius: 1, edges: [rim] } as Feature;
    r = await regenerate([...part(h1), round]);
    const at = r.bodies[0].faces.filter((f: any) => f.step === "rr").map((f: any) => f.center[2]);
    check(`a turned ${name} made ${h1} tall: the round is still on its top outer rim`, !r.errors.length && at.length === 1 && at[0] > h1 - 1.5, `${said(r)} at z ${at}`);
  }
}

// A block from a rectangle 20 x 20, a round on the top edge of its side at x = 20. A corner of the rectangle then
// rounded in the sketch (it comes apart into lines) and the block made 60 wide: the round is on the side at x = 60.
// (The lines had new names, so the round was found by where it had been: the far side, nearer than x = 60.)
{
  const r0 = [{ id: "r", kind: "rect", center: [10, 10], w: 20, h: 20, rotation: 0 }];
  const sR = { id: "sR", name: "sR", type: "sketch", plane: XY, entities: r0 } as Feature;
  const R = { id: "R", name: "R", type: "extrude", source: { kind: "profile", sketch: "sR", regions: arrangement(r0 as any).regions.map(regionRef) }, distance: 10, mode: "new" } as Feature;
  let r: any = await regenerate([sR, R]);
  const side = pickEdge(r, "R", (e) => Math.abs(e.mid[0] - 20) < 0.01 && Math.abs(e.mid[2] - 10) < 0.01);
  const round: Feature = { id: "rd", name: "rd", type: "fillet", radius: 1, edges: [side] } as Feature;
  const lines = (filletCorner(r0 as any, [0, 0], 2, 0.1) ?? []).map((x: any) => (x.kind === "line" ? { ...x, a: [x.a[0] > 19 ? 60 : x.a[0], x.a[1]], b: [x.b[0] > 19 ? 60 : x.b[0], x.b[1]] } : x));
  r = await regenerate([{ ...sR, entities: lines } as Feature, R, round]);
  const at = r.bodies[0].faces.filter((f: any) => f.step === "rd").map((f: any) => f.center);
  check("a corner of the rectangle rounded, the block made 60 wide: the round is on the side at x = 60", !r.errors.length && at.length === 1 && Math.abs(at[0][0] - 60) < 1, `${said(r)} ${JSON.stringify(at)}`);
}

process.exit(failed ? 1 : 0);
