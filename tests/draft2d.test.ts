// 2D design: geometry (pieces, crossings, snaps, maps) and the editing operations (trim, extend, offset, fillet,
// chamfer, break, join, explode, stretch, lengthen, arrays, area).
import { bulgeArc, crossings, dimDrawn, distTo, entCrossings, mapEnt, mirrorIn, piecesOf, rotateAbout, scaleAbout, snapsOf, boxOf, TAU, pieceLen } from "../src/draft2d/geom";
import { along, arc3, areaOf, arrayPath, arrayPolar, arrayRect, chamfer, cutOut, explode, extend, fillet, filletPolyline, join, lengthen, offset, pathLength, pointsAlong, polygon, rectangle, replaceText, slot, splitAt, stretch, trim } from "../src/draft2d/ops";
import { setDegreeSource } from "../src/units";
import { cleanDraft, emptyDraft, type Ent2D, type V2 } from "../src/draft2d/types";

let failed = 0;
let passed = 0;
const check = (name: string, ok: boolean, info: unknown = "") => {
  ok ? passed++ : failed++;
  console.log(ok ? "ok  " : "FAIL", name, typeof info === "string" ? info : JSON.stringify(info));
};
const near = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;
const nearP = (a: V2, b: V2, t = 1e-6) => near(a[0], b[0], t) && near(a[1], b[1], t);
const L = (a: V2, b: V2, id = "l" + Math.random()): Ent2D => ({ id, layer: "0", t: "line", a, b });
const C = (c: V2, r: number, id = "c" + Math.random()): Ent2D => ({ id, layer: "0", t: "circle", c, r });

// ---- Geometry
{
  const x = crossings({ k: "l", a: [0, 0], b: [10, 10] }, { k: "l", a: [0, 10], b: [10, 0] });
  check("two lines cross in the middle", x.length === 1 && nearP(x[0], [5, 5]), x);
  check("lines that stop short don't cross", crossings({ k: "l", a: [0, 0], b: [1, 1] }, { k: "l", a: [0, 10], b: [10, 0] }).length === 0);
  check("…unless run on", crossings({ k: "l", a: [0, 0], b: [1, 1] }, { k: "l", a: [0, 10], b: [10, 0] }, true).length === 1);
  const lc = crossings({ k: "l", a: [-10, 0], b: [10, 0] }, { k: "a", c: [0, 0], r: 5, a0: 0, a1: TAU });
  check("a line through a circle: two points", lc.length === 2 && lc.some((p) => nearP(p, [5, 0])) && lc.some((p) => nearP(p, [-5, 0])), lc);
  const la = crossings({ k: "l", a: [-10, 0], b: [10, 0] }, { k: "a", c: [0, 0], r: 5, a0: -Math.PI / 2, a1: Math.PI / 2 });
  check("a line through a half arc: one point", la.length === 1 && nearP(la[0], [5, 0]), la);
  const cc = crossings({ k: "a", c: [0, 0], r: 5, a0: 0, a1: TAU }, { k: "a", c: [8, 0], r: 5, a0: 0, a1: TAU });
  check("two circles: two points at x 4", cc.length === 2 && cc.every((p) => near(p[0], 4) && near(Math.abs(p[1]), 3)), cc);
  const arc = bulgeArc([0, 0], [10, 0], 1) as { c: V2; r: number };
  check("bulge 1: a half circle round the middle", nearP(arc.c, [5, 0]) && near(arc.r, 5), arc);
  const q = bulgeArc([0, 0], [10, 0], Math.tan(Math.PI / 8)) as { c: V2; r: number; a0: number; a1: number };
  check("bulge tan(22.5°): a quarter circle (centre on the left)", near(q.r, 10 / Math.SQRT2) && nearP(q.c, [5, 5]), q);
  const pl: Ent2D = { id: "p", layer: "0", t: "pline", pts: [[0, 0], [10, 0], [10, 10]], bulge: [0, 1, 0] };
  check("a polyline with an arc: a line and an arc", piecesOf(pl).map((p) => p.k).join("") === "la");
  check("its length: 10 + half of a circle of 10", near(pathLength(pl), 10 + Math.PI * 5));
  const s = snapsOf(L([0, 0], [10, 0]));
  check("a line's snaps: two ends and the middle", s.filter((x) => x.kind === "end").length === 2 && s.some((x) => x.kind === "mid" && nearP(x.p, [5, 0])));
  const cs = snapsOf(C([0, 0], 5));
  check("a circle's snaps: centre and four quadrants", cs.filter((x) => x.kind === "quad").length === 4 && cs.some((x) => x.kind === "cen"));
  check("distance to a circle", near(distTo(C([0, 0], 5), [8, 0]), 3));
  check("inside a text's box: 0", distTo({ id: "t", layer: "0", t: "text", p: [0, 0], text: "ABCD", h: 5 }, [3, 2]) === 0);
  const r90 = mapEnt(L([1, 0], [2, 0]), rotateAbout([0, 0], Math.PI / 2)) as Ent2D & { t: "line" };
  check("rotated 90°", nearP(r90.a, [0, 1]) && nearP(r90.b, [0, 2]));
  const m = mapEnt({ id: "a", layer: "0", t: "arc", c: [0, 0], r: 5, a0: 0, a1: Math.PI / 2 }, mirrorIn([0, 0], [0, 1])) as Ent2D & { t: "arc" };
  check("an arc mirrored keeps anticlockwise, ends swapped", near(Math.cos(m.a0), -0, 1e-9) && near(Math.cos(m.a1), -1, 1e-9), m);
  const sc = mapEnt(C([1, 1], 2), scaleAbout([0, 0], 2)) as Ent2D & { t: "circle" };
  check("scaled twice about the origin", nearP(sc.c, [2, 2]) && near(sc.r, 4));
  const b = boxOf({ id: "a", layer: "0", t: "arc", c: [0, 0], r: 5, a0: 0, a1: Math.PI })!;
  check("an arc's box reaches its top", nearP(b[1], [5, 5]) && nearP(b[0], [-5, 0]), b);
  check("crossings of two objects", entCrossings(L([-10, 0], [10, 0]), C([0, 0], 5)).length === 2);
}

// ---- Trim and extend (as the classic examples)
{
  const h = L([0, 0], [20, 0], "h");
  const v1 = L([5, -5], [5, 5], "v1");
  const v2 = L([15, -5], [15, 5], "v2");
  const mid = trim(h, [v1, v2], [10, 0.1]);
  check("trim the middle: two pieces left", !!mid && mid.length === 2, mid);
  check("…0 to 5 and 15 to 20", !!mid && mid.some((e) => e.t === "line" && near(Math.min(e.a[0], e.b[0]), 0) && near(Math.max(e.a[0], e.b[0]), 5)) && mid.some((e) => e.t === "line" && near(Math.min(e.a[0], e.b[0]), 15)));
  const end = trim(h, [v1, v2], [18, 0]);
  check("trim an end: one piece 0-15", !!end && end.length === 1 && end[0].t === "line" && near(Math.max(end[0].a[0], end[0].b[0]), 15), end);
  check("nothing crossing: not trimmed", trim(h, [L([0, 5], [10, 5])], [5, 0]) === null);
  const circ = C([0, 0], 5, "c");
  const cut = trim(circ, [L([-10, 0], [10, 0], "x")], [0, 5]);
  check("a circle trimmed by a line: the lower half arc left", !!cut && cut.length === 1 && cut[0].t === "arc" && near((cut[0] as any).r, 5) && near(Math.sin(((cut[0] as any).a0 + (cut[0] as any).a1) / 2 + ((cut[0] as any).a1 < (cut[0] as any).a0 ? Math.PI : 0)), -1, 1e-6), cut);
  const sq: Ent2D = { id: "sq", layer: "0", t: "pline", pts: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true };
  const tsq = trim(sq, [L([5, -5], [5, 15], "cut")], [10, 5]);
  check("a closed polyline trimmed: the right half gone, an open one left", !!tsq && tsq.length === 1 && tsq[0].t === "pline" && !(tsq[0] as any).closed && (tsq[0] as any).pts.every((p: V2) => p[0] <= 5 + 1e-9), tsq);
  const ex = extend(L([0, 0], [3, 0], "e"), [v1], [2.9, 0]);
  check("extend to the boundary at x 5", !!ex && ex.t === "line" && near(ex.b[0], 5), ex);
  const exA = extend(L([0, 0], [3, 0], "e"), [v1], [0.1, 0]);
  check("extend the other end: can't reach (behind)", exA === null);
  const ea = extend({ id: "a", layer: "0", t: "arc", c: [0, 0], r: 5, a0: 0, a1: Math.PI / 4 }, [L([-10, 3], [10, 3], "y3")], [4, 3.5]);
  check("an arc extended round to a line", !!ea && ea.t === "arc" && near(5 * Math.sin(ea.a1), 3, 1e-6), ea);
}

// ---- Offset
{
  const o = offset(L([0, 0], [10, 0]), 2, [5, 5]) as Ent2D & { t: "line" };
  check("a line offset 2 up (the side picked)", near(o.a[1], 2) && near(o.b[1], 2));
  const oc = offset(C([0, 0], 5), 1, [10, 0]) as Ent2D & { t: "circle" };
  check("a circle offset out: r 6", near(oc.r, 6));
  check("a circle offset in past its centre: none", offset(C([0, 0], 1), 2, [0, 0.1]) === null);
  const sq: Ent2D = { id: "sq", layer: "0", t: "pline", pts: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true };
  const out = offset(sq, 1, [20, 5]) as Ent2D & { t: "pline" };
  check("a square offset out by 1: 12 × 12", !!out && near(areaOf(out)!.area, 144, 1e-6), out && areaOf(out));
  const inn = offset(sq, 1, [5, 5]) as Ent2D & { t: "pline" };
  check("…in by 1: 8 × 8", !!inn && near(areaOf(inn)!.area, 64, 1e-6), inn && areaOf(inn));
  const rounded = filletPolyline(sq as Ent2D & { t: "pline" }, 2) as Ent2D & { t: "pline" };
  const ro = offset(rounded, 1, [20, 5]) as Ent2D & { t: "pline" };
  const want = (12 * 12) - (4 - Math.PI) * 9;
  check("a rounded square offset out: its corners rounder (r 3)", !!ro && near(areaOf(ro)!.area, want, 1e-6), [areaOf(ro), want]);
}

// ---- Fillet and chamfer
{
  const a = L([0, 0], [10, 0], "a");
  const b = L([12, 2], [12, 10], "b");
  const f = fillet(a, [5, 0], b, [12, 8], 2)!;
  check("fillet: two lines and an arc", !!f && !!f.arc && f.arc.t === "arc" && near((f.arc as any).r, 2));
  check("…the first line cut back to 10", near(Math.max((f.out[0] as any).a[0], (f.out[0] as any).b[0]), 10));
  check("…the second run down to y 2", near(Math.min((f.out[1] as any).a[1], (f.out[1] as any).b[1]), 2));
  const f0 = fillet(a, [5, 0], b, [12, 8], 0)!;
  check("fillet 0: a sharp corner at (12, 0)", f0.arc === null && f0.out.every((e) => e.t === "line" && nearP(e.b, [12, 0])));
  const ch = chamfer(a, [5, 0], b, [12, 8], 2, 3)!;
  check("chamfer 2 × 3: a line from (10,0) to (12,3)", !!ch.line && ch.line.t === "line" && nearP(ch.line.a, [10, 0]) && nearP(ch.line.b, [12, 3]), ch.line);
  const sq: Ent2D & { t: "pline" } = { id: "sq", layer: "0", t: "pline", pts: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true };
  const fp = filletPolyline(sq, 2);
  check("every corner of a square rounded: area 100 - (4 - π)·4", near(areaOf(fp)!.area, 100 - (4 - Math.PI) * 4, 1e-6), areaOf(fp));
}

// ---- Break, join, explode
{
  const l = L([0, 0], [10, 0]);
  const br = cutOut(l, 3, 6);
  check("break out 3 to 6: two lines", br.length === 2);
  const sp = splitAt(l, [4, 0]);
  check("break at a point: two lines 4 and 6", sp.length === 2 && near(pathLength(sp[0]) + pathLength(sp[1]), 10) && sp.some((e) => near(pathLength(e), 4)));
  const j = join([L([0, 0], [5, 0]), L([5, 0], [10, 0])]);
  check("two lines in line joined: one line 10 long", j.length === 1 && j[0].t === "line" && near(pathLength(j[0]), 10), j);
  const j2 = join([L([0, 0], [5, 0]), L([5, 5], [5, 0]), { id: "a", layer: "0", t: "arc", c: [0, 5], r: 5, a0: 0, a1: Math.PI / 2 }]);
  check("a line, a line turned round and an arc: one polyline", j2.length === 1 && j2[0].t === "pline" && near(pathLength(j2[0]), 10 + Math.PI * 2.5), j2);
  const jc = join([L([0, 0], [10, 0]), L([10, 0], [10, 10]), L([10, 10], [0, 0])]);
  check("three lines round: a closed polyline", jc.length === 1 && jc[0].t === "pline" && !!(jc[0] as any).closed && near(areaOf(jc[0])!.area, 50));
  const sq: Ent2D = rectangle([0, 0], [10, 5], { layer: "0" });
  const ex = explode(sq)!;
  check("a rectangle exploded: four lines", ex.length === 4 && ex.every((e) => e.t === "line"));
  const sl = slot([0, 0], [10, 0], 2, { layer: "0" });
  check("a slot: area 10·4 + π·4", near(areaOf(sl)!.area, 40 + Math.PI * 4, 1e-6), areaOf(sl));
  const exs = explode(sl)!;
  check("a slot exploded: 2 lines and 2 arcs", exs.filter((e) => e.t === "arc").length === 2 && exs.filter((e) => e.t === "line").length === 2);
  const back = join(exs);
  check("…joined back: one closed polyline of the same area", back.length === 1 && near(areaOf(back[0])!.area, 40 + Math.PI * 4, 1e-6), back.map((e) => e.t));
  const blocks = { bolt: { base: [0, 0] as V2, ents: [C([0, 0], 1, "bc"), L([-1, 0], [1, 0], "bl")] } };
  const ins: Ent2D = { id: "i", layer: "Parts", t: "insert", block: "bolt", p: [10, 10], sx: 2, sy: 2, rot: 0 };
  const exi = explode(ins, blocks)!;
  check("a block exploded: its circle moved and scaled, on the insert's layer", exi.some((e) => e.t === "circle" && nearP(e.c, [10, 10]) && near(e.r, 2) && e.layer === "Parts"));
  const st = emptyDraft().dim;
  const dim: Ent2D = { id: "d", layer: "0", t: "dim", kind: "linear", a: [0, 0], b: [40, 0], at: [20, 10] };
  const dd = dimDrawn(dim as any, st);
  check("a linear dimension says 40", dd.text.s === "40" && near(dd.value, 40), dd.text);
  const exd = explode(dim, {}, st)!;
  check("a dimension exploded: lines, arrowheads and its text", exd.some((e) => e.t === "text" && e.text === "40") && exd.filter((e) => e.t === "line").length >= 3);
  const ang = dimDrawn({ id: "a", layer: "0", t: "dim", kind: "angular", c: [0, 0], a: [10, 0], b: [0, 10], at: [5, 5] } as any, st);
  check("an angular dimension says 90°", ang.text.s === "90°", ang.text.s);
  // Settings → angles in degrees and minutes: a 2D angular dimension reads 22° 30′, not 22.5°.
  setDegreeSource(() => "fractional");
  const half = dimDrawn({ id: "a2", layer: "0", t: "dim", kind: "angular", c: [0, 0], a: [10, 0], b: [Math.cos(Math.PI / 8) * 10, Math.sin(Math.PI / 8) * 10], at: [9, 2] } as any, st);
  check("an angular dimension in degrees and minutes says 22° 30′", half.text.s === "22° 30′", half.text.s);
  setDegreeSource(() => "decimal");
  check("…and back in decimals 22.5°", dimDrawn({ id: "a3", layer: "0", t: "dim", kind: "angular", c: [0, 0], a: [10, 0], b: [Math.cos(Math.PI / 8) * 10, Math.sin(Math.PI / 8) * 10], at: [9, 2] } as any, st).text.s === "22.5°");
  const dia = dimDrawn({ id: "a", layer: "0", t: "dim", kind: "diameter", c: [0, 0], a: [5, 0], b: [5, 0], at: [8, 8] } as any, st);
  check("a diameter dimension says Ø10", dia.text.s === "Ø10", dia.text.s);
}

// ---- Stretch, lengthen, arrays, measure
{
  const sq = rectangle([0, 0], [10, 10], { layer: "0" });
  const [st] = stretch([sq], [8, -1], [12, 11], [5, 0]);
  check("stretch the right side 5 on: 15 wide", near(areaOf(st)!.area, 150), areaOf(st));
  const l = lengthen(L([0, 0], [10, 0]), [9, 0], 5)!;
  check("lengthen by 5 at the end picked", l.t === "line" && near(l.b[0], 15));
  const lt = lengthen(L([0, 0], [10, 0]), [1, 0], 0, 4)!;
  check("lengthen to a total of 4 from the start's end", lt.t === "line" && near(pathLength(lt), 4) && near(lt.b[0], 10));
  const ar = arrayRect([C([0, 0], 1)], 3, 4, 10, 5);
  check("a 3 × 4 array: 11 copies", ar.length === 11 && ar.some((e) => e.t === "circle" && nearP(e.c, [30, 10])));
  const ap = arrayPolar([C([10, 0], 1)], [0, 0], 6);
  check("6 round: 5 copies, one at 60°", ap.length === 5 && ap.some((e) => e.t === "circle" && nearP(e.c, [5, 10 * Math.sin(Math.PI / 3)])));
  const path = L([0, 0], [100, 0]);
  const apath = arrayPath([C([0, 0], 1)], path, [0, 0], 5);
  check("5 along a 100 line: every 25", apath.length === 5 && apath.some((e) => e.t === "circle" && nearP(e.c, [75, 0])));
  const pts = pointsAlong(L([0, 0], [10, 0]), 4);
  check("divided in 4: points at 2.5, 5, 7.5", pts.length === 3 && near(pts[1][0], 5));
  const pm = pointsAlong(C([0, 0], 10), undefined, 10);
  check("a mark every 10 round a circle: 6", pm.length === 6, pm.length);
  check("a hexagon inscribed in r 10: area", near(areaOf(polygon([0, 0], [10, 0], 6, true, { layer: "0" }))!.area, (3 * Math.sqrt(3) / 2) * 100, 1e-6));
  check("a square circumscribed round r 5: 10 × 10", near(areaOf(polygon([0, 0], [5, 0], 4, false, { layer: "0" }))!.area, 100, 1e-6));
  const a3 = arc3([10, 0], [0, 10], [-10, 0])!;
  check("the arc through three points: r 10 round the origin", nearP(a3.c, [0, 0]) && near(a3.r, 10) && near(a3.a0, 0) && near(a3.a1, Math.PI));
  check("along a line", near(along(L([0, 0], [10, 0]), [3, 4]), 3));
  const rt = replaceText([{ id: "t", layer: "0", t: "text", p: [0, 0], text: "Steel S235, steel", h: 3 }], "steel", "Alu");
  check("find and replace (any case): 2 found", rt.count === 2 && (rt.ents[0] as any).text === "Alu S235, Alu");
  check("a rectangle with rounded corners: its length", near(pathLength(rectangle([0, 0], [10, 10], { layer: "0" }, 2)), 40 - 16 + Math.PI * 4, 1e-6));
  check("arc piece lengths", near(pieceLen({ k: "a", c: [0, 0], r: 2, a0: 0, a1: Math.PI }), 2 * Math.PI));
}

// ---- Drawings from files
{
  const d = cleanDraft({ layers: [{ name: "Walls", color: "#ff0000" }], ents: [{ id: "a", t: "line", layer: "Gone", a: [0, 0], b: [1, 1] }, { bad: 1 }], current: "Nope" });
  check("a drawing read: layer 0 put back", d.layers[0].name === "0" && d.layers.some((l) => l.name === "Walls"));
  check("…objects on a missing layer moved to 0, junk dropped", d.ents.length === 1 && d.ents[0].layer === "0");
  check("…the current layer one there is", d.current === "0");
  check("…a layer's missing settings filled in", d.layers.find((l) => l.name === "Walls")!.on === true);
}

console.log(failed ? `${failed} failed, ${passed} passed` : `all ${passed} passed`);
process.exit(failed ? 1 : 0);
