// Sketch › Print 1:1: src/sketch/sketchPrint.ts with ui/plotLayout's placing - a 40 mm square prints 40 mm wide.
import type { SketchEntity } from "../src/doc/types";
import { printBody, printExtents, printPaths } from "../src/sketch/sketchPrint";
import { plotDefaults, plotSVG, type PlotSource } from "../src/ui/plotLayout";
import { check, done } from "./kit";

const L = (id: string, a: [number, number], b: [number, number], construction = false): SketchEntity => ({ id, kind: "line", a, b, ...(construction ? { construction } : {}) }) as SketchEntity;
const es: SketchEntity[] = [L("a", [0, 0], [40, 0]), L("b", [40, 0], [40, 40]), L("c", [40, 40], [0, 40]), L("d", [0, 40], [0, 0]), { id: "h", kind: "circle", center: [20, 20], radius: 5 } as SketchEntity, L("x", [-30, 20], [70, 20], true)];
check("4 sides and the hole printed, the construction line not", printPaths(es).length === 5);
check("…with it when asked", printPaths(es, true).length === 6);
const ext = printExtents(es)!;
check("extents: the square (construction left out)", ext[0][0] === 0 && ext[0][1] === 0 && ext[1][0] === 40 && Math.abs(ext[1][1] - 40) < 1e-9, ext);
const hole = printPaths(es)[4].pts;
check("the hole sampled round, within 0.01 mm", hole.every(([x, y]) => Math.abs(Math.hypot(x - 20, y - 20) - 5) < 0.01) && hole.length > 24, hole.length);
const body = printBody(es, 1);
check("SVG: 5 paths 0.25 mm wide", (body.match(/<path/g) ?? []).length === 5 && body.includes('stroke-width="0.25"'));
// Placed on A4 at 1:1 by the print window's own layout: the square is 40 mm on the paper.
const src: PlotSource = { title: "t", yUp: true, units: "mm", extents: () => printExtents(es), display: () => null, limits: () => null, body: (lk) => printBody(es, lk.lwScale), settings: {}, save: () => {} };
const s = { ...plotDefaults(), area: "extents" as const, fit: false, scale: 1, center: true };
const out = plotSVG(src, s)!;
check("on A4 at 1:1: the square is 40 × 40 mm on the paper", !!out && Math.abs(out.place.box[2] - 40) < 1e-6 && Math.abs(out.place.box[3] - 40) < 1e-6, out?.place.box);
check("…the paper A4 (210 × 297 mm, landscape by default)", Math.min(out.place.W, out.place.H) === 210 && Math.max(out.place.W, out.place.H) === 297, [out.place.W, out.place.H]);
done();
