// Split Body with several planes, and with other bodies, at once.
// Run: npx tsx tests/splitmulti.test.ts
import type { Feature } from "../src/doc/types";
import { after, block, bodies, check, circle, cylinder, done, extrude, near, plane, poly, profile, rect, sketch, volume, XY, YZ } from "./kit";

// A 100 × 20 × 20 bar.
const bar = block("bar", 100, 20, 20);
const split = (extra: Record<string, unknown>): Feature => ({ id: "S", name: "Split", type: "split", body: "bar", plane: YZ(30), ...extra }) as Feature;

{
  const r = await after([...bar, split({ planes: [YZ(60)] })], "bar");
  const all = bodies();
  const vols = ["bar", "S", "S:2"].map((id) => volume(all.get(id)));
  check("two planes: three pieces, adding up", !r.err && near(vols[0] + vols[1] + vols[2], 100 * 400, 1e-3), { err: r.err, vols });
}

// With two planes or more the pieces keep their ids by where they lie, not by
// size: the bar keeps the end behind the first plane, S the middle, S:2 the far
// end, however long the bar is (made 80 long, its own id went to the other end).
const x0 = (s: unknown) => (s as { boundingBox: { bounds: [number[], number[]] } }).boundingBox.bounds[0][0];
for (const L of [100, 80, 45]) {
  const r = await after([...block("bar", L, 20, 20), split({ planes: [YZ(60)] })], "bar");
  const all = bodies();
  const at = ["bar", "S", "S:2"].map((id) => (all.has(id) ? Math.round(x0(all.get(id))) : null));
  check(`two planes on a bar ${L} long: the pieces in order along it`, !r.err && at[0] === 0 && at[1] === 30 && at[2] === (L > 60 ? 60 : null), { err: r.err, at });
}
// The planes given the other way round: the bar keeps the end behind 60.
{
  const r = await after([...block("bar", 100, 20, 20), split({ plane: YZ(60), planes: [YZ(30)] })], "bar");
  const all = bodies();
  const at = ["bar", "S", "S:2"].map((id) => Math.round(x0(all.get(id))));
  check("the first plane decides the body's own piece", !r.err && at[0] === 0 && at[1] === 30 && at[2] === 60, { err: r.err, at });
}
// A U whose arms both cross the two planes: the pieces on the same sides of
// both go by place, and keep their ids when one arm is made longer.
for (const arm of [80, 110]) {
  const s = sketch("U-s", XY(0), [poly("U-p", [[0, 0], [30, 0], [30, arm], [20, arm], [20, 10], [10, 10], [10, 80], [0, 80]])]);
  const across = (y: number) => plane([0, y, 0], [0, 1, 0], [1, 0, 0]);
  const r = await after([s, extrude("bar", s, 10), { id: "S", name: "Split", type: "split", body: "bar", plane: across(20), planes: [across(50)] } as Feature], "bar");
  const all = bodies();
  const ids = ["bar", "S", "S:2", "S:3", "S:4"].filter((id) => all.has(id));
  const at = ids.map((id) => { const b = (all.get(id) as { boundingBox: { bounds: [number[], number[]] } }).boundingBox.bounds[0]; return [Math.round(b[0]), Math.round(b[1])]; });
  check(`a U cut across both arms (one arm ${arm} long): pieces by side, then by place`, !r.err && JSON.stringify(at) === "[[0,0],[0,20],[20,20],[0,50],[20,50]]", { err: r.err, at });
}

// A rod (r 5) through the bar's middle, standing up: the bar cut along it, the rod kept.
{
  const rod = cylinder("rod", 5, 40, 50, 10, -10);
  const r = await after([...bar, ...rod, split({ noPlane: true, tools: ["rod"] })], "bar");
  const all = bodies();
  const total = volume(all.get("bar")) + volume(all.get("S"));
  check("cut along another body: the bar in two pieces, adding up", !r.err && all.has("S") && near(total, 100 * 400, 1e-2), { err: r.err, total });
  check("the rod it was cut with is still there, whole", near(volume(all.get("rod")), Math.PI * 25 * 40, 1e-1), volume(all.get("rod")));
}

// A plane and a body together.
{
  const rod = cylinder("rod", 5, 40, 50, 10, -10);
  const r = await after([...bar, ...rod, split({ plane: XY(10), tools: ["rod"] })], "bar");
  const n = [...bodies().keys()].filter((id) => id === "bar" || id === "S" || id.startsWith("S:")).length;
  check("a plane and a body: four pieces", !r.err && n === 4, { err: r.err, n });
}

// Nothing crosses it: says so.
{
  const r = await after([...bar, split({ plane: YZ(500), planes: [YZ(600)] })], "bar");
  check("planes that miss it say so", !!r.err, r.err);
}

// Split with a whole pattern of thin slabs (1 thick, 20 apart from x = 20): its count changed, the slices follow.
// (A longer row cut no more slices; a shorter one failed, saying a body no longer exists.)
{
  const row = (count: number): Feature => ({ id: "P", name: "P", type: "transform", bodies: ["K"], copy: true, op: { kind: "linear", dir: [1, 0, 0], spacing: 20, count } }) as Feature;
  const slab = block("K", 1, 40, 40, [20, -10, -10]);
  const s = split({ plane: XY(0), noPlane: true, tools: ["K", "P:K:0", "P:K:1"] });
  const made = await after([...bar, ...slab, row(3), s]);
  check("a whole pattern of slabs: the split is told it used it whole", !made.err && JSON.stringify(made.r.whole?.S) === JSON.stringify(["P:K"]), { err: made.err, whole: made.r.whole });
  const kept = { ...s, whole: made.r.whole?.S } as Feature;
  for (const n of [4, 2]) {
    const r = await after([...bar, ...slab, row(n), kept]);
    const pieces = [...bodies().keys()].filter((id) => id === "bar" || id === "S" || id.startsWith("S:"));
    const total = pieces.reduce((t, id) => t + volume(bodies().get(id)), 0);
    // n slabs: n + 1 pieces between them and n inside them.
    check(`...the row made ${n} long: ${2 * n + 1} pieces, adding up to the bar`, !r.err && pieces.length === 2 * n + 1 && near(total, 40000, 1e-3), { err: r.err, n: pieces.length, total });
  }
}


// An open surface (a freeform sheet, the middle raised): it has no inside to cut. Across its bump the top came back
// closed up into a solid and the rest still reached above the plane; across it the other way it was refused as torn
// open, and with two planes as cut by nothing. Refused alike, in words.
{
  const verts: number[][] = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) verts.push([i * 10, j * 10, i > 0 && i < 3 && j > 0 && j < 3 ? 5 : 0]);
  const faces: number[][] = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) faces.push([j * 4 + i, j * 4 + i + 1, (j + 1) * 4 + i + 1, (j + 1) * 4 + i]);
  const sheet = { id: "bar", name: "Sheet", type: "freeform", cage: { verts, faces }, surface: true } as unknown as Feature;
  for (const [what, extra] of [["across its bump", { plane: XY(2.3) }], ["the other way", { plane: YZ(15) }], ["with two planes", { plane: YZ(15), planes: [YZ(20)] }]] as const) {
    const r = await after([sheet, split(extra)], "bar");
    check(`a sheet split ${what}: refused, in words`, !!r.err && /open surface/.test(r.err) && !bodies().has("S"), r.err);
  }
}

// A plate 30 square with a hole 10 across in its middle, split by a plane along the very edge of the hole: one piece
// is joined to itself along a line there (a slit no thicker than nothing). Built, but said; a plane through the hole
// says nothing.
{
  const hs = sketch("hs", XY(), [rect("hr", -15, -15, 15, 15), circle("hc", 0, 0, 5)]);
  const plate = [hs, { ...extrude("bar", hs, 10), source: profile("hs", (hs as any).entities, (rs: any[]) => rs.filter((r: any) => Math.abs(r.a) > 500)) } as Feature];
  const said = (r: any) => (r.r.notes ?? []).map((n: any) => n.message).join(" ");
  for (const [what, extra] of [["one plane", { plane: YZ(-5) }], ["two planes", { plane: YZ(-5), planes: [YZ(10)] }]] as const) {
    const r = await after([...plate, split(extra)], "bar");
    check(`a split along the edge of a hole (${what}): made, with a note`, !r.err && /very edge of a hole/.test(said(r)), { err: r.err, said: said(r) });
  }
  const t = await after([...plate, split({ plane: YZ(-4) })], "bar");
  check("...through the hole: no note", !t.err && !/very edge/.test(said(t)), { err: t.err, said: said(t) });
}

done();
