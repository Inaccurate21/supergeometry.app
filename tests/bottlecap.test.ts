// Run: npx tsx tests/bottlecap.test.ts
// A cap made to fit a bottle: a cup round the bottle's neck, the bottle subtracted from it with 0.3 mm clearance
// (the bottle kept). The bottle is a curved side revolved (a spline), hollowed by Shell, its neck threaded. Its
// inside wall follows the curved side, and the whole bottle could not be grown by the clearance: the cap was refused
// with "Couldn't keep 0.3 mm clear". The cap only needs the bottle near it grown; it comes out as round a bottle with
// straight sides and the same neck, 0.3 clear of the bottle.
import type { Shape3D } from "replicad";
import { getOC } from "replicad";
import { after, bodies, check, done, health, near, profile, sketch, XZ } from "./kit";
import type { Feature, SketchEntity } from "../src/doc/types";

const oc = getOC();
const gap = (a: Shape3D, b: Shape3D) => {
  const d = new oc.BRepExtrema_DistShapeShape(a.wrapped, b.wrapped);
  try {
    return d.IsDone() ? d.Value() : -1;
  } finally {
    d.delete();
  }
};
const RN = 12, HT = 118;
const Z = { origin: [0, 0, 0] as [number, number, number], dir: [0, 0, 1] as [number, number, number] };
const curved: SketchEntity[] = [
  { id: "b", kind: "line", a: [0, 0], b: [30, 0] },
  { id: "sp", kind: "spline", points: [[30, 0], [33, 30], [29, 70], [18, 92], [RN, 100]], closed: false, mode: "fit" },
  { id: "n", kind: "line", a: [RN, 100], b: [RN, HT] },
  { id: "t", kind: "line", a: [RN, HT], b: [0, HT] },
  { id: "ax", kind: "line", a: [0, HT], b: [0, 0] },
] as SketchEntity[];
const straight: SketchEntity[] = [
  { id: "b", kind: "line", a: [0, 0], b: [30, 0] },
  { id: "s1", kind: "line", a: [30, 0], b: [30, 90] },
  { id: "s2", kind: "line", a: [30, 90], b: [RN, 100] },
  { id: "n", kind: "line", a: [RN, 100], b: [RN, HT] },
  { id: "t", kind: "line", a: [RN, HT], b: [0, HT] },
  { id: "ax", kind: "line", a: [0, HT], b: [0, 0] },
] as SketchEntity[];
const capSec: SketchEntity[] = [
  { id: "c1", kind: "line", a: [0, 121], b: [16, 121] },
  { id: "c2", kind: "line", a: [16, 121], b: [16, 102] },
  { id: "c3", kind: "line", a: [16, 102], b: [0, 102] },
  { id: "c4", kind: "line", a: [0, 102], b: [0, 121] },
] as SketchEntity[];

/** The bottle (hollowed 2.4, its neck threaded at pitch 3 if asked), and the cap cut round it 0.3 clear. */
async function build(section: SketchEntity[], threaded: boolean) {
  const steps: Feature[] = [sketch("Sec", XZ(), section), { id: "Bottle", name: "Revolve", type: "revolve", source: profile("Sec", section), axis: Z, angle: 360, mode: "new" } as Feature];
  let { r } = await after(steps);
  const faces = r.bodies.find((b) => b.id === "Bottle")!.faces;
  const mouth = faces.find((f) => f.type === "PLANE" && near(f.center[2], HT, 1e-6))!;
  steps.push({ id: "Hollow", name: "Shell", type: "shell", body: "Bottle", faces: [{ body: "Bottle", center: mouth.center, normal: mouth.normal, area: mouth.area }], thickness: 2.4 } as Feature);
  if (threaded) {
    ({ r } = await after(steps));
    const neck = r.bodies.find((b) => b.id === "Bottle")!.faces.find((f) => f.type === "CYLINDRE" && f.round && !f.round.hole && near(f.round.r, RN, 1e-4))!;
    steps.push({ id: "Thr", name: "Thread", type: "thread", face: { body: "Bottle", center: neck.center, normal: neck.normal, area: neck.area }, pitch: 3, round: { r: RN, hole: false } } as Feature);
  }
  steps.push(sketch("CapS", XZ(), capSec), { id: "Cap", name: "Cap", type: "revolve", source: profile("CapS", capSec), axis: Z, angle: 360, mode: "new" } as Feature);
  steps.push({ id: "Fit", name: "Subtract", type: "boolean", op: "subtract", target: "Cap", tools: ["Bottle"], keepTools: true, clearance: 0.3 } as Feature);
  const out = await after(steps);
  const cap = bodies().get("Cap") as Shape3D | undefined;
  const bottle = bodies().get("Bottle") as Shape3D | undefined;
  return { errors: out.errors, cap, bottle, vCap: cap ? Math.abs(health(cap, "Cap").volume) : 0 };
}

for (const threaded of [false, true]) {
  const what = threaded ? "threaded" : "plain";
  const ref = await build(straight, threaded);
  check(`straight-sided bottle, ${what} neck: the cap is made`, !ref.errors.length && !!ref.cap, ref.errors);
  const got = await build(curved, threaded);
  check(`curved bottle hollowed, ${what} neck: the cap is made`, !got.errors.length && !!got.cap && !!got.bottle, got.errors);
  if (!got.cap || !got.bottle) continue;
  check(`  sound`, health(got.cap, "Cap").healthy, health(got.cap, "Cap"));
  check(`  the same cap as round the straight-sided bottle (the neck is the same)`, near(got.vCap, ref.vCap, ref.vCap * 1e-5), `${got.vCap.toFixed(3)} / ${ref.vCap.toFixed(3)}`);
  const g = gap(got.cap, got.bottle);
  check(`  0.3 clear of the bottle`, near(g, 0.3, 0.003), g.toFixed(4));
}
done();
