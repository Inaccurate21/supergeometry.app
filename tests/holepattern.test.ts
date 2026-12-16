// Run: npx tsx tests/holepattern.test.ts
// A pattern started from a hole's round wall repeats the hole in its body - a hole right through, a blind one (the
// same depth), in a row and round an axis - and does not copy the body.
import { after, block, bodies, check, circle, cylinder, done, extrude, health, near, rect, sketch, volume, XY } from "./kit";
import { regenerate } from "../src/kernel/engine";
import type { Feature, Vec3 } from "../src/doc/types";
import type { Shape3D } from "replicad";

const B = (id: string) => bodies().get(id) as Shape3D | undefined;
const cut = (id: string, target: string, tool: string): Feature => ({ id, name: id, type: "boolean", op: "subtract", target, tools: [tool] }) as unknown as Feature;
// A 100 x 40 x 10 plate with one hole (radius 3) near its corner: right through, or 6 deep from the top.
const plate = block("A", 100, 40, 10);
const through = [...plate, ...cylinder("P", 3, 14, 10, 10, -2), cut("c", "A", "P")];
const blind = [...plate, ...cylinder("P", 3, 8, 10, 10, 4), cut("c", "A", "P")];
const V = 40000;
const hole = Math.PI * 9;

/** The hole's wall, as the app would name it (its mesh's face: the round one that is a hole). */
async function wall(features: Feature[], body = "A") {
  const r = await regenerate(structuredClone(features));
  const mesh = r.bodies.find((b) => b.id === body)!;
  const f = mesh.faces.find((x) => x.round?.hole)!;
  return { body, center: f.center, normal: f.normal, area: f.area };
}
const pattern = (hole: unknown, op: unknown, extra: Record<string, unknown> = {}): Feature => ({ id: "pat", name: "Hole Pattern", type: "transform", bodies: ["A"], copy: false, hole, op, ...extra }) as unknown as Feature;

{
  const w = await wall(through);
  const r = await after([...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 20, count: 5 })]);
  check("a hole right through, five in a row 20 apart: one body, five holes, sound", !r.errors.length && bodies().size === 1 && near(volume(B("A")), V - 5 * hole * 10, 1e-2) && health(B("A")!).healthy, `${bodies().size} bodies, ${volume(B("A")).toFixed(2)} for ${(V - 5 * hole * 10).toFixed(2)} ${r.errors.join("; ")}`);
  const mesh = (await regenerate(structuredClone([...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 20, count: 5 })]))).bodies[0];
  const xs = mesh.faces.filter((f) => f.round?.hole).map((f) => Math.round(f.center[0])).sort((a, b) => a - b).join();
  check("  the holes are at 10, 30, 50, 70 and 90", xs === "10,30,50,70,90", xs);
  check("  the plate is still 10 thick and flat (nothing dug below or above it)", JSON.stringify(B("A")!.boundingBox.bounds.map((p) => p.map((v) => Math.round(v * 1000) / 1000))) === "[[0,0,0],[100,40,10]]");
}
{
  const w = await wall(blind);
  const r = await after([...blind, pattern(w, { kind: "linear", dir: [0, 1, 0], spacing: 10, count: 3 })]);
  check("a blind hole 6 deep, three in a row: each 6 deep", !r.errors.length && near(volume(B("A")), V - 3 * hole * 6, 1e-2) && health(B("A")!).healthy, `${volume(B("A")).toFixed(2)} for ${(V - 3 * hole * 6).toFixed(2)} ${r.errors.join("; ")}`);
}
{
  const w = await wall(through);
  const ring = pattern(w, { kind: "circular", axis: { origin: [50, 20, 0], dir: [0, 0, 1] }, count: 4, angle: 360 });
  const r = await after([...through, ring]);
  // (10,10) turned about (50,20): (60,-20) and (40,60) are off the plate; (90,30) is on it.
  check("round an axis, four: the two that fall on the plate are cut, the two off it are said", near(volume(B("A")), V - 2 * hole * 10, 1e-2) && !r.errors.length, `${volume(B("A")).toFixed(2)} ${r.errors.join("; ")}`);
  const res = await regenerate(structuredClone([...through, ring]));
  check("  and a note says how many were off the body", (res.notes ?? []).some((n) => /2 of the 3 new holes are off the body/.test(n.message)), JSON.stringify(res.notes));
}
// Round an axis past a full turn, where a copy comes back onto another: refused, saying so. (Three over 720 degrees
// were three in one place, with no word.) Past a full turn with none on another (four over 400): made as before.
{
  const w = await wall(through);
  const axis = { origin: [50, 20, 0], dir: [0, 0, 1] };
  for (const [angle, count] of [[720, 3], [540, 4], [-720, 3]]) {
    const r = await after([...through, pattern(w, { kind: "circular", axis, count, angle })]);
    check(`holes round an axis, ${count} over ${angle}: refused, they would sit on each other`, r.errors.some((e) => /sit on each other/.test(e)), r.errors);
    const b = await after([...through, { ...pattern(null, { kind: "circular", axis, count, angle }), hole: undefined } as Feature]);
    check(`the plate round an axis, ${count} over ${angle}: refused, the copies would sit on each other`, b.errors.some((e) => /sit on each other/.test(e)) && bodies().size === 1, { errors: b.errors, bodies: bodies().size });
  }
  const b = await after([...through, { ...pattern(null, { kind: "circular", axis, count: 4, angle: 400 }), hole: undefined } as Feature]);
  check("the plate round an axis, 4 over 400: made, four plates", !b.errors.length && bodies().size === 4, { errors: b.errors, bodies: bodies().size });
}
{
  const w = await wall(through);
  const off = await after([...through, pattern(w, { kind: "linear", dir: [0, 0, 1], spacing: 50, count: 3 })]);
  check("every new hole off the body: refused in plain words", off.errors.length === 1 && /None of those holes is on the body/.test(off.errors[0]), off.errors.join("; "));
  const zero = await after([...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 0, count: 3 })]);
  check("a spacing of 0: refused in plain words", zero.errors.length === 1 && /spacing is zero/.test(zero.errors[0]));
  const tiny = await after([...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 1e-6, count: 3 })]);
  check("a spacing of 0.000001: refused in words that name it", tiny.errors.length === 1 && /spacing of 0.000001 mm puts the holes on top of each other/.test(tiny.errors[0]), tiny.errors.join("; "));
  const flat = (await regenerate(structuredClone(through))).bodies[0].faces.find((f) => f.plane)!;
  const notHole = await after([...through, pattern({ body: "A", center: flat.center, normal: flat.normal, area: flat.area }, { kind: "linear", dir: [1, 0, 0], spacing: 20, count: 3 })]);
  check("not a hole's wall: refused in plain words", notHole.errors.length === 1 && /round wall of a hole/.test(notHole.errors[0]), notHole.errors.join("; "));
}
{
  // The count changed afterwards: the holes are that many.
  const w = await wall(through);
  for (const n of [2, 4, 3]) {
    const r = await after([...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 20, count: n })]);
    check(`the count made ${n}: ${n} holes`, !r.errors.length && near(volume(B("A")), V - n * hole * 10, 1e-2));
  }
}
{
  // On a linked copy's original: the copy gets the holes too.
  const copy: Feature = { id: "C", name: "C", type: "transform", bodies: ["A"], copy: true, link: true, op: { kind: "move", translate: [0, 60, 0] as Vec3 } } as unknown as Feature;
  const steps = [...through, copy];
  const w = await wall(steps);
  const r = await after([...steps, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 20, count: 5 })]);
  check("the plate has a linked copy: the copy has the five holes too", !r.errors.length && near(volume(B("C:A:0")), V - 5 * hole * 10, 1e-2) && near(volume(B("A")), V - 5 * hole * 10, 1e-2), `${volume(B("C:A:0")).toFixed(2)}`);
}
// A chamfer on the rim of the third hole of a row (x = 50): the spacing changed, it stays on the third hole. It was
// found by where it had been, and went to the hole nearest that place (the fourth at 15 apart, the second at 28).
{
  const w = await wall(through);
  const row = (spacing: number) => [...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing, count: 4 })];
  const r0 = await regenerate(structuredClone(row(20)));
  const e = r0.bodies[0].edges.find((x) => Math.abs(x.mid[2] - 10) < 1e-6 && Math.abs(x.mid[0] - 50) < 3.5 && Math.abs(x.mid[1] - 10) < 3.5)!;
  const ch = { id: "ch", name: "ch", type: "chamfer", radius: 0.5, edges: [{ body: "A", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }] } as unknown as Feature;
  for (const [spacing, x] of [[15, 40], [28, 66], [10, 30]]) {
    const r = await regenerate(structuredClone([...row(spacing), ch]));
    const at = r.bodies[0].faces.filter((f) => f.step === "ch").map((f) => f.center[0]);
    check(`holes ${spacing} apart: the chamfer is still on the third hole (x = ${x})`, !r.errors.length && at.length === 1 && Math.abs(at[0] - x) < 3.5, `${at} ${r.errors.map((m) => m.message)}`);
  }
}
{
  // A threaded hole (M10, 1.5 pitch) in an 8 thick plate, three in a row and two round an axis: each copy is
  // threaded too, taking as much as the first one's thread took (its copies were plain holes).
  const plate8 = [...block("p", 80, 20, 8), ...cylinder("pin", 4.25, 8, 10, 10, 0), cut("bore", "p", "pin")];
  const r0 = await regenerate(structuredClone(plate8));
  const fc = r0.bodies[0].faces.find((f) => f.round?.hole)!;
  const ref = { body: "p", center: fc.center, normal: fc.normal, area: fc.area, step: fc.step, curve: fc.curve };
  const thr = { id: "t", name: "Thread", type: "thread", face: ref, pitch: 1.5, round: { r: 4.25, hole: true } } as unknown as Feature;
  await after([...plate8, thr]);
  const plain = 80 * 20 * 8 - Math.PI * 4.25 ** 2 * 8;
  const one = plain - volume(B("p"));
  for (const [what, op] of [["three in a row 25 apart", { kind: "linear", dir: [1, 0, 0], spacing: 25, count: 3 }], ["two round an axis", { kind: "circular", axis: { origin: [40, 10, 0], dir: [0, 0, 1] }, count: 2, angle: 360 }]] as const) {
    const r = await after([...plate8, thr, { id: "hp", name: "P", type: "transform", bodies: ["p"], copy: false, hole: ref, op } as unknown as Feature]);
    const threads = (80 * 20 * 8 - volume(B("p")) - op.count * Math.PI * 4.25 ** 2 * 8) / one;
    check(`a threaded hole, ${what}: a thread's worth cut for each, sound`, !r.errors.length && Math.abs(threads - op.count) < 0.05 && health(B("p")!).healthy, `${threads.toFixed(3)} threads ${r.errors.join("; ")}`);
  }
}
{
  // Six threaded holes round the middle of a 120 square plate, right and left hand, one and two starts: each copy
  // threaded, a thread's worth each, sound and quick. (Right-handed, the step was refused as damaging the body; each
  // copy was threaded on the whole body as it grew, 20 copies took two minutes.)
  const plate = [...block("q", 120, 120, 8), ...cylinder("pin", 4.25, 10, 60, 20, -1), cut("bore", "q", "pin")];
  const r0 = await regenerate(structuredClone(plate));
  const fc = r0.bodies[0].faces.find((f) => f.round?.hole)!;
  const ref = { body: "q", center: fc.center, normal: fc.normal, area: fc.area, step: fc.step, curve: fc.curve };
  const op = { kind: "circular", axis: { origin: [60, 60, 0], dir: [0, 0, 1] }, count: 6, angle: 360 };
  for (const [what, extra] of [["right hand", {}], ["left hand", { left: true }], ["two starts", { starts: 2 }]] as const) {
    const thr = { id: "t", name: "Thread", type: "thread", face: ref, pitch: 1.5, round: { r: 4.25, hole: true }, ...extra } as unknown as Feature;
    await after([...plate, thr]);
    const one = 120 * 120 * 8 - Math.PI * 4.25 ** 2 * 8 - volume(B("q"));
    const t0 = Date.now();
    const r = await after([...plate, thr, { id: "hp", name: "P", type: "transform", bodies: ["q"], copy: false, hole: ref, op } as unknown as Feature]);
    const ms = Date.now() - t0;
    const threads = (120 * 120 * 8 - volume(B("q")) - 6 * Math.PI * 4.25 ** 2 * 8) / one;
    check(`six threaded holes round an axis, ${what}: a thread's worth cut for each, sound, in ${(ms / 1000).toFixed(1)} s`, !r.errors.length && Math.abs(threads - 6) < 0.05 && health(B("q")!).healthy && ms < 15000, `${threads.toFixed(3)} threads ${r.errors.join("; ")}`);
  }
}
{
  // A Hole made with All bodies through three plates stacked with gaps (40 x 30 x 10 on top, 6 thick under it, a 20
  // square 4 thick under that), then three in a row 10 apart: each copy drills every plate in its way, as the hole
  // does (they were cut in the top plate only). The third copy is past the small plate's side: two plates there.
  const { holeFor, screwSize } = await import("../src/doc/holeSizes");
  const s1 = sketch("s1", XY(), [rect("r1", 0, 0, 40, 30)]);
  const s2 = sketch("s2", XY(-8), [rect("r2", 0, 0, 40, 30)]);
  const s3 = sketch("s3", XY(-14), [rect("r3", 5, 5, 25, 25)]);
  const stack: Feature[] = [s1, extrude("E", s1, 10), s2, extrude("E2", s2, 6), s3, extrude("E3", s3, 4)];
  const r0 = await regenerate(structuredClone(stack));
  const tf = r0.bodies.find((b) => b.id === "E")!.faces.find((f) => f.normal[2] > 0.999)!;
  const top = { body: "E", center: tf.center, normal: tf.normal, area: tf.area, step: tf.step, curve: tf.curve };
  const hole = (more: Record<string, unknown> = {}) => ({ id: "H", name: "H", type: "hole", face: top, at: [10, 10, 10], ...holeFor(screwSize("M3")!, "none"), through: true, depth: 5, head: "none", all: true, ...more }) as unknown as Feature;
  const a = Math.PI * 1.7 * 1.7;
  const row = { kind: "linear", dir: [1, 0, 0], spacing: 10, count: 3 };
  for (const [what, more, from, want] of [
    ["right through, picked in the top plate", {}, "E", [12000 - 3 * a * 10, 7200 - 3 * a * 6, 1600 - 2 * a * 4]],
    ["right through, picked in the middle plate", {}, "E2", [12000 - 3 * a * 10, 7200 - 3 * a * 6, 1600 - 2 * a * 4]],
    ["15 deep (through the top, 3 into the middle one)", { through: false, depth: 15 }, "E", [12000 - 3 * a * 10, 7200 - 3 * a * 3, 1600]],
  ] as const) {
    const fs = [...stack, hole(more)];
    const w = (await regenerate(structuredClone(fs))).bodies.find((b) => b.id === from)!.faces.find((f) => f.round?.hole)!;
    const r = await after([...fs, pattern({ body: from, center: w.center, normal: w.normal, area: w.area, step: w.step, curve: w.curve }, row, { bodies: [from] })]);
    const v = ["E", "E2", "E3"].map((id) => volume(B(id)));
    check(`All bodies, ${what}, three in a row: every copy drills every plate in its way, all sound`, !r.errors.length && v.every((x, i) => near(x, want[i], 1e-6)) && ["E", "E2", "E3"].every((id) => health(B(id)!).healthy), `${v.map((x) => x.toFixed(3))} for ${want.map((x) => x.toFixed(3))} ${r.errors.join("; ")}`);
    if (from === "E" && !("through" in more)) {
      const old = await after([...fs, { ...pattern({ body: from, center: w.center, normal: w.normal, area: w.area, step: w.step, curve: w.curve }, row, { bodies: [from] }), gen: 2 } as Feature]);
      const ov = ["E", "E2", "E3"].map((id) => volume(B(id)));
      check("... a pattern saved before builds as it did: the copies in the top plate only", !old.errors.length && near(ov[0], want[0], 1e-6) && near(ov[1], 7200 - a * 6, 1e-6) && near(ov[2], 1600 - a * 4, 1e-6), ov);
    }
  }
  // A copy over a pin narrower than the hole: refused as the hole itself refuses it.
  const sp = sketch("sp", XY(-30), [circle("cp", 20, 10, 1)]);
  const fs = [...stack, sp, extrude("PN", sp, 4), hole()];
  const w = (await regenerate(structuredClone(fs))).bodies.find((b) => b.id === "E")!.faces.find((f) => f.round?.hole)!;
  const r = await after([...fs, pattern({ body: "E", center: w.center, normal: w.normal, area: w.area, step: w.step, curve: w.curve }, { kind: "linear", dir: [1, 0, 0], spacing: 10, count: 2 }, { bodies: ["E"] })]);
  check("All bodies, a copy over a pin that fits inside the hole: refused, saying the pin would be drilled away", r.errors.some((e) => /fits inside the hole/.test(e)), r.errors);
}
{
  // Turned over about a line along the plate's top edge (or its bottom), the copy lands in the air beside the plate:
  // nothing is cut, so the step says none of the holes is on the body. (A dent 0.06 deep was cut where the copy's end
  // met the face, and the copy was counted as made.)
  const w = await wall(through);
  for (const z of [10, 0]) {
    const r = await after([...through, pattern(w, { kind: "circular", axis: { origin: [0, 20, z], dir: [1, 0, 0] }, count: 2, angle: 360 })]);
    check(`the hole turned over about a line along the plate's ${z ? "top" : "bottom"}: off the plate, refused in plain words, nothing dug`, r.errors.length === 1 && /None of those holes is on the body/.test(r.errors[0]), r.errors);
  }
  // Holes 6 apart with a radius of 3 touch at one point: made, with a note that the plate is held there by a line.
  const res = await regenerate(structuredClone([...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 6, count: 3 })]));
  check("holes that only just touch: made, a note says so", !res.errors.length && near(volume(B("A")), V - 3 * hole * 10, 1e-2) && (res.notes ?? []).some((n) => /only just touch/.test(n.message)), JSON.stringify(res.notes));
  const apart = await regenerate(structuredClone([...through, pattern(w, { kind: "linear", dir: [1, 0, 0], spacing: 7, count: 3 })]));
  check("... 7 apart: no such note", !apart.errors.length && !(apart.notes ?? []).some((n) => /only just touch/.test(n.message)), JSON.stringify(apart.notes));
}
done();
