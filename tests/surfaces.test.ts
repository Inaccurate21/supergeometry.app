// Surface tools: extract, unstitch and stitch back, offset, ruled, trim.
import { after, block, check, done, near, volume } from "./kit";
import { edgeRefs, faceRef } from "./grid";
import { measureArea, type Shape3D } from "replicad";
import type { Feature } from "../src/doc/types";

const area = (s: Shape3D | undefined) => (s ? s.faces.reduce((t, f) => t + measureArea(f), 0) : 0);

const box = block("B", 30, 20, 10);
await after(box, "B");
const top = faceRef("B", (n) => n[2] > 0.9);
const side = faceRef("B", (n) => n[0] > 0.9);

{
  const x = { id: "X", name: "X", type: "surface", op: "extract", faces: [top] } as Feature;
  const r = await after([...box, x], "X");
  check("extract: the top, a surface of its own (600 mm²)", !r.err && r.body?.faces.length === 1 && near(area(r.body), 600, 1e-6), { e: r.err, a: area(r.body) });
  const b = await after([...box, x], "B");
  check("…the block left whole", near(volume(b.body), 6000, 1e-6));
}
{
  const u = { id: "U", name: "U", type: "surface", op: "unstitch", body: "B" } as Feature;
  const r = await after([...box, u], "B");
  check("unstitch: six loose faces, no solid", !r.err && r.body?.faces.length === 6 && r.body?.constructor.name !== "Solid", { e: r.err, k: r.body?.constructor.name });
  const st = { id: "S", name: "S", type: "surface", op: "stitch", bodies: ["B"] } as Feature;
  const back = await after([...box, u, st], "B");
  check("…stitched back: a solid of 6000", !back.err && back.body?.constructor.name === "Solid" && near(volume(back.body), 6000, 1e-6), { e: back.err, k: back.body?.constructor.name, v: back.body && volume(back.body) });
}
{
  const x1 = { id: "X1", name: "X1", type: "surface", op: "extract", faces: [top] } as Feature;
  const x2 = { id: "X2", name: "X2", type: "surface", op: "extract", faces: [side] } as Feature;
  const st = { id: "S", name: "S", type: "surface", op: "stitch", bodies: ["X1", "X2"] } as Feature;
  const r = await after([...box, x1, x2, st], "X1");
  check("stitch two surfaces: one body, both faces, the other gone", !r.err && r.body?.faces.length === 2 && !r.r.bodies.some((b) => b.id === "X2") && near(area(r.body), 600 + 200, 1e-6), { e: r.err, ids: r.r.bodies.map((b) => b.id) });
  const open = r.r.bodies.find((b) => b.id === "X1");
  check("…sewn along their shared edge (open edges: the rest of their outline, 6)", open?.openEdges.length === 6, open?.openEdges.length);
}
{
  const o = { id: "O", name: "O", type: "surface", op: "offset", faces: [top], distance: 5 } as Feature;
  const r = await after([...box, o], "O");
  const z = r.body?.faces[0]?.center.z;
  check("offset the top 5 up: 600 mm² at 15", !r.err && near(area(r.body), 600, 1e-6) && near(z ?? 0, 15, 1e-6), { e: r.err, a: area(r.body), z });
}
{
  // The top's front edge (y 0, z 10) to the bottom's back edge (y 20, z 0): a slanted rectangle.
  const [e1] = edgeRefs("B", (m, d) => Math.abs(d[0]) > 0.9 && near(m[1], 0, 1e-6) && near(m[2], 10, 1e-6));
  const [e2] = edgeRefs("B", (m, d) => Math.abs(d[0]) > 0.9 && near(m[1], 20, 1e-6) && near(m[2], 0, 1e-6));
  const rl = { id: "R", name: "R", type: "surface", op: "ruled", edges: [e1, e2] } as Feature;
  const r = await after([...box, rl], "R");
  check("ruled between two edges: 30 by the slant (30·√(20²+10²))", !r.err && near(area(r.body), 30 * Math.hypot(20, 10), 1e-4), { e: r.err, a: area(r.body) });
}
{
  const x = { id: "X", name: "X", type: "surface", op: "extract", faces: [top] } as Feature;
  const cutter = block("T", 10, 40, 40, [-5, -10, -10]);
  const tr = { id: "Tr", name: "Tr", type: "surface", op: "trim", body: "X", tool: "T" } as Feature;
  const r = await after([...box, x, ...cutter, tr], "X");
  check("trim: the part inside the other body cut away (600 - 5·20)", !r.err && near(area(r.body), 500, 1e-6), { e: r.err, a: area(r.body) });
  const k = await after([...box, x, ...cutter, { ...tr, keep: "inside" } as Feature], "X");
  check("…or only that part kept (5·20)", !k.err && near(area(k.body), 100, 1e-6), { e: k.err, a: area(k.body) });
}
done();
