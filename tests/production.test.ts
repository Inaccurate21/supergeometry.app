// Print Orientation (which way up, fits the bed) and Laser / Cut Layout (sheets, paths, files).
import type { Feature, Vec3 } from "../src/doc/types";
import { bestLays, fitsBed, layScore, rotate, turnDown, type V3 } from "../src/production/orient";
import { cutDXF, gcode, layout, pathLength, type CutPart } from "../src/production/cutting";
import { after, block, check, done, near } from "./kit";

// A box mesh (12 triangles, outward).
function box(lo: V3, hi: V3, pos: number[], idx: number[]) {
  const b = pos.length / 3;
  for (let i = 0; i < 8; i++) pos.push(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]);
  const q = (a: number, c: number, d: number, e: number) => idx.push(b + a, b + c, b + d, b + a, b + d, b + e);
  q(0, 2, 3, 1); // bottom (-z)
  q(4, 5, 7, 6); // top
  q(0, 1, 5, 4); // -y
  q(2, 6, 7, 3); // +y
  q(0, 4, 6, 2); // -x
  q(1, 3, 7, 5); // +x
}

// turnDown takes the way given to -Z.
for (const d of [[1, 0, 0], [0, 0, 1], [0, 0, -1], [0.3, -0.5, 0.8]] as V3[]) {
  const t = turnDown(d);
  const r = rotate(d.map((v) => v / Math.hypot(...d)) as V3, t.axis, t.angle);
  check(`turnDown ${d.join(",")}`, near(r[0], 0, 1e-9) && near(r[1], 0, 1e-9) && near(r[2], -1, 1e-9), r);
}

// A mushroom: a 10 × 10 × 20 stem under a 40 × 40 × 5 cap. Upright, the cap overhangs; upside down, it needs nothing.
const pos: number[] = [];
const idx: number[] = [];
box([15, 15, 0], [25, 25, 20], pos, idx);
box([0, 0, 20], [40, 40, 25], pos, idx);
const up = layScore(pos, idx, [0, 0, -1], 45);
check("upright: the cap's underside needs support", near(up.overhang, 1600, 1e-6), up.overhang);
check("upright: only the stem on the bed", near(up.contact, 100, 1e-6), up.contact);
const best = bestLays(pos, idx, 45)[0];
check("best: upside down (cap on the bed; the two test boxes share an inner face)", near(best.down[2], 1, 1e-9) && best.overhang <= 100 + 1e-6 && best.overhang < up.overhang && near(best.contact, 1600, 1e-6), best);
check("size as it lies", near(best.size[2], 25, 1e-9) && near(best.size[0], 40, 1e-9), best.size);

// A long bar prints lying down.
const bp: number[] = [];
const bi: number[] = [];
box([0, 0, 0], [10, 10, 200], bp, bi);
const bar = bestLays(bp, bi, 45)[0];
check("a tall bar is laid down", near(bar.size[2], 10, 1e-9), bar.size);

check("fits a 220 bed", fitsBed([200, 100, 50], [220, 220, 250]).fits);
check("fits turned", fitsBed([100, 230, 50], [250, 120, 250]).turned);
check("too tall", !fitsBed([10, 10, 300], [220, 220, 250]).fits);

// Applied as a Move: the body turned, standing on Z 0 (as the tool does it).
const tall = block("t", 10, 20, 60, [5, 5, 5]);
const r0 = await after(tall);
const mesh = r0.r.bodies.find((b) => b.id === "t")!;
const lay = bestLays(mesh.positions, mesh.indices, 45)[0];
const lo: Vec3 = [Infinity, Infinity, Infinity];
const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < mesh.positions.length; i++) (lo[i % 3] = Math.min(lo[i % 3], mesh.positions[i])), (hi[i % 3] = Math.max(hi[i % 3], mesh.positions[i]));
const mid = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2) as Vec3;
let low = Infinity;
for (let i = 0; i < mesh.positions.length; i += 3) low = Math.min(low, mid[2] + rotate([mesh.positions[i] - mid[0], mesh.positions[i + 1] - mid[1], mesh.positions[i + 2] - mid[2]], lay.axis, lay.angle)[2]);
const move: Feature = { id: "m", name: "Move", type: "transform", bodies: ["t"], copy: false, op: { kind: "move", translate: [0, 0, -low], rotate: { origin: mid, axis: lay.axis as Vec3, angle: (lay.angle * 180) / Math.PI } } } as Feature;
const r1 = await after([...tall, move]);
const m2 = r1.r.bodies.find((b) => b.id === "t")!;
let z0 = Infinity;
let z1 = -Infinity;
for (let i = 2; i < m2.positions.length; i += 3) (z0 = Math.min(z0, m2.positions[i])), (z1 = Math.max(z1, m2.positions[i]));
check("turned body stands on Z 0", !r1.err && near(z0, 0, 1e-4), `${z0} ${r1.err ?? ""}`);
check("and lies flat (10 tall)", near(z1 - z0, 10, 1e-4), z1 - z0);

// Cut layout: two 100 × 50 plates with a hole on a 120 × 60 sheet: one a sheet.
const plate = (id: string): CutPart => ({ id, name: id, loops: [[[0, 0], [100, 0], [100, 50], [0, 50]], [[40, 20], [60, 20], [60, 30], [40, 30]]] });
const L = layout([plate("a"), plate("b")], { w: 120, h: 60, gap: 3, kerf: 0.2 }, 1);
check("two sheets", L.sheets.length === 2 && L.count === 2, L);
check("hole cut first on each", L.sheets.every((s) => s[0].hole && !s[1].hole));
const hole = L.sheets[0][0].pts;
const xs = hole.map((p) => p[0]);
check("hole shrunk by half the kerf", near(Math.max(...xs) - Math.min(...xs), 19.8, 1e-6), xs);
const L2 = layout([plate("a")], { w: 500, h: 300, gap: 3, kerf: 0 }, 5);
check("five copies on one sheet", L2.sheets.length === 1 && L2.count === 5, L2.count);
const big = layout([plate("a")], { w: 50, h: 50, gap: 3, kerf: 0 }, 1);
check("too big noted", big.tooBig.length === 1 && big.sheets.length === 0, big);
const len = pathLength(L.sheets[0]);
check("cut length: 300 + 60 (kerf)", near(len.cut, 2 * (100.2 + 50.2) + 2 * (19.8 + 9.8), 1e-6), len);
const dxf = cutDXF(L.sheets[0], { w: 120, h: 60 });
check("DXF: sheet, hole, outline", (dxf.match(/POLYLINE/g) ?? []).length === 3 && dxf.includes("HOLES") && dxf.trim().endsWith("EOF"));
const g = gcode(L.sheets[0], { power: 800, feed: 1000, passes: 2 });
check("G-code: two passes each", (g.match(/M4 S800/g) ?? []).length === 4 && g.includes("M2"));
const k = gcode(L.sheets[0], { power: 0, feed: 1000, passes: 1, z: 1.5 });
check("knife: Z down, no laser", k.includes("G1 Z-1.5") && !k.includes("M4"));
done();
