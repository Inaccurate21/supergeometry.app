// Run: npx tsx tests/threadclearance.test.ts
// A threaded bolt subtracted from a block with a clearance: a threaded hole a little bigger than the bolt all
// round, so the printed bolt turns in it. (It failed every time: "Couldn't keep 0.2 mm clear ...".)
import { after, bodies, block, check, circle, cylinder, done, extrude, health, near, profile, sketch, volume, XY, XZ, YZ } from "./kit";
import { getOC, type Shape3D } from "replicad";
import type { Feature, SketchEntity } from "../src/doc/types";
import { rebuildStats, regenerate } from "../src/kernel/engine";

const oc = getOC();
const gap = (a: Shape3D, b: Shape3D) => {
  const d = new oc.BRepExtrema_DistShapeShape(a.wrapped, b.wrapped);
  try {
    return d.IsDone() ? d.Value() : -1;
  } finally {
    d.delete();
  }
};
// A block 30 x 30 x 12 and an M10 bolt shank (r 5, 24 long) standing through its middle.
const blockF = block("blk", 30, 30, 12);
const bolt = cylinder("bolt", 5, 24, 15, 15, -6);
const first = await after([...blockF, ...bolt]);
const side = first.r.bodies.find((b) => b.id === "bolt")!.faces.find((f) => f.type === "CYLINDRE")!;
const thread: Feature = { id: "thr", name: "Thread", type: "thread", face: { body: "bolt", center: side.center, normal: side.normal, area: side.area }, pitch: 1.5 } as Feature;
const cut = (extra: object): Feature => ({ id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "blk", tools: ["bolt"], keepTools: true, ...extra }) as Feature;
const B = (id: string) => bodies().get(id) as Shape3D;

let r = await after([...blockF, ...bolt, thread]);
const vBolt = volume(B("bolt"));
check("the bolt is threaded", !r.errors.length && health(B("bolt")).healthy && vBolt < Math.PI * 25 * 24, `${vBolt.toFixed(1)} ${r.errors.join("; ")}`);

r = await after([...blockF, ...bolt, thread, cut({})]);
const vTight = volume(B("blk"));
check("no clearance: a threaded hole the bolt's own size", !r.errors.length && health(B("blk")).healthy && near(gap(B("blk"), B("bolt")), 0, 1e-3), `${r.errors.join("; ")} gap ${gap(B("blk"), B("bolt")).toFixed(4)}`);

for (const c of [0.1, 0.2, 0.4]) {
  const t0 = performance.now();
  r = await after([...blockF, ...bolt, thread, cut({ clearance: c })]);
  const ok = !r.errors.length && !!B("blk");
  const g = ok ? gap(B("blk"), B("bolt")) : -1;
  const v = ok ? volume(B("blk")) : 0;
  // The hole is the thread that much bigger all round: nowhere nearer the bolt than the clearance (its sides and
  // its crests at just that; its roots have more).
  check(`clearance ${c}: the cut is made, sound, the bolt kept`, ok && health(B("blk")).healthy && near(volume(B("bolt")), vBolt, 1e-6), `${r.errors.join("; ")} ${Math.round(performance.now() - t0)} ms`);
  check(`clearance ${c}: the hole stands ${c} off the bolt at its nearest, and is bigger than the tight one`, ok && g > c * 0.97 && g < c * 1.03 && v < vTight, `gap ${g.toFixed(4)}, block ${v.toFixed(1)} against ${vTight.toFixed(1)}`);
}
// A bolt with a head: the thread is on its shank only; the block is cut round shank and head alike.
{
  const head = cylinder("head", 9, 6, 15, 15, 18);
  const join: Feature = { id: "j", name: "Union", type: "boolean", op: "union", target: "bolt", tools: ["head"] } as Feature;
  const tall = block("blk", 30, 30, 22);
  const base = [...tall, ...bolt, ...head, join];
  const r0 = await after(base);
  const shank = r0.r.bodies.find((b) => b.id === "bolt")!.faces.find((f) => f.type === "CYLINDRE" && Math.abs((f.round?.r ?? 0) - 5) < 1e-6)!;
  const th: Feature = { id: "thr", name: "Thread", type: "thread", face: { body: "bolt", center: shank.center, normal: shank.normal, area: shank.area }, pitch: 1.5 } as Feature;
  const rr = await after([...base, th, cut({ clearance: 0.2 })]);
  const okk = !rr.errors.length && !!B("blk");
  check("a headed bolt, clearance 0.2: cut, sound, 0.2 off at its nearest", okk && health(B("blk")).healthy && near(gap(B("blk"), B("bolt")), 0.2, 0.01), `${rr.errors.join("; ")} gap ${okk ? gap(B("blk"), B("bolt")).toFixed(4) : "-"}`);
  // Something done to the bolt after its thread (a chamfer on the head): it is no longer the thread's own result
  // in every part, yet its thread is still there - cut the same way.
  const top = rr.r.bodies.find((b) => b.id === "bolt")!;
  const rim = top.edges.find((e) => e.type === "CIRCLE" && Math.abs(e.start[2] - 24) < 1e-6 && Math.abs(Math.hypot(e.start[0] - 15, e.start[1] - 15) - 9) < 1e-6)!;
  const cham: Feature = { id: "ch", name: "Chamfer", type: "chamfer", edges: [{ body: "bolt", mid: rim.mid, dir: [0, 0, 1], length: rim.length }], radius: 1 } as unknown as Feature;
  const r2 = await after([...base, th, cham, cut({ clearance: 0.2 })]);
  const ok2 = !r2.errors.length && !!B("blk");
  check("the same with the head chamfered after the thread: cut, or said why in plain words", ok2 ? health(B("blk")).healthy && gap(B("blk"), B("bolt")) > 0.15 : /clear|smaller/i.test(r2.errors.join()), `${r2.errors.join("; ")} gap ${ok2 ? gap(B("blk"), B("bolt")).toFixed(4) : "-"}`);
}

// A nut (a thread in a hole) used as the cutter of a rod standing in it: the rod gets the outside thread, 0.2 smaller.
{
  const nut = block("nut", 24, 24, 8, [3, 3, 2]);
  const hole = cylinder("pin", 4.25, 8, 15, 15, 2);
  const bore: Feature = { id: "bore", name: "Subtract", type: "boolean", op: "subtract", target: "nut", tools: ["pin"] } as Feature;
  const rod = cylinder("rod", 5, 14, 15, 15, -1);
  const r0 = await after([...nut, ...hole, bore]);
  const inner = r0.r.bodies.find((b) => b.id === "nut")!.faces.find((f) => f.type === "CYLINDRE")!;
  const th: Feature = { id: "nt", name: "Thread", type: "thread", face: { body: "nut", center: inner.center, normal: inner.normal, area: inner.area }, pitch: 1.5 } as Feature;
  const c: Feature = { id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "rod", tools: ["nut"], keepTools: true, clearance: 0.2 } as Feature;
  const rr = await after([...nut, ...hole, bore, th, ...rod, c]);
  const okk = !rr.errors.length && !!B("rod");
  check("a rod cut by a threaded nut, clearance 0.2: made, sound, 0.2 off the nut at its nearest", okk && health(B("rod")).healthy && near(gap(B("rod"), B("nut")), 0.2, 0.01), `${rr.errors.join("; ")} gap ${okk ? gap(B("rod"), B("nut")).toFixed(4) : "-"}`);
}

// The clearance taken from the bolt instead of the block ("The others"), and shared between them ("All").
for (const from of ["tools", "all"] as const) {
  r = await after([...blockF, ...bolt, thread, cut({ clearance: 0.2, cutFrom: from })]);
  const okk = !r.errors.length && !!B("blk") && !!B("bolt");
  check(`clearance 0.2 taken from ${from === "tools" ? "the bolt" : "both"}: made and 0.2 apart, or said why in plain words`, okk ? gap(B("blk"), B("bolt")) > 0.15 && gap(B("blk"), B("bolt")) < 0.25 : /clear|smaller|thread/i.test(r.errors.join()), `${r.errors.join("; ")} gap ${okk ? gap(B("blk"), B("bolt")).toFixed(4) : "-"}`);
}

// The bolt moved, copied, mirrored, patterned or joined into another body after its thread was cut: the clearance
// cut as round the original. (A copy broke the engine down, was refused after 13 to 40 s, or gave no answer in 15
// minutes; one turned in place got a hole 0.07 off it, not 0.2.) One scaled, cut short or split: refused at once,
// in plain words.
{
  const at = (x: number, y = 15) => cylinder("bolt", 5, 24, x, y, -6);
  const threaded = async (fs: Feature[]): Promise<Feature> => {
    const face = (await after(fs)).r.bodies.find((b) => b.id === "bolt")!.faces.find((f) => f.type === "CYLINDRE")!;
    return { id: "thr", name: "Thread", type: "thread", face: { body: "bolt", center: face.center, normal: face.normal, area: face.area }, pitch: 1.5 } as Feature;
  };
  const move = (op: object, copy: boolean): Feature => ({ id: "mv", name: "Move", type: "transform", bodies: ["bolt"], copy, op }) as Feature;
  // (The steps before the cut built first: only the cut is timed.)
  const clear = async (base: Feature[], tool: string, c = 0.2) => {
    await after(base);
    const t0 = performance.now();
    const rr = await after([...base, { id: "cut", name: "Subtract", type: "boolean", op: "subtract", target: "blk", tools: [tool], keepTools: true, clearance: c } as Feature]);
    const s = (performance.now() - t0) / 1000;
    const ok = !rr.errors.length && !!B("blk") && !!B(tool);
    return { ok, s, why: rr.errors.join("; "), g: ok ? gap(B("blk"), B(tool)) : -1 };
  };
  type Cut = Awaited<ReturnType<typeof clear>>;
  const made = (name: string, x: Cut, c = 0.2) =>
    check(`${name}: cut, sound, ${c} off the bolt at its nearest as round the original, in a sane time`, x.ok && health(B("blk")).healthy && x.g > c * 0.97 && x.g < c * 1.03 && x.s < 40, `${x.why} gap ${x.g.toFixed(4)} in ${x.s.toFixed(1)} s`);
  const refused = (name: string, x: Cut, words: RegExp) => check(`${name}: refused at once, in plain words`, !x.ok && words.test(x.why) && x.s < 10, `${x.why} in ${x.s.toFixed(1)} s`);

  let b = at(60);
  let th = await threaded(b);
  made("a copy moved into place", await clear([...blockF, ...b, th, move({ kind: "move", translate: [-45, 0, 0] }, true)], "mv:bolt:0"));
  made("the bolt itself moved into place", await clear([...blockF, ...b, th, move({ kind: "move", translate: [-45, 0, 0] }, false)], "bolt"));
  made("a copy moved into place, clearance 0.1", await clear([...blockF, ...b, th, move({ kind: "move", translate: [-45, 0, 0] }, true)], "mv:bolt:0", 0.1), 0.1);

  // Mirrored: a left-hand thread now. The hole fits it - and not the original right-hand bolt in the same place.
  b = at(45);
  th = await threaded(b);
  made("a mirrored copy", await clear([...blockF, ...b, th, move({ kind: "mirror", plane: { origin: [30, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] } }, true)], "mv:bolt:0"));
  const leftHole = B("blk").clone();
  made("a copy turned half round an axis (a circular pattern)", await clear([...blockF, ...b, th, move({ kind: "circular", axis: { origin: [30, 15, 0], dir: [0, 0, 1] }, count: 2, angle: 360 }, true)], "mv:bolt:0"));
  await after([...blockF, ...bolt, thread]);
  const clash = gap(leftHole, B("bolt"));
  check("the mirrored copy's hole is left-handed: the original right-hand bolt does not fit it", clash >= 0 && clash < 0.05, `gap to the right-hand bolt ${clash.toFixed(4)}`);

  b = at(-25);
  th = await threaded(b);
  made("a copy of a linear pattern", await clear([...blockF, ...b, th, move({ kind: "linear", dir: [1, 0, 0], spacing: 40, count: 2 }, true)], "mv:bolt:0"));

  // Turned in place about its own axis: where its turns start round the axis has moved with it.
  made("the bolt turned 37 degrees about its axis", await clear([...blockF, ...bolt, thread, move({ kind: "move", translate: [0, 0, 0], rotate: { origin: [15, 15, 0], axis: [0, 0, 1], angle: 37 } }, false)], "bolt"));
  // Made lying along x, then stood up through the block.
  {
    const s = sketch("bolt-s", YZ(-20), [circle("bolt-c", 15, 6, 5)]);
    const lying = [s, extrude("bolt", s, 24)];
    const t = await threaded(lying);
    made("a bolt made lying down, threaded, then stood up", await clear([...blockF, ...lying, t, move({ kind: "move", translate: [11, 0, -12], rotate: { origin: [4, 15, 6], axis: [0, 1, 0], angle: 90 } }, false)], "bolt"));
  }
  // Joined into a head after its thread was cut: the body is the head's now.
  {
    const head = cylinder("head", 9, 6, 15, 15, 18);
    made("a threaded bolt joined into a head", await clear([...blockF, ...bolt, thread, ...head, { id: "j", name: "Union", type: "boolean", op: "union", target: "head", tools: ["bolt"] } as Feature], "head"));
    // The bolt and a copy of it 40 along, joined under a round plate: two threads on one body, one of them moved.
    const plate = cylinder("plate", 30, 3, 35, 15, 18);
    const join: Feature = { id: "j2", name: "Union", type: "boolean", op: "union", target: "plate", tools: ["bolt", "mv:bolt:0"] } as Feature;
    made("two threads on one body (the bolt and its copy, joined)", await clear([...block("blk", 70, 30, 12), ...bolt, thread, move({ kind: "linear", dir: [1, 0, 0], spacing: 40, count: 2 }, true), ...plate, join], "plate"));
  }

  // A stud sunk 3 into a round plate under it and joined: the joint takes in the thread's lower end (and the edges
  // there). Made as round the original, whichever body keeps the name. (Refused as cut short, told by its edges.)
  // Cut across after, it is short: refused.
  {
    const plate = cylinder("plate", 12, 5, 15, 15, -8);
    const join = (target: string, tool: string): Feature => ({ id: "j", name: "Union", type: "boolean", op: "union", target, tools: [tool] }) as Feature;
    made("a threaded stud sunk into a plate and joined to it", await clear([...blockF, ...bolt, thread, ...plate, join("bolt", "plate")], "bolt"));
    made("the same, joined into the plate", await clear([...blockF, ...bolt, thread, ...plate, join("plate", "bolt")], "plate"));
    const across: Feature = { id: "sp", name: "Split", type: "split", body: "bolt", plane: { origin: [0, 0, 6], normal: [0, 0, 1], xDir: [1, 0, 0] } } as Feature;
    refused("the stud in the plate, split across", await clear([...blockF, ...bolt, thread, ...plate, join("bolt", "plate"), across], "bolt"), /cut off or split/);
  }

  refused("a threaded bolt scaled after", await clear([...blockF, ...bolt, thread, move({ kind: "scale", factor: 1.2, center: [15, 15, -6] }, false)], "bolt"), /scaled/);
  refused("a threaded bolt stretched sideways after", await clear([...blockF, ...bolt, thread, move({ kind: "scaleXYZ", factors: [1.1, 1, 1], center: [15, 15, 0] }, false)], "bolt"), /scaled/);
  made("a threaded bolt scaled by 1 (left at its size)", await clear([...blockF, ...bolt, thread, move({ kind: "scale", factor: 1, center: [15, 15, 0] }, false)], "bolt"));
  // A plain rod scaled in one step with a threaded bolt (far off): it has no thread, and is cut as any body is.
  // (Refused as a scaled thread: every face that step made was taken for one.)
  {
    const rs = sketch("rod-s", XY(-4), [{ id: "rod-e", kind: "ellipse", center: [15, 15], rx: 5, ry: 3.5, rotation: 0 } as SketchEntity]);
    const far = at(80);
    const t = await threaded([...blockF, ...far]);
    const both: Feature = { id: "mv", name: "Scale", type: "transform", bodies: ["bolt", "rod"], copy: false, op: { kind: "scale", factor: 1.05, center: [15, 15, 0] } } as Feature;
    const x = await clear([...blockF, ...far, t, rs, extrude("rod", rs, 20), both], "rod");
    check("a plain rod scaled in one step with a threaded bolt: cut, sound, 0.2 off the rod", x.ok && health(B("blk")).healthy && near(x.g, 0.2, 0.005) && x.s < 10, `${x.why} gap ${x.g.toFixed(4)} in ${x.s.toFixed(1)} s`);
    // A ring spun from an ellipse, scaled the same way: its face turns about an axis and goes nowhere along it -
    // no thread's side. (Refused as a scaled thread.)
    const es = [{ id: "ring-e", kind: "ellipse", center: [21, 6], rx: 2, ry: 3, rotation: 0 } as SketchEntity];
    const ring: Feature[] = [sketch("ring-s", XZ(15), es), { id: "ring", name: "Revolve", type: "revolve", source: profile("ring-s", es), axis: { origin: [15, 15, 0], dir: [0, 0, 1] }, angle: 360, mode: "new" } as Feature];
    const two: Feature = { ...both, bodies: ["bolt", "ring"], op: { kind: "scale", factor: 1.05, center: [15, 15, 6] } } as Feature;
    const y = await clear([...blockF, ...far, t, ...ring, two], "ring");
    check("a spun ring scaled in one step with a threaded bolt: cut, sound, 0.2 off the ring", y.ok && health(B("blk")).healthy && near(y.g, 0.2, 0.005) && y.s < 10, `${y.why} gap ${y.g.toFixed(4)} in ${y.s.toFixed(1)} s`);
    // ...and a thread scaled, then joined into a body that step did not scale: still known by its sides.
    const plate = cylinder("plate", 12, 5, 15, 15, -8);
    const join: Feature = { id: "j", name: "Union", type: "boolean", op: "union", target: "plate", tools: ["bolt"] } as Feature;
    refused("a threaded bolt scaled, then joined into a plate", await clear([...blockF, ...bolt, thread, move({ kind: "scale", factor: 1.2, center: [15, 15, -6] }, false), ...plate, join], "plate"), /scaled/);
  }
  const across: Feature = { id: "sp", name: "Split", type: "split", body: "bolt", plane: { origin: [0, 0, 3], normal: [0, 0, 1], xDir: [1, 0, 0] } } as Feature;
  refused("the lower piece of a threaded bolt split across", await clear([...blockF, ...bolt, thread, across], "bolt"), /cut off or split/);
  refused("the upper piece of it", await clear([...blockF, ...bolt, thread, across], "sp"), /cut off or split/);
  const along: Feature = { id: "sp", name: "Split", type: "split", body: "bolt", plane: { origin: [15, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] } } as Feature;
  refused("half of a threaded bolt split along its length", await clear([...blockF, ...bolt, thread, along], "bolt"), /cut off or split/);
  refused("the other half", await clear([...blockF, ...bolt, thread, along], "sp"), /changed/);
  refused("a clearance more than the thread is deep", await clear([...blockF, ...bolt, thread], "bolt", 1), /more than the thread is deep/);
}
// A bolt with a flat along it, threaded: the hole cut round it with a clearance is the round threaded one a nut
// turns in - the same hole as round the bolt without its flat.
{
  const fs = sketch("flat-s", XY(-6), [{ id: "flat-e", kind: "polyline", points: [[18.8, 9], [22, 9], [22, 21], [18.8, 21]], closed: true } as SketchEntity]);
  const flat = [...blockF, ...bolt, fs, extrude("flat", fs, 24, "cut", { target: "bolt" })];
  const f1 = await after(flat);
  const round = f1.r.bodies.find((b) => b.id === "bolt")!.faces.find((f) => f.type === "CYLINDRE")!;
  const th = { ...thread, face: { body: "bolt", center: round.center, normal: round.normal, area: round.area } } as Feature;
  r = await after([...blockF, ...bolt, thread, cut({ clearance: 0.2 })]);
  const vRound = volume(B("blk"));
  r = await after([...flat, th, cut({ clearance: 0.2 })]);
  const v = B("blk") ? volume(B("blk")) : 0;
  check("a bolt with a flat along its thread: the hole round it is the round one", !r.errors.length && !f1.errors.length && health(B("blk")).healthy && near(v, vRound, vRound * 1e-4), `${r.errors.join("; ")} ${v.toFixed(1)} against ${vRound.toFixed(1)}`);
}
// A thread's step taken from an earlier build (Undo, a preview cancelled): the hole round the bolt is cut for the
// thread that is on it now. (It was cut for whichever pitch was built last: a hole for pitch 2.5 round a bolt of
// pitch 1.5, touching it, with nothing said. A scale put back by Undo was not known as one: the cut broke the
// engine down.)
{
  const thr = (pitch: number): Feature => ({ ...thread, pitch }) as Feature;
  const build = async (fs: Feature[], saved = true) => {
    const res = await regenerate(fs, saved);
    return res.errors.map((e) => e.message);
  };
  const hole = () => (B("blk") && B("bolt") ? gap(B("blk"), B("bolt")) : -1);
  // Each case in its own place (the steps before the thread differ: nothing kept from the cases above).
  const at = (x: number) => [...block("blk", 30 + x, 30, 12), ...bolt];
  {
    const base = at(1);
    await build([...base, thr(1.5), cut({ clearance: 0.2 })]);
    await build([...base, thr(2.5), cut({ clearance: 0.2 })]);
    const back = await build([...base, thr(1.5), cut({ clearance: 0.2 })]);
    check("pitch changed, then Undo: no step built again", !back.length && rebuildStats.ran === 0, `ran ${rebuildStats.ran} ${back.join("; ")}`);
    const errs = await build([...base, thr(1.5), cut({ clearance: 0.3 })]);
    const g = hole();
    check("...the clearance changed after: the hole stands 0.3 off the bolt", !errs.length && rebuildStats.ran === 1 && g > 0.3 * 0.97 && g < 0.3 * 1.03 && health(B("blk")).healthy, `gap ${g.toFixed(4)} ran ${rebuildStats.ran} ${errs.join("; ")}`);
  }
  {
    const base = at(2);
    await build([...base, thr(1.5)]);
    await build([...base, thr(2.5)], false);
    const errs = await build([...base, thr(1.5), cut({ clearance: 0.2 })]);
    const g = hole();
    check("another pitch tried in a preview and cancelled: the hole stands 0.2 off the bolt", !errs.length && rebuildStats.ran === 1 && g > 0.2 * 0.97 && g < 0.2 * 1.03, `gap ${g.toFixed(4)} ran ${rebuildStats.ran} ${errs.join("; ")}`);
  }
  {
    const base = at(3);
    const sc = (factor: number): Feature => ({ id: "mv", name: "Scale", type: "transform", bodies: ["bolt"], copy: false, op: { kind: "scale", factor, center: [15, 15, 6] } }) as Feature;
    await build([...base, thr(1.5), sc(1.2)]);
    await build([...base, thr(1.5), sc(1)]);
    const back = await build([...base, thr(1.5), sc(1.2)]);
    check("a threaded bolt's scale set to 1, then Undo: no step built again", !back.length && rebuildStats.ran === 0, `ran ${rebuildStats.ran}`);
    let errs: string[];
    try {
      errs = await build([...base, thr(1.5), sc(1.2), cut({ clearance: 0.2 })]);
    } catch (err) {
      errs = [`thrown: ${(err as Error).message}`];
    }
    check("...a clearance cut after: refused as a scaled thread, at once", errs.length === 1 && /scaled after the thread was cut/.test(errs[0]), errs.join("; "));
    // The other way: scaled, set to 1 and saved - the thread is the one cut again.
    await build([...base, thr(1.5), sc(1)]);
    errs = await build([...base, thr(1.5), sc(1), cut({ clearance: 0.2 })]);
    const g = hole();
    check("...its scale at 1 again: the hole is made, 0.2 off the bolt", !errs.length && g > 0.2 * 0.97 && g < 0.2 * 1.03, `gap ${g.toFixed(4)} ${errs.join("; ")}`);
  }
}
done();
