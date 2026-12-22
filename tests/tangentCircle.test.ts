// A circle touching two curves with a radius, or three (Sketch › Circle › Touching 2 / Touching 3): tangentCircle in
// src/sketch/sketchExtras.ts - the picked curves held still, the circle nearest the taps.
import type { SketchEntity } from "../src/doc/types";
import { tangentCircle } from "../src/sketch/sketchExtras";
import { check, done } from "./kit";

let n = 0;
const id = () => `t${n++}`;
const L = (i: string, a: [number, number], b: [number, number]): SketchEntity => ({ id: i, kind: "line", a, b });
// Two lines in a corner (x axis and y axis), r 5, begun up and right: centre (5, 5).
const es = [L("x", [-20, 0], [40, 0]), L("y", [0, -20], [0, 40]), L("s", [30, -10], [-10, 30])];
let o = tangentCircle(es, ["x", "y"], { c: [7, 3], r: 4 }, 5, id);
check("two lines and r 5: centre (5, 5)", !!o && o.circle.kind === "circle" && Math.abs(o.circle.center[0] - 5) < 1e-6 && Math.abs(o.circle.center[1] - 5) < 1e-6 && Math.abs(o.circle.radius - 5) < 1e-9, o?.circle);
check("…two Tangent constraints kept with it", o?.constraints.length === 2 && o.constraints.every((c) => c.type === "tangent"));
// The same corner, begun down and left: the circle in that quarter.
o = tangentCircle(es, ["x", "y"], { c: [-6, -4], r: 4 }, 5, id);
check("begun in the other quarter: centre (-5, -5)", !!o && o.circle.kind === "circle" && Math.abs(o.circle.center[0] + 5) < 1e-6 && Math.abs(o.circle.center[1] + 5) < 1e-6);
// Three lines making a triangle (x axis, y axis, x + y = 20): its incircle, r = 20 - 10√2 ≈ 5.858, centre (r, r).
o = tangentCircle(es, ["x", "y", "s"], { c: [6, 6], r: 3 }, undefined, id);
const ri = 20 - 10 * Math.SQRT2;
check("three lines: the triangle's incircle", !!o && o.circle.kind === "circle" && Math.abs(o.circle.radius - ri) < 1e-5 && Math.abs(o.circle.center[0] - ri) < 1e-5 && Math.abs(o.circle.center[1] - ri) < 1e-5, o?.circle);
// A line and a circle: r 3 touching the x axis and a circle r 10 round (0, 14) from outside (its centre then x = √48), begun to the right.
const ec = [L("x", [-40, 0], [40, 0]), { id: "c", kind: "circle", center: [0, 14], radius: 10 } as SketchEntity];
o = tangentCircle(ec, ["x", "c"], { c: [9, 4], r: 3 }, 3, id);
const d = o && o.circle.kind === "circle" ? Math.hypot(o.circle.center[0], o.circle.center[1] - 14) : 0;
check("a line and a circle: on the line, touching the circle", !!o && o.circle.kind === "circle" && Math.abs(o.circle.center[1] - 3) < 1e-6 && Math.abs(d - 13) < 1e-5, o?.circle);
check("the picked curves don't move", JSON.stringify(ec[1]) === JSON.stringify({ id: "c", kind: "circle", center: [0, 14], radius: 10 }));
check("two curves with no radius: none", tangentCircle(es, ["x", "y"], { c: [5, 5], r: 5 }, undefined, id) === null);
check("one curve: none", tangentCircle(es, ["x"], { c: [5, 5], r: 5 }, 5, id) === null);
done();
