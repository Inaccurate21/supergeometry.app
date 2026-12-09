// Sheet metal: flanges (bent up, down, a hem, cut short with reliefs, side by side, one on another) and the flat
// pattern: its size from the K-factor, its bend lines, a sheet that is not one refused.
import { after, block, check, circle, done, extrude, near, sketch, volume, XY } from "./kit";
import { edgeRefs } from "./grid";
import { query } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";
import type { FlatPattern } from "../src/kernel/sheetMetal";
import { flatEntities, flatToDXF, bendRows } from "../src/io/flatDxf";

const T = 2;
const plate = () => block("P", 100, 50, T);
const flange = (id: string, edges: unknown[], extra: Record<string, unknown> = {}): Feature => ({ id, name: id, type: "flange", edges, angle: 90, length: 20, radius: 2, kFactor: 0.44, ...extra }) as Feature;
const ba = (deg: number, r: number, k: number) => ((deg * Math.PI) / 180) * (r + k * T);

// One flange up off the long plate's end.
{
  const fs = plate();
  await after(fs, "P");
  const edge = edgeRefs("P", (m) => near(m[0], 100, 1e-6) && near(m[2], T, 1e-6));
  const all = [...fs, flange("F", edge)];
  const r = await after(all, "P");
  check("flange: built", !r.err, r.err);
  const bend = (Math.PI / 4) * ((2 + T) ** 2 - 2 ** 2) * 50;
  check("…its volume: plate + bend + straight", near(volume(r.body), 100 * 50 * T + bend + 20 * 50 * T, 0.5), volume(r.body));
  const bb = r.body!.boundingBox.bounds;
  check("…it rises to the top of the flange (bend radius + length)", near(bb[1][2], T + 2 + 20, 1e-3) && near(bb[1][0], 100 + 2 + T, 1e-3), bb);
  const flat = (await query(all, "flat", { body: "P" })) as FlatPattern;
  check("flat: one outline, one bend", flat.loops.length === 1 && flat.bends.length === 1, { loops: flat.loops.length, bends: flat.bends.length });
  const want = 100 + ba(90, 2, 0.44) + 20;
  check("…as long as plate + bend allowance + flange", near(Math.max(...flat.size), want, 1e-3), { size: flat.size, want });
  check("…as wide as the plate", near(Math.min(...flat.size), 50, 1e-3), flat.size);
  check("…thickness read off the sheet", near(flat.thickness, T, 1e-6), flat.thickness);
  const b = flat.bends[0];
  check("…the bend: 90°, inside R2, up, 50 long", near(b.angle, 90, 1e-3) && near(b.radius, 2, 1e-4) && b.up && near(Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), 50, 1e-3), b);
  const k5 = (await query(all, "flat", { body: "P", k: 0.5 })) as FlatPattern;
  check("…K 0.5 lays it longer by the difference", near(Math.max(...k5.size) - Math.max(...flat.size), ba(90, 2, 0.5) - ba(90, 2, 0.44), 1e-4), k5.size);
  check("…area × thickness ≈ volume", Math.abs(flat.area * T - volume(r.body)) < volume(r.body) * 0.01, { a: flat.area * T, v: volume(r.body) });
}

// Down, a hem, cut short with reliefs.
{
  const fs = plate();
  await after(fs, "P");
  const edge = edgeRefs("P", (m) => near(m[0], 100, 1e-6) && near(m[2], T, 1e-6));
  const down = await after([...fs, flange("F", edge, { flip: true })], "P");
  const bb = down.body?.boundingBox.bounds;
  check("bent down: goes below the plate", !down.err && near(bb![0][2], -2 - 20, 1e-3), down.err ?? bb);
  const hem = [...fs, flange("H", edge, { angle: 180, length: 10, radius: 1 })];
  const h = await after(hem, "P");
  const hb = h.body?.boundingBox.bounds;
  check("hem: folded back over the plate", !h.err && near(hb![1][2], 2 * T + 2 * 1, 1e-3) && near(hb![1][0], 100 + 1 + T, 1e-3), h.err ?? hb);
  const hf = (await query(hem, "flat", { body: "P" })) as FlatPattern;
  check("…flat: plate + 180° allowance + 10", near(Math.max(...hf.size), 100 + ba(180, 1, 0.44) + 10, 1e-3) && near(hf.bends[0].angle, 180, 1e-3), hf.size);
  const short = [...fs, flange("S", edge, { inset: 10, relief: 3 })];
  const s = await after(short, "P");
  const reliefs = 2 * 3 * (2 + T) * T;
  const bend = (Math.PI / 4) * ((2 + T) ** 2 - 2 ** 2) * 30;
  // (Round holes in it come out as circles.)
  check("cut short 10 each end with 3 wide reliefs", !s.err && near(volume(s.body), 100 * 50 * T - reliefs + bend + 20 * 30 * T, 0.5), s.err ?? volume(s.body));
  const sf = (await query(short, "flat", { body: "P" })) as FlatPattern;
  let n = 0;
  const ents = flatEntities(sf, () => `x${n++}`);
  check("…as a sketch: straight lines only, 12 of them (4 + two notches)", ents.outline.every((e) => e.kind === "line") && ents.outline.length === 12, ents.outline.map((e) => e.kind));
  check("…and one bend line (construction)", ents.bends.length === 1 && ents.bends[0].construction === true, ents.bends);
  const dxf = flatToDXF(sf, "Part");
  check("…DXF: cut lines, a dashed bend line, the bend table", (dxf.match(/\nLINE\n8\nCUT/g) ?? []).length === 12 && /BEND_DOWN\n6\nDASHED/.test(dxf) && /K-FACTOR 0.44/.test(dxf) && /B1 +DOWN +90°/.test(dxf), dxf.slice(-600));
  check("…table rows", JSON.stringify(bendRows(sf)) === JSON.stringify([["1", "DOWN", "90°", "R2", "4.52"]]), bendRows(sf));
  check("…flat: the notches in the outline, the bend 30 long", sf.loops.length === 1 && near(Math.hypot(sf.bends[0].b[0] - sf.bends[0].a[0], sf.bends[0].b[1] - sf.bends[0].a[1]), 30, 1e-3), sf.bends);
}

// Two edges side by side, then a flange on the flange.
{
  const fs = plate();
  await after(fs, "P");
  const edges = edgeRefs("P", (m) => near(m[2], T, 1e-6) && (near(m[0], 100, 1e-6) || near(m[1], 50, 1e-6)));
  const two = [...fs, flange("F", edges)];
  const r = await after(two, "P");
  check("two flanges at once (open corner)", !r.err && edges.length === 2, r.err ?? edges.length);
  const f2 = (await query(two, "flat", { body: "P" })) as FlatPattern;
  check("…flat: two bends, one outline", f2.bends.length === 2 && f2.loops.length === 1, { b: f2.bends.length, l: f2.loops.length });
  check("…both ways longer by allowance + 20", near(f2.size[0], 100 + ba(90, 2, 0.44) + 20, 1e-3) && near(f2.size[1], 50 + ba(90, 2, 0.44) + 20, 1e-3), f2.size);
  // On the first flange's top edge, bent back in over the plate.
  const top = edgeRefs("P", (m) => near(m[2], T + 2 + 20, 1e-6) && near(m[0], 100 + 2, 1e-6));
  const chain = [...fs, flange("F", [edges.find((e) => near(e.mid[0], 100, 1e-6))!]), flange("G", top, { length: 10 })];
  const c = await after(chain, "P");
  check("flange on a flange", !c.err && top.length === 1, c.err ?? top.length);
  const cf = (await query(chain, "flat", { body: "P" })) as FlatPattern;
  check("…flat: two bends in a row", cf.bends.length === 2 && near(Math.max(...cf.size), 100 + 2 * ba(90, 2, 0.44) + 20 + 10, 1e-3), { s: cf.size, b: cf.bends.map((b) => b.up) });
}

// A round hole in the plate and one in the flange: circles in the flat.
{
  const fs = plate();
  await after(fs, "P");
  const edge = edgeRefs("P", (m) => near(m[0], 100, 1e-6) && near(m[2], T, 1e-6));
  const hs = sketch("HS", XY(-1), [circle("c1", 50, 25, 5)]);
  const holed = [...fs, flange("F", edge), hs, extrude("H", hs, 10, "cut")];
  const r = await after(holed, "P");
  check("a hole through the plate", !r.err, r.err);
  const fl = (await query(holed, "flat", { body: "P" })) as FlatPattern;
  let n = 0;
  const ents = flatEntities(fl, () => `h${n++}`);
  const circles = ents.outline.filter((e) => e.kind === "circle");
  check("…flat: two loops, the hole a circle r5", fl.loops.length === 2 && circles.length === 1 && near((circles[0] as any).radius, 5, 1e-3), { loops: fl.loops.length, kinds: ents.outline.map((e) => e.kind) });
  check("…its area takes the hole off", near(fl.area, (100 + ba(90, 2, 0.44) + 20) * 50 - Math.PI * 25, 2), fl.area);
}

// Not sheet: refused clearly.
{
  const cube = block("C", 20, 20, 20);
  await after(cube, "C");
  const bad = await after([...cube, flange("F", edgeRefs("C", (m) => near(m[2], 20, 1e-6)).slice(0, 1))], "C");
  check("a flange on a block's edge: works as a 20 thick plate", !bad.err, bad.err);
  let msg = "";
  try {
    const step = [...block("A", 40, 40, 10), ...block("B", 20, 20, 10, [0, 0, 10]).map((f) => (f.type === "extrude" ? { ...f, mode: "join" } : f)) as Feature[]];
    await after(step, "A");
    await query(step, "flat", { body: "A" });
  } catch (e) {
    msg = String(e);
  }
  check("a stepped block can't be laid flat", /not one sheet|not a sheet/.test(msg), msg);
  let msg2 = "";
  const fs = plate();
  await after(fs, "P");
  try {
    await after([...fs, flange("F", edgeRefs("P", (m) => near(m[0], 100, 1e-6) && near(m[2], T, 1e-6)), { radius: 0 })], "P").then((r) => (msg2 = r.err ?? ""));
  } catch (e) {
    msg2 = String(e);
  }
  check("radius 0 refused", /radius/.test(msg2), msg2);
}

done();
