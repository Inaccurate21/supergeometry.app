// Run: npx tsx tests/cutpieces.test.ts
// A cut that leaves its body in more separate pieces than it had says so: a hole, a Subtract, a cut extrude. A cut
// that takes a piece away whole, or one into a body already in pieces that leaves as many, says nothing.
import { regenerate } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import { after, block, bodies, check, cylinder, done, extrude, health, rect, sketch, XY } from "./kit";

const notesOf = (r: any, id: string) => ((r.notes ?? []) as any[]).filter((n) => n.featureId === id).map((n) => n.message).join(" ");
const PIECES = /leaves the body in (\d+) separate pieces/;
const pieces = (r: any, id: string) => Number(PIECES.exec(notesOf(r, id))?.[1] ?? 0);
const bar = block("B", 40, 10, 5);
const cutAt = (id: string, x0: number, y0: number, x1: number, y1: number) => {
  const s = sketch(`${id}-s`, XY(5), [rect(`${id}-r`, x0, y0, x1, y1)]);
  return [s, extrude(id, s, -5, "cut", { target: "B" })];
};
{
  const r0: any = await regenerate(bar);
  const top = r0.bodies[0].faces.find((f: any) => f.normal[2] > 0.99);
  const ref = { body: "B", center: top.center, normal: top.normal, area: top.area, step: top.step };
  const hole = (d: number): Feature => ({ id: "H", name: "H", type: "hole", face: ref, at: [20, 5, 5], size: "", diameter: d, through: true, depth: 5, head: "none", headDiameter: d + 2, headDepth: 1 }) as Feature;
  const a = await after([...bar, hole(12)], "B");
  check("a hole 12 wide through a bar 10 wide: said to leave 2 pieces", !a.err && pieces(a.r, "H") === 2 && health(a.body!).solids === 1 && bodies().size === 2, [notesOf(a.r, "H"), a.errors]);
  const b = await after([...bar, hole(6)], "B");
  check("a hole 6 wide in it: nothing said", !b.err && pieces(b.r, "H") === 0, notesOf(b.r, "H"));
}
{
  const a = await after([...bar, ...cylinder("T", 6, 20, 20, 5, -5), { id: "S", name: "S", type: "boolean", op: "subtract", target: "B", tools: ["T"] } as Feature], "B");
  check("a rod 12 wide subtracted from the bar: said to leave 2 pieces", !a.err && pieces(a.r, "S") === 2, [notesOf(a.r, "S"), a.errors]);
  const b = await after([...bar, ...cylinder("T", 3, 20, 20, 5, -5), { id: "S", name: "S", type: "boolean", op: "subtract", target: "B", tools: ["T"] } as Feature], "B");
  check("a rod 6 wide subtracted: nothing said", !b.err && pieces(b.r, "S") === 0, notesOf(b.r, "S"));
}
{
  const a = await after([...bar, ...cutAt("C", 18, -1, 22, 11)], "B");
  check("a slot cut right across the bar: said to leave 2 pieces", !a.err && pieces(a.r, "C") === 2, [notesOf(a.r, "C"), a.errors]);
  const free = sketch("F-s", XY(5), [rect("F-r", 18, -1, 22, 11)]);
  const f = await after([...bar, free, extrude("F", free, -5, "cut")], "B");
  check("the same slot drawn on its own (no body named): said too", !f.err && pieces(f.r, "F") === 2, [notesOf(f.r, "F"), f.errors]);
  const b = await after([...bar, ...cutAt("C", 30, -1, 41, 11)], "B");
  check("a cut taking the bar's end away whole: nothing said", !b.err && pieces(b.r, "C") === 0, notesOf(b.r, "C"));
  const c = await after([...bar, ...cutAt("C", 18, -1, 22, 11), ...cutAt("D", 35, -1, 41, 11)], "B");
  check("in 2 pieces already, a cut taking one's end away: nothing said", !c.err && pieces(c.r, "D") === 0, notesOf(c.r, "D"));
  // (Steps made before the pieces of a cut became bodies of their own.)
  const d = await after([...bar, ...cutAt("C", 18, -1, 22, 11), ...cutAt("D", 30, -1, 32, 11)].map((f) => ({ ...f, gen: 8 }) as Feature), "B");
  check("in 2 pieces already, a cut across one of them: said to leave 3", !d.err && pieces(d.r, "D") === 3, notesOf(d.r, "D"));
}
{
  // A frame with walls 2 thick: a slot through one wall leaves it whole; through both, in two.
  const inner = sketch("in-s", XY(5), [rect("in-r", 2, 2, 38, 28)]);
  const frame = [...block("B", 40, 30, 5), inner, extrude("in", inner, -5, "cut", { target: "B" })];
  const a = await after([...frame, ...cutAt("C", 18, -1, 22, 5)], "B");
  check("a slot through one wall of a frame: nothing said", !a.err && pieces(a.r, "C") === 0 && pieces(a.r, "in") === 0, [notesOf(a.r, "C"), a.errors]);
  const b = await after([...frame, ...cutAt("C", 18, -1, 22, 31)], "B");
  check("a slot through both walls: said to leave 2 pieces", !b.err && pieces(b.r, "C") === 2, [notesOf(b.r, "C"), b.errors]);
}
done();
