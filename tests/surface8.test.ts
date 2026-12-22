// Run: npx tsx tests/surface8.test.ts
// Etap 8 (surfaces and construction): planes through two lines / a line and a point / a point square to a line,
// points along a curve, at a middle, where a line meets a plane, at three planes, between two lines, at a circle's
// centre; and the surface tools: boundary (Coons), blend (G1 / G2), match, fair, untrim, flip, midsurface, round.
import { after, block, check, done, near, volume } from "./kit";
import { edgeRefs, faceRef } from "./grid";
import { measureArea, type Shape3D } from "replicad";
import type { Feature, Vec3 } from "../src/doc/types";
import { averagePoint, betweenLines, circleCentre, linePlane, planeLinePoint, planePointNormal, planeThroughLines, pointAlong, threePlanes } from "../src/tools/constructMath";
import { blendGrid, bumpiness, chainSides, coonsGrid, fairGrid, matchGrid, nearestSide } from "../src/kernel/surfacePlus";

const area = (s: Shape3D | undefined) => (s ? s.faces.reduce((t, f) => t + measureArea(f), 0) : 0);
const close = (a: Vec3 | null | undefined, b: Vec3, tol = 1e-6) => !!a && a.every((v, i) => Math.abs(v - b[i]) <= tol);

// ---------- construction
{
  const p = planeThroughLines([0, 0, 0], [10, 0, 0], [0, 5, 0], [10, 5, 0]);
  check("plane through 2 parallel lines: the XY plane", !!p && Math.abs(Math.abs(p.normal[2]) - 1) < 1e-9, p);
  const c = planeThroughLines([0, 0, 0], [10, 0, 0], [0, 0, 0], [0, 0, 7]);
  check("…2 crossing lines (X and Z): the XZ plane", !!c && Math.abs(Math.abs(c.normal[1]) - 1) < 1e-9, c);
  check("…2 lines passing each other: none", planeThroughLines([0, 0, 0], [10, 0, 0], [0, 5, 3], [0, 5, 9]) === null);
  check("…the same line twice: none", planeThroughLines([0, 0, 0], [10, 0, 0], [2, 0, 0], [5, 0, 0]) === null);
  const lp = planeLinePoint([0, 0, 0], [0, 0, 10], [5, 5, 0]);
  check("plane through an axis (Z) and a point (5, 5): the diagonal plane", !!lp && Math.abs(lp.normal[2]) < 1e-9 && Math.abs(Math.abs(lp.normal[0]) - Math.SQRT1_2) < 1e-9, lp);
  check("…a point on the axis: none", planeLinePoint([0, 0, 0], [0, 0, 10], [0, 0, 4]) === null);
  const pn = planePointNormal([1, 2, 3], [0, 0, 5]);
  check("plane through a point square to a line: at the point, normal along the line", !!pn && close(pn.origin, [1, 2, 3]) && close(pn.normal, [0, 0, 1]), pn);
  check("point a quarter along an L (10 + 10): at (5, 0)", close(pointAlong([[0, 0, 0], [10, 0, 0], [10, 10, 0]], 0.25), [5, 0, 0]));
  check("…three quarters: at (10, 5)", close(pointAlong([[0, 0, 0], [10, 0, 0], [10, 10, 0]], 0.75), [10, 5, 0]));
  check("middle of 4 corners of a square: its centre", close(averagePoint([[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]]), [2, 2, 0]));
  check("line through (0,0,1)-(1,1,2) meets the XY plane at (-1, -1, 0)", close(linePlane([0, 0, 1], [1, 1, 2], { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] }), [-1, -1, 0]));
  check("…a line along the plane: none", linePlane([0, 0, 1], [1, 0, 1], { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] }) === null);
  const q = threePlanes({ origin: [3, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] }, { origin: [0, 4, 0], normal: [0, 1, 0], xDir: [1, 0, 0] }, { origin: [0, 0, 5], normal: [0, 0, 1], xDir: [1, 0, 0] });
  check("three planes x=3, y=4, z=5 meet at (3, 4, 5)", close(q, [3, 4, 5], 1e-9), q);
  const tilt = threePlanes({ origin: [0, 0, 0], normal: [1, 1, 0], xDir: [0, 0, 1] }, { origin: [0, 0, 0], normal: [1, -1, 0], xDir: [0, 0, 1] }, { origin: [0, 0, 2], normal: [0, 1, 1], xDir: [1, 0, 0] });
  check("…tilted planes too: on all three", !!tilt && Math.abs(tilt[0] + tilt[1]) < 1e-9 && Math.abs(tilt[0] - tilt[1]) < 1e-9 && Math.abs(tilt[1] + tilt[2] - 2) < 1e-9, tilt);
  check("…two parallel: none", threePlanes({ origin: [0, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] }, { origin: [1, 0, 0], normal: [1, 0, 0], xDir: [0, 1, 0] }, { origin: [0, 0, 5], normal: [0, 0, 1], xDir: [1, 0, 0] }) === null);
  const bl = betweenLines([0, 0, 0], [10, 0, 0], [5, -5, 4], [5, 5, 4]);
  check("between two lines passing 4 apart: halfway, the gap 4", !!bl && close(bl.at, [5, 0, 2]) && near(bl.gap, 4, 1e-9), bl);
  const r = 7;
  const cc = circleCentre([3 + r, 1, 2], [3, 1 + r, 2], [3 - r * Math.cos(0.3), 1 - r * Math.sin(0.3), 2]);
  check("circle centre through 3 points on a circle round (3, 1, 2)", close(cc, [3, 1, 2], 1e-9), cc);
}

// ---------- grids
{
  const sq: Vec3[][] = [
    [[0, 0, 0], [10, 0, 0]],
    [[10, 10, 0], [10, 0, 0]],
    [[0, 10, 0], [10, 10, 0]],
    [[0, 0, 0], [0, 10, 0]],
  ];
  const loop = chainSides([sq[0], sq[2], sq[1], sq[3]], 1e-6);
  check("chain sides: 4 lines given any order and way round, put end to end", !!loop && loop.every((s, i) => close(s.at(-1)!, loop[(i + 1) % 4][0])), loop);
  const g = coonsGrid(loop!, 11);
  check("Coons over a flat square: flat, its corners exact, the middle at the middle", g.flat().every((p) => Math.abs(p[2]) < 1e-12) && close(g[0][0], [0, 0, 0]) && close(g[5][5], [5, 5, 0], 1e-9), g[5][5]);
  // One side arched up: the inside follows, fading toward the opposite side.
  const arch: Vec3[] = Array.from({ length: 21 }, (_, k) => [k / 2, 0, 4 * Math.sin((Math.PI * k) / 20)]);
  const g2 = coonsGrid(chainSides([arch, sq[1], sq[2], sq[3]], 1e-6)!, 21);
  check("…one side arched: the grid's edge on the arch, the opposite edge flat", Math.abs(g2[10][0][2] - 4) < 1e-9 && Math.abs(g2[10][20][2]) < 1e-9, [g2[10][0], g2[10][20]]);
  check("…the inside halfway between (2 at the middle)", Math.abs(g2[10][10][2] - 2) < 1e-9, g2[10][10]);
  check("three sides make a loop too", !!chainSides([sq[0], [[10, 0, 0], [0, 10, 0]], sq[3]], 1e-6));
  check("…sides that don't meet: refused", chainSides([sq[0], sq[2], [[20, 20, 0], [30, 30, 0]]], 1e-6) === null);

  // A blend from a flat face at z=0 (leaving along +x) to one at z=10 (arriving along +x).
  const a: Vec3[] = [0, 5, 10].map((y) => [0, y, 0]);
  const b: Vec3[] = [0, 5, 10].map((y) => [20, y, 10]);
  const ta = a.map(() => [1, 0, 0] as Vec3);
  const tb = b.map(() => [-1, 0, 0] as Vec3);
  for (const kind of ["g1", "g2"] as const) {
    const rows = blendGrid(a, ta, b, tb, 41, kind);
    const r0 = rows[1];
    const slope0 = (r0[1][2] - r0[0][2]) / (r0[1][0] - r0[0][0]);
    const slope1 = (r0[40][2] - r0[39][2]) / (r0[40][0] - r0[39][0]);
    check(`blend ${kind}: from one edge to the other, leaving and arriving level (as the faces are)`, close(r0[0], a[1]) && close(r0[40], b[1]) && Math.abs(slope0) < 0.05 && Math.abs(slope1) < 0.05, { slope0, slope1 });
  }
  // Fair: noise inside a flat grid smoothed away, the edge untouched.
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  const noisy: Vec3[][] = Array.from({ length: 15 }, (_, i) => Array.from({ length: 15 }, (_, j) => [i, j, i > 0 && j > 0 && i < 14 && j < 14 ? rnd() : 0] as Vec3));
  const smooth = fairGrid(noisy, 40);
  check("fair: bumps much smaller after 40 passes", bumpiness(smooth) < 0.1 * bumpiness(noisy), [bumpiness(noisy), bumpiness(smooth)]);
  check("…the edge kept where it was", smooth[0].every((p, j) => close(p, noisy[0][j])) && smooth.every((r, i) => close(r[14], noisy[i][14])));
  // Match: a flat 10 × 10 grid's side x = 10 moved onto a line at z = 3.
  const flat: Vec3[][] = Array.from({ length: 11 }, (_, i) => Array.from({ length: 11 }, (_, j) => [i, j, 0] as Vec3));
  const target: Vec3[] = [[10, 10, 3], [10, 0, 3]];
  const side = nearestSide(flat, target).side;
  const m = matchGrid(flat, side, target);
  check("match: the nearest side found (the last row, x = 10)", side === 1, side);
  check("…moved onto the line (z = 3 all along), the opposite side kept (z = 0)", m[10].every((p) => near(p[2], 3, 1e-9)) && m[0].every((p) => near(p[2], 0, 1e-12)), [m[10][5], m[0][5]]);
}

// ---------- surface tools in the model
const box = block("B", 30, 20, 10);
await after(box, "B");
const top = faceRef("B", (n) => n[2] > 0.9);
const side = faceRef("B", (n) => n[0] > 0.9);
const extract = (id: string, face: typeof top): Feature => ({ id, name: id, type: "surface", op: "extract", faces: [face] }) as Feature;

{
  const edges = edgeRefs("B", (mid) => Math.abs(mid[2] - 10) < 1e-6);
  const f = { id: "BS", name: "BS", type: "surface", op: "boundary", paths: [{ kind: "edges", edges }] } as unknown as Feature;
  const r = await after([...box, f], "BS");
  check("boundary surface over the block's top 4 edges: one face of 600 mm², flat at z = 10", !r.err && r.body?.faces.length === 1 && near(area(r.body), 600, 1e-3), { e: r.err, a: area(r.body) });
  const three = { ...f, paths: [{ kind: "edges", edges: edges.slice(0, 2) }] } as unknown as Feature;
  const bad = await after([...box, three], "BS");
  check("…2 edges only: said", /3 or 4/.test(bad.err ?? ""), bad.err);
}
{
  // Two plates' top faces, one 10 up and 50 along: a blend between their facing edges.
  const fs = [...block("A", 20, 20, 2), ...block("C", 20, 20, 2, [50, 0, 10])];
  await after(fs, "A");
  const ea = edgeRefs("A", (mid) => near(mid[0], 20, 1e-6) && near(mid[2], 2, 1e-6))[0];
  await after(fs, "C");
  const ec = edgeRefs("C", (mid) => near(mid[0], 50, 1e-6) && near(mid[2], 12, 1e-6))[0];
  for (const c of ["g1", "g2"]) {
    const f = { id: "BL", name: "BL", type: "surface", op: "blend", edges: [ea, ec], continuity: c, tension: 1 } as unknown as Feature;
    const r = await after([...fs, f], "BL");
    const bb = r.body?.boundingBox.bounds;
    check(`blend ${c}: a surface from x 20 to 50, z 2 to 12`, !r.err && !!bb && near(bb[0][0], 20, 1e-2) && near(bb[1][0], 50, 1e-2) && near(bb[0][2], 2, 1e-2) && near(bb[1][2], 12, 1e-2), { e: r.err, bb });
    check(`…longer across than a straight bridge (it curves on from the plates)`, area(r.body) > 20 * Math.hypot(30, 10), area(r.body));
  }
}
{
  // A surface (the block's top, copied out) matched to a raised edge: its far side moved up onto it.
  const fs = [...box, extract("S", top), ...block("D", 10, 20, 15, [30, 0, 0])];
  await after(fs, "S");
  const sface = faceRef("S", () => true);
  await after(fs, "D");
  const ed = edgeRefs("D", (mid, dir) => near(mid[0], 30, 1e-6) && near(mid[2], 15, 1e-6) && Math.abs(dir[1]) > 0.9)[0];
  for (const c of ["g0", "g1"]) {
    const f = { id: "M", name: "M", type: "surface", op: "match", faces: [sface], edges: [ed], continuity: c } as unknown as Feature;
    const r = await after([...fs, f], "S");
    const bb = r.body?.boundingBox.bounds;
    check(`match ${c}: the surface now reaches up to the edge (z 15 at x 30), its far side still at z 10${c === "g1" ? " (within the fit, 0.05)" : ""}`, !r.err && !!bb && near(bb[1][2], 15, c === "g1" ? 0.05 : 1e-2) && near(bb[0][2], 10, 1e-2), { e: r.err, bb });
  }
}
{
  const f = { id: "F", name: "F", type: "surface", op: "fair", faces: [faceRef("S", () => true)], passes: 10 } as unknown as Feature;
  await after([...box, extract("S", top)], "S");
  const fr = faceRef("S", () => true);
  const r = await after([...box, extract("S", top), { ...f, faces: [fr] } as Feature], "S");
  check("fair a flat surface: still flat, the same size", !r.err && near(area(r.body), 600, 1e-2) && near(r.body!.boundingBox.bounds[1][2], 10, 1e-6), { e: r.err, a: area(r.body) });
  check("…the bumps said", r.r.notes?.some((n) => /Bumps/.test(n.message)) ?? true, r.r.notes);
}
{
  // The top with a hole: untrimmed, the hole filled (600 again).
  const holed = [...box, { id: "H", name: "H", type: "hole", face: top, at: [15, 10, 10], diameter: 6, depth: 10, through: true, head: "none", headDiameter: 0, headDepth: 0 } as unknown as Feature];
  const h = await after(holed, "B");
  if (h.err) check("(a hole for untrim)", false, h.err);
  const t2 = faceRef("B", (n, c) => n[2] > 0.9 && c[2] > 9.9);
  const fs = [...holed, extract("S", t2)];
  const s0 = await after(fs, "S");
  const sf = faceRef("S", () => true);
  const r = await after([...fs, { id: "U", name: "U", type: "surface", op: "untrim", faces: [sf] } as unknown as Feature], "S");
  check("untrim: the face with a hole (600 − 28.3) given back whole (600)", !s0.err && area(s0.body) < 590 && !r.err && near(area(r.body), 600, 1e-3), { before: area(s0.body), after: area(r.body), e: r.err });
}
{
  const fs = [...box, extract("S", top)];
  await after(fs, "S");
  const r = await after([...fs, { id: "FL", name: "FL", type: "surface", op: "flip", body: "S" } as unknown as Feature], "S");
  const n = r.body?.faces[0].normalAt().toTuple() as Vec3 | undefined;
  check("flip: the copied top now faces down", !r.err && !!n && n[2] < -0.99, { e: r.err, n });
}
{
  const plate = block("P", 50, 30, 4);
  await after(plate, "P");
  const pt = faceRef("P", (n) => n[2] > 0.9);
  const r = await after([...plate, { id: "MS", name: "MS", type: "surface", op: "midsurface", faces: [pt], distance: 0 } as unknown as Feature], "MS");
  const bb = r.body?.boundingBox.bounds;
  check("midsurface of a 4 mm plate: the 50 × 30 face at z = 2, the wall measured", !r.err && !!bb && near(bb[0][2], 2, 1e-6) && near(bb[1][2], 2, 1e-6) && near(area(r.body), 1500, 1e-3), { e: r.err, bb });
  check("…the wall's thickness said", r.r.notes?.some((n) => /Wall 4 mm/.test(n.message)) ?? true, r.r.notes);
}
{
  const fs = [...box, extract("S1", top), extract("S2", side)];
  const r = await after([...fs, { id: "RD", name: "RD", type: "surface", op: "round", bodies: ["S1", "S2"], distance: 2 } as unknown as Feature], "S1");
  const round = r.body?.faces.filter((f) => /CYLIND/.test(f.geomType)) ?? [];
  check("round between two surfaces meeting at 90°: sewn, a round face of r 2 along where they met", !r.err && round.length === 1 && !r.r.bodies.some((b) => b.id === "S2"), { e: r.err, faces: r.body?.faces.map((f) => f.geomType) });
  const big = await after([...fs, { id: "RD", name: "RD", type: "surface", op: "round", bodies: ["S1", "S2"], distance: 50 } as unknown as Feature], "S1");
  check("…a round bigger than the faces: said", !!big.err, big.err);
}
void volume;
done();
