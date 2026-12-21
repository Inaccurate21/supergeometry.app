// Run: npx tsx tests/mirrorjoin.test.ts
// A wall hook (an ellipse swept along a curve through space, joined to a plate) mirrored across the plate's middle
// and joined to its mirror image: a double hook. The two plates lie one on the other and the two stems nearly one
// in the other, which the geometry engine finds hard. It was told as "The result is empty", or as the two only
// touching along a line, and the tolerant join that came back with the first hook alone was kept with no word.
// Now: a double hook, all of both in it, or a message that says what to do.
import { getOC, makeVertex, type Shape3D } from "replicad";
import { after, bodies, check, done, health, profile, sketch, XY, XZ } from "./kit";
import type { EdgeRef, Feature, SketchEntity } from "../src/doc/types";
import type { EdgeInfo, RegenResult } from "../src/kernel/protocol";
import { entityWorldPolylines } from "../src/sketch/curves";

const oc = getOC();
/** Is the point inside one of the body's solids? */
const inside = (s: Shape3D, p: [number, number, number]) => {
  const ex = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  try {
    for (; ex.More(); ex.Next()) {
      const d = new oc.BRepExtrema_DistShapeShape();
      try {
        d.LoadS1(ex.Current());
        d.LoadS2(makeVertex(p).wrapped);
        d.Perform();
        if (d.IsDone() && d.InnerSolution()) return true;
      } finally {
        d.delete();
      }
    }
    return false;
  } finally {
    ex.delete();
  }
};
/** Edges as the app picks them, from a rebuild's own list. */
const edgesOf = (r: RegenResult, body: string, pick: (e: EdgeInfo) => boolean): EdgeRef[] =>
  r.bodies.find((b) => b.id === body)!.edges.filter((e) => !e.seam && pick(e)).map((e) => ({ body, mid: e.mid, dir: e.dir, length: e.length, ...(e.steps ? { steps: e.steps } : {}), ...(e.curves ? { curves: e.curves } : {}) }));
const path = { id: "w", kind: "spline", points: [[0, 3], [0, 30], [8, 52], [28, 60], [42, 46]], closed: false, mode: "fit", z: [0, 0, 4, 10, 12] } as SketchEntity;
const ell = [{ id: "e", kind: "ellipse", center: [0, 0], rx: 6, ry: 4, rotation: 0 }] as SketchEntity[];
const plate = [{ id: "p", kind: "polyline", points: [[-25, -15], [25, -15], [25, 15], [-25, 15]], closed: true }] as SketchEntity[];
const hook: Feature[] = [
  sketch("Ps", XY(), plate),
  { id: "Plate", name: "Plate", type: "extrude", source: profile("Ps", plate), distance: 6, mode: "new" } as Feature,
  sketch("Path", XZ(), [path]),
  sketch("Prof", XY(3), ell),
  { id: "Hook", name: "Sweep", type: "sweep", source: profile("Prof", ell), path: { kind: "sketch", sketch: "Path", entities: ["w"] }, mode: "new", position: "start" } as Feature,
  { id: "Join", name: "Union", type: "boolean", op: "union", target: "Plate", tools: ["Hook"] } as Feature,
];
const one = await after(hook);
const single = Math.abs(health(bodies().get("Plate") as Shape3D, "Plate").volume);
check("the hook: one sound body", !one.errors.length && bodies().size === 1, one.errors);
// Near the tip of the hook: a point of its path a little short of the end (the end itself is on the end's face).
const along = entityWorldPolylines(path, XZ())[0];
const tip = along[along.length - 4] as [number, number, number];
check("  its tip is in it", inside(bodies().get("Plate") as Shape3D, tip), tip.map((v) => v.toFixed(2)).join(", "));
const doubled = (x: number, round = false): Feature[] => {
  const fs = [...hook];
  if (round) {
    const root = edgesOf(one.r, "Plate", (e) => Math.abs(e.mid[2] - 6) < 1e-3 && Math.hypot(e.mid[0], e.mid[1]) < 12);
    fs.push({ id: "Root", name: "Fillet", type: "fillet", edges: root, radius: 2 } as Feature);
  }
  return [
    ...fs,
    { id: "M", name: "Mirror", type: "transform", bodies: ["Plate"], copy: true, op: { kind: "mirror", plane: { origin: [x, 0, 0], xDir: [0, 1, 0], normal: [1, 0, 0] } } } as Feature,
    { id: "J2", name: "Union", type: "boolean", op: "union", target: "Plate", tools: ["M:Plate:0"] } as Feature,
  ];
};
for (const [x, round] of [[0, false], [0.5, false], [0, true], [0.5, true]] as [number, boolean][]) {
  const what = `mirrored at x ${x}${round ? ", its root rounded first" : ""}`;
  const { errors } = await after(doubled(x, round));
  const err = errors.join("; ");
  check(`${what}: no word of an empty result or of only touching`, !/result is empty|only touch/.test(err), err);
  if (errors.length) {
    check(`  refused, saying what to do`, /Move one of them a little/.test(err) && bodies().size === 2, err);
    continue;
  }
  const b = bodies().get("Plate") as Shape3D;
  const h = health(b, "Plate");
  const mirrored: [number, number, number] = [2 * x - tip[0], tip[1], tip[2]];
  check(`  joined: one sound body with both tips in it`, bodies().size === 1 && h.healthy && inside(b, tip) && inside(b, mirrored), h);
  check(`  bigger than one hook by more than a hook's arm`, Math.abs(h.volume) > single + 4000 && Math.abs(h.volume) < 2 * single, `${Math.abs(h.volume).toFixed(1)} (one: ${single.toFixed(1)})`);
}
done();
