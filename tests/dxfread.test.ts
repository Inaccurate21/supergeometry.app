// Run: npx tsx tests/dxfread.test.ts
// DXF files as CAD programs write them, read in as drawn:
// - A polyline's rounded corners and slot ends (bulges): came in as straight corners.
// - Arcs, circles and polylines mirrored in AutoCAD (written seen from below: extrusion 0, 0, -1): came in mirrored
//   back, in the wrong place.
// - A part of an ellipse (start and end given): came in whole.
// - Construction curves, which export puts on a CONSTRUCTION layer: came back in as curves of the outline.
import { check, done } from "./kit";
import type { SketchEntity } from "../src/doc/types";
import { entityPrims, samplePrim } from "../src/sketch/curves";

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
}
{
  const { sketchToDXF } = await import("../src/io/dxf");
  const back = parseDXF(sketchToDXF([
    { id: "r", kind: "polyline", points: [[0, 0], [10, 0], [10, 10], [0, 10]], closed: true },
    { id: "c", kind: "line", a: [-5, 5], b: [15, 5], construction: true },
  ]));
  check("exported and read back in, a construction line is construction still", back.length > 1 && back.filter((e) => e.construction).length === 1 && back.find((e) => e.construction)?.kind === "line", back.map((e) => `${e.kind}${e.construction ? " (construction)" : ""}`));
}
done();
