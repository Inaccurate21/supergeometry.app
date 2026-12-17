// Extrude's ends, start and draft, and the Intersect result.
// Run: npx tsx tests/extrudeext.test.ts
import { measureArea } from "replicad";
import type { Feature, FaceRef, Vec3 } from "../src/doc/types";
import { after, block, bodies, check, circle, cylinder, done, extrude, near, profile, rect, sketch, volume, XY, YZ } from "./kit";

const sq = sketch("s", XY(), [rect("r", 0, 0, 20, 20)]);
const box = (s: { boundingBox: { bounds: [Vec3, Vec3] } } | undefined) => s?.boundingBox.bounds;

// Draft: the sides lean in, the top is smaller - a frustum.
{
  const { body, err } = await after([sq, extrude("E", sq, 10, "new", { draft: 5 })], "E");
  const top = 20 - 2 * 10 * Math.tan((5 * Math.PI) / 180);
  const want = (10 / 3) * (400 + top * top + 20 * top);
  check("a 5° draft narrows the far end", !err && near(volume(body), want, 0.5), { err, v: volume(body), want });
  const out = await after([sq, extrude("E", sq, 10, "new", { draft: -5 })], "E");
  check("a negative draft widens it", !out.err && volume(out.body) > 4000, { err: out.err, v: volume(out.body) });
}

// Through all: a hole cut through a block, from a sketch above it.
{
  const hole = sketch("h", XY(25), [circle("c", 10, 10, 2)]);
  const { body, err } = await after([...block("B", 20, 20, 10), hole, extrude("E", hole, -1, "cut", { extent: "through" })], "B");
  check("through all cuts right through", !err && near(volume(body), 4000 - Math.PI * 4 * 10, 0.05), { err, v: volume(body) });
}

// Up to a plane, either side of the shape.
{
  const up = await after([sq, extrude("E", sq, 1, "new", { extent: "to", to: { plane: XY(7) } })], "E");
  check("up to a plane above", !up.err && near(volume(up.body), 400 * 7, 1e-3), { err: up.err, v: volume(up.body) });
  const down = await after([sq, extrude("E", sq, 1, "new", { extent: "to", to: { plane: XY(-3) } })], "E");
  check("up to a plane below goes down", !down.err && near(volume(down.body), 400 * 3, 1e-3) && near(box(down.body)![0][2], -3, 1e-6), { err: down.err, v: volume(down.body) });
}

// A block's top face cut as deep as the block, the distance typed either way: both times it goes into the block (typed
// positive, the cut went up out of it and said it missed), and as nothing of the block would be left, it says so.
{
  const top: FaceRef = { body: "B", center: [10, 10, 10], normal: [0, 0, 1], area: 400 };
  for (const d of [10, -10]) {
    const r = await after([...block("B", 20, 20, 10), { id: "E", name: "E", type: "extrude", source: { kind: "face", face: top }, distance: d, mode: "cut", target: "B" } as Feature], "B");
    check(`a top face cut ${d} deep would take the block away: refused in words`, /as deep as the body is thick/.test(r.err ?? "") && near(volume(r.body), 4000, 1e-6), { err: r.err, v: volume(r.body), notes: r.r.notes });
  }
}

// A draft with Through all or Up to: the sides lean in only as far as the body or plane (they met far beyond it, refused).
{
  const tan = (d: number) => Math.tan((d * Math.PI) / 180);
  const frustum = (a: number, b: number, h: number) => (h / 3) * (a * a + b * b + a * b);
  const sq4 = sketch("p", XY(10), [rect("pr", 8, 8, 12, 12)]);
  const want = 4000 - frustum(4, 4 - 20 * tan(5), 10);
  const thru = await after([...block("B", 20, 20, 10), sq4, extrude("C", sq4, -1, "cut", { target: "B", extent: "through", draft: 5 })], "B");
  check("a drafted pocket cut through all", !thru.err && near(volume(thru.body), want, 1e-3), { err: thru.err, v: volume(thru.body), want });
  const upto = await after([sq, extrude("E", sq, 1, "new", { extent: "to", draft: 10, to: { plane: XY(20) } })], "E");
  const want2 = frustum(20, 20 - 40 * tan(10), 20);
  check("a drafted extrude up to a plane", !upto.err && near(volume(upto.body), want2, 1e-3), { err: upto.err, v: volume(upto.body), want: want2 });
}

/** A face of a built body as a step refers to it. */
async function faceRef(fs: Feature[], bodyId: string, pick: (c: Vec3, n: Vec3) => boolean): Promise<FaceRef> {
  const { body } = await after(fs, bodyId);
  const f = body!.faces.find((f) => pick(f.center.toTuple() as Vec3, f.normalAt().toTuple() as Vec3))!;
  return { body: bodyId, center: f.center.toTuple() as Vec3, normal: f.normalAt().toTuple() as Vec3, area: measureArea(f) };
}

// Up to a flat face of another body (its plane, wider than the face too).
{
  const base = block("B", 10, 10, 5, [0, 0, 12]);
  const under = await faceRef(base, "B", (c, n) => near(c[2], 12) && n[2] < -0.9);
  const { body, err } = await after([...base, sq, extrude("E", sq, 1, "new", { extent: "to", to: { face: under } })], "E");
  check("up to a flat face", !err && near(volume(body), 400 * 12, 1e-3), { err, v: volume(body) });
}

// Up to a round face: a bar from the side stops at a cylinder's wall.
{
  const pillar = cylinder("C", 10, 20);
  const wall = await faceRef(pillar, "C", (c, n) => Math.abs(n[2]) < 0.1);
  const bar = sketch("b", YZ(-30), [rect("r", -2, 8, 2, 12)]);
  const { body, err } = await after([...pillar, bar, extrude("E", bar, 1, "new", { extent: "to", to: { face: wall } })], "E");
  const b = box(body);
  // From x = -30 to the wall, which is at about x = -9.8 for y in -2..2.
  check("up to a round face", !err && !!b && near(b[0][0], -30, 1e-6) && b[1][0] > -10.1 && b[1][0] < -9.7, { err, b });
  // A bar wider than the pillar: refused (it came out a fork running on past the pillar either side).
  const wide = sketch("w", YZ(-30), [rect("r", -15, 8, 15, 12)]);
  const fork = await after([...pillar, wide, extrude("E", wide, 1, "new", { extent: "to", to: { face: wall } })], "E");
  check("up to a round face narrower than the shape is refused", /doesn't run all the way across that face/.test(fork.err ?? ""), { err: fork.err, b: box(fork.body) });
}

// Up to a plane along the way it goes: refused (a block as tall as everything's span came out). A tilted plane whose
// point is above but which the shape meets below, and a steep plane met far off: the right height (they came out
// the wrong height).
{
  const along = await after([sq, extrude("E", sq, 1, "new", { extent: "to", to: { plane: YZ(30) } })], "E");
  check("up to a plane along the way is refused", /runs along the way it goes/.test(along.err ?? ""), { err: along.err, v: volume(along.body) });
  const R2 = Math.SQRT1_2;
  const tilt = await after([sq, extrude("E", sq, 1, "new", { extent: "to", to: { plane: { origin: [-100, 0, 50], normal: [R2, 0, R2], xDir: [R2, 0, -R2] } } })], "E");
  check("up to a 45° plane met below, its point above", !tilt.err && near(volume(tilt.body), 24000, 1e-3), { err: tilt.err, v: volume(tilt.body) });
  const t = Math.tan(Math.PI / 180);
  const steep = await after([sq, extrude("E", sq, 1, "new", { extent: "to", to: { plane: { origin: [30, 0, 0], normal: [Math.cos(Math.PI / 180), 0, t * Math.cos(Math.PI / 180)], xDir: [0, 1, 0] } } })], "E");
  check("up to a steep plane met far up", !steep.err && near(volume(steep.body), (20 * 400) / t, 1e-2), { err: steep.err, v: volume(steep.body) });
}

// Start: it begins 5 from the shape.
{
  const { body, err } = await after([sq, extrude("E", sq, 10, "new", { start: 5 })], "E");
  const b = box(body);
  check("start offsets it", !err && !!b && near(b[0][2], 5, 1e-6) && near(b[1][2], 15, 1e-6), { err, b });
}

// Intersect: only what's in both stays.
{
  const disc = sketch("d", XY(-5), [circle("c", 10, 10, 5)]);
  const { body, err } = await after([...block("B", 20, 20, 10), disc, extrude("E", disc, 30, "intersect" as "new")], "B");
  check("intersect keeps the overlap", !err && near(volume(body), Math.PI * 25 * 10, 0.05), { err, v: volume(body) });
  // Its body named and nothing in both: refused, the body stays (it was taken away without a word).
  const away = sketch("a", XY(), [circle("ac", 100, 100, 5)]);
  const none = await after([...block("B", 20, 20, 10), away, extrude("E", away, 10, "intersect", { target: "B" })], "B");
  // Added to a body it doesn't touch: a piece standing apart, and said (it was without a word).
  const apart = await after([...block("B", 20, 20, 10), away, extrude("E", away, 10, "join", { target: "B" })], "B");
  check("an add that doesn't touch the body says so", !apart.err && (apart.r.notes ?? []).some((n) => /doesn't touch the body/.test(n.message)), apart.r.notes);
  const onTop = sketch("o", XY(10), [circle("oc", 10, 10, 3)]);
  const joined = await after([...block("B", 20, 20, 10), onTop, extrude("E", onTop, 5, "join", { target: "B" })], "B");
  check("one standing on it says nothing", !joined.err && !(joined.r.notes ?? []).length, joined.r.notes);
  check("intersect with nothing in both is refused", /overlaps no body/.test(none.err ?? "") && near(volume(none.body), 4000, 1e-6), { err: none.err, v: volume(none.body) });
}

// Through all adding or joining (a pin from below a plate, through it): it ends at the far side of the last body in its
// way. It ran on about 60 past the plate's top.
{
  const pin = sketch("p", XY(-5), [circle("pc", 10, 10, 2)]);
  const join = await after([...block("B", 20, 20, 10), pin, extrude("E", pin, 1, "join", { target: "B", extent: "through" })], "B");
  check("a pin joined through all ends at the plate's top", !join.err && near(volume(join.body), 4000 + Math.PI * 4 * 5, 1e-6) && near(box(join.body)![1][2], 10, 1e-6), { err: join.err, v: volume(join.body), b: box(join.body) });
  const two = await after([...block("B", 20, 20, 10), ...block("C", 20, 20, 3, [0, 0, 20]), pin, extrude("E", pin, 1, "new", { extent: "through" })], "E");
  check("a new pin through two plates ends at the top one's top", !two.err && near(volume(two.body), Math.PI * 4 * 28, 1e-6), { err: two.err, v: volume(two.body), b: box(two.body) });
  const mid = sketch("m", XY(5), [circle("mc", 10, 10, 2)]);
  const both = await after([...block("B", 20, 20, 10), mid, extrude("E", mid, 1, "new", { extent: "through", symmetric: true })], "E");
  check("a new pin through all both ways from the middle: as tall as the plate", !both.err && near(volume(both.body), Math.PI * 4 * 10, 1e-6), { err: both.err, v: volume(both.body), b: box(both.body) });
  // Up out of the plate's top, with no body that way: said (a tower 70 high was made), the plate kept.
  const top: FaceRef = { body: "B", center: [10, 10, 10], normal: [0, 0, 1], area: 400 };
  const onTop = { ...sketch("t", XY(10), [circle("tc", 10, 10, 2)]), attachedTo: top } as Feature;
  for (const [what, fs] of [
    ["a circle on the top joined", [onTop, extrude("E", onTop, 1, "join", { target: "B", extent: "through" })]],
    ["the top face itself joined", [{ id: "E", name: "E", type: "extrude", source: { kind: "face", face: top }, distance: 1, mode: "join", target: "B", extent: "through" } as Feature]],
  ] as [string, Feature[]][]) {
    const out = await after([...block("B", 20, 20, 10), ...fs], "B");
    check(`${what} through all, out of the top: refused in words`, /none that way/.test(out.err ?? "") && near(volume(out.body), 4000, 1e-6), { err: out.err, v: volume(out.body), b: box(out.body) });
  }
}

// A cut drawn bigger than the body, through all: the body is gone, and it says so (it vanished without a word) - aimed
// at the body or at whatever it runs into. A cut that leaves some of it says nothing.
{
  const big = sketch("g", XY(20), [rect("gr", -5, -5, 25, 25)]);
  for (const target of ["B", undefined]) {
    const r = await after([...block("B", 20, 20, 10), big, extrude("E", big, -1, "cut", { target, extent: "through" })], "B");
    check(`a cut bigger than the block, through all${target ? "" : ", no body named"}: the block gone, said`, !r.err && !r.body && (r.r.notes ?? []).some((n) => /whole body/.test(n.message)), r.r.notes);
  }
  const small = sketch("g", XY(20), [rect("gr", 5, 5, 15, 15)]);
  const r = await after([...block("B", 20, 20, 10), small, extrude("E", small, -1, "cut", { target: "B", extent: "through" })], "B");
  check("a smaller one: a square hole, nothing said", !r.err && near(volume(r.body), 3000, 1e-6) && !(r.r.notes ?? []).length, r.r.notes);
}
// A draft on an ellipse or a spline outline: its sides lean like any other (every draft of them was refused as leaning
// too far). An ellipse 20 x 10 pulled 10 with 5 degrees: each level is the ellipse moved in by z tan 5, of area
// A - P s + pi s^2, so the volume is h (A - P t / 2 + pi t^2 / 3); leaning out, + P t / 2.
{
  const el = sketch("el", XY(), [{ id: "e", kind: "ellipse", center: [0, 0], rx: 10, ry: 5, rotation: 0.3 } as never]);
  const A = 50 * Math.PI;
  const P = Math.PI * (45 - Math.sqrt(35 * 25));
  const t = 10 * Math.tan((5 * Math.PI) / 180);
  for (const [deg, sgn] of [[5, -1], [-5, 1]]) {
    const want = 10 * (A + (sgn * P * t) / 2 + (Math.PI * t * t) / 3);
    const r = await after([el, extrude("E", el, 10, "new", { draft: deg })], "E");
    check(`an ellipse with a ${deg} degree draft`, !r.err && near(volume(r.body), want, want * 1e-4), { err: r.err, v: volume(r.body), want });
  }
  const sp = sketch("sp", XY(), [{ id: "s", kind: "spline", points: [[-10, 0], [-5, 7], [3, 9], [10, 2], [6, -8], [-4, -7]], closed: true, mode: "fit" } as never]);
  const plain = await after([sp, extrude("E", sp, 10, "new")], "E");
  const r = await after([sp, extrude("E", sp, 10, "new", { draft: 5 })], "E");
  check("a spline outline with a 5 degree draft: smaller than straight", !r.err && volume(r.body) < volume(plain.body) && volume(r.body) > volume(plain.body) * 0.85, { err: r.err, v: volume(r.body), plain: volume(plain.body) });
  // A slot of an ellipse in a block, cut with a draft: the hole narrows as it goes down.
  const hole = sketch("eh", XY(10), [{ id: "e", kind: "ellipse", center: [10, 10], rx: 6, ry: 3, rotation: 0 } as never]);
  const cut = await after([...block("B", 20, 20, 10), hole, extrude("C", hole, -5, "cut", { target: "B", draft: 5 })], "B");
  const t5 = 5 * Math.tan((5 * Math.PI) / 180);
  const P5 = Math.PI * (27 - Math.sqrt(21 * 15));
  const want5 = 4000 - 5 * (18 * Math.PI - (P5 * t5) / 2 + (Math.PI * t5 * t5) / 3);
  check("an ellipse pocket with a draft", !cut.err && near(volume(cut.body), want5, 0.05), { err: cut.err, v: volume(cut.body), want: want5 });
}

// Taper end 0%: to a point. A cone is a third of its cylinder, a pyramid has flat sides meeting at the tip, and a
// tall spire is not refused (its tip, a 500th of the shape, was called hair-thin). Steps made before keep the old tip.
{
  const c = sketch("c", XY(), [circle("cc", 0, 0, 6)]);
  for (const h of [10, 500]) {
    const r = await after([c, extrude("E", c, h, "new", { taper: 0 })], "E");
    check(`a circle tapered to a point, ${h} tall: a cone`, !r.err && near(volume(r.body), (36 * Math.PI * h) / 3, 1e-6 * h), { err: r.err, v: volume(r.body) });
  }
  const sqr = sketch("q", XY(), [rect("qr", 0, 0, 10, 10)]);
  const pyr = await after([sqr, extrude("E", sqr, 20, "new", { taper: 0 })], "E");
  check("a square tapered to a point: a pyramid of five flat faces", !pyr.err && near(volume(pyr.body), 2000 / 3, 1e-6) && pyr.body!.faces.length === 5 && pyr.body!.faces.every((f) => f.geomType === "PLANE"), { err: pyr.err, v: volume(pyr.body), faces: pyr.body?.faces.length });
  const old = await after([c, { ...extrude("E", c, 10, "new", { taper: 0 }), gen: 3 } as Feature], "E");
  const k = 0.002;
  check("a cone made before keeps its small flat tip", !old.err && near(volume(old.body), ((36 * Math.PI * 10) / 3) * (1 + k + k * k), 1e-6), { err: old.err, v: volume(old.body) });
  // A slot (straight sides and round ends) tapered to nothing keeps the small flat tip: brought to a point, the edges
  // round its foot could no longer be rounded or bevelled.
  const slot = sketch("sl", XY(), [
    { id: "l1", kind: "line", a: [-10, -4], b: [10, -4] },
    { id: "a1", kind: "arc", a: [10, -4], m: [14, 0], b: [10, 4] },
    { id: "l2", kind: "line", a: [10, 4], b: [-10, 4] },
    { id: "a2", kind: "arc", a: [-10, 4], m: [-14, 0], b: [-10, -4] },
  ] as never[]);
  const foot = [
    { body: "E", mid: [0, -4, 0] as Vec3, dir: [1, 0, 0] as Vec3, length: 20 },
    { body: "E", mid: [14, 0, 0] as Vec3, dir: [0, 1, 0] as Vec3, length: 4 * Math.PI },
    { body: "E", mid: [0, 4, 0] as Vec3, dir: [-1, 0, 0] as Vec3, length: 20 },
    { body: "E", mid: [-14, 0, 0] as Vec3, dir: [0, -1, 0] as Vec3, length: 4 * Math.PI },
  ];
  for (const type of ["fillet", "chamfer"]) {
    const r = await after([slot, extrude("E", slot, 10, "new", { taper: 0 }), { id: "F", name: "F", type, edges: foot, radius: 0.5 } as unknown as Feature], "E");
    check(`a slot tapered to nothing, the edges round its foot: the ${type} is made`, !r.err && volume(r.body) > 0, { err: r.err, v: volume(r.body) });
  }
}

// A circle whose side leans in further than its radius closes up before the far end: refused in words (it came out an
// hourglass, the cone run on through its tip). So is a round hole leaning out too far; one that stays open is right.
{
  const c4 = sketch("c4", XY(), [circle("cc", 0, 0, 4)]);
  const hg = await after([c4, extrude("E", c4, 10, "new", { draft: 45 })], "E");
  check("a 4 mm circle pulled 10 with a 45 degree draft: refused", /lean that far/.test(hg.err ?? "") && !hg.body, { err: hg.err, v: volume(hg.body) });
  const ringS = sketch("rg", XY(), [circle("ro", 0, 0, 8), circle("ri", 0, 0, 4)]);
  const ring = (deg: number) => ({ ...extrude("E", ringS, 10, "new", { draft: deg }), source: profile("rg", (ringS as { entities: never[] }).entities, (rs) => rs.filter((r) => r.a > 100)) }) as Feature;
  const shut = await after([ringS, ring(-45)], "E");
  check("a ring leaning out 45 degrees, its hole closing up: refused", /lean that far/.test(shut.err ?? ""), { err: shut.err, v: volume(shut.body) });
  const t = 10 * Math.tan((20 * Math.PI) / 180);
  const fr = (a: number, b: number) => ((Math.PI * 10) / 3) * (a * a + a * b + b * b);
  const open = await after([ringS, ring(-20)], "E");
  check("a ring leaning out 20 degrees: the hole narrows, still open", !open.err && near(volume(open.body), fr(8, 8 + t) - fr(4, 4 - t), 1e-3), { err: open.err, v: volume(open.body) });
}

// An ellipse leaning in further than its tightest bend (20 x 10, 20 degrees over 10): its sides would come out
// twisted, short of the volume asked - refused in words. 10 degrees is still right.
{
  const el = sketch("el", XY(), [{ id: "e", kind: "ellipse", center: [0, 0], rx: 10, ry: 5, rotation: 0.3 } as never]);
  const steep = await after([el, extrude("E", el, 10, "new", { draft: 20 })], "E");
  check("an ellipse with a 20 degree draft over 10: refused", /lean that far/.test(steep.err ?? ""), { err: steep.err, v: volume(steep.body) });
  const t = 10 * Math.tan((10 * Math.PI) / 180);
  const want = 10 * (50 * Math.PI - (Math.PI * (45 - Math.sqrt(35 * 25)) * t) / 2 + (Math.PI * t * t) / 3);
  const ten = await after([el, extrude("E", el, 10, "new", { draft: 10 })], "E");
  check("an ellipse with a 10 degree draft", !ten.err && near(volume(ten.body), want, want * 1e-4), { err: ten.err, v: volume(ten.body), want });
}


// A circle picked and then deleted from its sketch, a smaller circle beside it: the step takes the smaller circle as
// before and says the shape it was made from was deleted (it did so with no word). Steps saved before keep the old
// way, with no word. A rectangle picked, then a corner rounded (the rectangle taken apart into lines): still found.
const replaced = (o: { r: { notes?: { featureId: string; message: string }[] } }) => (o.r.notes ?? []).filter((n) => n.featureId === "E" && /deleted from its sketch/.test(n.message)).length;
// (Said as replaced only: not as a shape cut into pieces as well.)
const partly = (o: { r: { notes?: { featureId: string; message: string }[] } }) => (o.r.notes ?? []).filter((n) => /cut into pieces/.test(n.message)).length;
{
  const both = [circle("c4", 0, 0, 4), circle("c3", 16, 0, 3)];
  const pick = profile("P", both, (rs) => rs.filter((r) => r.k?.includes("c4")));
  const left = sketch("P", XY(10), [circle("c3", 16, 0, 3)]);
  const base = block("B", 40, 20, 10, [-10, -10, 0]);
  for (const [mode, d] of [["new", 5], ["join", 5], ["cut", -5]] as const) {
    const E = { id: "E", name: "E", type: "extrude", source: pick, distance: d, mode, target: "B" } as unknown as Feature;
    const want = mode === "new" ? Math.PI * 9 * 5 : 8000 + Math.sign(d) * Math.PI * 9 * 5;
    const now = await after([...base, left, { ...E, gen: 4 } as Feature], mode === "new" ? "E" : "B");
    check(`${mode}: the picked circle deleted: the smaller circle, with a note`, !now.err && near(volume(now.body), want, want * 1e-6) && replaced(now) === 1 && !partly(now), { errors: now.errors, v: volume(now.body), want, notes: now.r.notes });
    const old = await after([...base, left, { ...E, gen: 3 } as Feature], mode === "new" ? "E" : "B");
    check(`${mode}: a step saved before builds the smaller circle as it did, no note`, !old.err && near(volume(old.body), want, want * 1e-6) && replaced(old) === 0, { err: old.err, v: volume(old.body), want });
  }
  const r = { id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0 } as never;
  const rp = profile("R", [r]);
  const lines = [[-10, -5], [10, -5], [10, 5], [-10, 5]].map((a, i, all) => ({ id: `l${i}`, kind: "line", a, b: all[(i + 1) % 4], was: `r:${i}` }));
  const rs = sketch("R", XY(), lines as never);
  const got = await after([rs, { id: "E", name: "E", type: "extrude", source: rp, distance: 2, mode: "new", gen: 4 } as unknown as Feature], "E");
  check("a rectangle taken apart into lines: still its shape", !got.err && near(volume(got.body), 400, 1e-6), { err: got.err, v: volume(got.body) });

  // The same shape under other curves - drawn again in place, a sketch copied or written again by a script - is the
  // shape the step used, with no note. A shape of another size, or in another place, is used as before, with the note.
  const run = async (src: unknown, ents: unknown[], gen = 4) =>
    after([sketch("P", XY(), ents as never), { id: "E", name: "E", type: "extrude", source: src, distance: 2, mode: "new", gen } as unknown as Feature], "E");
  const disc = Math.PI * 16 * 2;
  const same = await run(pick, [circle("x4", 0, 0, 4), circle("x3", 16, 0, 3)]);
  check("the same circles under other ids: the picked one builds, no note", !same.err && near(volume(same.body), disc, disc * 1e-6) && replaced(same) === 0, { err: same.err, v: volume(same.body) });
  const redrawn = await run(pick, [circle("c3", 16, 0, 3), circle("n4", 0, 0, 4)]);
  check("the picked circle deleted and drawn again in place: builds, no note", !redrawn.err && near(volume(redrawn.body), disc, disc * 1e-6) && replaced(redrawn) === 0, { err: redrawn.err, v: volume(redrawn.body) });
  const square = await run(pick, [rect("q", -3, -3, 3, 3), circle("c3", 16, 0, 3)]);
  check("a square drawn where the picked circle was: the square, with a note", !square.err && near(volume(square.body), 72, 1e-6) && replaced(square) === 1 && !partly(square), { err: square.err, v: volume(square.body) });
  const holed = [rect("h", -10, -10, 10, 10), circle("hc", 0, 0, 4)];
  const hdisc = profile("P", holed, (rs) => rs.filter((r) => r.k?.length === 1 && r.k[0] === "hc"));
  const plain = await run(hdisc, [rect("h", -10, -10, 10, 10)]);
  const plain3 = await run(hdisc, [rect("h", -10, -10, 10, 10)], 3);
  check("a hole's disc picked, its circle deleted: as a step saved before builds, with a note", !plain.err && !plain3.err && near(volume(plain.body), volume(plain3.body), 1e-6) && replaced(plain) === 1 && replaced(plain3) === 0, { err: plain.err, v: volume(plain.body), v3: volume(plain3.body) });
  const moved = await run(pick, [circle("m4", 0.01, 0, 4), circle("c3", 16, 0, 3)]);
  check("the picked circle deleted and drawn again 0.01 mm off: builds it, with a note", !moved.err && near(volume(moved.body), disc, disc * 1e-6) && replaced(moved) === 1, { err: moved.err, v: volume(moved.body) });
  // Nothing near enough to take: still refused.
  const far = await run(pick, [circle("f", 200, 0, 1)]);
  check("nothing like the deleted shape left: the shape is gone", /no longer exists in its sketch/.test(far.err ?? ""), far.err);
}

// The hand-built lid: its 80 x 50 rectangle deleted and a 100 x 60 one drawn at another centre, the extrude meant to
// follow. A step of generation 4 builds what one of generation 3 builds, and says the shape was replaced.
{
  const { readFileSync } = await import("node:fs");
  const { resolveDoc } = await import("../src/doc/params");
  const build = async (gen: number) => {
    const doc = JSON.parse(readFileSync(new URL("./fixtures/lid-hand.json", import.meta.url), "utf8"));
    for (const f of doc.features) f.gen = gen;
    resolveDoc(doc);
    const { r } = await after(doc.features as Feature[]);
    const vols = [...bodies()].map(([id, s]) => `${id}:${volume(s).toFixed(3)}`).sort();
    return { r, vols };
  };
  const g3 = await build(3);
  const g4 = await build(4);
  const notes = (g4.r.notes ?? []).filter((n) => /deleted from its sketch/.test(n.message));
  check("the hand-built lid at generation 4: builds as at generation 3", !g4.r.errors.length && !g3.r.errors.length && g4.vols.join() === g3.vols.join(), { e3: g3.r.errors, e4: g4.r.errors, v3: g3.vols, v4: g4.vols });
  check("…with the note on its extrude, once", notes.length === 1 && (g3.r.notes ?? []).every((n) => !/deleted from its sketch/.test(n.message)), g4.r.notes);
}

done();
