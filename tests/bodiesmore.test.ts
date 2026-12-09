// Run: npx tsx tests/bodiesmore.test.ts
// The newer body tools: thin walls, and the others added with them.
import { after, block, check, circle, cylinder, done, extrude, near, rect, sketch, volume, XY, XZ } from "./kit";
import { edgeRefs, faceRef } from "./grid";
import type { Feature } from "../src/doc/types";

// --- Thin: an extrude that is only a wall round its shape.
{
  const sq = sketch("s", XY(), [rect("r", 0, 0, 20, 20)]);
  for (const [side, want] of [["in", (400 - 256) * 10], ["out", (576 - 400) * 10], ["mid", (484 - 324) * 10]] as const) {
    const { body, err } = await after([sq, extrude("E", sq, 10, "new", { thin: 2, thinSide: side })], "E");
    check(`a 20 x 20 square, 10 up, a 2 mm wall ${side}side: volume ${want}`, !err && near(volume(body), want, 1e-3), { err, v: volume(body) });
  }
  const c = sketch("c", XY(), [circle("k", 0, 0, 10)]);
  const tube = await after([c, extrude("T", c, 30, "new", { thin: 1 })], "T");
  check("a circle r10, 30 up, 1 mm wall: a tube (π(100-81)·30)", !tube.err && near(volume(tube.body), Math.PI * 19 * 30, 0.05), { e: tube.err, v: volume(tube.body) });
  const thick = await after([c, extrude("T", c, 30, "new", { thin: 50 })], "T");
  check("a wall thicker than the shape: the shape whole", !thick.err && near(volume(thick.body), Math.PI * 100 * 30, 0.5), { e: thick.err, v: volume(thick.body) });
}

// --- Thin revolve: a cup turned from a rectangle beside the axis.
{
  const s = sketch("s", XZ(), [rect("r", 5, 0, 15, 10)]);
  const rev: Feature = { id: "R", name: "R", type: "revolve", source: (extrude("x", s, 1) as any).source, axis: { origin: [0, 0, 0], dir: [0, 0, 1] }, angle: 360, mode: "new", thin: 1 } as Feature;
  const { body, err } = await after([s, rev], "R");
  // Ring 1 mm wall inside a 10 x 10 square: section 100 - 64 = 36 mm², centroid at r = 10: volume 2π·10·36.
  check("revolved thin: a hollow ring (2π·10·36)", !err && near(volume(body), 2 * Math.PI * 10 * 36, 0.5), { err, v: volume(body) });
}
// --- Full round: a rib's top rounded away whole, radius half its width.
{
  const rib = block("B", 40, 4, 10);
  await after(rib, "B");
  const top = edgeRefs("B", (m) => Math.abs(m[2] - 10) < 1e-6);
  const fr = { id: "F", name: "F", type: "fillet", edges: top, radius: 1, full: true } as Feature;
  const { body, err } = await after([...rib, fr], "B");
  check("a 4 mm rib's top made one half round (40·(4·8 + π·2²/2))", !err && near(volume(body), 40 * (32 + 2 * Math.PI), 0.05), { err, v: volume(body) });
  // Only the two long edges taken, though the whole outline of the top was picked: the ends stay flat.
  const flatEnds = (body as any).faces.filter((x: any) => x.geomType === "PLANE").length;
  check("…its two ends and its sides and floor still flat faces", flatEnds >= 5, flatEnds);
  const wide = block("W", 40, 10, 10);
  await after(wide, "W");
  const fr2 = { id: "F", name: "F", type: "fillet", edges: edgeRefs("W", (m) => Math.abs(m[2] - 10) < 1e-6), radius: 1, full: true } as Feature;
  const r2 = await after([...wide, fr2], "W");
  check("a 10 mm wall: radius 5 follows its width", !r2.err && near(volume(r2.body), 40 * (10 * 5 + (Math.PI * 25) / 2), 0.1), { e: r2.err, v: volume(r2.body) });
}
// --- 13: a shell with walls of another thickness -------------------------------
{
  const box = block("B", 20, 20, 20);
  await after(box, "B");
  const top = faceRef("B", (n) => n[2] > 0.9);
  const bottom = faceRef("B", (n) => n[2] < -0.9);
  const side = faceRef("B", (n) => n[0] > 0.9);
  const plain = { id: "S", name: "S", type: "shell", body: "B", faces: [top], thickness: 2 } as Feature;
  const p = await after([...box, plain], "B");
  const v0 = 8000 - 16 * 16 * 18;
  check("shell: plain walls 2", !p.err && near(volume(p.body), v0, 0.01), { e: p.err, v: volume(p.body) });
  const thick = { ...plain, other: { faces: [bottom], thickness: 5 } } as Feature;
  const a = await after([...box, thick], "B");
  check("shell: the floor 5 thick", !a.err && near(volume(a.body), v0 + 16 * 16 * 3, 0.01), { e: a.err, v: volume(a.body) });
  const thin = { ...plain, other: { faces: [side], thickness: 1 } } as Feature;
  const b = await after([...box, thin], "B");
  // The right wall thinned from 2 to 1 where it faces the hollow: 16 wide (y) by 18 high (z, above the floor).
  check("shell: one side 1 thick", !b.err && near(volume(b.body), v0 - 16 * 18 * 1, 0.01), { e: b.err, v: volume(b.body) });
}
// --- 14: a cosmetic thread: drawn, the body left as it is ----------------------
{
  const rod = cylinder("R", 5, 20);
  await after(rod, "R");
  const wall = faceRef("R", (n) => Math.abs(n[2]) < 0.1);
  const th = { id: "T", name: "T", type: "thread", face: wall, pitch: 1.5, round: { r: 5, hole: false }, cosmetic: true } as Feature;
  const a = await after([...rod, th], "R");
  check("cosmetic thread: the rod not cut", !a.err && near(volume(a.body), Math.PI * 25 * 20, 0.01), { e: a.err, v: volume(a.body) });
  const m = a.r.marks?.find((x) => x.step === "T");
  const segs = m?.segs ?? new Float32Array();
  let rmin = Infinity, rmax = 0, zmin = Infinity, zmax = -Infinity;
  for (let i = 0; i < segs.length; i += 3) {
    const r = Math.hypot(segs[i], segs[i + 1]);
    rmin = Math.min(rmin, r); rmax = Math.max(rmax, r);
    zmin = Math.min(zmin, segs[i + 2]); zmax = Math.max(zmax, segs[i + 2]);
  }
  check("…its line wound just outside the face, end to end", !!m && rmin > 5 && rmax < 5.1 && near(zmin, 0, 1e-6) && near(zmax, 20, 1e-6), { rmin, rmax, zmin, zmax });
  // 20 / 1.5 turns, 24 pieces a turn.
  check("…a pitch per turn", segs.length / 6 === Math.ceil((20 / 1.5) * 24), segs.length / 6);
  const off = await after([...rod, { ...th, suppressed: true } as Feature], "R");
  check("…suppressed: nothing drawn", !off.r.marks?.length, off.r.marks?.length);
}
done();
