// Run: npx tsx tests/anglereflex.test.ts
// The angle between two lines typed again and again: any size from 0 to 360 is taken. Over 180 the line goes on past
// the straight line to the other side (190 came back as 170 on the same side), and lines brought to lie along each
// other (0, 180, 360) open again to the side they were on (after 0 the next size was refused).
import type { SketchConstraint, SketchEntity, Vec2 } from "../src/doc/types";
import { setValueStrict } from "../src/sketch/constraints";
import { check, done, near } from "./kit";

const L = (id: string, a: Vec2, b: Vec2): SketchEntity => ({ id, kind: "line", a, b }) as SketchEntity;
const join = (id: string, e1: string, p1: string, e2: string, p2: string): SketchConstraint => ({ id, type: "coincident", pts: [{ e: e1, p: p1 }, { e: e2, p: p2 }] }) as SketchConstraint;
const len = (id: string, e: string, value: number): SketchConstraint => ({ id, type: "dim", curves: [e], prop: "length", value }) as SketchConstraint;
const line = (es: SketchEntity[], id: string) => es.find((e) => e.id === id) as Extract<SketchEntity, { kind: "line" }>;
/** The second line's way round from the first's, in degrees, -180 to 180 (each from its end at the corner). */
const turn = (es: SketchEntity[], c: SketchConstraint): number => {
  const d = c.curves!.map((id, i) => {
    const l = line(es, id);
    const v = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
    return c.rev?.[i] ? [-v[0], -v[1]] : v;
  });
  return (Math.atan2(d[0][0] * d[1][1] - d[0][1] * d[1][0], d[0][0] * d[1][0] + d[0][1] * d[1][1]) * 180) / Math.PI;
};
const same = (a: number, b: number) => near(Math.cos((a * Math.PI) / 180), Math.cos((b * Math.PI) / 180), 1e-4) && near(Math.sin((a * Math.PI) / 180), Math.sin((b * Math.PI) / 180), 1e-4);

// A base held level, an arm up from its right end at 60 degrees, a second arm on from there at 75, a circle on its end.
const rad = (d: number) => (d * Math.PI) / 180;
const p1: Vec2 = [120 + 90 * Math.cos(rad(120)), 90 * Math.sin(rad(120))];
const d2 = 120 + 180 + 75;
const p2: Vec2 = [p1[0] + 80 * Math.cos(rad(d2)), p1[1] + 80 * Math.sin(rad(d2))];
const start: SketchEntity[] = [L("base", [120, 0], [0, 0]), L("arm", [120, 0], p1), L("fore", p1, p2), { id: "ring", kind: "circle", center: p2, radius: 20 } as SketchEntity];
const cs: SketchConstraint[] = [
  len("l0", "base", 120),
  len("l1", "arm", 90),
  len("l2", "fore", 80),
  join("j0", "base", "a", "arm", "a"),
  join("j1", "arm", "b", "fore", "a"),
  { id: "jr", type: "coincident", pts: [{ e: "ring", p: "c" }, { e: "fore", p: "b" }] } as SketchConstraint,
  { id: "lvl", type: "horizontal", curves: ["base"] } as SketchConstraint,
  { id: "fix", type: "fix", pts: [{ e: "base", p: "b" }], at: [0, 0] } as SketchConstraint,
  { id: "elbow", type: "dim", curves: ["arm", "fore"], prop: "angle", value: 75, rev: [true, false] } as SketchConstraint,
  { id: "foot", type: "dim", curves: ["base", "arm"], prop: "angle", value: 60 } as SketchConstraint,
];

for (const id of ["foot", "elbow"]) {
  let es = start;
  let list = cs;
  const c0 = cs.find((c) => c.id === id)!;
  // Which way round it is measured, from how it stands: its size that way round is where it is.
  const sense = same(turn(es, c0), c0.value!) ? 1 : -1;
  check(`${id}: stands at its size to begin with`, same(turn(es, c0), sense * c0.value!), `${turn(es, c0).toFixed(2)}`);
  for (const v of [90, 45, 10, 135, 170, 180, 190, 200, 270, 300, 350, 360, 0, 100, 181, 5, 355, 60]) {
    const r = setValueStrict(es, list, id, v);
    const at = r ? turn(r.result.entities, r.constraints.find((c) => c.id === id)!) : NaN;
    const whole = !!r && ["base", "arm", "fore"].every((k, i) => near(Math.hypot(line(r.result.entities, k).b[0] - line(r.result.entities, k).a[0], line(r.result.entities, k).b[1] - line(r.result.entities, k).a[1]), [120, 90, 80][i], 1e-3));
    check(`${id} typed ${v}: taken, that far round the same way (over 180: past the straight line), the lines their lengths`, !!r && same(at, sense * v) && whole, r ? `${at.toFixed(2)}` : "refused");
    if (r) (es = r.result.entities), (list = r.constraints);
  }
}
done();
