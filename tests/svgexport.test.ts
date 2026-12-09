// Run: npx tsx tests/svgexport.test.ts
// A sketch saved as SVG (File › Export SVG) and read back in (Insert › File): the same drawing, the same size.
import type { SketchEntity, Vec2 } from "../src/doc/types";
import { parseSVG, sketchToSVG } from "../src/io/svg";
import { entityPolylines } from "../src/sketch/curves";

let failed = 0;
const check = (name: string, ok: boolean, info = "") => {
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, info);
};
const box = (es: SketchEntity[]) => {
  const pts = es.flatMap((e) => entityPolylines(e).flat()) as Vec2[];
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
};
const length = (es: SketchEntity[]) => es.reduce((s, e) => s + entityPolylines(e).reduce((t, poly) => t + poly.slice(1).reduce((u, p, i) => u + Math.hypot(p[0] - poly[i][0], p[1] - poly[i][1]), 0), 0), 0);

const sketch: SketchEntity[] = [
  { id: "l", kind: "line", a: [0, 0], b: [40, 0] },
  { id: "a", kind: "arc", a: [40, 0], m: [50, 10], b: [40, 20] },
  { id: "big", kind: "arc", a: [-10, 0], m: [-25, 15], b: [-10, 5] },
  { id: "c", kind: "circle", center: [20, 30], radius: 7.5 },
  { id: "e", kind: "ellipse", center: [-20, -20], rx: 12, ry: 5, rotation: 0.4 },
  { id: "r", kind: "rect", center: [60, -20], w: 20, h: 10, rotation: 0.3 },
  { id: "p", kind: "polygon", center: [0, 50], radius: 8, sides: 6, angle: 0.2 },
  { id: "s", kind: "spline", points: [[70, 20], [80, 35], [95, 25], [100, 40]], closed: false, mode: "fit" },
  { id: "k", kind: "line", a: [0, -40], b: [30, -45], construction: true } as SketchEntity,
];
const svg = sketchToSVG(sketch, "Bracket <1> & co");
check("it is an SVG in millimetres, with a title", /^<\?xml/.test(svg) && /width="[\d.]+mm"/.test(svg) && svg.includes("<title>Bracket 1  co</title>"));
check("a circle is a circle, an arc an arc", svg.includes("<circle ") && (svg.match(/ A/g) ?? []).length === 2);
// A rectangle, a polygon, a closed polyline: each one closed path (they were loose sides a fill could not take); an
// open polyline one open path.
{
  const shapes = sketchToSVG([sketch[5], sketch[6], { id: "o", kind: "polyline", points: [[0, 0], [5, 0], [5, 5]], closed: false }, { id: "q", kind: "polyline", points: [[0, 0], [5, 0], [5, 5]], closed: true }]);
  const ds = [...shapes.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
  check("a rectangle, a polygon, a polyline: one path each, closed when they are", ds.length === 4 && ds.map((d) => d.endsWith("Z")).join() === "true,true,false,true", ds.join(" | "));
}
check("construction curves are apart, dashed", /<g id="construction"[^>]*stroke-dasharray/.test(svg));
const back = parseSVG(svg).entities;
const [b0, b1] = [box(sketch), box(back)];
// (Read back, y runs the page's way: its height and width are what count, and what is drawn.)
check("read back: as wide and as tall", Math.abs(b0[2] - b0[0] - (b1[2] - b1[0])) < 0.05 && Math.abs(b0[3] - b0[1] - (b1[3] - b1[1])) < 0.05, `${b0.map((v) => v.toFixed(2))} / ${b1.map((v) => v.toFixed(2))}`);
check("read back: the same length of line drawn", Math.abs(length(sketch) - length(back)) < length(sketch) * 0.002, `${length(sketch).toFixed(2)} / ${length(back).toFixed(2)}`);
// Construction curves come back as construction (they came back as outline and cut a region in two); a drawing of
// nothing but construction comes in as plain curves.
check("read back: the construction line is construction still, the rest is not", back.filter((e) => e.construction).length === 1 && back.find((e) => e.construction)?.kind === "line" && back.some((e) => !e.construction), back.map((e) => `${e.kind}${e.construction ? "(c)" : ""}`).join(" "));
const onlyCon = parseSVG(sketchToSVG([sketch[sketch.length - 1]])).entities;
check("...a drawing of construction only comes in as plain curves", onlyCon.length === 1 && !onlyCon[0].construction);
check("nothing drawn: still a file", /^<\?xml/.test(sketchToSVG([])) && !sketchToSVG([]).includes("NaN") && !sketchToSVG([]).includes("Infinity"));
{
  // A 400 mm spline: the file's polyline within 0.01 mm of the curve (it was 0.28 mm off, 16 points a span).
  const { splinePoints } = await import("../src/sketch/curves");
  const pts: Vec2[] = [[0, 0], [200, 150], [400, 0]];
  const d = /<path d="M([^"]+)"/.exec(sketchToSVG([{ id: "s", kind: "spline", points: pts, closed: false, mode: "fit" }]))![1];
  const poly = d.split(" L").map((s) => s.trim().split(" ").map(Number)).map((p): Vec2 => [p[0], -p[1]]);
  const off = (p: Vec2) => Math.min(...poly.slice(1).map((b, i) => {
    const a = poly[i];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }));
  const worst = Math.max(...splinePoints(pts, false, "fit", 1000).map(off));
  check("a long spline: within 0.01 mm of the curve", worst < 0.01, worst.toFixed(4));
  // A 600 x 200 ellipse likewise (it was 0.09 mm off, 128 points round).
  const de = /<path d="M([^"]+)"/.exec(sketchToSVG([{ id: "e", kind: "ellipse", center: [0, 0], rx: 300, ry: 100, rotation: 0 }]))![1];
  poly.length = 0;
  poly.push(...de.replace(" Z", "").split(" L").map((s) => s.trim().split(" ").map(Number)).map((p): Vec2 => [p[0], -p[1]]));
  poly.push(poly[0]);
  const ell = Math.max(...Array.from({ length: 4000 }, (_, i): Vec2 => [300 * Math.cos((i / 4000) * 2 * Math.PI), 100 * Math.sin((i / 4000) * 2 * Math.PI)]).map(off));
  check("a big ellipse: within 0.01 mm of the curve", ell < 0.01, ell.toFixed(4));
}
process.exit(failed ? 1 : 0);
