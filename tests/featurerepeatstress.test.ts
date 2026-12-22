// Run: npx tsx tests/featurerepeatstress.test.ts
// Mirror and patterns of features pushed further: a pocket with its rounded corners repeated (a fillet step in
// the family), a chamfered one, a pattern of a pattern, a mirror of a pattern, copies that lap one another,
// a round of holes, the original switched off, a body moved before the feature was made.
import { regenerate } from "../src/kernel/engine";
import type { Feature, Vec3 } from "../src/doc/types";
import { after, block, check, circle, done, extrude, health, near, rect, sketch, volume, XY } from "./kit";

const PI = Math.PI;
const sound = (s: any) => !!s && health(s).healthy && health(s).solids === 1;
const plate = block("B", 100, 60, 10);
const V = 100 * 60 * 10;
const ps = sketch("ps", XY(10), [rect("pr", 10, 10, 20, 20)]);
const pocket = extrude("P", ps, -3, "cut", { target: "B" });
const POCKET = 10 * 10 * 3;
const rep = (steps: string[], op: Record<string, unknown>, id = "M", more: Record<string, unknown> = {}): Feature => ({ id, name: id, type: "transform", bodies: ["B"], copy: true, steps, op, ...more }) as Feature;
const row = (steps: string[], count: number, spacing = 20, id = "M", dir: Vec3 = [1, 0, 0]) => rep(steps, { kind: "linear", dir, spacing, count }, id);
const midX = { origin: [50, 0, 0] as Vec3, xDir: [0, 1, 0] as Vec3, normal: [1, 0, 0] as Vec3 };
const midY = { origin: [0, 30, 0] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 1, 0] as Vec3 };
const edgeRef = (body: string, e: any) => ({ body, mid: e.mid, dir: e.dir, length: e.length, steps: e.steps, curves: e.curves });

const r0: any = await regenerate([...plate, ps, pocket]);
const upright = r0.bodies[0].edges.filter((e: any) => Math.abs(e.dir[2]) > 0.999 && near(e.length, 3, 1e-6) && e.mid[0] > 9 && e.mid[0] < 21 && e.mid[1] > 9 && e.mid[1] < 21);
check("the pocket's four upright corners found", upright.length === 4, upright.length);
const fillet: Feature = { id: "F", name: "F", type: "fillet", edges: upright.map((e: any) => edgeRef("B", e)), radius: 2 } as Feature;
const ROUNDED = (100 - 4 * (4 - PI)) * 3;
{
  const a = await after([...plate, ps, pocket, fillet], "B");
  check("the pocket with its corners rounded by 2", !a.err && near(volume(a.body), V - ROUNDED, 1e-5), `${V - volume(a.body)} ${ROUNDED} ${a.errors}`);
  const b = await after([...plate, ps, pocket, fillet, row(["P", "F"], 4)], "B");
  check("the pocket and its rounding in a row of four: four rounded pockets", !b.err && near(volume(b.body), V - 4 * ROUNDED, 1e-4) && sound(b.body), `${(V - volume(b.body)) / ROUNDED} ${b.errors}`);
  const c = await after([...plate, ps, pocket, fillet, row(["P"], 4)], "B");
  check("the pocket alone in a row: the copies square, the first rounded", !c.err && near(volume(c.body), V - ROUNDED - 3 * POCKET, 1e-4) && sound(c.body), `${V - volume(c.body)} ${c.errors}`);
  const d = await after([...plate, ps, pocket, fillet, rep(["P", "F"], { kind: "mirror", plane: midX })], "B");
  check("the rounded pocket mirrored", !d.err && near(volume(d.body), V - 2 * ROUNDED, 1e-4) && sound(d.body), `${(V - volume(d.body)) / ROUNDED} ${d.errors}`);
  const ch: Feature = { ...fillet, id: "F", type: "chamfer", radius: 2 } as Feature;
  const CH = (100 - 4 * 2) * 3;
  const e = await after([...plate, ps, pocket, ch, row(["P", "F"], 3)], "B");
  check("a chamfered pocket in a row of three", !e.err && near(volume(e.body), V - 3 * CH, 1e-4) && sound(e.body), `${(V - volume(e.body)) / CH} ${e.errors}`);
}
{
  // A pattern of a pattern: a row of three, that row in a column of two - six pockets.
  const a = await after([...plate, ps, pocket, row(["P"], 3, 20, "M"), row(["P", "M"], 2, 25, "N", [0, 1, 0])], "B");
  check("a row of three, the row repeated in a column of two: six pockets", !a.err && near(volume(a.body), V - 6 * POCKET, 1e-4) && sound(a.body), `${(V - volume(a.body)) / POCKET} ${a.errors}`);
  const b = await after([...plate, ps, pocket, row(["P"], 3, 20, "M"), rep(["P", "M"], { kind: "mirror", plane: midY }, "N")], "B");
  check("a row of three mirrored across the plate: six pockets", !b.err && near(volume(b.body), V - 6 * POCKET, 1e-4) && sound(b.body), `${(V - volume(b.body)) / POCKET} ${b.errors}`);
  const c = await after([...plate, ps, pocket, row(["P"], 3, 20, "M"), { ...rep(["M"], { kind: "mirror", plane: midY }, "N"), gen: 3 } as Feature], "B");
  check("the row's pattern step alone mirrored, made before: its copies alone (five pockets), or refused in words", (!c.err && near(volume(c.body), V - 5 * POCKET, 1e-4) && sound(c.body)) || (!!c.err && c.err.length > 5), `${(V - volume(c.body)) / POCKET} ${c.errors}`);
  const c4 = await after([...plate, ps, pocket, row(["P"], 3, 20, "M"), rep(["M"], { kind: "mirror", plane: midY }, "N")], "B");
  check("the row's pattern step alone mirrored: the whole row with it, six pockets", !c4.err && near(volume(c4.body), V - 6 * POCKET, 1e-4) && sound(c4.body), `${(V - volume(c4.body)) / POCKET} ${c4.errors}`);
}
{
  // Copies that lap one another: 10 wide, 6 apart.
  const a = await after([...plate, ps, pocket, row(["P"], 5, 6)], "B");
  check("five pockets 10 wide, 6 apart (they run into one another): one long pocket 34 long", !a.err && near(volume(a.body), V - 34 * 10 * 3, 1e-4) && sound(a.body), `${V - volume(a.body)} ${34 * 30} ${a.errors}`);
  const b = await after([...plate, ps, pocket, row(["P"], 5, 10)], "B");
  check("five pockets exactly side by side: one pocket 50 long", !b.err && near(volume(b.body), V - 50 * 10 * 3, 1e-4) && sound(b.body), `${V - volume(b.body)} ${a.errors}`);
  const c = await after([...plate, ps, pocket, row(["P"], 10, 20)], "B");
  check("a row running off the end of the plate: refused in words, or the pockets that fit cut (and the one that runs off cut to the edge)", !!c.err || (sound(c.body) && volume(c.body) < V - 4 * POCKET), `${c.err} ${(V - volume(c.body)) / POCKET}`);
}
{
  // A round of holes: a hole through the plate turned six times round the plate's middle.
  const hs = sketch("hs", XY(10), [circle("hc", 70, 30, 2)]);
  const bore = extrude("D", hs, -10, "cut", { target: "B" });
  const HOLE = PI * 4 * 10;
  const a = await after([...plate, hs, bore, rep(["D"], { kind: "circular", axis: { origin: [50, 30, 0], dir: [0, 0, 1] }, count: 6, angle: 360 })], "B");
  check("a hole turned six times round: six holes", !a.err && near(volume(a.body), V - 6 * HOLE, 1e-4) && sound(a.body), `${(V - volume(a.body)) / HOLE} ${a.errors}`);
  const b = await after([...plate, hs, bore, rep(["D"], { kind: "circular", axis: { origin: [50, 30, 0], dir: [0, 0, 1] }, count: 4, angle: 90 })], "B");
  check("four over a quarter turn: four holes, the last a quarter round", !b.err && near(volume(b.body), V - 4 * HOLE, 1e-4) && b.r.bodies[0].faces.some((f: any) => f.round?.hole && near(f.center[0], 50, 1e-4) && near(f.center[1], 50, 1e-4)), `${(V - volume(b.body)) / HOLE} ${b.errors}`);
  const c = await after([...plate, hs, bore, rep(["D"], { kind: "circular", axis: { origin: [50, 30, 0], dir: [0, 0, 1] }, count: 7, angle: -360 })], "B");
  check("seven the other way round: seven holes", !c.err && near(volume(c.body), V - 7 * HOLE, 1e-4), `${(V - volume(c.body)) / HOLE} ${c.errors}`);
  const d = await after([...plate, hs, bore, rep(["D"], { kind: "circular", axis: { origin: [70, 30, 0], dir: [0, 0, 1] }, count: 4, angle: 360 })], "B");
  check("turned round its own middle: every copy in the same place - refused in words", !!d.err && d.err.length > 5, `${d.err} ${(V - volume(d.body)) / HOLE}`);
  const e = await after([...plate, hs, bore, rep(["D"], { kind: "circular", axis: { origin: [50, 30, 0], dir: [1, 0, 0] }, count: 2, angle: 360 })], "B");
  check("turned half round an axis lying in the plate: the plate turned over, the hole where it was - one hole, or refused", (!e.err && near(volume(e.body), V - HOLE, 1e-4)) || !!e.err, `${e.err} ${(V - volume(e.body)) / HOLE}`);
  const t0 = performance.now();
  const f = await after([...plate, hs, bore, rep(["D"], { kind: "circular", axis: { origin: [50, 30, 0], dir: [0, 0, 1] }, count: 72, angle: 360 })], "B");
  const ms = performance.now() - t0;
  // 72 holes of 4 across on a circle of 20: 1.75 apart, they lap - a ring cut right through, the middle loose: a body of
  // its own, as when one cut does it. A step kept before that still says it cuts the body in pieces.
  const made = f.r.bodies.length;
  check("72 lapping holes round a circle (the middle cut loose): the plate with its gap and the middle, a body each, in reasonable time", !f.err && made === 2 && sound(f.body) && volume(f.body) < V - Math.PI * (22 * 22 - 18.2 * 18.2) * 10 && ms < 30000, `${f.err} ${made} ${volume(f.body)} ${ms.toFixed(0)} ms`);
  const old = await after([...plate, hs, bore, rep(["D"], { kind: "circular", axis: { origin: [50, 30, 0], dir: [0, 0, 1] }, count: 72, angle: 360 }, "M", { gen: 8 })], "B");
  check("... kept before pieces were bodies of their own: refused, saying the body is cut in pieces", !!old.err && /in pieces/.test(old.err), old.err);
  const g = await after([...plate, hs, { ...bore, distance: -5 } as Feature, rep(["D"], { kind: "circular", axis: { origin: [50, 30, 0], dir: [0, 0, 1] }, count: 72, angle: 360 })], "B");
  // (Its edges scalloped: a little less than the whole ring 18 to 22.)
  const ring = PI * (22 * 22 - 18 * 18) * 5;
  check("... 5 deep, not through: one ring-shaped groove, a sound solid", !g.err && sound(g.body) && V - volume(g.body) > ring * 0.95 && V - volume(g.body) < ring, `${g.err} ${V - volume(g.body)} ${PI * (484 - 324) * 5}`);
}
{
  // The original switched off: its copies go with it (nothing to repeat), said plainly or quietly - never a crash.
  const a = await after([...plate, ps, { ...pocket, suppressed: true } as Feature, row(["P"], 3)], "B");
  check("the pocket switched off: no pockets, the row refused in words or doing nothing", (!!a.err && a.err.length > 5) || (!a.err && near(volume(a.body), V, 1e-6)), `${a.err} ${V - volume(a.body)}`);
  const b = await after([...plate, ps, pocket, { ...row(["P"], 3), suppressed: true } as Feature], "B");
  check("the row switched off: one pocket", !b.err && near(volume(b.body), V - POCKET, 1e-6), `${b.err} ${V - volume(b.body)}`);
}
{
  // The plate moved and turned before the pocket was made: the pattern runs along the direction given, in the world.
  const turn: Feature = { id: "T", name: "T", type: "transform", bodies: ["B"], copy: false, op: { kind: "move", translate: [0, 0, 5], rotate: { origin: [0, 0, 0], axis: [0, 0, 1], angle: 90 } } } as Feature;
  // Turned a quarter round Z: the plate now spans x -60..0, y 0..100, z 5..15.
  const ps2 = sketch("ps", XY(15), [rect("pr", -30, 10, -20, 20)]);
  const pk = extrude("P", ps2, -3, "cut", { target: "B" });
  const a = await after([...plate, turn, ps2, pk, row(["P"], 4, 20, "M", [0, 1, 0])], "B");
  check("the plate turned and lifted first, then a pocket in a row along Y: four pockets", !a.err && near(volume(a.body), V - 4 * POCKET, 1e-4) && sound(a.body), `${(V - volume(a.body)) / POCKET} ${a.errors}`);
}
{
  // A feature that made a body of its own (not joined): the pattern of it as a feature - refused in words, or
  // copies of that body.
  const cs = sketch("cs", XY(10), [circle("cc", 50, 30, 5)]);
  const post = extrude("Q", cs, 8, "new");
  const a = await after([...plate, cs, post, rep(["Q"], { kind: "linear", dir: [1, 0, 0], spacing: 15, count: 3 })]);
  check("a pattern of a step that made its own body: refused in words, or a sound result", (!!a.err && a.err.length > 5 && !/undefined|null/.test(a.err)) || a.r.bodies.length >= 1, `${a.err} ${a.r.bodies.length}`);
}
{
  // A count of 1 (a variable worked out to 1): no copies, said in a note - not an error that none is on the body.
  const a = await after([...plate, ps, pocket, row(["P"], 1)], "B");
  const notes = ((a.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check("a feature pattern with a count of 1: one pocket, a note, no error", !a.err && near(volume(a.body), V - POCKET, 1e-6) && /count is 1/.test(notes), `${a.errors} ${notes}`);
  const hs = sketch("hs", XY(10), [circle("hc", 70, 30, 2)]);
  const bore = extrude("D", hs, -10, "cut", { target: "B" });
  const r: any = await regenerate([...plate, hs, bore]);
  const wall = r.bodies[0].faces.find((f: any) => f.round?.hole);
  const hole = { body: "B", center: wall.center, normal: wall.normal, area: wall.area, step: wall.step, curve: wall.curve };
  const b = await after([...plate, hs, bore, { id: "HP", name: "HP", type: "transform", bodies: ["B"], copy: true, hole, op: { kind: "linear", dir: [1, 0, 0], spacing: 10, count: 1 } } as Feature], "B");
  const notesB = ((b.r as any).notes ?? []).map((n: any) => n.message).join(" ");
  check("a hole pattern with a count of 1: one hole, a note, no error", !b.err && near(volume(b.body), V - PI * 4 * 10, 1e-6) && /count is 1/.test(notesB), `${b.errors} ${notesB}`);
}
{
  // A hinge: a knuckle (a round rod 6 across, 8 long) centred on a leaf's top edge, in a row along its axis. Copies end to end,
  // or a hair closer, are one rod: the kernel's tidying after the join failed there and the step was refused.
  const leaf = block("L", 24, 40, 3, [-25, -20, 0]);
  const LEAF = 24 * 40 * 3;
  const ks = sketch("ks", { origin: [0, -20, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, [circle("kc", -1, 3, 3)]);
  const knuckle = extrude("K", ks, -8, "join", { target: "L" });
  const one = await after([...leaf, ks, knuckle], "L");
  const area = (volume(one.body) - LEAF) / 8;
  const hinge = (op: Record<string, unknown>) => ({ id: "M", name: "M", type: "transform", bodies: ["L"], copy: true, steps: ["K"], op }) as Feature;
  for (const [spacing, long] of [[8, 24], [7.9, 23.8], [16, 24]] as const) {
    const a = await after([...leaf, ks, knuckle, hinge({ kind: "linear", dir: [0, 1, 0], spacing, count: 3 })], "L");
    check(`three knuckles ${spacing} apart: the rod ${long} long in all, one sound body`, !a.err && near(volume(a.body), LEAF + area * long, 1e-6) && sound(a.body), `${a.errors} ${volume(a.body) - LEAF} ${area * long}`);
  }
  const m = await after([...leaf, ks, knuckle, hinge({ kind: "mirror", plane: { origin: [0, -12.1, 0], xDir: [1, 0, 0], normal: [0, 1, 0] } })], "L");
  check("the knuckle mirrored across a plane 0.1 inside its end: one rod 15.8 long", !m.err && near(volume(m.body), LEAF + area * 15.8, 1e-6) && sound(m.body), `${m.errors} ${volume(m.body) - LEAF}`);
  // A second knuckle drawn on its own, from its far end back over the first (its round side runs the other way):
  // one rod, not a body short by most of a knuckle and torn open.
  // (Here the rod stands beside the leaf's end, 1 mm into it.)
  const ks0 = sketch("ks0", { origin: [0, -20, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, [circle("kc0", 0, 3, 3)]);
  const knuckle0 = extrude("K0", ks0, -8, "join", { target: "L" });
  const area0 = (volume((await after([...leaf, ks0, knuckle0], "L")).body) - LEAF) / 8;
  for (const [far, long] of [[-4.1, 15.9], [-5, 15], [-4, 16]] as const) {
    const s2 = sketch("k2s", { origin: [0, far, 0], xDir: [1, 0, 0], normal: [0, -1, 0] }, [circle("k2c", 0, 3, 3)]);
    const a = await after([...leaf, ks0, knuckle0, s2, extrude("K2", s2, 8, "join", { target: "L" })], "L");
    check(`a second knuckle from y ${far} back 8: one rod ${long} long`, !a.err && near(volume(a.body), LEAF + area0 * long, 1e-6) && sound(a.body), `${a.errors} ${volume(a.body) - LEAF} ${area0 * long}`);
  }
}
{
  // A half rod (radius 5, 12 long) and its other half drawn as a mirror image (the arc the other way round), joined:
  // one whole rod. (Tidying the joined faces merged the two round halves wrongly: a third of the rod, refused.)
  const arc = (id: string, a: [number, number], m: [number, number], b: [number, number]) => ({ id, kind: "arc", a, m, b }) as never;
  const line = (id: string, a: [number, number], b: [number, number]) => ({ id, kind: "polyline", points: [a, b], closed: false }) as never;
  const top = sketch("ht", XY(), [arc("hta", [5, 0], [0, 5], [-5, 0]), line("htl", [-5, 0], [5, 0])]);
  for (const [name, a] of [["the arc from the same end", arc("hba", [5, 0], [0, -5], [-5, 0])], ["the arc from the other end", arc("hba", [-5, 0], [0, -5], [5, 0])]] as const) {
    const bottom = sketch("hb", XY(), [a, line("hbl", [-5, 0], [5, 0])]);
    const r = await after([top, extrude("H", top, 12), bottom, extrude("H2", bottom, 12, "join", { target: "H" })], "H");
    check(`a half rod joined to the other half, ${name}: one whole rod`, !r.err && near(volume(r.body), PI * 25 * 12, 1e-6) && sound(r.body), `${r.errors} ${volume(r.body)}`);
  }
}
done();
