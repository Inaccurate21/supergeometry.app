// A polygon taken apart into lines that stay a regular polygon (Explode, keep regular - L39): its corners on a
// construction circle, its sides equal. A corner dragged turns and sizes the whole polygon; the centre stays where it
// was fixed; a plain explode still moves one corner alone (tests/cornerdrag.test.ts).
import type { SketchEntity } from "../src/doc/types";
import { constraintError, pointOf, solve } from "../src/sketch/constraints";
import { explodeJoined } from "../src/sketch/edit";
import { check, done } from "./kit";

let n = 0;
const id = () => `n${n++}`;
type Line = Extract<SketchEntity, { kind: "line" }>;
const len = (l: Line) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);

const p: SketchEntity = { id: "p", kind: "polygon", center: [10, 5], radius: 50, sides: 6, angle: 0 };
// (Its centre fixed, as a hand does before dragging a corner.)
const out = explodeJoined(p, [{ id: "fx", type: "fix", pts: [{ e: "p", p: "c" }], at: [10, 5] }], id, true)!;
check("six lines and a construction circle", out.lines.length === 6 && out.extra.length === 1 && out.extra[0].kind === "circle" && !!out.extra[0].construction);
check("the centre's fix moved onto the circle's centre", out.constraints.some((c) => c.type === "fix" && c.pts?.[0].e === out.extra[0].id && c.pts[0].p === "c"));
const all = [...out.lines, ...out.extra];
check("as made, nothing to solve", constraintError(all, out.constraints) < 1e-9);
const s = solve(all, out.constraints, { drag: [{ ref: out.ref({ e: "p", p: "k0" })!, to: [90, 20] }] });
check("a corner dragged: solved", s.ok && constraintError(s.entities, out.constraints) < 1e-6, s.ok);
const lines = s.entities.filter((e): e is Line => e.kind === "line");
const ring = s.entities.find((e) => e.kind === "circle") as Extract<SketchEntity, { kind: "circle" }>;
const L = lines.map(len);
check("…all sides still equal", Math.max(...L) - Math.min(...L) < 1e-4, L.map((x) => x.toFixed(3)));
check("…every corner on the circle round the fixed centre", lines.every((l) => Math.abs(Math.hypot(l.a[0] - 10, l.a[1] - 5) - ring.radius) < 1e-4) && Math.hypot(ring.center[0] - 10, ring.center[1] - 5) < 1e-6);
const k0 = pointOf(lines[0], "a")!;
check("…the corner where it was dragged to (the polygon grew and turned)", Math.hypot(k0[0] - 90, k0[1] - 20) < 1e-2 && ring.radius > 50, [k0, ring.radius]);
check("…still closed: each side ends where the next begins", lines.every((l, i) => { const nx = lines[(i + 1) % 6]; return Math.hypot(l.b[0] - nx.a[0], l.b[1] - nx.a[1]) < 1e-6; }));
// The plain explode is as it was: no circle.
const plain = explodeJoined(p, [], id)!;
check("plain explode: no circle, no equal sides", plain.extra.length === 0 && !plain.constraints.some((c) => c.type === "equal"));
done();
