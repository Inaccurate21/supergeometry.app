// Run: npx tsx tests/dxfread.test.ts
// DXF files as CAD programs write them, read in as drawn:
// - A polyline's rounded corners and slot ends (bulges): came in as straight corners.
// - Arcs, circles and polylines mirrored in AutoCAD (written seen from below: extrusion 0, 0, -1): came in mirrored
//   back, in the wrong place.
// - A part of an ellipse (start and end given): came in whole. And then a whole one written to 6 decimals
//   (0.000000 to 6.283185) came in as a part that only nearly closed, and one written to 4 or fewer (0.0000 to
//   6.2831) as a part that did not close at all.
// - Construction curves, which export puts on a CONSTRUCTION layer: came back in as curves of the outline. And then
//   another program's drawing all on a layer named Construction came in as construction only, nothing to build.
import { check, done } from "./kit";
import type { SketchEntity } from "../src/doc/types";
import { entityPrims, isClosedPrim, samplePrim } from "../src/sketch/curves";

(globalThis as { window?: unknown }).window ??= globalThis;
const { parseDXF } = await import("../src/io/insert");

const file = (...ents: (string | number)[][]) => ["0", "SECTION", "2", "ENTITIES", ...ents.flat().map(String), "0", "ENDSEC", "0", "EOF", ""].join("\n");
const box = (es: SketchEntity[]) => {
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  for (const e of es)
    for (const p of entityPrims(e))
      for (const q of samplePrim(p, 0, 1, 256)) {
        lo[0] = Math.min(lo[0], q[0]);
        lo[1] = Math.min(lo[1], q[1]);
        hi[0] = Math.max(hi[0], q[0]);
        hi[1] = Math.max(hi[1], q[1]);
      }
  return [lo, hi].map((v) => v.map((x) => Math.round(x * 1000) / 1000));
};
const same = (a: number[][], b: number[][], tol = 0.01) => a.every((p, i) => p.every((x, k) => Math.abs(x - b[i][k]) < tol));

{
  // A slot 20 long, 10 wide: two straight sides and two half circles (bulge 1), as a closed LWPOLYLINE.
  const slot = parseDXF(file(["0", "LWPOLYLINE", "8", "0", "90", 4, "70", 1, "10", 0, "20", 0, "42", 0, "10", 20, "20", 0, "42", 1, "10", 20, "20", 10, "42", 0, "10", 0, "20", 10, "42", 1]));
  check("a slot drawn as a polyline with bulges: its round ends come in round", same(box(slot), [[-5, 0], [25, 10]]) && slot.filter((e) => e.kind === "arc").length === 2, { box: box(slot), kinds: slot.map((e) => e.kind) });
  // An old-style POLYLINE of VERTEXes: a line, then a quarter circle clockwise (bulge -0.4142) round (10, -5).
  const old = parseDXF(file(["0", "POLYLINE", "8", "0", "66", 1, "70", 0, "0", "VERTEX", "8", "0", "10", 0, "20", 0, "42", 0, "0", "VERTEX", "8", "0", "10", 10, "20", 0, "42", -Math.tan(Math.PI / 8), "0", "VERTEX", "8", "0", "10", 15, "20", -5, "0", "SEQEND"]));
  const q = old.find((e) => e.kind === "arc") as Extract<SketchEntity, { kind: "arc" }> | undefined;
  const mid = [10 + 5 * Math.SQRT1_2, -5 + 5 * Math.SQRT1_2];
  check("an old-style POLYLINE: its quarter circle comes in, through its middle", !!q && Math.hypot(q.m[0] - mid[0], q.m[1] - mid[1]) < 1e-9, { kinds: old.map((e) => e.kind), m: q?.m });
  const plain = parseDXF(file(["0", "LWPOLYLINE", "8", "0", "90", 3, "70", 0, "10", 0, "20", 0, "10", 10, "20", 0, "10", 10, "20", 5]));
  check("a polyline with no bulges stays one polyline", plain.length === 1 && plain[0].kind === "polyline");
}
{
  // An arc, centre (10, 0) r 5, 0 to 90 degrees seen from below: from above, centre (-10, 0), from 90 to 180.
  const arc = parseDXF(file(["0", "ARC", "8", "0", "10", 10, "20", 0, "30", 0, "40", 5, "210", 0, "220", 0, "230", -1, "50", 0, "51", 90]));
  check("an arc seen from below: where it is from above", same(box(arc), [[-15, 0], [-10, 5]]), box(arc));
  const circle = parseDXF(file(["0", "CIRCLE", "8", "0", "10", 10, "20", 3, "30", 0, "40", 2, "210", 0, "220", 0, "230", -1]));
  check("...a circle", circle[0]?.kind === "circle" && same([circle[0].center], [[-10, 3]]), circle);
  const poly = parseDXF(file(["0", "LWPOLYLINE", "8", "0", "90", 2, "70", 0, "210", 0, "220", 0, "230", -1, "10", 0, "20", 0, "42", 1, "10", 10, "20", 0]));
  check("...a polyline with a bulge (its half circle under, from above)", same(box(poly), [[-10, -5], [0, 0]]), box(poly));
  const line = parseDXF(file(["0", "LINE", "8", "0", "10", 1, "20", 2, "11", 3, "21", 4, "210", 0, "220", 0, "230", -1]));
  check("...a line is where it says (its ends are not seen from below)", line[0]?.kind === "line" && same([line[0].a, line[0].b], [[1, 2], [3, 4]]), line);
}
{
  // Half an ellipse, rx 10, ry 5: from 0 to pi, the top half.
  const top = parseDXF(file(["0", "ELLIPSE", "8", "0", "10", 0, "20", 0, "30", 0, "11", 10, "21", 0, "31", 0, "40", 0.5, "41", 0, "42", Math.PI]));
  check("half an ellipse comes in as that half", top[0]?.kind === "ellipse" && same(box(top), [[-10, 0], [10, 5]]), box(top));
  // Its major axis up, a quarter from -pi/2 to 0: from (5, 0) round to (0, 10).
  const q = parseDXF(file(["0", "ELLIPSE", "8", "0", "10", 0, "20", 0, "30", 0, "11", 0, "21", 10, "31", 0, "40", 0.5, "41", -Math.PI / 2, "42", 0]));
  check("...a quarter of one turned upright", same(box(q), [[0, 0], [5, 10]]), box(q));
  // Seen from below (written for one mirrored): the same half is the bottom half.
  const under = parseDXF(file(["0", "ELLIPSE", "8", "0", "10", 0, "20", 0, "30", 0, "11", 10, "21", 0, "31", 0, "210", 0, "220", 0, "230", -1, "40", 0.5, "41", 0, "42", Math.PI]));
  check("...the half of one seen from below: the other half", same(box(under), [[-10, -5], [10, 0]]), box(under));
  const whole = parseDXF(file(["0", "ELLIPSE", "8", "0", "10", 0, "20", 0, "30", 0, "11", 10, "21", 0, "31", 0, "40", 0.5, "41", 0, "42", 2 * Math.PI]));
  check("...a whole one stays whole", whole[0]?.kind === "ellipse" && (whole[0] as { sweep?: number }).sweep === undefined, whole);
  // A whole one with its ends written to 6 or 7 decimals (as "%f" writes them): whole still, its outline closed (it
  // came in as a part short by 3e-7, and its side was an approximation, not the ellipse). And to as many decimals as
  // the file writes: 4 after 10 (6 figures, C++'s default), 4 cut off rather than rounded, 3, 2, or as 6.283185e+00
  // (those came in open, and extruding them built nothing).
  const ell = (s0: string | number, s1: string | number) => parseDXF(file(["0", "ELLIPSE", "8", "0", "10", 0, "20", 0, "30", 0, "11", 20, "21", 0, "31", 0, "40", 0.5, "41", s0, "42", s1]));
  for (const [s0, s1] of [
    ["0.000000", "6.283185"], [0, "6.2831853"], [0, "6.28319"], [0, 2 * Math.PI], ["1.570796", "7.853982"], ["3.141592", "3.141593"], ["6.283185", "0.000000"],
    ["4.00004", "10.2832"], ["0.0000", "6.2831"], ["0.000", "6.283"], ["0.00", "6.28"], ["0.000000e+00", "6.283185e+00"], ["3.92699", "10.2102"],
  ]) {
    const e = ell(s0, s1);
    const w = e[0] as { kind: string; a0?: number; sweep?: number } | undefined;
    check(`...a whole one from ${s0} to ${s1} is whole`, e.length === 1 && w?.kind === "ellipse" && w.sweep === undefined && w.a0 === undefined && entityPrims(e[0]).every(isClosedPrim), e);
  }
  // A real part stays that part: half, and one just short of a whole turn, by more than its figures could be off.
  const half = ell("0.000000", "3.141593");
  check("...half of one, written to 6 decimals, stays half", Math.abs(((half[0] as { sweep?: number }).sweep ?? 0) - Math.PI) < 1e-5 && same(box(half), [[-20, 0], [20, 10]]), half);
  const part = (s0: string | number, s1: string | number, sweep: number, what: string) => {
    const e = ell(s0, s1);
    const w = e[0] as { kind: string; sweep?: number } | undefined;
    check(`...${what} stays a part`, e.length === 1 && w?.kind === "ellipse" && Math.abs((w.sweep ?? 0) - sweep) < 1e-9 && !entityPrims(e[0]).some(isClosedPrim), e);
  };
  part("0.000000", "6.280000", 6.28, "one open by 0.003 (6 decimals)");
  // A 0 with no decimals is exactly 0 (as JavaScript writes it), not 0 give or take a half; nor is Java's and
  // Python's 0.0 give or take 0.05 beside an end to 15 decimals (358 degrees came in whole).
  part(0, "5.8", 5.8, "0 to 5.8");
  part("0.0", (358 * Math.PI) / 180, (358 * Math.PI) / 180, "0.0 to 358 degrees");
  // A sliver the file gives to 12 decimals: 8e-6 is not nothing there.
  part("1.234567891234", "1.234575891234", 8e-6, "a sliver of 8e-6 written to 12 decimals");
  // A damaged start of 1e17: read at once (taking a turn off at a time, it never ended).
  const t = Date.now();
  const far = ell("1e17", "0");
  check("...a start of 1e17 does not hang", Date.now() - t < 1000 && far.length <= 1, far);
}
{
  const { sketchToDXF } = await import("../src/io/dxf");
  const back = parseDXF(sketchToDXF([
    { id: "r", kind: "polyline", points: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true },
    { id: "c", kind: "line", a: [-5, 5], b: [15, 5], construction: true },
  ]));
  check("exported and read back in, a construction line is construction still", back.length > 1 && back.filter((e) => e.construction).length === 1 && back.find((e) => e.construction)?.kind === "line", back.map((e) => `${e.kind}${e.construction ? " (construction)" : ""}`));
  // Another program's drawing, all of it on a layer it called Construction: plain curves (it came in as nothing but
  // construction, and extruding it said there was nothing to build).
  const theirs = parseDXF(file(["0", "CIRCLE", "8", "Construction", "10", 0, "20", 0, "30", 0, "40", 5], ["0", "LINE", "8", "construction", "10", -10, "20", 0, "30", 0, "11", 10, "21", 0, "31", 0]));
  check("...a drawing all on a layer called Construction comes in as plain curves", theirs.length === 2 && theirs.every((e) => !e.construction && !("construction" in e)), theirs);
  // One plain curve beside them: the layer still says construction.
  const mixed = parseDXF(file(["0", "CIRCLE", "8", "Construction", "10", 0, "20", 0, "30", 0, "40", 5], ["0", "CIRCLE", "8", "0", "10", 20, "20", 0, "30", 0, "40", 5]));
  check("...with one plain curve beside them, construction they stay", mixed.length === 2 && mixed[0].construction === true && !mixed[1].construction, mixed);
}
{
  // A spline given by control points (with its knots, and weights where it has them) comes in on the curve they
  // make: a quarter circle of 10 as one cubic came in up to 0.8 off it, as a sketch's own spline of those points.
  const spline = (deg: number, knots: number[], pts: number[][], weights: number[] = []) =>
    parseDXF(file(["0", "SPLINE", "8", "0", "70", 8, "71", deg, "72", knots.length, "73", pts.length, ...knots.flatMap((k) => ["40", k]), ...weights.flatMap((k) => ["41", k]), ...pts.flatMap(([x, y]) => ["10", x, "20", y, "30", 0])]));
  const offCircle = (es: SketchEntity[]) => Math.max(...es.flatMap((e) => entityPrims(e).flatMap((p) => samplePrim(p, 0, 1, 200).map((q) => Math.abs(Math.hypot(q[0], q[1]) - 10)))));
  const cubic = spline(3, [0, 0, 0, 0, 1, 1, 1, 1], [[10, 0], [10, 5.523], [5.523, 10], [0, 10]]);
  check("a quarter circle as one cubic spline comes in on it", cubic.length === 1 && offCircle(cubic) < 0.05, offCircle(cubic));
  const exact = spline(2, [0, 0, 0, 1, 1, 1], [[10, 0], [10, 10], [0, 10]], [1, Math.SQRT1_2, 1]);
  check("...and one with weights (an exact quarter circle) too", exact.length === 1 && offCircle(exact) < 0.01, offCircle(exact));
  const ends = exact[0].kind === "spline" ? exact[0].points : [];
  check("...from end to end", ends.length > 2 && Math.hypot(ends[0][0] - 10, ends[0][1]) < 1e-9 && Math.hypot(ends[ends.length - 1][0], ends[ends.length - 1][1] - 10) < 1e-9, ends);
}
{
  // The drawing's units ($INSUNITS in the header): a drawing in inches came in with its numbers as mm, 25.4 times
  // too small. Blocks placed with INSERT are not read: they were left out with no word.
  const header = (u: number | null) => (u === null ? [] : ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1015", "9", "$INSUNITS", "70", String(u), "0", "ENDSEC"]);
  const drawing = (u: number | null, ...ents: (string | number)[][]) => [...header(u), file(...ents)].join("\n");
  const shapes = [
    ["0", "LINE", "8", "0", "10", 0, "20", 0, "11", 2, "21", 0],
    ["0", "CIRCLE", "8", "0", "10", 1, "20", 1, "40", 0.5],
    ["0", "ARC", "8", "0", "10", 0, "20", 0, "40", 1, "50", 0, "51", 90],
    ["0", "ELLIPSE", "8", "0", "10", 0, "20", 0, "11", 2, "21", 0, "40", 0.5],
    ["0", "LWPOLYLINE", "8", "0", "90", 2, "70", 0, "10", 0, "20", 0, "10", 1, "20", 1],
  ];
  const plain = box(parseDXF(drawing(null, ...shapes)));
  const sizes = Object.fromEntries([1, 2, 4, 5, 6, 0, 3, 13].map((u) => [u, box(parseDXF(drawing(u, ...shapes)))]));
  const times = (k: number) => plain.map((p) => p.map((x) => x * k));
  const want: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 0: 1, 3: 1, 13: 1 };
  const off = Object.entries(want).filter(([u, k]) => !same(sizes[+u], times(k), 1e-6 * k)).map(([u]) => u);
  check("a drawing's units: inches, feet, cm and m come in as mm; mm, none and others as their numbers", off.length === 0, { off, plain, sizes });
  const r = parseDXF(drawing(1, ["0", "CIRCLE", "8", "0", "10", 0, "20", 0, "40", 1]))[0];
  check("...a circle of 1 inch is 25.4 mm", r.kind === "circle" && Math.abs(r.radius - 25.4) < 1e-9, r);
  const notes = { blocks: 0, units: null as string | null };
  const es = parseDXF(drawing(1, shapes[0], ["0", "INSERT", "8", "0", "2", "BOLT", "10", 5, "20", 5], ["0", "INSERT", "8", "0", "2", "NUT", "10", 9, "20", 5]), notes);
  check("blocks placed in a drawing are counted, to say they were left out", es.length === 1 && notes.blocks === 2 && notes.units === "inches", notes);
  const none = { blocks: 0, units: null as string | null };
  parseDXF(drawing(4, ...shapes), none);
  check("...none: nothing to say", none.blocks === 0 && none.units === null, none);
}
{
  // Arc angles past a whole turn: 10 to 400 degrees is 30 degrees anticlockwise (it came in as the other 330, the
  // long way round); 0 to 360 is a whole circle (it came in as an arc whose ends met).
  const sweep = (es: SketchEntity[]) => es.flatMap(entityPrims).map((p) => (p.t === "circle" ? Math.round((p.sweep * 180) / Math.PI) : NaN));
  const arc = (a0: number, a1: number) => parseDXF(file(["0", "ARC", "8", "0", "10", 0, "20", 0, "40", 10, "50", a0, "51", a1]));
  const long = arc(10, 400);
  check("an arc from 10 to 400 degrees is 30 degrees", long.length === 1 && long[0].kind === "arc" && sweep(long)[0] === 30, sweep(long));
  const back = arc(270, 450);
  check("...270 to 450 is the right half", sweep(back)[0] === 180 && same(box(back), [[0, -10], [10, 10]]), box(back));
  const whole = arc(0, 360);
  check("...0 to 360 is a whole circle", whole.length === 1 && whole[0].kind === "circle" && (whole[0] as { radius: number }).radius === 10, whole);
  const usual = arc(350, 20);
  check("...350 to 20 still goes the short way, through 0", sweep(usual)[0] === 30 && same(box(usual), [[9.397, -1.736], [10, 3.42]]), box(usual));
}
done();
