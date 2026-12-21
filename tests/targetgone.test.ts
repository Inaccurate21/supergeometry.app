// Run: npx tsx tests/targetgone.test.ts - an Add or a Cut whose body is gone (a Subtract after the sketch was drawn
// on it used it up): it goes on the body it meets, with a note, not refused. (Rings drawn on a bracelet's end block,
// added to the bar after the block had been subtracted from it and made again: "A body it uses no longer exists".)
import type { Feature } from "../src/doc/types";
import { after, block, bodies, check, circle, done, extrude, near, sketch, volume, XY } from "./kit";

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
// The step that makes a body failed (its width set to 0): the steps on that body wait on it and say so, naming it.
// (An Add on it said "a later step used it up" and was built as a body of its own; a round said the body no longer
// existed.) Set back, every note goes and the bodies are as before.
{
  const ring2 = sketch("s3", XY(10), [circle("c3", 50, 10, 5)]);
  const fil = { id: "F", name: "Fillet 01", type: "fillet", edges: [{ body: "B", mid: [50, 0, 10], dir: [1, 0, 0], length: 100 }], radius: 2 } as unknown as Feature;
  const on = { ...sketch("TS", XY(10), [circle("tc", 20, 10, 2)]), attachedTo: { body: "B", center: [50, 10, 10], normal: [0, 0, 1], area: 2000 } } as Feature;
  const job = (h: number) => {
    const [s, e] = block("B", 100, 20, h);
    return [s, { ...e, name: "Extrude 1" }, ring2, extrude("E", ring2, 6, "join", { target: "B" }), on, fil] as Feature[];
  };
  const good = await after(job(10));
  const sum = (x: Awaited<ReturnType<typeof after>>) => JSON.stringify({ e: x.errors, n: ((x.r as any).notes ?? []).map((n: any) => n.message), b: x.r.bodies.map((b) => [b.id, Math.round(volume(bodies().get(b.id)) * 1e6)]) });
  check("the block with a peg and a round builds", !good.errors.length && good.r.bodies.length === 1, sum(good));
  const zero = await after(job(0));
  const errs = Object.fromEntries(zero.r.errors.map((e) => [e.featureId, e.message]));
  const notes = ((zero.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check("its height 0: the peg waits on the block's step, naming it, and makes no body", /made by "Extrude 1", which could not be built - fix that step first/.test(errs.E ?? "") && !zero.r.bodies.length && !/used it up/.test(notes), sum(zero));
  check("its height 0: the round says the same", /made by "Extrude 1", which could not be built/.test(errs.F ?? ""), errs.F);
  check("its height 0: the sketch on it says its face waits on that step", /made by "Extrude 1", which could not be built/.test(notes) && !/pick a face/.test(notes), notes);
  const back = await after(job(10));
  check("its height back: no note or error, the bodies as before", sum(back) === sum(good), [sum(back), sum(good)]);
}
// A boss and a sketch on the floor of a shell too thick to build: each names the shell. The shell then deleted: they
// ask for a face again. (The sketch said its face was gone while the shell had only failed; and the boss, its words
// kept from the build before, still named the deleted shell.)
{
  const B = block("B", 60, 40, 20);
  const top = (await after(B, "B")).r.bodies[0].faces.find((x) => Math.abs(x.center[2] - 20) < 1e-6)!;
  const sh = (t: number) => ({ id: "SH", name: "Shell 01", type: "shell", body: "B", faces: [{ body: "B", center: top.center, normal: top.normal, area: top.area, step: top.step, curve: top.curve }], thickness: t }) as unknown as Feature;
  const fl = (await after([...B, sh(2)], "B")).r.bodies[0].faces.find((x) => Math.abs(x.center[2] - 2) < 1e-6 && x.normal[2] > 0.99)!;
  const floor = { body: "B", center: fl.center, normal: fl.normal, area: fl.area, step: fl.step, curve: fl.curve };
  const boss = { id: "BO", name: "Boss 01", type: "boss", face: floor, at: [30, 20, 2], fit: "screw", diameter: 6, height: 8, hole: 2.5, holeDepth: 6, ribs: 0, ribThickness: 1, ribReach: 3 } as unknown as Feature;
  const on = { ...sketch("FS", XY(2), [circle("fc", 30, 20, 3)]), attachedTo: floor } as Feature;
  const failed = await after([...B, sh(30), boss, on], "B");
  const notes = ((failed.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check("a shell too thick: the boss on its floor names it", failed.errors.some((e) => /BO: The face it was built on is made by "Shell 01", which could not be built/.test(e)), failed.errors);
  check("... and so does the sketch on its floor", /drawn on is made by "Shell 01", which could not be built/.test(notes), notes);
  const gone = await after([...B, boss, on], "B");
  const notes2 = ((gone.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check("the shell then deleted: the boss asks for its face again", gone.errors.some((e) => /BO: The face it was built on is gone/.test(e)) && !gone.errors.some((e) => /Shell 01/.test(e)), gone.errors);
  check("... and the sketch says its face is gone", /drawn on is gone: .* pick a face/.test(notes2), notes2);
}
// A round on the inside floor edge of a shell: with the shell switched off, failed or deleted it says its edge is gone
// and why. (It rounded the plain block's bottom edge, 3 mm away, without a word.)
{
  const B = block("B", 60, 40, 20);
  const top = (await after(B, "B")).r.bodies[0].faces.find((x) => Math.abs(x.center[2] - 20) < 1e-6)!;
  const sh = (more: Record<string, unknown> = {}) => ({ id: "SH", name: "Shell 01", type: "shell", body: "B", faces: [{ body: "B", center: top.center, normal: top.normal, area: top.area, step: top.step, curve: top.curve }], thickness: 2, ...more }) as unknown as Feature;
  const ie = (await after([...B, sh()], "B")).r.bodies[0].edges.find((x) => x.steps?.includes("SH") && Math.abs(x.mid[2] - 2) < 1e-6 && Math.abs(x.mid[1] - 2) < 1e-6)!;
  const fil = { id: "FI", name: "Fillet 01", type: "fillet", radius: 1, edges: [{ body: "B", mid: ie.mid, dir: ie.dir, length: ie.length, steps: ie.steps, curves: ie.curves }] } as unknown as Feature;
  const on = await after([...B, sh(), fil], "B");
  check("a round on a shell's inside floor edge: built", !on.errors.length, on.errors);
  const off = await after([...B, sh({ suppressed: true }), fil], "B");
  check("... the shell switched off: says its edge was made by a step switched off", off.errors.some((e) => /FI: An edge it was built on was made by a step that is switched off/.test(e)), off.errors);
  const failed = await after([...B, sh({ thickness: 30 }), fil], "B");
  check("... the shell too thick to build: names it", failed.errors.some((e) => /FI: An edge it was built on is made by "Shell 01", which could not be built/.test(e)), failed.errors);
  const gone = await after([...B, fil], "B");
  check("... the shell deleted: asks for the edge again", gone.errors.some((e) => /FI: An edge it was built on is gone/.test(e)), gone.errors);
  const old = await after([...B, { ...fil, gen: 5 } as Feature], "B");
  check("... a round of version 5 with the shell deleted: as it was (built)", !old.errors.length, old.errors);
  // The edge round the opening, made by the shell and the block: with the shell deleted it went to the block's top
  // edge 2 mm away. (Version 5 as it was.)
  const re = (await after([...B, sh()], "B")).r.bodies[0].edges.find((x) => x.steps?.includes("SH") && x.steps?.includes("B") && Math.abs(x.mid[2] - 20) < 1e-6 && Math.abs(x.mid[1] - 2) < 1e-6)!;
  const rim = { ...fil, edges: [{ body: "B", mid: re.mid, dir: re.dir, length: re.length, steps: re.steps, curves: re.curves }] } as unknown as Feature;
  check("a round on the edge round a shell's opening: built", !(await after([...B, sh(), rim], "B")).errors.length);
  const rimGone = await after([...B, rim], "B");
  check("... the shell deleted: asks for the edge again", rimGone.errors.some((e) => /FI: An edge it was built on is gone/.test(e)), [rimGone.errors, volume(rimGone.body)]);
  const rimOld = await after([...B, { ...rim, gen: 5 } as Feature], "B");
  check("... a round of version 5: as it was (built)", !rimOld.errors.length, rimOld.errors);
}
done();
