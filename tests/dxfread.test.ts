// Run: npx tsx tests/dxfread.test.ts
// DXF files as CAD programs write them, read in as drawn:
// - A polyline's rounded corners and slot ends (bulges): came in as straight corners.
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
done();
