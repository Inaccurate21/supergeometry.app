// Run: npx tsx tests/sheet7.test.ts
// Etap 7 (sheet and plastics): a bead pressed in (the sheet raised, hollow under it), press-in hardware (the hole,
// the part), perforation (a grid of holes clear of the edges), a flange along a chain of edges (mitred round a rim),
// a flange corner closed, rest (a body cut for a part with a clearance), the bend table's numbers.
import { after, block, check, done, line, near, sketch, volume, XY } from "./kit";
import { edgeRefs, faceRef } from "./grid";
import { bodies } from "./kit";
import { beadCircle, bendNumbers, flangeSectionArea, holeArea, perforateCentres, pressSize } from "../src/kernel/sheetPlus";
import type { Feature } from "../src/doc/types";

const T = 2;
const plate = () => block("P", 100, 60, T);
const box = (id: string) => {
  const s = bodies().get(id)!;
  return s.boundingBox.bounds as [[number, number, number], [number, number, number]];
};

// The bead's circle: 10 wide, 2 high → r = (25 + 4)/4 = 7.25.
{
  const c = beadCircle(10, 2);
  check("bead round: 10 wide, 2 high → radius 7.25, centre 5.25 under the face", near(c.r, 7.25) && near(c.drop, 5.25), c);
}

// A bead along a line across the plate's top.
{
  await after(plate(), "P");
  const top = faceRef("P", (n) => n[2] > 0.9);
  const v0 = volume(bodies().get("P"));
  const sk = sketch("BS", XY(T), [line("l", [20, 30], [80, 30])]);
  const f = { id: "BD", name: "BD", type: "bead", face: top, paths: [{ kind: "sketch", sketch: "BS", entities: ["l"] }], width: 10, height: 2 } as unknown as Feature;
  const r = await after([...plate(), sk, f], "P");
  const [lo, hi] = box("P");
  const v = volume(bodies().get("P"));
  check("bead: built", !r.err, r.err);
  check("…the sheet stands 2 higher there", near(hi[2], T + 2, 1e-3), hi);
  // (The ridge on top and the hollow under it are the same round, t apart: the sheet keeps its volume.)
  check("…and its underside is pressed up as much (the volume kept: the sheet no thicker)", Math.abs(v - v0) < 1e-3 && near(lo[2], 0, 1e-6), { v, v0 });
  const under = bodies().get("P")!.faces.filter((x: any) => x.geomType !== "PLANE" && (x.center.toTuple()[2] as number) < T);
  check("…a hollow under it (round faces below the top)", under.length > 0, under.length);
}

// Press-in nut M3 and a stud at two points.
{
  await after(plate(), "P");
  const top = faceRef("P", (n) => n[2] > 0.9);
  const v0 = volume(bodies().get("P"));
  const f = { id: "PI", name: "PI", type: "pressIn", face: top, at: [20, 20, T], kind: "nut", size: "M3", length: 0, more: [[70, 40, T]] } as unknown as Feature;
  const r = await after([...plate(), f], "P");
  const s = pressSize("M3")!;
  const hole = Math.PI * (s.hole / 2) ** 2 * T;
  check("press-in nuts: built", !r.err, r.err);
  check("…two mounting holes in the sheet", near(v0 - volume(bodies().get("P")), 2 * hole, 1e-2), v0 - volume(bodies().get("P")));
  const n1 = bodies().get("PI");
  const n2 = bodies().get("PI:2");
  const want = Math.PI * ((s.body / 2) ** 2 * s.height + (s.hole / 2) ** 2 * T - (s.thread / 2) ** 2 * (s.height + T));
  check("…a nut body each: its body above, its shank in the hole, the thread through", !!n1 && !!n2 && near(volume(n1), want, 0.05), { got: volume(n1), want });
  const thin = await after([...block("P", 100, 60, 0.5), { ...f, face: { ...top, center: [50, 30, 0.5] }, at: [20, 20, 0.5] } as Feature], "P");
  check("…on a sheet too thin for it: said", /at least 0.8 mm/.test(thin.err ?? ""), thin.err);
}

// Perforation: round holes 5 on a 10 pitch, 5 margin.
{
  const loops = [[[0, 0], [100, 0], [100, 60], [0, 60]] as [number, number][]];
  const c = perforateCentres(loops, { shape: "round", size: 5, pitch: 10, stagger: false, margin: 5 });
  check("perforation (flat): only holes 2.5 + 5 clear of each edge", c.length > 0 && c.every(([x, y]) => x >= 7.5 - 1e-9 && x <= 92.5 + 1e-9 && y >= 7.5 - 1e-9 && y <= 52.5 + 1e-9), c.length);
  check("…a grid 10 apart: 9 × 5 of them", c.length === 9 * 5, c.length);
  const st = perforateCentres(loops, { shape: "hex", size: 6, pitch: 10, stagger: true, margin: 3 });
  const rows = new Set(st.map((p) => p[1].toFixed(3)));
  check("staggered: rows 10·√3/2 apart", rows.size >= 3 && [...rows].map(Number).sort((a, b) => a - b).every((y, i, a) => !i || near(y - a[i - 1], 5 * Math.sqrt(3), 2e-3)), [...rows]);
  await after(plate(), "P");
  const top = faceRef("P", (n) => n[2] > 0.9);
  const v0 = volume(bodies().get("P"));
  const f = { id: "PF", name: "PF", type: "perforate", face: top, shape: "round", size: 5, pitch: 10, stagger: false, margin: 5 } as unknown as Feature;
  const r = await after([...plate(), f], "P");
  const gone = v0 - volume(bodies().get("P"));
  check("perforation on the plate: 45 holes cut through", !r.err && near(gone, 45 * holeArea({ shape: "round", size: 5, pitch: 10, stagger: false, margin: 5 }) * T, 0.5), { err: r.err, gone });
  const sq = await after([...plate(), { ...f, id: "PF2", shape: "square", size: 4, pitch: 8 } as Feature], "P");
  check("…square holes: built", !sq.err, sq.err);
}

// A flange along the top rim's four edges: one body, mitred round.
{
  await after(plate(), "P");
  const rim = edgeRefs("P", (m) => Math.abs(m[2] - T) < 1e-6);
  check("the plate's top rim: 4 edges", rim.length === 4, rim.length);
  const f = { id: "PFL", name: "PFL", type: "pathFlange", edges: rim, angle: 90, length: 15, radius: 1 } as unknown as Feature;
  const r = await after([...plate(), f], "P");
  const v0 = 100 * 60 * T;
  const v = volume(bodies().get("P"));
  const per = 2 * (100 + 60);
  const A = flangeSectionArea(T, 1, 90, 15);
  const [lo, hi] = box("P");
  check("flange along the rim: built, one solid", !r.err && bodies().get("P")!.solids?.length !== 0, r.err);
  check("…its legs stand up round all four sides", near(hi[2], T + 1 + 15, 0.05) && hi[0] > 100 + 1 && lo[0] < -1, { lo, hi });
  check("…about the rim's length × its section on (mitred corners)", Math.abs(v - v0 - per * A) < per * A * 0.15, { add: v - v0, want: per * A });
}

// Two 90° flanges on edges meeting at a corner: closed, the corner's legs meet.
{
  await after(plate(), "P");
  const two = edgeRefs("P", (m, d) => Math.abs(m[2] - T) < 1e-6 && ((Math.abs(m[1]) < 1e-6 && Math.abs(d[0]) > 0.9) || (Math.abs(m[0] - 100) < 1e-6 && Math.abs(d[1]) > 0.9)));
  const base = { id: "FL", name: "FL", type: "flange", edges: two, angle: 90, length: 15, radius: 1 } as unknown as Feature;
  const open = await after([...plate(), base], "P");
  const vOpen = volume(bodies().get("P"));
  const shut = await after([...plate(), { ...base, corner: "closed", cornerGap: 0.2 } as Feature], "P");
  const vShut = volume(bodies().get("P"));
  // The first's leg on by R + t = 3, the second's by R − gap = 0.8: (3 + 0.8)·t·15 more.
  check("flange corner closed: both built", !open.err && !shut.err, [open.err, shut.err]);
  check("…the legs run on into the corner: (3 + 0.8) × 2 × 15 more", near(vShut - vOpen, (3 + 0.8) * T * 15, 0.5), vShut - vOpen);
}

// Rest: a block cut for a cylinder-ish part (a block) sitting in it, 0.5 clearance.
{
  const fs = [...block("A", 40, 40, 20), ...block("K", 10, 10, 30, [15, 15, 10])];
  await after(fs, "A");
  const v0 = volume(bodies().get("A"));
  const r = await after([...fs, { id: "RS", name: "RS", type: "rest", body: "A", tool: "K", clearance: 0.5 } as unknown as Feature], "A");
  const gone = v0 - volume(bodies().get("A"));
  check("rest: built; the part kept", !r.err && near(volume(bodies().get("K")), 3000, 1e-6), r.err);
  // 11 × 11 across, from 9.5 up to 20: the grown block's rounded edges inside the body take a little less.
  check("…the body cut 11 × 11 × 10.5 (rounded a little at the grown edges)", gone < 11 * 11 * 10.5 + 1e-6 && gone > 11 * 11 * 10.5 - 6, gone);
}

// The bend table's numbers: a 90° bend, R 1, t 2, K 0.44.
{
  const b = bendNumbers(90, 1, 2, 0.44);
  check("bend allowance π/2 (1 + 0.88)", near(b.allowance, (Math.PI / 2) * 1.88, 1e-9), b);
  check("bend deduction 2·3 − allowance", near(b.deduction, 6 - (Math.PI / 2) * 1.88, 1e-9), b);
}
done();
