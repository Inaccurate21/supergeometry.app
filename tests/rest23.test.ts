// Etap 23 (the rest of DO-ZROBIENIA): sketch blocks' copies scaled and mirrored, and still following the block.
//
//   npx tsx tests/rest23.test.ts
import type { SketchConstraint, SketchEntity, Vec2 } from "../src/doc/types";
import { applyRepeats, makeBlock, placeBlock } from "../src/sketch/repeat";
import { solve } from "../src/sketch/constraints";
import { axisAngle, boardEntities, modelKey, modelMatrix, readKicad } from "../src/io/kicad";
import { readVrml } from "../src/io/vrml";
import { layerKind, readGerber } from "../src/io/gerber";
import { readFileSync } from "node:fs";
import { arrangement, materialRegions } from "../src/sketch/regions";
import { projectOnto, type Tris } from "../src/sketch/projectOnto";
import type { PlaneDef } from "../src/doc/types";
import { fbx, readFbx, cornerNormals, type FbxNode } from "../src/io/fbx";
import { readE57, readE57Images, writeE57 } from "../src/io/e57";
import { deBoor, entityPolylines, validKnots } from "../src/sketch/curves";
import { check, done } from "./kit";

/** A check written condition first (as the checks below are). */
const ok = (cond: boolean, what: string) => check(what, cond);
const d2 = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
type Circle = Extract<SketchEntity, { kind: "circle" }>;
type Line = Extract<SketchEntity, { kind: "line" }>;

{
  const ents: SketchEntity[] = [
    { id: "c1", kind: "circle", center: [10, 0], radius: 3 },
    { id: "l1", kind: "line", a: [5, -5], b: [15, -2] },
  ];
  let blk = makeBlock("b1", "Block 1", ["c1", "l1"], [10, -2]);
  blk = placeBlock(blk, [50, 20], 0, 2); // twice as big
  blk = placeBlock(blk, [0, 60], 0, 1, true); // mirrored across the X line through its base
  blk = placeBlock(blk, [-40, 0], 90, 0.5, true); // mirrored, half size, turned 90°
  check("a copy as big as asked keeps its scale in the block; a plain one has none", blk.places![0].scale === 2 && !blk.places![0].flip && blk.places![1].flip === true && blk.places![1].scale === undefined);
  const made = applyRepeats(ents, [], [blk], true)!;
  const get = <T extends SketchEntity>(id: string) => made.entities.find((e) => e.id === id) as T;
  const c1 = get<Circle>("rp-b1-1-0"), l1 = get<Line>("rp-b1-1-1");
  check("scaled ×2: the circle radius 6, its middle twice as far from the base point (at 50,20 + 0,4)", Math.abs(c1.radius - 6) < 1e-9 && d2(c1.center, [50, 24]) < 1e-9, JSON.stringify(c1));
  check("…its line twice as long", Math.abs(d2(l1.a, l1.b) - 2 * Math.hypot(10, 3)) < 1e-9);
  const c2 = get<Circle>("rp-b1-2-0"), l2 = get<Line>("rp-b1-2-1");
  check("mirrored: the circle's middle as far under the base point as it was over (0, 58)", d2(c2.center, [0, 58]) < 1e-9 && Math.abs(c2.radius - 3) < 1e-9, JSON.stringify(c2));
  check("…the line's slope turned over (it rose to the right, now it falls)", (l2.b[1] - l2.a[1]) * (l2.b[0] - l2.a[0]) < 0, JSON.stringify(l2));
  const c3 = get<Circle>("rp-b1-3-0");
  // (0, 2) from the base: mirrored (0, -2), half (0, -1), turned 90° → (1, 0).
  check("mirrored, half size, turned 90°: the circle's middle at (-39, 0), radius 1.5", d2(c3.center, [-39, 0]) < 1e-9 && Math.abs(c3.radius - 1.5) < 1e-9, JSON.stringify(c3));
  check("the scaled and mirrored copies are tied to the block (follow links), the rest as before", made.constraints.filter((c) => c.type === "follow" && c.how?.block).length === 6, JSON.stringify(made.constraints.map((c) => c.type)));

  // Edit once: the block's circle made radius 5 - each copy follows, at its own scale.
  const bigger = made.entities.map((e) => (e.id === "c1" ? { ...e, radius: 5 } : e));
  const fixed: SketchConstraint[] = [...made.constraints, { id: "f", type: "dim", curves: ["c1"], prop: "radius", value: 5 } as unknown as SketchConstraint];
  const sv = solve(bigger, fixed);
  const r = [1, 2, 3].map((k) => (sv.entities.find((e) => e.id === `rp-b1-${k}-0`) as Circle).radius);
  check("edit once: the block's circle radius 5 - copies 10, 5 and 2.5", Math.abs(r[0] - 10) < 1e-6 && Math.abs(r[1] - 5) < 1e-6 && Math.abs(r[2] - 2.5) < 1e-6, `${r} ok=${sv.ok}`);
  // The block's line end moved: the mirrored copy's end moves the mirrored way.
  const ln = sv.entities.find((e) => e.id === "l1") as Line;
  const moved = sv.entities.map((e) => (e.id === "l1" ? { ...ln, b: [15, 2] as Vec2 } : e));
  const sv2 = solve(moved, [...fixed, { id: "fx", type: "fix", pts: [{ e: "l1", p: "b" }], at: [15, 2] } as unknown as SketchConstraint]);
  const m = sv2.entities.find((e) => e.id === "rp-b1-2-1") as Line;
  check("…the block's line end moved up to (15, 2): the mirrored copy's end goes down, to (5, 56)", d2(m.b, [5, 56]) < 1e-5, JSON.stringify(m));
}

// KiCad: oval drills as slots (beans), turned with the pad and its footprint.
{
  const b = readKicad(`(kicad_pcb (version 20221018) (general (thickness 1.6))
    (gr_rect (start 0 0) (end 40 20) (layer "Edge.Cuts"))
    (footprint "A" (layer "F.Cu") (at 10 10) (pad "1" thru_hole oval (at 0 0) (size 2 4) (drill oval 1 3) (layers "*.Cu")))
    (footprint "B" (layer "F.Cu") (at 30 10 90) (pad "1" thru_hole oval (at 0 0 90) (size 4 2) (drill oval 3 1) (layers "*.Cu"))))`);
  const [a, c] = b.holes;
  const len = (h: typeof a) => (h.slot ? Math.hypot(h.slot[1][0] - h.slot[0][0], h.slot[1][1] - h.slot[0][1]) : 0);
  check("KiCad: an oval drill 1 × 3 is a slot 1 wide, its ends' middles 2 apart, along Y (its long way)", !!a.slot && a.dia === 1 && Math.abs(len(a) - 2) < 1e-9 && Math.abs(a.slot[0][0] - a.slot[1][0]) < 1e-9, a);
  check("…the drill 3 × 1 on a pad turned 90° with its footprint: along X of the pad, so the board's Y", !!c.slot && Math.abs(len(c) - 2) < 1e-9 && Math.abs(c.slot[0][0] - c.slot[1][0]) < 1e-9, c);
  check("…no note about drills made round", !b.notes.some((n) => /oval/.test(n)), b.notes);
  const regions = materialRegions(arrangement(boardEntities(b)));
  const area = 40 * 20 - 2 * (Math.PI * 0.25 + 2 * 1);
  check("the board one shape with two slot-shaped holes, its area the board less two slots (π·0.5² + 2·1 each)", regions.length === 1 && regions[0].holes.length === 2 && Math.abs(regions[0].area - area) < 0.01, [regions.length, regions[0]?.holes.length, regions[0]?.area, area]);
}

// Project onto a body along a chosen way, and to the nearest point. A flat square (z = 10, x and y -20..20) under a sketch
// on the ground plane: square to it, a point lands straight over itself; along a slant (1, 0, 1) it lands 10 further
// in x; to the nearest point - the same as square to a flat face, and a point beside the square lands on its edge.
{
  const quad: Tris = { positions: [-20, -20, 10, 20, -20, 10, 20, 20, 10, -20, 20, 10], indices: [0, 1, 2, 0, 2, 3] };
  const plane: PlaneDef = { origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0] };
  let n = 0;
  const id = () => `p${n++}`;
  const ln: SketchEntity = { id: "l", kind: "line", a: [-5, 0], b: [5, 0] };
  const sq = projectOnto([ln], plane, [quad], { newId: id }).curves[0] as Extract<SketchEntity, { kind: "spline" }>;
  ok(Math.abs(sq.points[0][0] + 5) < 1e-6 && Math.abs(sq.z![0] - 10) < 1e-6, `square: starts at ${sq.points[0]} z ${sq.z![0]}`);
  const sl = projectOnto([ln], plane, [quad], { newId: id, along: [1, 0, 1] }).curves[0] as Extract<SketchEntity, { kind: "spline" }>;
  ok(Math.abs(sl.points[0][0] - 5) < 1e-6 && Math.abs(sl.z![0] - 10) < 1e-6 && Math.abs(sl.points[sl.points.length - 1][0] - 15) < 1e-6, `along (1,0,1): ${sl.points[0]} → ${sl.points[sl.points.length - 1]} z ${sl.z![0]}`);
  const side: SketchEntity = { id: "m", kind: "line", a: [25, 0], b: [30, 0] };
  const nr = projectOnto([side], plane, [quad], { newId: id, nearest: true }).curves[0] as Extract<SketchEntity, { kind: "spline" }>;
  ok(nr.points.every((p) => Math.abs(p[0] - 20) < 1e-6 && Math.abs(p[1]) < 1e-6) && Math.abs(nr.z![0] - 10) < 1e-6, `nearest beside: ${JSON.stringify(nr.points)}`);
  const missSquare = projectOnto([side], plane, [quad], { newId: id }).curves.length;
  ok(missSquare === 0, `square beside: ${missSquare} curves (should miss)`);
  let threw = false;
  try {
    projectOnto([ln], plane, [quad], { newId: id, along: [1, 0, 0] });
  } catch {
    threw = true;
  }
  ok(threw, "a way along the plane is refused");
}

// FBX: normals per triangle corner (a box's shared corners stay sharp, a fine cylinder's side smooth) and the bodies
// hung under their components, nested.
{
  // A box sharing its 8 corners: each corner normal is its face's own (the average of 3 faces is 54.7° off).
  const P = [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10];
  const T = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7];
  const n = cornerNormals(P, T);
  ok(n.length === 108 && n[2] === -1 && n[0] === 0 && n[20] === 1, `box normals: ${n.slice(0, 9)} / top ${n.slice(18, 27)}`);
  // A 64-sided tube: neighbouring facets 5.6° apart - a corner normal points straight out from the axis.
  const cp: number[] = [], ct: number[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    cp.push(10 * Math.cos(a), 10 * Math.sin(a), 0, 10 * Math.cos(a), 10 * Math.sin(a), 10);
    const j = (i + 1) % 64;
    ct.push(2 * i, 2 * j, 2 * j + 1, 2 * i, 2 * j + 1, 2 * i + 1);
  }
  const cn = cornerNormals(cp, ct);
  ok(Math.abs(cn[0] - 1) < 1e-9 && Math.abs(cn[1]) < 1e-9, `tube corner normal at angle 0: ${cn.slice(0, 3)}`);
  const bytes = fbx(
    [
      { name: "A", positions: P, indices: T, group: "c2" },
      { name: "B", positions: P, indices: T },
    ],
    [{ id: "c1", name: "Rama" }, { id: "c2", name: "Koło", parent: "c1" }],
  );
  const nodes = readFbx(bytes);
  const find = (ns: FbxNode[], k: string) => ns.find((x) => x.name === k)!;
  const objs = find(nodes, "Objects").kids;
  const models = objs.filter((o) => o.name === "Model");
  const idOf = (name: string) => models.find((m) => (m.props[1].v as string).startsWith(name + "\x00"))!.props[0].v as bigint;
  const links = find(nodes, "Connections").kids.map((l) => [l.props[1].v, l.props[2].v]);
  const under = (a: bigint, b: bigint) => links.some(([x, y]) => x === a && y === b);
  ok(models.length === 4 && models.filter((m) => m.props[2].v === "Null").length === 2, `models ${models.map((m) => m.props[2].v)}`);
  ok(under(idOf("Rama"), 0n) && under(idOf("Koło"), idOf("Rama")) && under(idOf("A"), idOf("Koło")) && under(idOf("B"), 0n), `links ${JSON.stringify(links.map((l) => l.map(String)))}`);
  const geo = objs.find((o) => o.name === "Geometry")!;
  const ln = find(geo.kids, "LayerElementNormal");
  ok(find(ln.kids, "MappingInformationType").props[0].v === "ByPolygonVertex" && (find(ln.kids, "Normals").props[0].v as number[]).length === 108, "normals written by polygon vertex");
  const layer = find(geo.kids, "Layer").kids.filter((k) => k.name === "LayerElement").map((k) => find(k.kids, "Type").props[0].v);
  ok(layer.includes("LayerElementNormal") && layer.includes("LayerElementMaterial"), `layer ${layer}`);
  const defs = find(nodes, "Definitions").kids.find((k) => k.name === "ObjectType" && k.props[0].v === "Model")!;
  ok(find(defs.kids, "Count").props[0].v === 4, "4 models counted");
}

// .e57: the scanner's 2D images read out of their blobs - one small, one of 3000 bytes that runs over a page's end
// (each 1024-byte page ends in a check sum the picture must not pick up).
{
  const small = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5]);
  const big = Uint8Array.from({ length: 3000 }, (_, i) => (i * 7) % 251);
  const file = writeE57([[0, 0, 0], [0.01, 0, 0], [0, 0.01, 0]], { images: [{ name: "Kamera 1", png: small, width: 4, height: 3 }, { name: "Kamera 2", png: big, width: 640, height: 480 }] });
  const ims = readE57Images(file);
  ok(ims.length === 2 && ims[0].name === "Kamera 1" && ims[0].type === "image/png" && ims[0].width === 4 && ims[0].height === 3 && ims[0].kind === "pinhole", `images ${JSON.stringify(ims.map((i) => [i.name, i.type, i.width, i.height, i.kind, i.data.length]))}`);
  ok(ims[0].data.every((v, i) => v === small[i]) && ims[0].data.length === small.length, "the small picture's bytes");
  ok(ims[1].data.length === 3000 && ims[1].data.every((v, i) => v === big[i]), "the big picture's bytes, across pages");
  ok(readE57(file)[0].points.length === 9, "the points still read beside them");
  ok(readE57Images(writeE57([[0, 0, 0]])).length === 0, "a scan with no pictures: none");
}

// Splines: a degree-5 curve's inner knots set by hand. 8 control points (2 inner knots): its ends stay on the first and
// last points; knots crowded at the start (0.1, 0.15) pull the curve's early run closer to its control points there
// than even ones (1/3, 2/3); knots that will not do (wrong count, falling, out of 0..1) are left aside.
{
  const P: Vec2[] = [[0, 0], [10, 20], [20, 0], [30, 20], [40, 0], [50, 20], [60, 0], [70, 20]];
  const even = (t: number) => deBoor(P, false, 5, t);
  const set = (t: number) => deBoor(P, false, 5, t, [0.1, 0.15]);
  ok(d2(set(0), P[0]) < 1e-9 && d2(set(1), P[7]) < 1e-9, `ends: ${set(0)} ${set(1)}`);
  // How near the curve comes to control point 2 (20, 0): closer with the knots crowded there.
  const nearest = (f: (t: number) => Vec2) => Math.min(...Array.from({ length: 401 }, (_, i) => d2(f(i / 400), P[2])));
  ok(nearest(set) < nearest(even) - 1, `nearest to (20, 0): set ${nearest(set).toFixed(2)} vs even ${nearest(even).toFixed(2)}`);
  ok(validKnots([0.2], 2) === null && validKnots([0.5, 0.4], 2) === null && validKnots([0, 0.4], 2) === null && validKnots([0.4, 0.4], 2) !== null, "knots checked: count, rising, inside 0..1");
  ok(d2(deBoor(P, false, 5, 0.3, [0.7, 0.2]), even(0.3)) < 1e-12, "falling knots: even ones instead");
  const sp: SketchEntity = { id: "s", kind: "spline", mode: "control", closed: false, degree: 5, points: P, knots: [0.1, 0.15] };
  const plain: SketchEntity = { ...sp, knots: undefined } as SketchEntity;
  const a = entityPolylines(sp)[0], b = entityPolylines(plain)[0];
  ok(a.length === b.length && a.some((q, i) => d2(q, b[i]) > 0.5), "the sketch's drawn curve follows its knots");
}

{
  // KiCad parts' 3D models: named in the board, placed as KiCad's 3D view does (top: on the board, turned with the
  // footprint, moved by the model's offset; underneath: turned over, below the board).
  const fx = (n: string) => readFileSync(new URL(`./fixtures/pcb23/${n}`, import.meta.url), "utf8");
  const b = readKicad(fx("plytka23.kicad_pcb"));
  const u1 = b.parts.find((p) => p.name === "U1")!, u2 = b.parts.find((p) => p.name === "U2")!;
  ok(!!u1?.model && !!u2?.model && modelKey(u1.model.path) === "kostka" && u1.model.side === "top" && u2.model.side === "bottom" && u1.model.angle === 90, `models ${JSON.stringify([u1?.model, u2?.model])}`);
  const ap = (M: number[], p: number[]) => [0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2] + M[12 + k]);
  const near3 = (a: number[], b: number[]) => a.every((v, k) => Math.abs(v - b[k]) < 1e-9);
  const M1 = modelMatrix(u1.model!, b.thickness);
  ok(near3(ap(M1, [0, 0, 0]), [110, -109, 1.6]) && near3(ap(M1, [0, 0, 1]), [110, -109, 2.6]) && near3(ap(M1, [1, 0, 0]), [110, -108, 1.6]), `top model: ${ap(M1, [0, 0, 0])} / ${ap(M1, [0, 0, 1])} / ${ap(M1, [1, 0, 0])}`);
  const M2 = modelMatrix(u2.model!, b.thickness);
  ok(near3(ap(M2, [0, 0, 1]), [130, -110, -1]) && near3(ap(M2, [1, 0, 0]), [129, -110, 0]), `underneath: ${ap(M2, [0, 0, 1])} / ${ap(M2, [1, 0, 0])}`);
  // The VRML box: 12 triangles, 4 × 2 × 1 mm once in mm (tenths of an inch in the file).
  const sh = readVrml(fx("Kostka.wrl"));
  const t = sh.flatMap((x) => x.triangles).map((v) => v * 2.54);
  const ext = [0, 1, 2].map((k) => {
    const v = t.filter((_, i) => i % 3 === k);
    return Math.max(...v) - Math.min(...v);
  });
  ok(sh.length === 1 && t.length === 12 * 9 && ext.every((v, k) => Math.abs(v - [4, 2, 1][k]) < 1e-4) && JSON.stringify(sh[0].color) === "[0.2,0.2,0.2]", `VRML: ${sh.length} shapes, ${t.length / 9} triangles, ${ext.map((v) => v.toFixed(4))}, colour ${JSON.stringify(sh[0]?.color)}`);
  // A nested Transform: moved and turned.
  const moved = readVrml("#VRML V2.0 utf8\nTransform { translation 10 0 0 rotation 0 0 1 1.5707963267948966 children [ Transform { scale 2 2 2 children Shape { geometry IndexedFaceSet { coord Coordinate { point [ 0 0 0, 1 0 0, 0 1 0 ] } coordIndex [ 0 1 2 -1 ] } } } ] }");
  ok(moved.length === 1 && near3(moved[0].triangles.slice(3, 6).map((v) => Math.round(v * 1e9) / 1e9), [10, 2, 0]), `transforms: ${moved[0]?.triangles}`);
  // Gerber: a track, a square and an obround pad, a filled region; the layer's kind from its own attribute.
  const cu = readGerber(fx("plytka23-F_Cu.gbr"));
  const kinds = cu.items.map((i) => i.kind).join(",");
  ok(cu.kind === "copper" && cu.side === "top" && kinds === "stroke,flash,flash,region", `copper: ${cu.kind} ${cu.side} ${kinds}`);
  const tr0 = cu.items[0];
  ok(tr0.kind === "stroke" && near3([...tr0.pts[0], ...tr0.pts[1]], [105, -105, 125, -105]) && tr0.ap.shape === "C" && Math.abs((tr0.ap as { d: number }).d - 0.25) < 1e-12, `track ${JSON.stringify(tr0)}`);
  const ob = cu.items[2];
  ok(ob.kind === "flash" && ob.ap.shape === "O" && near3(ob.at, [108, -115]), `obround ${JSON.stringify(ob)}`);
  ok(Math.abs(cu.lo[0] - 104.15) < 1e-9 && Math.abs(cu.hi[0] - 138) < 1e-9 && Math.abs(cu.hi[1] - -102) < 1e-9 && Math.abs(cu.lo[1] - -116.2) < 1e-9, `extent ${cu.lo} – ${cu.hi}`);
  // Silkscreen: a half circle (G03 round I, J) then a line.
  const sk = readGerber(fx("plytka23-F_Silkscreen.gbr"));
  const arc = sk.items[0];
  const lowest = arc.kind === "stroke" ? Math.min(...arc.pts.map((p) => p[1])) : 0;
  ok(sk.kind === "silk" && sk.items.length === 1 && arc.kind === "stroke" && Math.abs(lowest - -119) < 1e-6 && near3(arc.pts[arc.pts.length - 1], [138, -118]), `silk: ${sk.kind}, ${sk.items.length} items, lowest ${lowest}`);
  // Inches, and trailing zeros left out (X01 in a 2.4 format is 01.0000: an inch), and kinds from file names.
  const inch = readGerber("%FSTAX24Y24*%%MOIN*%%ADD10C,0.01*%D10*X01Y01D02*X02Y01D01*M02*");
  ok(inch.items.length === 1 && inch.items[0].kind === "stroke" && near3(inch.items[0].pts[0], [25.4, 25.4]) && near3(inch.items[0].pts[1], [50.8, 25.4]), `inches: ${JSON.stringify(inch.items[0])}`);
  ok(JSON.stringify(layerKind("board-B_SilkS.gbr")) === '{"kind":"silk","side":"bottom"}' && JSON.stringify(layerKind("board.GTL")) === '{"kind":"copper","side":"top"}', `by name: ${JSON.stringify([layerKind("board-B_SilkS.gbr"), layerKind("board.GTL")])}`);
}

{
  // A model's turn as a Move step takes it (axis and degrees), checked by turning points with it: on top turned with
  // its footprint, underneath turned over (half a turn), and turned every way.
  const rot = (axis: number[], deg: number, p: number[]) => {
    const a = (deg * Math.PI) / 180, [x, y, z] = axis, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
    return [(x * x * k + c) * p[0] + (x * y * k - z * s) * p[1] + (x * z * k + y * s) * p[2], (y * x * k + z * s) * p[0] + (y * y * k + c) * p[1] + (y * z * k - x * s) * p[2], (z * x * k - y * s) * p[0] + (z * y * k + x * s) * p[1] + (z * z * k + c) * p[2]];
  };
  const base = { path: "x.step", offset: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number], at: [0, 0] as [number, number] };
  let worst = 0;
  for (const m of [
    { ...base, rotate: [0, 0, 0] as [number, number, number], angle: 90, side: "top" as const },
    { ...base, rotate: [0, 0, 0] as [number, number, number], angle: 0, side: "bottom" as const },
    { ...base, rotate: [0, 0, 0] as [number, number, number], angle: 180, side: "bottom" as const },
    { ...base, rotate: [-90, 0, 0] as [number, number, number], angle: 45, side: "bottom" as const },
    { ...base, rotate: [30, -60, 120] as [number, number, number], angle: 17, side: "top" as const },
  ]) {
    const M = modelMatrix(m, 0);
    const { axis, angle } = axisAngle(M);
    for (const p of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.3, -0.7, 2]]) {
      const want = [0, 1, 2].map((k) => M[k] * p[0] + M[4 + k] * p[1] + M[8 + k] * p[2]);
      const got = rot(axis, angle, p);
      worst = Math.max(worst, ...want.map((v, k) => Math.abs(v - got[k])));
    }
  }
  ok(worst < 1e-9, `axis and angle turn points as the matrix does (worst ${worst.toExponential(2)})`);
}

done();
