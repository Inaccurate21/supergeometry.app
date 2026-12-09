// Run: npx tsx tests/dxf.test.ts - sketch → DXF → read back: same curves.
import assert from "node:assert/strict";
import type { SketchEntity } from "../src/doc/types";
import { sketchToDXF } from "../src/io/dxf";

const sketch: SketchEntity[] = [
  { id: "l", kind: "line", a: [0, 0], b: [40, 0] },
  { id: "c", kind: "circle", center: [20, 20], radius: 5 },
  { id: "a", kind: "arc", a: [40, 0], m: [50, 10], b: [40, 20] },
  { id: "r", kind: "rect", center: [0, 30], w: 10, h: 6, rotation: 0 },
  { id: "s", kind: "spline", points: [[0, 50], [10, 60], [20, 50]], closed: false, mode: "fit" },
  { id: "k", kind: "line", a: [0, -5], b: [40, -5], construction: true },
];
const text = sketchToDXF(sketch);
const count = (t: string) => text.split("\n").filter((l, i, a) => l === t && a[i - 1] === "0").length;
assert.equal(count("LINE"), 1 + 4 + 1); // line, rect sides, construction line
assert.equal(count("CIRCLE"), 1);
assert.equal(count("ARC"), 1);
assert.equal(count("POLYLINE"), 1);
assert.ok(text.includes("CONSTRUCTION"));
assert.ok(text.trimEnd().endsWith("EOF"));
// The arc: centre (40,10), radius 10, from -90° to 90° (counter-clockwise through (50,10)).
const i = text.split("\n").findIndex((l, k, a) => l === "ARC" && a[k - 1] === "0");
const arc = text.split("\n").slice(i, i + 20);
// Group codes and values come in pairs (code line, value line).
const pairs = new Map<string, number>();
for (let k = 1; k + 1 < arc.length && arc[k] !== "0"; k += 2) if (!pairs.has(arc[k])) pairs.set(arc[k], Number(arc[k + 1]));
const val = (code: string) => pairs.get(code)!;
assert.ok(Math.abs(val("10") - 40) < 1e-6 && Math.abs(val("20") - 10) < 1e-6 && Math.abs(val("40") - 10) < 1e-6);
assert.ok(Math.abs(val("50") - 270) < 1e-6 && Math.abs(val("51") - 90) < 1e-6, `${val("50")} ${val("51")}`);
console.log("ok   sketch → DXF: lines, circle, arc, polyline, construction layer");

// Read back with the importer.
const { parseDXF } = await import("../src/io/insert");
const back = parseDXF(text);
assert.ok(back.length >= 8, `read back ${back.length}`);
console.log("ok   DXF reads back in:", back.length, "curves");
{
  // A 400 mm spline: the polyline's points within 0.01 mm of the curve (it was 0.28 mm off, 16 points a span).
  const { splinePoints } = await import("../src/sketch/curves");
  const pts: [number, number][] = [[0, 0], [200, 150], [400, 0]];
  const l = sketchToDXF([{ id: "s", kind: "spline", points: pts, closed: false, mode: "fit" }]).split("\n");
  const verts: [number, number][] = [];
  l.forEach((t, k) => t === "VERTEX" && verts.push([Number(l[k + 4]), Number(l[k + 6])]));
  const off = (p: [number, number]) => Math.min(...verts.slice(1).map((b, i) => {
    const a = verts[i];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }));
  const worst = Math.max(...splinePoints(pts, false, "fit", 1000).map(off));
  assert.ok(worst < 0.01, `a long spline ${worst.toFixed(4)} mm off`);
  console.log("ok   a long spline: within 0.01 mm of the curve", worst.toFixed(4));
  // A 600 x 200 ellipse likewise (it was 0.09 mm off, 128 points round).
  const e = sketchToDXF([{ id: "e", kind: "ellipse", center: [0, 0], rx: 300, ry: 100, rotation: 0 }]).split(String.fromCharCode(10));
  verts.length = 0;
  e.forEach((t, k) => t === "VERTEX" && verts.push([Number(e[k + 4]), Number(e[k + 6])]));
  verts.push(verts[0]);
  const ell = Math.max(...Array.from({ length: 4000 }, (_, i): [number, number] => [300 * Math.cos((i / 4000) * 2 * Math.PI), 100 * Math.sin((i / 4000) * 2 * Math.PI)]).map(off));
  assert.ok(ell < 0.01, `a big ellipse ${ell.toFixed(4)} mm off`);
  console.log("ok   a big ellipse: within 0.01 mm of the curve", ell.toFixed(4));
}
