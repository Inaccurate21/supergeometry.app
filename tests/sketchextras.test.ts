// Sketch helpers: small gaps closed, a spiral, points from a list, copies along a curve, an outline offset side by
// side, the polar grid, four corners straightened, curves pasted with new ids.
import { applyH, homography, offsetSides, openEndCount, parsePointList, pastedCurves, patternAlong, polarSnap, smallGaps, spiralPoints } from "../src/sketch/sketchExtras";
import { addForUser } from "../src/sketch/constraints";
import { check, done, line, circle } from "./kit";
import type { SketchConstraint, SketchEntity, Vec2 } from "../src/doc/types";

let n = 0;
const nid = () => `n${++n}`;
const near = (a: Vec2, b: Vec2, t = 1e-6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < t;

{
  // A square whose corners just miss (0.2 mm), one corner joined.
  const es = [line("A", [0, 0], [10, 0]), line("B", [10.2, 0], [10, 10]), line("C", [10, 10.1], [0, 10]), line("D", [0, 10], [0, 0])];
  const g = smallGaps(es, [], 0.5);
  check("two small gaps found (the others already touch)", g.length === 2, g);
  check("none at a tolerance below them", smallGaps(es, [], 0.05).length === 0);
  check("4 ends open before", openEndCount(es, []) === 4, openEndCount(es, []));
  const cs: SketchConstraint[] = g.map((x) => ({ id: nid(), type: "coincident", pts: [x.a, x.b] }));
  const r = addForUser(es, [], cs, "A");
  check("closed: joined and solved", r.ok && openEndCount(r.result.entities, r.constraints) === 0, r.result.error);
}
{
  const s = spiralPoints([0, 0], 5, 2, 3);
  const last = s[s.length - 1];
  check("spiral: 3 turns of 2 mm from 5 ends at 11", Math.abs(Math.hypot(...last) - 11) < 1e-9 && Math.abs(last[1]) < 1e-9, last);
  const lg = spiralPoints([0, 0], 1, 2, 2, 0, "log");
  check("log spiral doubles each turn", Math.abs(Math.hypot(...lg[lg.length - 1]) - 4) < 1e-9);
}
{
  const p = parsePointList("x,y\n1,2\n3.5, 4\n\n5;6,5\n7\t8\t9\nnope");
  check("points from a list: heading skipped, decimal comma, Z ignored", JSON.stringify(p) === JSON.stringify([[1, 2], [3.5, 4], [5, 6.5], [7, 8]]), p);
}
{
  const path = line("P", [0, 0], [100, 0]);
  const c = circle("O", 0, 5, 2) as SketchEntity;
  const copies = patternAlong(path, [c], 5, { newId: nid });
  const at = copies.map((e) => (e.kind === "circle" ? e.center : [0, 0]));
  check("5 along a line: 4 copies every 25", copies.length === 4 && near(at[3] as Vec2, [100, 5]) && near(at[0] as Vec2, [25, 5]), at);
  const ring = circle("R", 0, 0, 50) as SketchEntity;
  const box = line("L", [50, -2], [50, 2]);
  const turned = patternAlong(ring, [box], 4, { turn: true, newId: nid });
  const t1 = turned[0] as Extract<SketchEntity, { kind: "line" }>;
  check("4 round a circle, turned with it: the first copy a quarter round", turned.length === 3 && near(t1.a, [2, 50], 1e-3) && near(t1.b, [-2, 50], 1e-3), t1);
}
{
  // A 10×10 square, sides offset 1, 2, 3, 4 outward.
  const es = [line("A", [0, 0], [10, 0]), line("B", [10, 0], [10, 10]), line("C", [10, 10], [0, 10]), line("D", [0, 10], [0, 0])];
  const out = offsetSides(es, "A", [1, 2, 3, 4], nid) as Extract<SketchEntity, { kind: "line" }>[];
  check("offset side by side: bottom at -1, right at 12, top at 13, left at -4", !!out && near(out[0].a, [-4, -1]) && near(out[1].a, [12, -1]) && near(out[2].a, [12, 13]) && near(out[3].a, [-4, 13]), out);
  check("not for a chain with an arc", offsetSides([...es.slice(0, 3), { id: "D", kind: "arc", a: [0, 10], m: [-3, 5], b: [0, 0] }], "A", [1], nid) === null);
}
check("polar grid: nearest ring and spoke", near(polarSnap([9.6, 0.9], [0, 0], 5, 15), [10, 0]));
{
  const from: Vec2[] = [[10, 10], [90, 20], [80, 95], [5, 80]];
  const to: Vec2[] = [[0, 0], [210, 0], [210, 297], [0, 297]];
  const h = homography(from, to)!;
  check("four corners go where they should", from.every((p, i) => near(applyH(h, p), to[i], 1e-6)));
}
{
  const es = [line("A", [0, 0], [10, 0]), line("B", [10, 0], [10, 5])];
  const cs: SketchConstraint[] = [{ id: "c1", type: "coincident", pts: [{ e: "A", p: "b" }, { e: "B", p: "a" }] }, { id: "c2", type: "horizontal", curves: ["A"] }, { id: "c3", type: "fix", pts: [{ e: "A", p: "a" }], at: [0, 0] }];
  const p = pastedCurves(es, cs, nid, (q) => [q[0] + 100, q[1]]);
  const ids = new Set(p.entities.map((e) => e.id));
  check("pasted: new ids, constraints follow them, a lock moves with them", !ids.has("A") && p.constraints.length === 3 && p.constraints.every((c) => (c.curves ?? []).every((x) => ids.has(x)) && (c.pts ?? []).every((q) => ids.has(q.e))) && near(p.constraints[2].at!, [100, 0]), p.constraints);
}
done();
