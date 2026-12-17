// Run: npx tsx tests/regions.test.ts
import "./clock";
import assert from "node:assert/strict";
import type { SketchEntity } from "../src/doc/types";
import { arrangement, regionRef, resolveRegion } from "../src/sketch/regions";

const rect = (id: string, cx: number, cy: number, w: number, h: number): SketchEntity => ({ id, kind: "rect", center: [cx, cy], w, h, rotation: 0 });
const line = (id: string, a: [number, number], b: [number, number]): SketchEntity => ({ id, kind: "line", a, b });
const summary = (es: SketchEntity[]) =>
  arrangement(es)
    .regions.map((r) => `${r.area.toFixed(2)}${r.holes.length ? `(h${r.holes.length})` : ""}`)
    .sort();

const cases: [string, SketchEntity[], string[]][] = [
  ["single rect", [rect("a", 0, 0, 20, 10)], ["200.00"]],
  // Areas are of the display polygons (96 segments per circle), not exact.
  ["circle in rect → ring + disk", [rect("a", 0, 0, 40, 20), { id: "c", kind: "circle", center: [0, 0], radius: 5 }], ["721.52(h1)", "78.48"]],
  ["two overlapping rects → 3", [rect("a", 0, 0, 20, 20), rect("b", 10, 10, 20, 20)], ["100.00", "300.00", "300.00"]],
  ["four lines → square", [line("1", [0, 0], [10, 0]), line("2", [10, 0], [10, 10]), line("3", [10, 10], [0, 10]), line("4", [0, 10], [0, 0])], ["100.00"]],
  ["line through rect → 2", [rect("a", 0, 0, 20, 10), line("l", [0, -10], [0, 10])], ["100.00", "100.00"]],
  ["D shape (arc + line)", [line("l", [-10, 0], [10, 0]), { id: "a", kind: "arc", a: [10, 0], m: [0, 10], b: [-10, 0] }], ["156.97"]],
  ["dangling line ignored", [rect("a", 0, 0, 20, 10), line("l", [10, 0], [30, 0])], ["200.00"]],
  ["line ending inside splits nothing", [rect("a", 0, 0, 20, 10), line("l", [0, 0], [30, 0])], ["200.00"]],
  ["ellipse", [{ id: "e", kind: "ellipse", center: [0, 0], rx: 10, ry: 5, rotation: 0.3 }], ["156.97"]],
  ["construction ignored", [rect("a", 0, 0, 20, 10), { ...line("l", [0, -10], [0, 10]), construction: true }], ["200.00"]],
  ["closed spline", [{ id: "s", kind: "spline", points: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true, mode: "fit" }], ["*"]],
  ["two circles crossing → 3", [{ id: "c1", kind: "circle", center: [0, 0], radius: 10 }, { id: "c2", kind: "circle", center: [10, 0], radius: 10 }], ["*", "*", "*"]],
  // Lines drawn over a face's outline (the rect): the doubled edges count once.
  ["lines on a rect's edges → 2", [rect("f", 0, 0, 20, 10), line("1", [-10, -5], [0, -5]), line("2", [0, -5], [0, 5]), line("3", [0, 5], [-10, 5]), line("4", [-10, 5], [-10, -5])], ["100.00", "100.00"]],
  // A spline crossing itself is split where it crosses (it had no region at all).
  ["figure-8 spline → 2", [{ id: "s", kind: "spline", points: [[0, 0], [20, 20], [20, 0], [0, 20]], closed: true, mode: "fit" }], ["*", "*"]],
  ["hand-drawn loop past its start → 1", [{ id: "s", kind: "spline", points: [[0, -3], [0, 10], [10, 20], [20, 10], [10, 0], [-3, 0]], closed: false, mode: "fit" }], ["*"]],
  ["hairpin spline (no crossing) → 0", [{ id: "s", kind: "spline", points: [[0, 0], [10, 0], [10.3, 0.4], [0, 0.8]], closed: false, mode: "fit" }], []],
  ["partly overlapping lines → square", [line("1", [0, 0], [10, 0]), line("1b", [3, 0], [14, 0]), line("2", [10, 0], [10, 10]), line("3", [10, 10], [0, 10]), line("4", [0, 10], [0, 0])], ["100.00"]],
  // A line drawn up to a circle and ending on it: the shape it closes is a shape - the circle clear of
  // the bar, just touching it, and crossing it; the end exactly on the circle, and a hair off it either way.
  ...[10.2, 9.4, 8.6].flatMap((cy, k) =>
    [0, 1e-9, -1e-9, 1e-6].map((off): [string, SketchEntity[], string[]] => {
      const on = (ang: number, d: number): [number, number] => [(8.4 + d) * Math.cos(ang), cy + (8.4 + d) * Math.sin(ang)];
      return [
        `a bar, a ring over it, two lines up to the ring (circle ${["clear of", "touching", "crossing"][k]} the bar, ends ${off} off)`,
        [rect("r", 0, 0, 20, 2), { id: "o", kind: "circle", center: [0, cy], radius: 8.4 }, { id: "i", kind: "circle", center: [0, cy], radius: 7 }, line("l", [-10, 1], on(3.1, off)), line("m", [10, 1], on(0.1, -off))],
        new Array(4 + k).fill("*"),
      ];
    }),
  ),
  // An arc's end on a line, and a line's end on a line's middle (a T): both close their shapes.
  ["an arc ending on a line's middle", [line("b", [-10, 0], [10, 0]), { id: "a", kind: "arc", a: [5, 0], m: [0, 5], b: [-5, 0] }], ["*"]],
  ["a T closes two shapes", [rect("a", 0, 0, 20, 10), line("l", [0, -5], [0, 5])], ["100.00", "100.00"]],
  // Three circles, each a hair from passing through another's seam point: seven shapes (the crossing near a seam
  // was moved onto it, the other circle's end was not, and the two shapes there merged into the rest: four).
  ["three overlapping circles → 7", [{ id: "a", kind: "circle", center: [0, 0], radius: 10 }, { id: "b", kind: "circle", center: [10, 0], radius: 10 }, { id: "c", kind: "circle", center: [5, 8.66], radius: 10 }], ["138.92", "138.92", "138.92", "52.32", "52.32", "52.32", "70.38"]],
];

let failed = 0;
for (const [name, es, expected] of cases) {
  const got = summary(es);
  try {
    assert.equal(got.length, expected.length);
    expected.forEach((e, i) => e === "*" || assert.equal(got[i], e));
    console.log("ok  ", name, got.join(" "));
  } catch {
    failed++;
    console.log("FAIL", name, "got", got.join(" "), "expected", expected.join(" "));
  }
}
// A plate with 900 holes, and 100 lines crossing in a grid: found in a fraction
// of a second (pieces and holes were compared each with every other: 1.1 s and 1.4 s).
{
  const k = 30;
  const plate: SketchEntity[] = [{ id: "r", kind: "rect", center: [0, 0], w: k * 20 + 20, h: k * 20 + 20, rotation: 0 }];
  for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) plate.push({ id: `c${i}_${j}`, kind: "circle", center: [(i - k / 2 + 0.5) * 20, (j - k / 2 + 0.5) * 20], radius: 5 });
  const h = 50;
  const grid: SketchEntity[] = [];
  for (let i = 0; i < h; i++) grid.push({ id: `g${i}`, kind: "line", a: [0, i * 10], b: [h * 10, i * 10 + 1] }, { id: `v${i}`, kind: "line", a: [i * 10 + 0.5, -5], b: [i * 10 + 1, h * 10 + 5] });
  for (const [name, es, want] of [
    ["a plate with 900 holes", plate, 901],
    ["100 lines crossing in a grid", grid, (h - 1) * (h - 1)],
  ] as [string, SketchEntity[], number][]) {
    const t = performance.now();
    const arr = arrangement(es);
    const ms = performance.now() - t;
    const holes = arr.regions.reduce((n, r) => n + r.holes.length, 0);
    const ok = arr.regions.length === want && ms < 600 && (es !== plate || holes === 900);
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", name, `${arr.regions.length} regions, ${Math.round(ms)} ms`);
  }
}
{
  // One outline of 20000 points (a contour from a drawing): its shape is found (it ran out of stack).
  const n = 20000;
  const points = Array.from({ length: n }, (_, i): [number, number] => [50 * Math.cos((2 * Math.PI * i) / n), 50 * Math.sin((2 * Math.PI * i) / n)]);
  let area = NaN;
  try {
    area = arrangement([{ id: "p", kind: "polyline", closed: true, points }]).regions.reduce((s, r) => s + r.area, 0);
  } catch {
    // (Below: no area.)
  }
  const want = (n / 2) * 2500 * Math.sin((2 * Math.PI) / n);
  const ok = Math.abs(area - want) < 1e-6 * want;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "an outline of 20000 points: one shape", `${area} (${want})`);
}
{
  // Three overlapping circles, the middle piece picked, then one circle moved 2 mm up: the middle piece is still the
  // one found (its stretch of one circle no longer ran over that circle's start, and it was taken for another piece).
  const C = (id: string, x: number, y: number): SketchEntity => ({ id, kind: "circle", center: [x, y], radius: 10 });
  const inside = (r: { outer: { poly: [number, number][] } }, q: [number, number]) => {
    let c = false;
    const P = r.outer.poly;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > q[1] !== P[j][1] > q[1] && q[0] < ((P[j][0] - P[i][0]) * (q[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
    return c;
  };
  const before = arrangement([C("a", 0, 0), C("b", 10, 0), C("c", 5, 8.66)]);
  const ref = regionRef(before.regions.find((r) => inside(r, [5, 2.9]))!);
  for (const [name, es, q] of [
    ["one circle moved 2 mm up", [C("a", 0, 0), C("b", 10, 0), C("c", 5, 10.66)], [5, 4]],
    ["all turned 30 degrees", [C("a", 0, 0), C("b", 8.66, 5), C("c", 0, 10)], [3, 4.6]],
  ] as [string, SketchEntity[], [number, number]][]) {
    const got = resolveRegion(arrangement(es), ref);
    const ok = !!got && inside(got, q);
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `the middle of three circles, ${name}: still the middle`, got?.centroid);
  }
}
{
  // Two overlapping circles, each of the three pieces picked, then the whole sketch turned half round: each pick is
  // still its own piece (the lens's stretch of each circle came to where a crescent's had been).
  const C = (id: string, x: number, y: number): SketchEntity => ({ id, kind: "circle", center: [x, y], radius: 10 });
  const at = (r: { centroid: [number, number] }) => r.centroid.map((v) => Math.round(v)).join(",");
  const before = arrangement([C("a", 0, 0), C("b", 12, 0)]);
  const turned = arrangement([C("a", 0, 0), C("b", -12, 0)]);
  for (const r of before.regions) {
    const got = resolveRegion(turned, regionRef(r));
    const want = `${-Math.round(r.centroid[0])},${-Math.round(r.centroid[1])}`.replace("-0", "0");
    const ok = !!got && at(got).replace("-0", "0") === want;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", `two circles turned half round: the piece at ${at(r)} is now at ${want}`, got && at(got));
  }
  // The right crescent picked, then the right circle deleted: the piece is gone (it was taken to be the left circle,
  // which it lay outside of). The left crescent with the right circle deleted is the left circle.
  const right = before.regions.find((r) => r.centroid[0] > 12)!;
  const left = before.regions.find((r) => r.centroid[0] < 0)!;
  const alone = arrangement([C("a", 0, 0)]);
  const gone = resolveRegion(alone, regionRef(right));
  const kept = resolveRegion(alone, regionRef(left));
  const ok = gone === null && kept !== null;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "two circles, the right one deleted: its crescent is gone, the left crescent is the left circle", gone?.centroid, kept?.centroid);
}
{
  // Two rings round one centre cut by a strip: the upper half of the outer ring picked, then the outer circle moved a
  // little. Still that half ring (its middle is outside it, and it was taken to lie inside the inner circle too, so a
  // piece of the inner disc was found).
  const C = (id: string, x: number, y: number, r: number): SketchEntity => ({ id, kind: "circle", center: [x, y], radius: r });
  const holds = (r: { outer: { poly: [number, number][] }; holes: { poly: [number, number][] }[] }, q: [number, number]) => {
    const inP = (P: [number, number][]) => {
      let c = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > q[1] !== P[j][1] > q[1] && q[0] < ((P[j][0] - P[i][0]) * (q[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c;
      return c;
    };
    return inP(r.outer.poly) && !r.holes.some((h) => inP(h.poly));
  };
  const before = arrangement([C("a", 0, 0, 8), C("b", 0, 0, 14), rect("r", 1, 0, 60, 4)]);
  const half = before.regions.find((r) => holds(r, [0, 11]))!;
  const ref = regionRef(half);
  const got = resolveRegion(arrangement([C("a", 0, 0, 8), C("b", 0.8, 0.5, 14), rect("r", 1, 0, 60, 4)]), ref);
  let ok = JSON.stringify(ref.i) === "[false,true,false]" && !!got && holds(got, [0, 11]);
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "half of a ring cut by a strip, the outer circle moved: still the half ring", ref.i, got?.centroid);
  // A pick saved before picks knew which curves they lie inside (no i) is found as it always was: three circles, the
  // middle picked, one moved 2 mm up.
  const T = (id: string, x: number, y: number) => C(id, x, y, 10);
  const three = arrangement([T("a", 0, 0), T("b", 10, 0), T("c", 5, 8.66)]);
  const { i: _i, ...saved } = regionRef(three.regions.find((r) => holds(r, [5, 2.9]))!);
  const old = resolveRegion(arrangement([T("a", 0, 0), T("b", 10, 0), T("c", 5, 10.66)]), saved);
  ok = !!old && Math.abs(old.area - 72.0554) < 1e-3 && old.centroid[1] < 0;
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", "a pick saved before, the middle of three circles, one moved: found as before", old?.area, old?.centroid);
  // A small circle across a round face's edge, the half inside picked; the face then made bigger, so the circle lies
  // inside it. The circle is found, not the face round it (the knob's whole bottom was cut away).
  {
    const was = arrangement([C("bnd", 0, 0, 15), C("c", 15, 0, 1.2)]);
    const lens = regionRef(was.regions.find((r) => r.area < 3 && r.centroid[0] < 15)!);
    const got2 = resolveRegion(arrangement([C("bnd", 0, 0, 17), C("c", 15, 0, 1.2)]), lens);
    ok = !!got2 && Math.abs(got2.area - Math.PI * 1.44) < 0.05;
    if (!ok) failed++;
    console.log(ok ? "ok  " : "FAIL", "half a circle across a round edge, the edge moved out past it: the circle, not the face round it", got2?.area);
  }
}
process.exit(failed ? 1 : 0);
