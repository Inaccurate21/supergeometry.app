// Run: npx tsx tests/f3d21.test.ts
// Etap 21 (.f3d part 5): an .f3d file's loft of rings is solid - its holes filled, as the file's own loft is (in
// lamp_cone.f3d the shell after the loft opens a face across the middle of what would be the hole). Our loft of the
// same two rings, made from the timeline, is the whole frustum of a cone; the same loft of ours made by hand (no
// `filled`) is still a tube, as it always was.
import { check, done } from "./kit";
import { makeF3dSketches, type F3dSketchJson } from "../src/io/f3dSketch";
import { makeF3dSteps } from "../src/io/f3dSteps";
import { bodyHealth, query } from "../src/kernel/engine";
import type { Feature } from "../src/doc/types";

const pt = (id: string, x: number, y: number, more = {}) => ({ id, xyz: [x, y, 0], ...more });
// Two rings (cm, as the file has them): r 1.0–1.2 at the bottom, r 3.0–3.2 30 mm up.
const ring = (name: string, index: number, z: number, r: number): F3dSketchJson => ({
  name,
  index,
  model_frame: { sketch_to_model: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, z], [0, 0, 0, 1]] },
  points: [pt("p1", 0, 0, { connected: ["c0"] }), pt("p2", 0, 0, { connected: ["c1"] })],
  curves: [
    { id: "c0", type: "SketchCircle", centerSketchPoint: "p1", radius: r },
    { id: "c1", type: "SketchCircle", centerSketchPoint: "p2", radius: r + 0.2 },
  ],
} as unknown as F3dSketchJson);
const sketches = makeF3dSketches([ring("Bottom", 0, 0, 1), ring("Top", 1, 3, 3)], null).sketches;
const sec = (index: number, sketch: number) => ({ _type: "LoftSection", index, endCondition: { _type: "LoftFreeEndCondition" }, entity: { kind: "profile", sketch_timeline_index: sketch }, _f3d_profile_loops: [{ loops: [{ outer: true, curves: [{ id: "c1" }] }, { outer: false, curves: [{ id: "c0" }] }] }] });
let k = 0;
const facesAt = (f: Feature[], spots: { at: number[]; normal: number[] }[]) => query(f, "facesAt", { spots }) as Promise<any>;
const r = await makeF3dSteps(sketches, [{ index: 2, name: "Loft1", objectType: "LoftFeature", detail: { operation: "NewBodyFeatureOperation", centerLineOrRails: [], loftSections: [sec(0, 1), sec(1, 0)] } }], null, (t) => `${t}-${++k}`, facesAt);
check("the file's loft of two rings: made our loft, holes filled", !("refused" in r) && (r.steps.find((s) => s.type === "loft") as any)?.filled === true, JSON.stringify(r).slice(0, 400));
const frustum = (h: number, R: number, r2: number) => (Math.PI * h * (R * R + R * r2 + r2 * r2)) / 3;
if (!("refused" in r)) {
  const h = await bodyHealth(r.steps);
  const want = frustum(30, 32, 12);
  check("…built: the whole frustum of a cone, r 12 to 32 over 30 mm (πh/3 (R² + Rr + r²))", h.length === 1 && Math.abs((h[0].volume ?? 0) - want) < want * 1e-4, JSON.stringify(h.map((b) => b.volume)));
  // The same loft by hand: a tube, as before.
  const tube = r.steps.map((s) => (s.type === "loft" ? ({ ...s, filled: undefined } as Feature) : s));
  const t = await bodyHealth(tube);
  const wantTube = frustum(30, 32, 12) - frustum(30, 30, 10);
  check("…and a loft of ours without it: the tube between the rings, as it always was", t.length === 1 && Math.abs((t[0].volume ?? 0) - wantTube) < wantTube * 1e-3, JSON.stringify(t.map((b) => b.volume)));
}
done();
