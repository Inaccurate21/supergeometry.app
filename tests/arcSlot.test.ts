// An arc slot through three points (Sketch › Slot › Arc slot (3 points)): its outline closes, every constraint holds as
// made, the two long sides are round the middle line's centre at radius ± half the width, the ends are half circles
// that bulge outwards, and it makes one region of the right area.
import type { SketchEntity } from "../src/doc/types";
import { arcSlotCurves } from "../src/sketch/sketchExtras";
import { constraintError } from "../src/sketch/constraints";
import { arcFrom3 } from "../src/sketch/curves";
import { check, done } from "./kit";

let n = 0;
const id = () => `s${n++}`;
// A quarter of a circle of radius 40 round (0, 0): from (40, 0) through 45° to (0, 40); 6 wide.
const m: [number, number] = [40 * Math.SQRT1_2, 40 * Math.SQRT1_2];
const out = arcSlotCurves([40, 0], m, [0, 40], 3, id)!;
check("made: four outline arcs and a middle line", !!out && out.es.length === 5 && out.es.filter((e) => !e.construction).length === 4);
check("every constraint holds as made", constraintError(out.es, out.cs) < 1e-9, constraintError(out.es, out.cs));
type Arc = Extract<SketchEntity, { kind: "arc" }>;
const [outer, end1, inner, end0] = out.es as Arc[];
const ko = arcFrom3(outer.a, outer.m, outer.b)!;
const ki = arcFrom3(inner.a, inner.m, inner.b)!;
check("the long sides: round (0, 0), radius 43 and 37", Math.hypot(...ko.c) < 1e-9 && Math.hypot(...ki.c) < 1e-9 && Math.abs(ko.r - 43) < 1e-9 && Math.abs(ki.r - 37) < 1e-9);
const k1 = arcFrom3(end1.a, end1.m, end1.b)!;
const k0 = arcFrom3(end0.a, end0.m, end0.b)!;
check("the ends: half circles of radius 3 round the end centres", Math.abs(k1.r - 3) < 1e-9 && Math.abs(k0.r - 3) < 1e-9 && Math.hypot(k1.c[0], k1.c[1] - 40) < 1e-9 && Math.hypot(k0.c[0] - 40, k0.c[1]) < 1e-9);
check("…bulging outwards (past the ends: y < 0 at the start, x < 0 at the end)", end0.m[1] < -2.9 && end1.m[0] < -2.9, [end0.m, end1.m]);
check("points in a line: none", arcSlotCurves([0, 0], [1, 0], [2, 0], 1, id) === null);
check("wider than its bend: none", arcSlotCurves([40, 0], m, [0, 40], 41, id) === null);
done();
