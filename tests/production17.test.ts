// Run: npx tsx tests/production17.test.ts
// Etap 17 (production 2):
// - L109 lathe: thread passes (ISO depth, deeper each time, the last at full depth, G32 with the pitch), groove plunges
//   across its width, boring from a pilot hole (the bore read from the profile), the part's limits checked;
// - L106 print check: overhangs (and bridges) off the bed, contact on it, thin walls from the thickness, bed fit;
// - L103 faces painted: the slicers' code for a filament slot on a triangle, written in the 3MF;
// - L78 refold: a flat slab bent up along its bend lines (90°: the flange stands up, its length kept);
// - L118 tube cope template (90°: its depth the main tube's radius less …), open ends of frame lines, caps and plates;
// - L117 drawers in the cabinet, a log frame (notched logs, the cut list);
// - L116 slotted profiles (section area, the solid's volume) and ISO 15552 cylinders (sizes, forces, the solids).
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";
import { bodyProperties, regenerate } from "../src/kernel/engine";
import type { Feature, Vec2, Vec3 } from "../src/doc/types";
import { grooveMoves, insideAt, threadDepth, threadMoves, turnGcode, turnMoves, type P2 } from "../src/production/turning";
import { markColours, printCheck } from "../src/production/printCheck";
import { exportThreeMF, paintCode } from "../src/io/threemf";
import { flatSlab, refineForBends, refold } from "../src/production/refold";
import { volumeOf } from "../src/io/infill";
import { copeDXF, copeTemplate, freeEnds } from "../src/kernel/frame";
import { cabinetBoards, cabinetCutList, cabinetFault, cabinetSpec, logCutList, logFault, logFrame, logSpec } from "../src/kernel/woodGen";
import { cylinderPlan, CYLINDERS, profileSize, slotArea, slotOutline } from "../src/kernel/catalogGen";
import { check, done } from "./kit";
import { inflateRawSync } from "node:zlib";

setOC(await (opencascade as unknown as () => Promise<any>)());
const GROUND = { origin: [0, 0, 0] as Vec3, xDir: [1, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3 };
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

/** One file of a zip, as text (stored or deflated). */
function unzipEntry(z: Uint8Array, name: string): string {
  const dv = new DataView(z.buffer, z.byteOffset, z.byteLength);
  for (let i = 0; i + 30 < z.length; ) {
    if (dv.getUint32(i, true) !== 0x04034b50) break;
    const method = dv.getUint16(i + 8, true);
    const size = dv.getUint32(i + 18, true);
    const nl = dv.getUint16(i + 26, true);
    const xl = dv.getUint16(i + 28, true);
    const n = new TextDecoder().decode(z.subarray(i + 30, i + 30 + nl));
    const data = z.subarray(i + 30 + nl + xl, i + 30 + nl + xl + size);
    if (n === name) return new TextDecoder().decode(method === 8 ? inflateRawSync(data) : data);
    i += 30 + nl + xl + size;
  }
  return "";
}

// ------------------------------------------------------------------------------------------------ L109 lathe
{
  // A Ø20 shaft 40 long ([z, r] runs: the outside), z 0 at the chuck, 40 at the free end.
  const shaft: P2[][] = [[[0, 0], [0, 10], [40, 10], [40, 0]]];
  const s = { stock: 1, depth: 1, finish: 0.2, feed: 100, rpm: 800, face: false, thread: { from: 0, length: 15, pitch: 1.5, passes: 6 } };
  const plan = turnMoves(shaft, s);
  const th = plan.moves.filter((m) => m.kind === "thread");
  check("thread: 6 passes", th.length === 6, th.length);
  check("…from Z 0 to Z -15", th.every((m) => near(m.pts[0][0], 0) && near(m.pts[1][0], -15)), th.map((m) => m.pts));
  const depths = th.map((m) => 10 - m.pts[0][1]);
  check("…deeper each time", depths.every((d, i) => !i || d > depths[i - 1]), depths);
  check("…the last at the ISO depth 0.6134 × 1.5", near(depths[5], threadDepth(1.5)) && near(threadDepth(1.5), 0.9201, 1e-4), depths[5]);
  check("…the same chip each pass: depth × √(k/n)", near(depths[0], threadDepth(1.5) * Math.sqrt(1 / 6)), depths[0]);
  const g = turnGcode(plan.moves, plan.stockR, s, "M20");
  check("G-code: G32 with the pitch as the feed", /G32 Z-15 F1\.5/.test(g), g.split("\n").filter((l) => /G32/.test(l)).slice(0, 2));
  check("…approached from 2 pitches off the end", /G0 X\d+(\.\d+)? Z3\n/.test(g));
  let bad = "";
  try {
    turnMoves(shaft, { ...s, thread: { from: 30, length: 15, pitch: 1.5, passes: 4 } });
  } catch (err) {
    bad = (err as Error).message;
  }
  check("a thread past the part: said", bad === "The thread is off the part", bad);
  try {
    turnMoves([[[0, 0], [0, 0.5], [40, 0.5], [40, 0]]], { ...s, thread: { from: 0, length: 10, pitch: 1.5, passes: 4 } });
    bad = "";
  } catch (err) {
    bad = (err as Error).message;
  }
  check("a thread deeper than the part: said", bad === "The thread is deeper than the part", bad);

  const gr = grooveMoves(() => 10, -20, 5, 1.5, 2);
  check("groove 5 wide with a 2 mm tool: 3 plunges", gr.length === 3, gr.length);
  check("…its edges a tool's half in from the groove's (Z -18.5 to -21.5)", near(gr[0].pts[0][0], -18.5) && near(gr[2].pts[0][0], -21.5), gr.map((m) => m.pts[0][0]));
  check("…each down to r 8.5", gr.every((m) => near(m.pts[1][1], 8.5)), gr.map((m) => m.pts[1]));
  const withG = turnMoves(shaft, { ...s, thread: undefined, groove: { at: 20, width: 4, depth: 1, tool: 2 } });
  check("groove in the plan at 20 from the end", withG.moves.filter((m) => m.kind === "groove").every((m) => Math.abs(m.pts[0][0] + 20) <= 1 + 1e-9), withG.moves.filter((m) => m.kind === "groove").map((m) => m.pts[0][0]));
  try {
    turnMoves(shaft, { ...s, thread: undefined, groove: { at: 39, width: 4, depth: 1, tool: 2 } });
    bad = "";
  } catch (err) {
    bad = (err as Error).message;
  }
  check("a groove off the part: said", bad === "The groove is off the part", bad);

  // A tube: Ø30 outside, a Ø16 bore all through.
  const tube: P2[][] = [[[0, 8], [0, 15], [30, 15], [30, 8], [0, 8]]];
  check("insideAt: the bore r 8", near(insideAt(tube, 10), 8), insideAt(tube, 10));
  check("insideAt: a solid shaft has none", insideAt(shaft, 10) === 0, insideAt(shaft, 10));
  const bp = turnMoves(tube, { ...s, thread: undefined, pilot: 10 });
  const bores = bp.moves.filter((m) => m.kind === "bore");
  check("boring from Ø10: passes out to r 7.8, then along r 8", bores.length >= 3 && bores.slice(0, -1).every((m) => m.pts[0][1] <= 7.8 + 1e-9) && near(bores[bores.length - 1].pts[0][1], 8), bores.map((m) => m.pts[0][1]));
  const gb = turnGcode(bp.moves, bp.stockR, { ...s, thread: undefined, pilot: 10 }, "tube");
  check("…bore passes in along the axis (no rapid across)", /\(bore\)\nG0 X\d+(\.\d+)? Z2\nG1 X1[0-9]/.test(gb));
  check("threadMoves alone: a pitch is needed", (() => {
    try {
      threadMoves(10, 0, -5, 0, 3);
      return false;
    } catch {
      return true;
    }
  })());
}

// ------------------------------------------------------------------------------------------------ L106 print check
{
  // A T: a 40 × 10 × 5 top bar on a 10 × 10 × 20 post - the bar's underside hangs out (30 × 10 of bridges); the post
  // stands on the bed (10 × 10).
  const boxTris = (lo: Vec3, hi: Vec3, P: number[], F: number[]) => {
    const b = P.length / 3;
    for (let i = 0; i < 8; i++) P.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
    const q = (a: number, b2: number, c: number, d: number) => F.push(b + a, b + b2, b + c, b + a, b + c, b + d);
    q(0, 2, 3, 1);
    q(4, 5, 7, 6);
    q(0, 1, 5, 4);
    q(2, 6, 7, 3);
    q(0, 4, 6, 2);
    q(1, 3, 7, 5);
  };
  const P: number[] = [];
  const F: number[] = [];
  boxTris([-5, -5, 0], [5, 5, 20], P, F);
  boxTris([-20, -5, 20], [20, 5, 25], P, F);
  const c = printCheck({ positions: P, indices: F }, null, { lean: 45, bed: [220, 220, 250] });
  check("print check: overhang = the bar's underside (40 × 10)", near(c.overhang, 400, 1e-6), c.overhang);
  check("…all of it flat (bridges)", near(c.bridge, 400, 1e-6), c.bridge);
  check("…on the bed: the post's foot 10 × 10", near(c.contact, 100, 1e-6), c.contact);
  check("…fits the bed, as it stands", c.fits && !c.turned, c);
  check("…walls not judged without thickness", c.thinnest === null && c.thinArea === 0);
  const marks = [...c.marks].filter((x) => x & 1).length;
  check("…the underside's 2 triangles marked as overhangs", marks === 2, marks);
  // Thickness given: the bar 5 thick is thin against a 6 mm limit; nothing is against 0.8.
  const thick = new Float32Array(P.length / 3).map((_, i) => (i >= 8 ? 5 : 10));
  const t1 = printCheck({ positions: P, indices: F }, thick, { wall: 6 });
  check("thin walls: the bar's faces (5 < 6) marked", t1.thinnest === 5 && t1.thinArea > 0 && [...t1.marks].some((x) => x === 3), [t1.thinnest, t1.thinArea]);
  const t2 = printCheck({ positions: P, indices: F }, thick, { wall: 0.8 });
  check("…none against 0.8", t2.thinArea === 0, t2.thinArea);
  const tall = printCheck({ positions: P, indices: F }, null, { bed: [30, 220, 250] });
  check("too wide for a 30 mm bed, but turned a quarter it fits", tall.fits && tall.turned, tall);
  const no = printCheck({ positions: P, indices: F }, null, { bed: [30, 30, 250] });
  check("…not on a 30 × 30 bed", !no.fits, no);
  const col = markColours({ positions: P, indices: F }, c.marks);
  check("colours: a colour per corner of each triangle", col.colors.length === F.length * 3 && col.positions.length === F.length * 3, [col.colors.length, F.length]);
  // Lean 60: a 45° face leaning out does not need support at 60 (it does at 30).
  const slope = { positions: [0, 0, 5, 10, 0, 5, 10, 10, 15, 0, 10, 15, 0, 0, 0], indices: [0, 2, 1, 0, 3, 2, 4, 4, 4] };
  check("a 45° underside: support at 30°, none at 60°", printCheck(slope, null, { lean: 30 }).overhang > 0 && printCheck(slope, null, { lean: 60 }).overhang === 0);
}

// ------------------------------------------------------------------------------------------------ L103 painted faces
{
  check("paint codes: slot 1 → 4, 2 → 8, 3 → 0C, 4 → 1C", paintCode(1) === "4" && paintCode(2) === "8" && paintCode(3) === "0C" && paintCode(4) === "1C", [1, 2, 3, 4].map(paintCode));
  check("…slot 0: no paint", paintCode(0) === "");
  const positions = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]);
  const indices = new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3]);
  const blob = await exportThreeMF([{ name: "Tet", positions, indices, color: "#ff0000", slot: 1, paint: new Uint8Array([0, 2, 0, 3]) }], "t", new Blob(["ISO-10303-21;"]));
  const text = unzipEntry(new Uint8Array(await blob.arrayBuffer()), "3D/3dmodel.model");
  check("3MF: the painted triangles carry the slot (both names)", /slic3rpe:mmu_segmentation="8" paint_color="8"/.test(text) && /paint_color="0C"/.test(text), text.match(/<triangle[^>]*>/g)?.slice(0, 4));
  check("…the others none", (text.match(/paint_color=/g) ?? []).length === 2);
  check("…the slic3rpe namespace declared", /xmlns:slic3rpe=/.test(text));
}

// ------------------------------------------------------------------------------------------------ L78 refold
{
  // A strip 100 × 20 × 2, a bend line across at x = 60 (the side past it moves: away from the middle), 90° up.
  const slab = flatSlab(
    [
      [0, 0],
      [100, 0],
      [100, 20],
      [0, 20],
    ],
    [],
    2,
  );
  check("slab: closed, its volume 100 × 20 × 2", near(volumeOf(slab.positions, slab.indices), 4000, 1e-6), volumeOf(slab.positions, slab.indices));
  const holed = flatSlab(
    [
      [0, 0],
      [100, 0],
      [100, 20],
      [0, 20],
    ],
    [
      [
        [20, 5],
        [30, 5],
        [30, 15],
        [20, 15],
      ],
    ],
    2,
  );
  check("…with a 10 × 10 hole: 3800", near(volumeOf(holed.positions, holed.indices), 3800, 1e-6), volumeOf(holed.positions, holed.indices));
  const allowance = (Math.PI / 2) * (2 + 0.44 * 2);
  const fine = refineForBends(slab, [{ a: [60, 0], b: [60, 20], angle: 90, up: true, allowance }], 0.4);
  check("refined only across the strip: few triangles (under 10000)", fine.indices.length / 3 < 10000, fine.indices.length / 3);
  check("…closed still (the volume the same)", near(volumeOf(fine.positions, fine.indices), 4000, 1e-6), volumeOf(fine.positions, fine.indices));
  const bent = refold(fine, [{ a: [60, 0], b: [60, 20], angle: 90, up: true, allowance }], 2, 0.44);
  let hiZ = -Infinity;
  let hiX = -Infinity;
  for (let i = 0; i < bent.positions.length; i += 3) ((hiZ = Math.max(hiZ, bent.positions[i + 2])), (hiX = Math.max(hiX, bent.positions[i])));
  // The flange: 40 − allowance/2 past the strip, standing up from where the arc ends.
  const R = allowance / (Math.PI / 2);
  const flange = 40 - allowance / 2;
  check("refold 90° up: the flange stands up (top at about R + flange)", Math.abs(hiZ - (R - 0.44 * 2 + 2 + flange) + 2 - 2) < 1.5, [hiZ, R, flange]);
  check("…and goes no further out than the arc (x ≤ 60 − a/2 + R + 2)", hiX <= 60 - allowance / 2 + R + 2 + 1e-6 && hiX > 60, [hiX]);
  check("…the volume kept (within 2%)", Math.abs(volumeOf(bent.positions, bent.indices) - 4000) / 4000 < 0.02, volumeOf(bent.positions, bent.indices));
  const flat0 = refold(fine, [{ a: [60, 0], b: [60, 20], angle: 0, up: true, allowance }], 2, 0.44);
  check("0°: nothing moves", flat0.positions.every((v, i) => v === fine.positions[i]));
  const down = refold(fine, [{ a: [60, 0], b: [60, 20], angle: 90, up: false, allowance }], 2, 0.44);
  check("90° down: the flange hangs below", Math.min(...down.positions.filter((_, i) => i % 3 === 2)) < -30);
  // Two bends (a U): both flanges up.
  const uBends = [
    { a: [30, 0] as Vec2, b: [30, 20] as Vec2, angle: 90, up: true, allowance },
    { a: [90, 0] as Vec2, b: [90, 20] as Vec2, angle: 90, up: true, allowance },
  ];
  const two = refold(refineForBends(flatSlab([[0, 0], [120, 0], [120, 20], [0, 20]], [], 2), uBends, 0.4), uBends, 2, 0.44);
  const zs = two.positions.filter((_, i) => i % 3 === 2);
  const xs = two.positions.filter((_, i) => i % 3 === 0);
  check("a U: both flanges up, the width between them kept", Math.max(...zs) > 20 && Math.min(...xs) > 20 && Math.max(...xs) < 100, [Math.max(...zs), Math.min(...xs), Math.max(...xs)]);
}

// ------------------------------------------------------------------------------------------------ L118 frames
{
  // 90°, same size: the classic saddle - depth R (r = R: from the point nearest the axis round to the side: R).
  const t = copeTemplate(10, 10, 90);
  const depth = Math.max(...t.map((p) => p[1]));
  check("cope Ø20 on Ø20 at 90°: 10 deep, 2π·10 round", near(depth, 10, 1e-9) && near(t[t.length - 1][0], 2 * Math.PI * 10, 1e-9), [depth, t[t.length - 1][0]]);
  const t2 = copeTemplate(10, 20, 90);
  check("…Ø20 on Ø40: 20 − √(400 − 100) deep", near(Math.max(...t2.map((p) => p[1])), 20 - Math.sqrt(300), 1e-9));
  const t3 = copeTemplate(10, 20, 45);
  check("…at 45°: deeper than at 90°", Math.max(...t3.map((p) => p[1])) > Math.max(...t2.map((p) => p[1])) + 10);
  const dxf = copeDXF(t, 10, 10, 90);
  check("cope DXF: the curve, the marks, a note, EOF", /LWPOLYLINE/.test(dxf) && /MARKS/.test(dxf) && /WRAP 62\.8319 MM ROUND/.test(dxf) && dxf.trim().endsWith("EOF"));
  let bad = "";
  try {
    copeTemplate(20, 10, 90);
  } catch (err) {
    bad = (err as Error).message;
  }
  check("a tube bigger than the one it meets: said", /no bigger/.test(bad), bad);
  const segs: [Vec2, Vec2][] = [
    [[0, 0], [100, 0]],
    [[100, 0], [100, 80]],
    [[50, 0], [50, 60]],
  ];
  const fe = freeEnds(segs);
  check("open ends: the L's two far ends and the T's top (its foot on the first line is not)", JSON.stringify(fe) === JSON.stringify([[true, false], [false, true], [false, true]]), fe);

  // A frame on two lines meeting at a corner: caps on the two open ends; then plates.
  const sk = { id: "fs", name: "S", type: "sketch", plane: GROUND, entities: [{ id: "l1", kind: "line", a: [0, 0], b: [200, 0] }, { id: "l2", kind: "line", a: [200, 0], b: [200, 150] }] } as unknown as Feature;
  const fr = (extra: Record<string, unknown>) => ({ id: "fr", name: "Frame", type: "frame", sketch: "fs", lines: ["l1", "l2"], profile: { shape: "square", w: 30, h: 30, t: 0 }, corner: "mitre", ...extra }) as unknown as Feature;
  const r0 = await regenerate([sk, fr({})]);
  const r1 = await regenerate([sk, fr({ ends: "cap", endThick: 3 })]);
  check("caps: two more bodies", r1.errors.length === 0 && r1.bodies.length === r0.bodies.length + 2, [r0.bodies.length, r1.bodies.length, r1.errors]);
  const p1 = await bodyProperties([sk, fr({ ends: "cap", endThick: 3 })]);
  const caps = p1.filter((b) => /^fr:[34]$/.test(b.id));
  check("…each 30 × 30 × 3", caps.length === 2 && caps.every((b) => near(b.volume, 2700, 1)), caps.map((b) => b.volume));
  const capA = caps.find((b) => b.box[0][0] < -1);
  check("…the first on the line's start (x −3 to 0)", !!capA && near(capA.box[0][0], -3, 1e-3) && near(capA.box[1][0], 0, 1e-3), capA?.box);
  const p2 = await bodyProperties([sk, fr({ ends: "plate", endThick: 6, plateMargin: 15, plateHole: 9 })]);
  const plates = p2.filter((b) => /^fr:[34]$/.test(b.id));
  check("plates: 60 × 60 × 6 less four Ø9 holes", plates.length === 2 && plates.every((b) => near(b.volume, 60 * 60 * 6 - 4 * Math.PI * 4.5 * 4.5 * 6, 1)), plates.map((b) => b.volume));
}

// ------------------------------------------------------------------------------------------------ L117 wood
{
  const spec = cabinetSpec({ doors: 0, shelves: 0, drawers: 3 });
  check("cabinet with 3 drawers: valid", cabinetFault(spec) === null, cabinetFault(spec));
  const boards = cabinetBoards(spec);
  const fronts = boards.filter((b) => / front$/.test(b.name) && !/box/.test(b.name));
  check("…3 fronts, one above another, the gap between", fronts.length === 3 && fronts.every((f, i) => !i || near(f.lo[2] - fronts[i - 1].hi[2], 2)), fronts.map((f) => [f.lo[2], f.hi[2]]));
  check("…each box: 5 boards (sides, front, back, bottom)", boards.filter((b) => /^Drawer 1 /.test(b.name)).length === 6, boards.filter((b) => /^Drawer 1 /.test(b.name)).map((b) => b.name));
  const side = boards.find((b) => b.name === "Drawer 1 left side")!;
  check("…the box 12.5 in from the carcass side (the slide)", near(side.lo[0], -300 + 18 + 12.5), side.lo);
  check("…the box within the depth, behind the front", side.lo[1] >= 0 && side.hi[1] <= 560 - 3, side);
  check("doors and drawers together: said", cabinetFault({ ...spec, doors: 2 }) === "Doors or drawers, not both");
  check("too many drawers for the height: said", cabinetFault({ ...spec, drawers: 10, height: 300 }) !== null);
  const list = cabinetCutList(boards);
  check("cut list counts the alike boards (6 drawer sides)", list.some((c) => c.count >= 6), list.map((c) => c.count));

  const ls = logSpec({ width: 3000, deep: 2400, diameter: 200, count: 6, length: 250, depth: 0.5 });
  check("log frame: valid", logFault(ls) === null);
  const logs = logFrame(ls);
  check("…2 logs a course", logs.length === 12, logs.length);
  check("…courses half a log apart, X then Y", near(logs[2].at[2] - logs[0].at[2], 100) && logs[0].axis === "x" && logs[2].axis === "y");
  check("…each 2 × 250 past the corners", near(logs[0].length, 3500) && near(logs[2].length, 2900));
  const lc = logCutList(logs);
  check("…cut list: 6 × 3500 and 6 × 2900", lc.length === 2 && lc.every((c) => c.count === 6), lc);
  check("thick logs on a small frame: said", logFault({ ...ls, width: 250 }) !== null);
  const lf = { id: "lf", name: "Logs", type: "generator", kind: "logFrame", width: 1000, deep: 800, diameter: 100, count: 3, length: 100, depth: 0.5, plane: GROUND } as unknown as Feature;
  const pl = await bodyProperties([lf]);
  check("log frame built: 6 logs", pl.length === 6, pl.map((b) => b.id));
  const plain = Math.PI * 50 * 50 * 1200;
  const first = pl.find((b) => b.id === "lf")!;
  const upper = pl.find((b) => b.id === "lf:3")!;
  check("…the bottom logs whole, those above notched", near(first.volume, plain, plain * 1e-3) && upper.volume < Math.PI * 50 * 50 * 1000 - 1000, [first.volume, upper.volume]);
  const cab = { id: "cb", name: "Cabinet", type: "generator", kind: "cabinet", width: 600, height: 720, deep: 560, thick: 18, back: 3, plinth: 100, toe: 50, shelves: 0, doors: 0, gap: 2, drawers: 2, slide: 12.5, plane: GROUND } as unknown as Feature;
  const rc = await regenerate([cab]);
  check("cabinet with drawers built: a body a board", rc.errors.length === 0 && rc.bodies.length === cabinetBoards(cabinetSpec(cab as never)).length, [rc.bodies.length, rc.errors]);
}

// ------------------------------------------------------------------------------------------------ L116 catalogue
{
  check("2040: the 20 series, 1 × 2 cells", profileSize("2040").ny === 2 && profileSize("2040").series.cell === 20);
  const o = slotOutline("2020");
  check("2020 outline: 4 corners + 4 slots × 8 points, one bore", o.outer.length === 36 && o.bores.length === 1, o.outer.length);
  const a = slotArea("2020");
  check("2020 section: between 150 and 250 mm² (the slots taken out)", a > 150 && a < 250, a);
  check("4080 twice 4040 and a bit less than (two cells share a side without slots)", slotArea("4080") > 1.9 * slotArea("4040"), [slotArea("4040"), slotArea("4080")]);
  const sp = { id: "sp", name: "Profile", type: "generator", kind: "slotProfile", profile: "3030", length: 200, plane: GROUND } as unknown as Feature;
  const pp = await bodyProperties([sp]);
  check("3030 × 200 built: volume = section × length", pp.length === 1 && near(pp[0].volume, slotArea("3030") * 200, 2), [pp[0]?.volume, slotArea("3030") * 200]);
  check("…30 × 30 × 200", near(pp[0].box[1][0] - pp[0].box[0][0], 30, 1e-3) && near(pp[0].box[1][2] - pp[0].box[0][2], 200, 1e-3), pp[0].box);

  check("ISO 15552: six bores 32-100", CYLINDERS.map((c) => c.bore).join() === "32,40,50,63,80,100");
  const c = cylinderPlan(50, 200, 0.5, 6);
  check("Ø50 × 200: 306 long, rod out 37 + 100", c.tube === 306 && near(c.rodTo, 306 + 37 + 100), c);
  check("…at 6 bar: pushes 1178 N, pulls 990 N", c.push === 1178 && c.pull === 990, [c.push, c.pull]);
  let bad = "";
  try {
    cylinderPlan(45, 100, 0);
  } catch (err) {
    bad = (err as Error).message;
  }
  check("a bore not in the series: said", /No ISO 15552 cylinder of bore 45/.test(bad), bad);
  const ac = { id: "ac", name: "Cylinder", type: "generator", kind: "airCylinder", bore: 32, stroke: 100, extend: 1, pressure: 6, plane: GROUND } as unknown as Feature;
  const pa = await bodyProperties([ac]);
  const tubeB = pa.find((b) => b.id === "ac");
  const rod = pa.find((b) => b.id === "ac:2");
  check("cylinder built: the tube 45 square, 194 long", !!tubeB && near(tubeB.box[1][0] - tubeB.box[0][0], 45, 1e-3) && near(tubeB.box[1][2], 194, 1e-3), tubeB?.box);
  check("…the rod all the way out: to 194 + 26 + 100", !!rod && near(rod.box[1][2], 320, 1e-3), rod?.box);
}

done();
