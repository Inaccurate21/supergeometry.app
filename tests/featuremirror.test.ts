// Run: npx tsx tests/featuremirror.test.ts
// A feature mirrored or patterned: what a step added to a body (a boss) or cut from it (a hole, a pocket) is added
// or cut again at the other place, the body itself is not copied - and it follows the step when that changes.
import { regenerate } from "../src/kernel/engine";
import { featureFamily } from "../src/doc/featureFamily";
import type { Feature, Vec3 } from "../src/doc/types";
import { after, block, check, circle, done, extrude, health, near, rect, sketch, volume, XY } from "./kit";

const PI = Math.PI;
const faceRef = (body: string, f: any) => ({ body, center: f.center, normal: f.normal, area: f.area, step: f.step, curve: f.curve });
const hollow = sketch("hs", XY(20), [rect("hr", 2, 2, 58, 38)]);
const tray: Feature[] = [...block("B", 60, 40, 20), hollow, extrude("H", hollow, -18, "cut", { target: "B" })];
const V = 60 * 40 * 20 - 56 * 36 * 18;
const r0: any = await regenerate(tray);
const floor = faceRef("B", r0.bodies[0].faces.find((f: any) => f.normal[2] > 0.99 && near(f.center[2], 2, 1e-6)));
const boss = (more: Record<string, unknown> = {}): Feature =>
  ({ id: "K", name: "K", type: "boss", face: floor, at: [12, 10, 2], size: "M3", fit: "screw", diameter: 6, height: 10, hole: 0, holeDepth: 8, ribs: 0, ribThickness: 1.2, ribReach: 4, ...more }) as Feature;
const POST = PI * 9 * 10;
// A pocket cut into the floor from above: 6 x 4, 1 deep, near one end.
const ps = sketch("ps", XY(2), [rect("pr", 8, 26, 14, 30)]);
const pocket = extrude("P", ps, -1, "cut", { target: "B" });
const drill = sketch("ds", XY(12), [circle("dc", 12, 10, 1)]);
const bore = extrude("D", drill, -6, "cut", { target: "B" });
const mid = { origin: [30, 0, 0] as Vec3, xDir: [0, 1, 0] as Vec3, normal: [1, 0, 0] as Vec3 };
const rep = (steps: string[], op: Record<string, unknown>, id = "M"): Feature => ({ id, name: id, type: "transform", bodies: ["B"], copy: true, steps, op }) as Feature;
const mirror = (steps: string[], plane = mid) => rep(steps, { kind: "mirror", plane });

{
  const a = await after([...tray, boss(), mirror(["K"])], "B");
  check("a boss mirrored across the tray's middle: the post twice, one body", !a.err && near(volume(a.body), V + 2 * POST, 1e-5) && a.r.bodies.length === 1, `${volume(a.body) - V} ${a.errors}`);
  const h = health(a.body!);
  check("... a sound solid, the second post where the first is mirrored (x 48)", h.healthy && a.r.bodies[0].faces.some((f: any) => f.round && !f.round.hole && near(f.center[0], 48, 1e-6) && near(f.center[1], 10, 1e-6)), h);
  check("... its round wall is the mirror step's own", a.r.bodies[0].faces.some((f: any) => f.step === "M" && f.round));
}
{
  const a = await after([...tray, ps, pocket, mirror(["P"])], "B");
  check("a pocket mirrored: cut again on the other side", !a.err && near(volume(a.body), V - 2 * 6 * 4 * 1, 1e-5) && health(a.body!).healthy, `${V - volume(a.body)} ${a.errors}`);
}
{
  const a = await after([...tray, boss(), drill, bore, mirror(["K", "D"])], "B");
  check("a boss and the hole drilled in it, mirrored together: the post added, then the hole cut in it", !a.err && near(volume(a.body), V + 2 * (POST - PI * 6), 1e-5) && health(a.body!).healthy, `${volume(a.body) - V} ${2 * (POST - PI * 6)} ${a.errors}`);
  const b = await after([...tray, boss(), drill, bore, mirror(["K"])], "B");
  check("the boss alone mirrored, though a hole was drilled in it since: a whole post", !b.err && near(volume(b.body), V + 2 * POST - PI * 6, 1e-5), `${volume(b.body) - V} ${b.errors}`);
}
{
  const a = await after([...tray, boss(), rep(["K"], { kind: "linear", dir: [1, 0, 0], spacing: 12, count: 4 })], "B");
  check("a boss in a row of four: three more posts, one body", !a.err && near(volume(a.body), V + 4 * POST, 1e-5) && a.r.bodies.length === 1 && health(a.body!).healthy, `${volume(a.body) - V} ${a.errors}`);
  const b = await after([...tray, boss({ at: [30, 12, 2] }), rep(["K"], { kind: "circular", axis: { origin: [30, 20, 0], dir: [0, 0, 1] }, count: 2, angle: 360 })], "B");
  check("a boss turned half way round the tray's middle: two posts", !b.err && near(volume(b.body), V + 2 * POST, 1e-5), `${volume(b.body) - V} ${b.errors}`);
}
{
  // The step changed afterwards: the mirrored one follows.
  const a = await after([...tray, boss({ height: 14 }), mirror(["K"])], "B");
  check("the boss made taller: its mirror image is as tall", !a.err && near(volume(a.body), V + 2 * PI * 9 * 14, 1e-5), `${volume(a.body) - V} ${a.errors}`);
  const first = await regenerate([...tray, boss(), mirror(["K"])]);
  const then = await after([...tray, boss({ diameter: 8 }), mirror(["K"])], "B");
  check("... and rebuilt after a change to the boss alone (nothing kept from before)", !first.errors.length && !then.err && near(volume(then.body), V + 2 * PI * 16 * 10, 1e-5), `${volume(then.body) - V} ${then.errors}`);
}
{
  const off = { origin: [100, 0, 0] as Vec3, xDir: [0, 1, 0] as Vec3, normal: [1, 0, 0] as Vec3 };
  const a = await after([...tray, boss(), mirror(["K"], off)], "B");
  check("mirrored to where the body is not: refused, in words", !!a.err && /does not touch the body|loose piece/.test(a.err), a.err);
  const b = await after([...tray, boss(), mirror(["nothing"])], "B");
  check("a step that is gone: refused, in words", !!b.err && /is gone/.test(b.err), b.err);
  const c = await after([...tray, boss({ at: [30, 20, 2] }), mirror(["K"])], "B");
  check("mirrored onto itself: refused, in words", !!c.err && /there already/.test(c.err), c.err);
  const d = await after([...tray, ps, pocket, mirror(["P"], off)], "B");
  check("a pocket mirrored to where the body is not: refused, in words", !!d.err && /changes nothing|off the body/.test(d.err), d.err);
}
{
  // Everything built on the feature comes with it: a screw hole drilled into the boss's top afterwards.
  const r1: any = await regenerate([...tray, boss()]);
  const topOf = r1.bodies[0].faces.find((f: any) => f.step === "K" && f.normal[2] > 0.99);
  const hole = { id: "Hh", name: "Hh", type: "hole", face: faceRef("B", topOf), at: [12, 10, 12], size: "M3", diameter: 2, through: false, depth: 6, head: "none", headDiameter: 4, headDepth: 1 } as Feature;
  const other = { ...boss({ at: [30, 30, 2] }), id: "K2", name: "K2" } as Feature;
  const steps = [...tray, boss(), other, hole];
  const family = featureFamily(steps, ["K"]);
  check("a boss's family: itself and the hole drilled into it - not the other boss, nor the tray's own steps", JSON.stringify(family) === JSON.stringify(["K", "Hh"]), JSON.stringify(family));
  const a = await after([...steps, mirror(family)], "B");
  check("... mirrored whole: a second post with its hole", !a.err && near(volume(a.body), V + 3 * POST - 2 * PI * 6, 1e-5) && health(a.body!).healthy, `${volume(a.body) - V} ${3 * POST - 2 * PI * 6} ${a.errors}`);
  check("a mirror of the boss is not one of its family (mirrored again, it is not repeated twice)", JSON.stringify(featureFamily([...steps, mirror(family)], ["K"])) === JSON.stringify(["K", "Hh"]));
  check("a step that is not there: no family", featureFamily(steps, ["nope"]).length === 0);
}
{
  // The two sides stay alike whichever is worked on afterwards.
  const base = [...tray, boss(), mirror(["K"])];
  const rb: any = await regenerate(base);
  const tops = rb.bodies[0].faces.filter((f: any) => f.normal[2] > 0.99 && near(f.center[2], 12, 1e-6));
  const topAt = (x: number) => faceRef("B", tops.find((f: any) => near(f.center[0], x, 1e-6)));
  const drillAt = (x: number): Feature => ({ id: "Hh", name: "Hh", type: "hole", face: topAt(x), at: [x, 10, 12], size: "M3", diameter: 2, through: false, depth: 6, head: "none", headDiameter: 4, headDepth: 1 }) as Feature;
  const both = V + 2 * (POST - PI * 6);
  const a = await after([...base, drillAt(12)], "B");
  check("a hole drilled into the original after it was mirrored: in its mirror image too", !a.err && near(volume(a.body), both, 1e-5) && health(a.body!).healthy, `${volume(a.body) - V} ${both - V} ${a.errors}`);
  const b = await after([...base, drillAt(48)], "B");
  check("a hole drilled into the mirror image: in the original too", !b.err && near(volume(b.body), both, 1e-5) && health(b.body!).healthy, `${volume(b.body) - V} ${both - V} ${b.errors}`);
  check("... one hole wall each side", b.r.bodies[0].faces.filter((f: any) => f.round?.hole).length === 2, b.r.bodies[0].faces.filter((f: any) => f.round?.hole).length);
  // A row of four: a hole drilled into the third is drilled into all four.
  const row = [...tray, boss(), rep(["K"], { kind: "linear", dir: [1, 0, 0], spacing: 12, count: 4 })];
  const rr: any = await regenerate(row);
  const third = faceRef("B", rr.bodies[0].faces.find((f: any) => f.normal[2] > 0.99 && near(f.center[2], 12, 1e-6) && near(f.center[0], 36, 1e-6)));
  const c = await after([...row, { id: "Hh", name: "Hh", type: "hole", face: third, at: [36, 10, 12], size: "M3", diameter: 2, through: false, depth: 6, head: "none", headDiameter: 4, headDepth: 1 } as Feature], "B");
  check("a row of four, a hole drilled into the third: all four have it", !c.err && near(volume(c.body), V + 4 * (POST - PI * 6), 1e-5) && health(c.body!).healthy, `${volume(c.body) - V} ${4 * (POST - PI * 6)} ${c.errors}`);
  // Unlinked (its switch in History): each side by itself from then on.
  const loose = [...tray, boss(), { ...mirror(["K"]), unlinked: true } as Feature];
  const e = await after([...loose, drillAt(48)], "B");
  check("unlinked: a hole drilled into the mirror image stays there alone", !e.err && near(volume(e.body), V + 2 * POST - PI * 6, 1e-5), `${volume(e.body) - V} ${e.errors}`);
  // Something made elsewhere on the body is nobody's side: left alone.
  const d = await after([...base, ps, pocket], "B");
  check("a pocket cut elsewhere in the tray afterwards: only there", !d.err && near(volume(d.body), V + 2 * POST - 24, 1e-5), `${volume(d.body) - V} ${d.errors}`);
}
// The step a pattern of features repeats switched off in History: said so (it said the step was gone, or did nothing).
{
  const hs = sketch("rs", XY(10), [circle("rc", 10, 10, 3)]);
  const plate: Feature[] = [...block("R", 100, 20, 10), hs, extrude("RH", hs, -10, "cut", { target: "R" })];
  const pat = (steps: string[]) => ({ id: "RP", name: "Pattern", type: "transform", bodies: ["R"], copy: true, steps, op: { kind: "linear", dir: [1, 0, 0], spacing: 20, count: 3 } }) as unknown as Feature;
  const off = (fs: Feature[]) => fs.map((f) => (f.id === "RH" ? { ...f, suppressed: true } : f));
  const one = await after(off([...plate, pat(["RH"])]), "R");
  check("a pattern of a hole switched off: said switched off", /is switched off - turn it back on in History/.test(one.err ?? ""), one.errors);
  const gone = await after([...block("R", 100, 20, 10), pat(["RH"])], "R");
  check("a pattern of a hole deleted: still said gone", /is gone/.test(gone.err ?? ""), gone.errors);
  // The hole's sketch switched off: the hole fails, and the pattern names it (it said the step was gone).
  const noSk = await regenerate([...block("R", 100, 20, 10), { ...hs, suppressed: true } as Feature, extrude("RH", hs, -10, "cut", { target: "R" }), pat(["RH"])]);
  const said = noSk.errors.find((e) => e.featureId === "RP")?.message ?? "";
  check("a pattern of a hole that could not be built: names the hole", /The step it repeats, "RH", could not be built/.test(said), noSk.errors);
}
// A pattern patterned again: the row comes whole, so a row of holes along X patterned along Y is a grid.
{
  const plate = block("G", 100, 80, 10);
  const r0: any = await regenerate(plate);
  const top = faceRef("G", r0.bodies[0].faces.find((f: any) => f.normal[2] > 0.99));
  const hole = { id: "GH", name: "GH", type: "hole", face: top, at: [10, 10, 10], size: "M4", diameter: 4, through: true, depth: 10, head: "none", headDiameter: 8, headDepth: 1 } as Feature;
  const r1: any = await regenerate([...plate, hole]);
  const wall = faceRef("G", r1.bodies[0].faces.find((f: any) => f.round?.hole));
  const HV = PI * 4 * 10;
  const t = (id: string, op: Record<string, unknown>, more: Record<string, unknown>) => ({ id, name: id, type: "transform", bodies: ["G"], copy: true, op, ...more }) as unknown as Feature;
  const lin = (id: string, dir: Vec3, spacing: number, count: number, more: Record<string, unknown>) => t(id, { kind: "linear", dir, spacing, count }, more);
  const at = (r: any) => r.bodies[0].faces.filter((f: any) => f.round?.hole).map((f: any) => f.center.slice(0, 2).map((x: number) => Math.round(x)).join(",")).sort().join(" ");
  const grid = (xs: number[], ys: number[]) => xs.flatMap((x) => ys.map((y) => `${x},${y}`)).sort().join(" ");
  const cut = (a: Awaited<ReturnType<typeof after>>) => (100 * 80 * 10 - volume(a.body)) / HV;
  const rowX = (count = 3, more: Record<string, unknown> = { hole: wall }) => lin("GX", [1, 0, 0], 20, count, more);
  const a = await after([...plate, hole, rowX(), lin("GY", [0, 1, 0], 15, 4, { steps: ["GX"] })], "G");
  check("a row of 3 holes patterned 4 along Y: a 3 x 4 grid", !a.err && at(a.r) === grid([10, 30, 50], [10, 25, 40, 55]) && near(cut(a), 12, 1e-6) && health(a.body!).healthy, `${at(a.r)} ${cut(a)} ${a.errors}`);
  // The same grid as twelve holes made one by one is the hand figure; and as a row of features (the hole as a step).
  const b = await after([...plate, hole, rowX(3, { steps: ["GH"] }), lin("GY", [0, 1, 0], 15, 4, { steps: ["GX"] })], "G");
  check("... the same when the row is a pattern of the hole as a feature", !b.err && at(b.r) === at(a.r) && near(volume(b.body), volume(a.body), 1e-6), `${at(b.r)} ${b.errors}`);
  const c = await after([...plate, hole, rowX(5), lin("GY", [0, 1, 0], 15, 2, { steps: ["GX"] })], "G");
  check("... the row's count changed to 5, the column's to 2: 5 x 2", !c.err && at(c.r) === grid([10, 30, 50, 70, 90], [10, 25]) && near(cut(c), 10, 1e-6), `${at(c.r)} ${c.errors}`);
  const d = await after([...plate, hole, rowX(), t("GM", { kind: "mirror", plane: { origin: [0, 40, 0], xDir: [1, 0, 0], normal: [0, 1, 0] } }, { steps: ["GX"] })], "G");
  check("a row mirrored: the whole row on the other side", !d.err && at(d.r) === grid([10, 30, 50], [10, 70]) && near(cut(d), 6, 1e-6), `${at(d.r)} ${d.errors}`);
  const m = t("GM", { kind: "mirror", plane: { origin: [50, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] } }, { steps: ["GH"] });
  const e = await after([...plate, hole, m, lin("GY", [0, 1, 0], 20, 3, { steps: ["GM"] })], "G");
  check("a hole mirrored, then the mirror patterned: both holes in each place", !e.err && at(e.r) === grid([10, 90], [10, 30, 50]) && near(cut(e), 6, 1e-6), `${at(e.r)} ${e.errors}`);
  const f = await after([...plate, hole, rowX(), t("GC", { kind: "circular", axis: { origin: [50, 40, 0], dir: [0, 0, 1] }, count: 2, angle: 360 }, { steps: ["GX"] })], "G");
  check("a row turned half way round the plate's middle: the row twice", !f.err && at(f.r) === "10,10 30,10 50,10 50,70 70,70 90,70" && near(cut(f), 6, 1e-6), `${at(f.r)} ${f.errors}`);
  // Made before (gen 3): as it was, the row's copies alone repeated.
  const g = await after([...plate, hole, rowX(), { ...lin("GY", [0, 1, 0], 15, 4, { steps: ["GX"] }), gen: 3 } as Feature], "G");
  check("a pattern of a row made before: as before, the first hole's column left out", !g.err && near(cut(g), 9, 1e-6), `${at(g.r)} ${g.errors}`);
}
done();
