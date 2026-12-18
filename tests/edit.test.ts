// Run: npx tsx tests/edit.test.ts
import assert from "node:assert/strict";
import type { SketchEntity } from "../src/doc/types";
import { chamferCorner, splitAny, connectedChain, extend, filletCorner, filletEnds, joinEnds, offsetChain, splitEntity, mirrorXf, offsetEntity, transformEntity, trim } from "../src/sketch/edit";
import { arrangement } from "../src/sketch/regions";
import { closestOnPrim, entityPrims, evalPrim, splinePoints } from "../src/sketch/curves";

const kinds = (es: SketchEntity[]) => es.map((e) => e.kind).sort().join(",");
const checks: [string, () => void][] = [
  ["trim a circle between two lines that end a hair off it → the far arc stays", () => {
    for (const off of [0, 7e-5, 5e-4, -7e-5]) {
      const es: SketchEntity[] = [{ id: "c", kind: "circle", center: [70, 0], radius: 12 }, { id: "l1", kind: "line", a: [0, 12], b: [70, 12 + off] }, { id: "l2", kind: "line", a: [0, -12], b: [70, -12 - off] }];
      const out = trim(es, "c", [58, 0]);
      const arc = out.find((e) => e.id === "c");
      assert.ok(arc && arc.kind === "arc", `off ${off}: ${JSON.stringify(out)}`);
      assert.ok(Math.abs(arc.m[0] - 82) < 1e-9 && Math.abs(arc.m[1]) < 1e-9, JSON.stringify(arc));
    }
    // A line that stops well short of the circle (a tenth) is no cut: the lone circle tapped goes.
    const far: SketchEntity[] = [{ id: "c", kind: "circle", center: [70, 0], radius: 12 }, { id: "l1", kind: "line", a: [0, 12], b: [70, 12.1] }];
    assert.equal(trim(far, "c", [58, 0]).filter((e) => e.id === "c").length, 0);
  }],
  ["trim a line crossed at a slant by one that ends a hair past it → no stub left", () => {
    for (const end of [[10.0005, 0.0005], [10.00003, 0.00003]] as [number, number][]) {
      for (const [at, keepLen] of [[[15, 0], 10], [[3, 0], 10]] as [[number, number], number][]) {
        const es: SketchEntity[] = [{ id: "h", kind: "line", a: [0, 0], b: [20, 0] }, { id: "d", kind: "line", a: [5, -5], b: end }];
        const hs = trim(es, "h", at).filter((e) => e.id !== "d");
        assert.equal(hs.length, 1, `end ${end} tap ${at}: ${JSON.stringify(hs)}`);
        const l = hs[0] as Extract<SketchEntity, { kind: "line" }>;
        assert.ok(l.id === "h" && Math.abs(Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) - keepLen) < 1e-6, JSON.stringify(l));
      }
    }
    // A line ending a hair short of the other, at a slant, still cuts it there.
    const short: SketchEntity[] = [{ id: "h", kind: "line", a: [0, 0], b: [20, 0] }, { id: "d", kind: "line", a: [5, -5], b: [9.9995, -0.0005] }];
    assert.equal(trim(short, "h", [15, 0]).filter((e) => e.id !== "d").length, 1);
  }],
  ["trim circle crossed by a line → arc remains", () => {
    const es: SketchEntity[] = [{ id: "c", kind: "circle", center: [0, 0], radius: 10 }, { id: "l", kind: "line", a: [-20, 0], b: [20, 0] }];
    const out = trim(es, "c", [0, 10]);
    assert.equal(kinds(out), "arc,line");
    assert.equal(arrangement(out).regions.length, 1); // half disc
  }],
  ["trim middle of a line between two crossings", () => {
    const es: SketchEntity[] = [{ id: "l", kind: "line", a: [0, 0], b: [30, 0] }, { id: "v1", kind: "line", a: [10, -5], b: [10, 5] }, { id: "v2", kind: "line", a: [20, -5], b: [20, 5] }];
    const out = trim(es, "l", [15, 0]);
    assert.equal(out.filter((e) => e.kind === "line").length, 4);
  }],
  ["trim tapped right on a crossing: one piece goes, the nearer, of the curve tapped only", () => {
    const v: SketchEntity = { id: "v", kind: "line", a: [0, -10], b: [0, 10] };
    // Crossed in its middle: it went whole.
    const one = trim([{ id: "h", kind: "line", a: [-10, 0], b: [10, 0] }, v], "h", [0, 0]);
    assert.deepEqual(one.map((e) => e.id).sort(), ["h", "v"]);
    // Crossed twice, tapped on the first crossing: the short end piece goes, the middle and far pieces stay.
    const w: SketchEntity = { id: "w", kind: "line", a: [10, -10], b: [10, 10] };
    const two = trim([{ id: "h", kind: "line", a: [-4, 0], b: [30, 0] }, v, w], "h", [0, 0]);
    const left = two.filter((e) => e.kind === "line" && e.a[1] === 0 && e.b[1] === 0).map((e) => e.kind === "line" ? [e.a[0], e.b[0]] : []);
    assert.deepEqual(left, [[0, 10], [10, 30]]);
    assert.ok(two.some((e) => e.id === "v") && two.some((e) => e.id === "w"));
  }],
  ["trim one side of a rect", () => {
    const es: SketchEntity[] = [{ id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0 }];
    const out = trim(es, "r", [0, 5]);
    assert.equal(out.length, 3);
  }],
  ["fillet a rect corner", () => {
    const es: SketchEntity[] = [{ id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0 }];
    const out = filletCorner(es, [10, 5], 2, 0.5)!;
    assert.equal(kinds(out), "arc,line,line,line,line");
    const r = arrangement(out).regions;
    assert.equal(r.length, 1);
    assert.ok(Math.abs(r[0].area - (200 - (4 - Math.PI)) ) < 0.05, `area ${r[0].area}`);
  }],
  ["offset rect outward", () => {
    const o = offsetEntity({ id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0 }, 2)!;
    assert.deepEqual([o.kind, (o as any).w, (o as any).h], ["rect", 24, 14]);
  }],
  ["offset a closed spline into a tight bend: one shape, no loops at its ends", () => {
    const s: SketchEntity = { id: "s", kind: "spline", points: [[20, 0], [0, 10], [-20, 0], [0, -10]], closed: true, mode: "fit" };
    for (const d of [-3, -6]) {
      const r = arrangement([offsetEntity(s, d)!]).regions;
      assert.equal(r.length, 1, `${d}: ${r.map((x) => x.area.toFixed(2))}`);
    }
    // Where it bends gently, the area is the shape's grown by its length times the distance.
    const c: SketchEntity = { id: "c", kind: "spline", points: Array.from({ length: 8 }, (_, i) => [10 * Math.cos((i * Math.PI) / 4) * (i % 2 ? 1.3 : 1), 10 * Math.sin((i * Math.PI) / 4)] as [number, number]), closed: true, mode: "fit" };
    const a0 = arrangement([c]).regions[0].area;
    const pts = entityPrims(c)[0];
    let len = 0;
    for (let i = 1; i <= 400; i++) { const [p, q] = [evalPrim(pts, (i - 1) / 400), evalPrim(pts, i / 400)]; len += Math.hypot(q[0] - p[0], q[1] - p[1]); }
    for (const d of [-3, -1, 1, 3]) {
      const a = arrangement([offsetEntity(c, d)!]).regions;
      const want = a0 + d * len + Math.PI * d * d;
      assert.ok(a.length === 1 && Math.abs(a[0].area - want) < 1e-3 * want, `${d}: ${a.map((x) => x.area)} / ${want}`);
    }
  }],
  ["extend a line to a circle", () => {
    const es: SketchEntity[] = [{ id: "l", kind: "line", a: [-5, 0], b: [0, 0] }, { id: "c", kind: "circle", center: [20, 0], radius: 5 }];
    const out = extend(es, "l", [0, 0])!;
    const l = out.find((e) => e.id === "l") as any;
    assert.ok(Math.abs(l.b[0] - 15) < 0.05, `x=${l.b[0]}`);
  }],
  ["join two lines into a corner (picked halves)", () => {
    const es: SketchEntity[] = [{ id: "h", kind: "line", a: [0, 0], b: [10, 0] }, { id: "v", kind: "line", a: [20, 5], b: [20, 15] }];
    const out = joinEnds(es, { id: "h", at: [8, 0] }, { id: "v", at: [20, 7] })!;
    const h = out.find((e) => e.id === "h") as any;
    const v = out.find((e) => e.id === "v") as any;
    assert.deepEqual([h.a, h.b, v.a, v.b].map((p) => p.map((x: number) => Math.round(x * 1e6) / 1e6)), [[0, 0], [20, 0], [20, 0], [20, 15]]);
    assert.equal(arrangement(out).regions.length, 0);
  }],
  ["join line to arc: arc follows its circle", () => {
    // Quarter arc of radius 10 around the origin, from (10,0) to (0,10); a line below it.
    const es: SketchEntity[] = [{ id: "a", kind: "arc", a: [10, 0], m: [7.0710678, 7.0710678], b: [0, 10] }, { id: "l", kind: "line", a: [-20, -5], b: [-12, -5] }];
    const out = joinEnds(es, { id: "a", at: [1, 9.9] }, { id: "l", at: [-13, -5] })!;
    const a = out.find((e) => e.id === "a") as any;
    const l = out.find((e) => e.id === "l") as any;
    const meet = [-Math.sqrt(75), -5];
    assert.ok(Math.hypot(a.b[0] - meet[0], a.b[1] - meet[1]) < 1e-6 && Math.hypot(l.b[0] - meet[0], l.b[1] - meet[1]) < 1e-6, JSON.stringify([a.b, l.b]));
    assert.ok(Math.abs(Math.hypot(...(a.m as [number, number])) - 10) < 1e-6 && a.m[1] > 0, "mid stays on the circle, upper side");
  }],
  ["join: the line to reach tapped on its far half grows at its near end, not turned round", () => {
    const es: SketchEntity[] = [{ id: "h", kind: "line", a: [0, 0], b: [20, 0] }, { id: "v", kind: "line", a: [25, 12], b: [25, 20] }];
    const out = joinEnds(es, { id: "v", at: [25, 13] }, { id: "h", at: [5, 0] })!;
    const h = out.find((e) => e.id === "h") as any;
    const v = out.find((e) => e.id === "v") as any;
    assert.deepEqual([h.a, h.b, v.a, v.b], [[0, 0], [25, 0], [25, 0], [25, 20]]);
  }],
  ["both halves of one arc close it into a circle", () => {
    const es: SketchEntity[] = [{ id: "a", kind: "arc", a: [10, 0], m: [0, 10], b: [-10, 0] }];
    const out = joinEnds(es, { id: "a", at: [9, 3] }, { id: "a", at: [-9, 3] })!;
    assert.equal(out[0].kind, "circle");
  }],
  ["split a line at its middle", () => {
    const out = splitEntity([{ id: "l", kind: "line", a: [0, 0], b: [10, 0] }], "l", "l2")!;
    assert.deepEqual(out.map((e: any) => [e.id, e.a, e.b]), [["l", [0, 0], [5, 0]], ["l2", [5, 0], [10, 0]]]);
  }],
  ["split an arc at a tapped point", () => {
    const out = splitEntity([{ id: "a", kind: "arc", a: [10, 0], m: [0, 10], b: [-10, 0] }], "a", "a2", [7.07, 7.07])! as any[];
    assert.ok(Math.hypot(out[0].b[0] - 7.0710678, out[0].b[1] - 7.0710678) < 1e-3 && out[1].a === out[0].b);
    assert.ok(Math.abs(Math.hypot(...(out[0].m as [number, number])) - 10) < 1e-9 && out[0].m[1] > 0);
  }],
  ["fillet two separate lines picked by halves", () => {
    const es: SketchEntity[] = [{ id: "h", kind: "line", a: [0, 0], b: [10, 0] }, { id: "v", kind: "line", a: [20, 5], b: [20, 15] }];
    const out = filletEnds(es, { id: "h", at: [8, 0] }, { id: "v", at: [20, 7] }, 3)!;
    assert.equal(kinds(out), "arc,line,line");
    const h = out.find((e) => e.id === "h") as any;
    assert.ok(Math.abs(h.b[0] - 17) < 1e-6, `h ends at ${h.b}`);
  }],
  ["chain: a square of four lines is found and closed", () => {
    const sq: SketchEntity[] = [{ id: "1", kind: "line", a: [0, 0], b: [10, 0] }, { id: "2", kind: "line", a: [10, 10], b: [10, 0] }, { id: "3", kind: "line", a: [10, 10], b: [0, 10] }, { id: "4", kind: "line", a: [0, 10], b: [0, 0] }];
    const c = connectedChain(sq, "3")!;
    assert.equal(c.links.length, 4);
    assert.ok(c.closed);
  }],
  ["offset a closed chain outward stays closed", () => {
    const sq: SketchEntity[] = [{ id: "1", kind: "line", a: [0, 0], b: [10, 0] }, { id: "2", kind: "line", a: [10, 10], b: [10, 0] }, { id: "3", kind: "line", a: [10, 10], b: [0, 10] }, { id: "4", kind: "line", a: [0, 10], b: [0, 0] }];
    const out = offsetChain(sq, "1", 1)!;
    const regions = arrangement(out.slice(4)).regions;
    assert.equal(regions.length, 1);
    assert.ok(Math.abs(regions[0].area - 144) < 1e-6, `area ${regions[0].area}`);
  }],
  ["offset a rounded chain (line–arc–line) inward", () => {
    // U shape closed: bottom line, right arc, top line, left line.
    const es: SketchEntity[] = [
      { id: "b", kind: "line", a: [0, 0], b: [10, 0] },
      { id: "r", kind: "arc", a: [10, 0], m: [15, 5], b: [10, 10] },
      { id: "t", kind: "line", a: [10, 10], b: [0, 10] },
      { id: "l", kind: "line", a: [0, 10], b: [0, 0] },
    ];
    const out = offsetChain(es, "t", -1)!;
    const regions = arrangement(out.slice(4)).regions;
    assert.equal(regions.length, 1);
    const expect = 9 * 8 + (Math.PI * 16) / 2; // 9 x 8 box + half disc of radius 4
    assert.ok(Math.abs(regions[0].area - expect) < 0.05, `area ${regions[0].area} vs ${expect}`);
  }],
  ["a rectangle offset in by half its height is refused, not squeezed to a doubled line", () => {
    const p: [number, number][] = [[0, 0], [40, 0], [40, 20], [0, 20]];
    const r: SketchEntity[] = p.map((a, i) => ({ id: "r" + i, kind: "line", a, b: p[(i + 1) % 4] }));
    assert.equal(offsetChain(r, "r0", -10), null);
    // A hair less still makes the thin rectangle, 20.2 x 0.2.
    const thin = arrangement(offsetChain(r, "r0", -9.9)!.slice(4)).regions;
    assert.equal(thin.length, 1);
    assert.ok(Math.abs(thin[0].area - 20.2 * 0.2) < 1e-6, `area ${thin[0].area}`);
  }],
  ["a corner with a construction diagonal ending on it rounds and cuts the outline's two sides", () => {
    const p: [number, number][] = [[0, 0], [40, 0], [40, 20], [0, 20]];
    // (The diagonal drawn first, so it comes before the sides.)
    const es: SketchEntity[] = [{ id: "k", kind: "line", a: [0, 20], b: [40, 0], construction: true }, ...p.map((a, i): SketchEntity => ({ id: "r" + i, kind: "line", a, b: p[(i + 1) % 4] }))];
    for (const out of [filletCorner(es, [40, 0], 5, 1e-6)!, chamferCorner(es, [40, 0], 5, 1e-6)!]) {
      const by = new Map(out.map((e) => [e.id, e as any]));
      const at = (q: number[], x: number, y: number) => Math.hypot(q[0] - x, q[1] - y) < 1e-9;
      assert.ok(at(by.get("r0").b, 35, 0) && at(by.get("r1").a, 40, 5), JSON.stringify([by.get("r0"), by.get("r1")]));
      assert.deepEqual(by.get("k").b, [40, 0]);
      const made = out.find((e) => !by.has(e.id) || !["k", "r0", "r1", "r2", "r3"].includes(e.id)) as any;
      assert.ok(made && !made.construction && at(made.a, 35, 0) && at(made.b, 40, 5), JSON.stringify(made));
      assert.equal(arrangement(out).regions.length, 1, "the outline stays closed");
    }
  }],
  ["mirror a rect keeps size", () => {
    const m = transformEntity({ id: "r", kind: "rect", center: [10, 0], w: 4, h: 2, rotation: 0 }, mirrorXf([0, -1], [0, 1]), true) as any;
    assert.ok(Math.abs(m.center[0] + 10) < 1e-9 && Math.abs(m.w - 4) < 1e-9);
  }],
  ["the nearest point on a circle just before its start is found exactly", () => {
    // (Points 30 outside a circle of 500, just either side of where it starts: where its first and last samples
    // were equally near, the nearest point was looked for after the start only, and found 0.8 off.)
    const P = entityPrims({ id: "c", kind: "circle", center: [0, 0], radius: 500 })[0];
    for (let k = -20; k <= 20; k++) {
      const a = (k * Math.PI) / 1920;
      const c = closestOnPrim(P, [530 * Math.cos(a), 530 * Math.sin(a)]).pt;
      assert.ok(Math.hypot(c[0] - 500 * Math.cos(a), c[1] - 500 * Math.sin(a)) < 1e-4, `${k}: ${c}`);
    }
  }],
];

let n = 0;
const nid = () => `n${++n}`;
checks.push(
  ["split a rectangle side: it comes apart into lines, that side in two", () => {
    const es: SketchEntity[] = [{ id: "r", kind: "rect", center: [0, 0], w: 20, h: 10, rotation: 0 }];
    const out = splitAny(es, "r", [3, 5.2], 1, false, nid)!;
    assert.equal(kinds(out.entities), "line,line,line,line,line");
    assert.equal(arrangement(out.entities).regions.length, 1);
  }],
  ["split a circle where the grid crosses it: two half circles", () => {
    const es: SketchEntity[] = [{ id: "c", kind: "circle", center: [0.3, 0.2], radius: 5 }];
    const out = splitAny(es, "c", [5.1, 1.4], 1, false, nid)!;
    assert.equal(kinds(out.entities), "arc,arc");
    const a = out.entities[0] as any;
    // On a grid line (x or y a whole number).
    assert.ok([a.a[0], a.a[1]].some((v: number) => Math.abs(v - Math.round(v)) < 1e-6), JSON.stringify(a.a));
    assert.equal(arrangement(out.entities).regions.length, 1);
  }],
  ["split an open spline and open a closed one", () => {
    const open: SketchEntity = { id: "s", kind: "spline", points: [[0, 0], [10, 5], [20, 0], [30, 5]], closed: false, mode: "fit" };
    const o = splitAny([open], "s", [14.8, 3], 1, false, nid)!;
    assert.equal(o.entities.length, 2);
    const ring: SketchEntity = { id: "k", kind: "spline", points: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true, mode: "fit" };
    const k = splitAny([ring], "k", [5, -0.4], 1, false, nid)!;
    assert.equal(k.entities.length, 1);
    assert.equal((k.entities[0] as any).closed, false);
  }],
  ["split a spline of control points or a part of an ellipse: the pieces stay on the curve", () => {
    // (A control spline's split point went in among its control points, which the curve does not pass through: the
    // pieces bent 4 mm off a 40 mm curve. A part of an ellipse became splines 0.04 off it.)
    const off = (pieces: SketchEntity[], was: SketchEntity) => {
      const p0 = entityPrims(was)[0];
      let worst = 0;
      for (const e of pieces) for (const p of entityPrims(e)) for (let i = 0; i <= 100; i++) worst = Math.max(worst, closestOnPrim(p0, evalPrim(p, i / 100)).d);
      return worst;
    };
    const ctrl: SketchEntity = { id: "s", kind: "spline", points: [[0, 0], [10, 20], [20, -10], [30, 15], [40, 0]], closed: false, mode: "control" };
    const at = evalPrim(entityPrims(ctrl)[0], 0.5);
    const a = splitAny([ctrl], "s", at, 1, true, nid)!;
    assert.equal(a.entities.length, 2);
    assert.ok(off(a.entities, ctrl) < 0.2, String(off(a.entities, ctrl)));
    // Its ends where they were.
    const ends = a.entities.map((x) => (x as Extract<SketchEntity, { kind: "spline" }>).points);
    assert.ok(Math.hypot(...ends[0][0]) < 1e-9 && Math.hypot(ends[1][ends[1].length - 1][0] - 40, ends[1][ends[1].length - 1][1]) < 1e-9, JSON.stringify(ends.map((e) => [e[0], e[e.length - 1]])));
    const ring: SketchEntity = { ...ctrl, points: ctrl.points.slice(0, 4), closed: true };
    const r = splitAny([ring], "s", evalPrim(entityPrims(ring)[0], 0.3), 1, true, nid)!;
    assert.ok(r.entities.length === 1 && (r.entities[0] as any).closed === false && off(r.entities, ring) < 0.2, String(off(r.entities, ring)));
    const ell: SketchEntity = { id: "e", kind: "ellipse", center: [0, 0], rx: 20, ry: 8, rotation: 0.3, a0: 0, sweep: 2 };
    const e = splitAny([ell], "e", evalPrim(entityPrims(ell)[0], 0.3), 1, true, nid)!;
    assert.equal(kinds(e.entities), "ellipse,ellipse");
    assert.ok(off(e.entities, ell) < 1e-9, String(off(e.entities, ell)));
  }],
  ["control-point spline starts and ends on its first and last points", () => {
    const pts = splinePoints([[0, 0], [10, 10], [20, -5], [30, 0]], false, "control");
    assert.deepEqual(pts[0], [0, 0]);
    assert.deepEqual(pts[pts.length - 1], [30, 0]);
  }],
  ["trim a circle touched once where it starts: it goes, no piece of no length left", () => {
    const c: SketchEntity = { id: "c", kind: "circle", center: [0, 0], radius: 10 };
    for (const other of [
      { id: "l", kind: "line", a: [10, 0], b: [20, 0] },
      { id: "l", kind: "line", a: [10, -5], b: [10, 5] },
      { id: "l", kind: "circle", center: [20, 0], radius: 10 },
    ] as SketchEntity[]) assert.deepEqual(trim([c, other], "c", [0, 10]).map((e) => e.id), ["l"]);
    const el: SketchEntity = { id: "c", kind: "ellipse", center: [0, 0], rx: 10, ry: 5, rotation: 0 };
    assert.deepEqual(trim([el, { id: "l", kind: "line", a: [10, -5], b: [10, 5] }], "c", [0, 5]).map((e) => e.id), ["l"]);
    // Cut twice, once where it starts: the half not tapped stays.
    const out = trim([c, { id: "l", kind: "line", a: [-20, 0], b: [20, 0] }], "c", [0, -10]);
    const arc = out.find((e) => e.id === "c");
    assert.ok(arc?.kind === "arc" && Math.hypot(arc.a[0] - arc.b[0], arc.a[1] - arc.b[1]) > 19.99);
  }],
);

let failed = 0;
for (const [name, fn] of checks) {
  try {
    fn();
    console.log("ok  ", name);
  } catch (e) {
    failed++;
    console.log("FAIL", name, "-", (e as Error).message);
  }
}
process.exit(failed ? 1 : 0);
