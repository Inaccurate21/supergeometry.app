// A sketch's plane cutting a body's triangles (src/sketch/meshSection.ts): a box's section is four lines, a
// cylinder's a circle of its radius, a box with a hole both; a plane past the body cuts nothing; an open mesh's cut
// stays open.
import { sectionCurves, sectionLoops } from "../src/sketch/meshSection";
import type { PlaneDef } from "../src/doc/types";
import { check, done } from "./kit";

let n = 0;
const id = () => `e${++n}`;
const XY = (z: number): PlaneDef => ({ origin: [0, 0, z], xDir: [1, 0, 0], normal: [0, 0, 1] });
const XZ = (y: number): PlaneDef => ({ origin: [0, y, 0], xDir: [1, 0, 0], normal: [0, -1, 0] });

// A box as twelve triangles (shared corners, as an STL's welded vertices).
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]].flat();
  const I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  return { P, I };
}
// A closed cylinder (radius r, height h, along Z) with `seg` sides.
function cylinder(r: number, h: number, seg = 96) {
  const P: number[] = [];
  const I: number[] = [];
  for (let k = 0; k < seg; k++) {
    const a = (2 * Math.PI * k) / seg;
    P.push(r * Math.cos(a), r * Math.sin(a), 0, r * Math.cos(a), r * Math.sin(a), h);
  }
  P.push(0, 0, 0, 0, 0, h);
  const c0 = 2 * seg;
  for (let k = 0; k < seg; k++) {
    const a = 2 * k;
    const b = 2 * ((k + 1) % seg);
    I.push(a, b, b + 1, a, b + 1, a + 1, c0, b, a, c0 + 1, a + 1, b + 1);
  }
  return { P, I };
}

const b = box(0, 0, 0, 40, 20, 10);
const es = sectionCurves(b.P, b.I, XY(5), id);
check("a box cut half way up: four lines", es.length === 4 && es.every((e) => e.kind === "line"), es.map((e) => e.kind));
const xs = es.flatMap((e) => (e.kind === "line" ? [e.a[0], e.b[0]] : []));
check("…40 wide", Math.abs(Math.max(...xs) - Math.min(...xs) - 40) < 1e-6);
check("a plane past the body cuts nothing", sectionLoops(b.P, b.I, XY(11)).length === 0);
// A cut through the box's corners and edges exactly (the plane on its bottom face's level is past it; on z = 0 the
// bottom face lies in it - a section along a face): still one closed run, or nothing - never stray pieces.
const onEdge = sectionLoops(b.P, b.I, XZ(0));
check("a plane along a face: no stray pieces", onEdge.length <= 1, onEdge.length);

const c = cylinder(6, 20);
const ce = sectionCurves(c.P, c.I, XY(7), id);
check("a cylinder cut across: one circle", ce.length === 1 && ce[0].kind === "circle", ce.map((e) => e.kind));
check("…of its radius (within the mesh's straying)", ce[0].kind === "circle" && Math.abs(ce[0].radius - 6) < 0.02, ce[0].kind === "circle" ? ce[0].radius : null);
const cl = sectionCurves(c.P, c.I, XZ(0), id);
check("a cylinder cut along its axis: a rectangle of lines", cl.length === 4 && cl.every((e) => e.kind === "line"), cl.map((e) => e.kind));

// The box and the cylinder as one mesh (a plate with a peg through it): two loops.
const both = { P: [...b.P, ...c.P.map((v, i) => (i % 3 === 0 ? v + 20 : i % 3 === 1 ? v + 10 : v))], I: [...b.I, ...c.I.map((k) => k + 8)] };
check("two bodies' meshes in one: two loops", sectionLoops(both.P, both.I, XY(5)).length === 2);

// An open mesh (the box without its top): a cut across its walls is still closed, a cut along the open top is not
// found (it lies past the walls' ends).
const open = { P: b.P, I: b.I.filter((_, i) => Math.floor(i / 6) !== 1) };
check("an open box's walls cut across: one closed run", sectionLoops(open.P, open.I, XY(5)).length === 1);
const half = { P: b.P, I: b.I.slice(12) };
const hl = sectionLoops(half.P, half.I, XY(5));
check("only the walls (no top, no bottom): the run still closes round them", hl.length === 1);
const one = { P: b.P, I: b.I.slice(12, 18) };
const ol = sectionLoops(one.P, one.I, XY(5));
check("one wall alone: an open run, its two ends apart", ol.length === 1 && Math.hypot(ol[0][0][0] - ol[0][ol[0].length - 1][0], ol[0][0][1] - ol[0][ol[0].length - 1][1]) > 1);
done();
