// Run: npx tsx tests/targetgone.test.ts - an Add or a Cut whose body is gone (a Subtract after the sketch was drawn
// on it used it up): it goes on the body it meets, with a note, not refused. (Rings drawn on a bracelet's end block,
// added to the bar after the block had been subtracted from it and made again: "A body it uses no longer exists".)
import type { Feature } from "../src/doc/types";
import { after, block, check, circle, done, extrude, near, sketch, volume, XY } from "./kit";

// The bar B, 100 x 20 x 10; a block A over its end, subtracted from it - A is gone.
const base: Feature[] = [
  ...block("B", 100, 20, 10),
  ...block("A", 10, 20, 10, [-5, 0, 0]),
  { id: "S1", name: "Subtract 01", type: "boolean", op: "subtract", target: "B", tools: ["A"], whole: [] } as unknown as Feature,
];
const b0 = await after(base, "B");
const v0 = volume(b0.body);
check("the bar with its end taken off by the block", !b0.errors.length && near(v0, 95 * 20 * 10, 1e-3) && !b0.r.bodies.some((b) => b.id === "A"), { errors: b0.errors, v0 });

const ring = sketch("s2", XY(10), [circle("c", 50, 10, 5)]);
const area = Math.PI * 25;
for (const [mode, d, want, what] of [["join", 6, v0 + area * 6, "added to the bar"], ["cut", -4, v0 - area * 4, "cut from the bar"], ["auto", 6, v0 + area * 6, "added (auto) to the bar"]] as const) {
  const got = await after([...base, ring, extrude("E", ring, d, mode, { target: "A", byDirection: true, separate: true })], "B");
  const notes = ((got.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check(`${mode}, its body gone: ${what}, with a note`, !got.errors.length && near(volume(got.body), want, 1e-3) && got.r.bodies.length === 1 && /went on the body it meets/.test(notes), { errors: got.errors, v: volume(got.body), want, notes, bodies: got.r.bodies.map((b) => b.id) });
}
// New body asked for: the body named does not matter - no note.
{
  const got = await after([...base, ring, extrude("E", ring, 6, "new", { target: "A" })]);
  const notes = ((got.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check("new body, its body gone: a body of its own, no note", !got.errors.length && got.r.bodies.length === 2 && !/went on the body/.test(notes), { errors: got.errors, notes });
}
// The step that made the body switched off: said so, with how to bring it back (it said the body was used up, or
// no longer existed, as if deleted).
{
  const off = (fs: Feature[]) => fs.map((f) => (f.id === "B" ? { ...f, suppressed: true } : f));
  const cut = await after(off([...block("B", 100, 20, 10), ...block("C", 10, 10, 10, [200, 0, 0]), ring, extrude("E", ring, -4, "cut", { target: "B" })]));
  const notes = ((cut.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check("a cut whose body's step is switched off: said switched off", /made for is switched off/.test(notes) && !/used it up/.test(notes), notes);
  const fillet = { id: "F", name: "Fillet 01", type: "fillet", edges: [{ body: "B", mid: [50, 0, 10], dir: [1, 0, 0], length: 100 }], radius: 2 } as unknown as Feature;
  const fl = await after(off([...block("B", 100, 20, 10), fillet]));
  check("a fillet on a body whose step is switched off: said switched off, not deleted", /switched off .* turn it back on in History/.test(fl.err ?? ""), fl.errors);
  const gone = await after([...block("A", 10, 10, 10), { ...fillet, edges: [{ body: "B", mid: [50, 0, 10], dir: [1, 0, 0], length: 100 }] } as Feature]);
  check("a body really deleted: still said so", gone.err === "A body it uses no longer exists", gone.errors);
}
// A face or an edge made by a step that is switched off (a boss on a block): said so, not "pick it again" - picked
// again, the step would lose it once the boss is back on.
{
  const ks = sketch("KS", XY(10), [{ id: "kr", kind: "polyline", points: [[5, 5], [15, 5], [15, 15], [5, 15]], closed: true } as never]);
  const boss: Feature[] = [...block("B", 20, 20, 10), ks, extrude("K", ks, 5, "join", { target: "B" })];
  const r0 = await after(boss, "B");
  const b = r0.r.bodies[0];
  const e = b.edges.find((x) => Math.abs(x.mid[2] - 15) < 1e-6 && x.steps?.length)!;
  const fc = b.faces.find((x) => Math.abs(x.center[2] - 15) < 1e-6)!;
  const fil = { id: "F", name: "Fillet 01", type: "fillet", radius: 1, edges: [{ body: "B", mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves }] } as unknown as Feature;
  const sh = { id: "SH", name: "Shell 01", type: "shell", body: "B", faces: [{ body: "B", center: fc.center, normal: fc.normal, area: fc.area, step: fc.step, curve: fc.curve }], thickness: 1 } as unknown as Feature;
  const off = (fs: Feature[]) => fs.map((f) => (f.id === "K" ? { ...f, suppressed: true } : f));
  const del = (fs: Feature[]) => fs.filter((f) => f.id !== "K");
  check("boss on: the round and the shell build", !(await after([...boss, fil], "B")).err && !(await after([...boss, sh], "B")).err);
  const fo = await after(off([...boss, fil]), "B");
  check("boss off: the round on its edge says its step is switched off", /edge it was built on was made by a step that is switched off/.test(fo.err ?? ""), fo.errors);
  const so = await after(off([...boss, sh]), "B");
  check("boss off: the shell opening its top says its step is switched off", /face it was built on was made by a step that is switched off/.test(so.err ?? ""), so.errors);
  const fd = await after(del([...boss, fil]), "B");
  const sd = await after(del([...boss, sh]), "B");
  check("boss deleted: still pick them again", /pick the edges again/.test(fd.err ?? "") && /pick the face again/.test(sd.err ?? ""), [fd.errors, sd.errors]);
  // A sketch drawn on the boss's top: the same.
  const on = { ...sketch("TS", XY(15), [circle("tc", 10, 10, 2)]), attachedTo: { body: "B", center: fc.center, normal: fc.normal, area: fc.area, step: fc.step, curve: fc.curve } } as Feature;
  const noteOf = async (fs: Feature[]) => (((await after(fs, "B")).r as any).notes ?? []).map((n: any) => n.message).join(" ");
  const no = await noteOf(off([...boss, on]));
  const nd = await noteOf(del([...boss, on]));
  check("a sketch on the boss: switched off said so, deleted still asks for a face", /drawn on was made by a step that is switched off/.test(no) && /drawn on is gone: .* pick a face/.test(nd), [no, nd]);
}
done();
