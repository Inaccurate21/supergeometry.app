// Run: npx tsx tests/retrim23.test.ts
//
// Smooth Surface and Match Surface on a trimmed face (etap 23): the new surface cut back to the old face's outline
// and holes ("Keep the trimmed outline and holes"), not the whole (u, v) box of its surface. Off (steps made before):
// the whole box, as it was.
import { after, block, check, done, near } from "./kit";
import { edgeRefs, faceRef } from "./grid";
import { measureArea, type Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";

const area = (s: Shape3D | undefined) => (s ? s.faces.reduce((t, f) => t + measureArea(f), 0) : 0);
const holes = (s: Shape3D | undefined) => (s ? s.faces.reduce((t, f) => t + f.clone().innerWires().length, 0) : -1);
const box = block("B", 30, 20, 10);
await after(box, "B");
const top = faceRef("B", (n) => n[2] > 0.9);
const holed = [...box, { id: "H", name: "H", type: "hole", face: top, at: [15, 10, 10], diameter: 6, depth: 10, through: true, head: "none", headDiameter: 0, headDepth: 0 } as unknown as Feature];
await after(holed, "B");
const t2 = faceRef("B", (n) => n[2] > 0.9);
const fs = [...holed, { id: "S", name: "S", type: "surface", op: "extract", faces: [t2] } as Feature];
const s0 = await after(fs, "S");
const sf = faceRef("S", () => true);
const HOLE = Math.PI * 9;
check("the copied top: 600 less the hole", !s0.err && near(area(s0.body), 600 - HOLE, 1e-3), area(s0.body));
{
  const fair = (keepTrim?: boolean) => ({ id: "F", name: "F", type: "surface", op: "fair", faces: [sf], passes: 10, ...(keepTrim ? { keepTrim } : {}) }) as unknown as Feature;
  const old = await after([...fs, fair()], "S");
  check("smoothed, as steps made before: the whole box (600, no hole)", !old.err && near(area(old.body), 600, 1e-2) && holes(old.body) === 0, { e: old.err, a: area(old.body) });
  const r = await after([...fs, fair(true)], "S");
  check("smoothed keeping the trim: still 600 less the hole, the hole there", !r.err && near(area(r.body), 600 - HOLE, 0.05) && holes(r.body) === 1, { e: r.err, a: area(r.body), h: holes(r.body) });
  check("…said", r.r.notes?.some((n) => /trimmed outline/.test(n.message)) ?? false, r.r.notes);
  const bb = r.body?.boundingBox.bounds;
  check("…flat at z 10, 30 × 20", !!bb && near(bb[0][2], 10, 1e-4) && near(bb[1][2], 10, 1e-4) && near(bb[1][0] - bb[0][0], 30, 1e-3) && near(bb[1][1] - bb[0][1], 20, 1e-3), bb);
}
{
  // Bent up to a raised edge: the hole goes along, round in plan still (its 6 across seen from above).
  const more = [...fs, ...block("D", 10, 20, 15, [30, 0, 0])];
  await after(more, "D");
  const ed = edgeRefs("D", (mid, dir) => near(mid[0], 30, 1e-6) && near(mid[2], 15, 1e-6) && Math.abs(dir[1]) > 0.9)[0];
  const match = (keepTrim?: boolean) => ({ id: "M", name: "M", type: "surface", op: "match", faces: [sf], edges: [ed], continuity: "g0", ...(keepTrim ? { keepTrim } : {}) }) as unknown as Feature;
  const whole = await after([...more, match()], "S");
  const r = await after([...more, match(true)], "S");
  const a0 = area(whole.body);
  const a = area(r.body);
  check("matched keeping the trim: the hole there", !r.err && holes(r.body) === 1, { e: r.err, h: holes(r.body) });
  check("…its area the whole one's less about the hole (tilted: a little more than 28.3)", a0 - a > HOLE - 0.5 && a0 - a < HOLE + 3, { a0, a });
  const bb = r.body?.boundingBox.bounds;
  check("…still reaching up to the edge (z 15 at x 30)", !!bb && near(bb[1][2], 15, 1e-2) && near(bb[0][2], 10, 1e-2), bb);
  const inner = r.body!.faces[0].clone().innerWires()[0];
  const xs = inner.edges.flatMap((e) => [0, 0.25, 0.5, 0.75].map((t) => e.pointAt(t).toTuple()));
  const span = (k: number) => Math.max(...xs.map((p) => p[k])) - Math.min(...xs.map((p) => p[k]));
  check("…the hole 6 across in plan, both ways", near(span(0), 6, 0.05) && near(span(1), 6, 0.05), [span(0), span(1)]);
}
{
  // An L-shaped top (a corner 10 × 10 cut away), no hole: the outline cut in is kept too (500, not 600).
  const cut = [...block("L", 30, 20, 10), ...block("K", 10, 10, 20, [20, 10, -5]), { id: "X", name: "X", type: "boolean", op: "subtract", target: "L", tools: ["K"] } as unknown as Feature];
  await after(cut, "L");
  const lt = faceRef("L", (n, c) => n[2] > 0.9 && c[2] > 9.9);
  const ls = [...cut, { id: "S", name: "S", type: "surface", op: "extract", faces: [lt] } as Feature];
  await after(ls, "S");
  const r = await after([...ls, { id: "F", name: "F", type: "surface", op: "fair", faces: [faceRef("S", () => true)], passes: 10, keepTrim: true } as unknown as Feature], "S");
  check("an L-shaped top smoothed keeping the trim: 500, not the whole 600", !r.err && near(area(r.body), 500, 0.05), { e: r.err, a: area(r.body) });
}
done();
