// Unroll to Sketch: a flat, cylindrical or conical face laid out flat as a sketch (on the ground plane, beside the
// model) - the label round a can, the sheet a cone is rolled from. Its outline is its own from then on (the face
// changed later does not change it).

import type { FaceRef, SketchFeature, Vec2 } from "../doc/types";
import { uid } from "../sketch/edit";
import { flatCurves } from "../sketch/flatCurves";
import type { Unrolled } from "../kernel/unroll";
import type { AppContext } from "./tool";

export async function unrollToSketch(app: AppContext, face: FaceRef): Promise<void> {
  let flat: Unrolled | null;
  try {
    flat = await app.kernel.query<Unrolled | null>([...app.store.features], "unroll", { face });
  } catch (err) {
    return app.ui.toast(`Could not unroll it: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!flat?.edges.length) return app.ui.toast("Only a flat, cylindrical or conical face unrolls without stretching");
  // Beside everything there is (to its right on the ground plane).
  let right = 0;
  for (const b of app.view.bodyList) for (let i = 0; i < b.positions.length; i += 3) right = Math.max(right, b.positions[i]);
  const at: Vec2 = [Math.ceil(right + 10), 0];
  const shifted = flatCurves(flat.edges.map((e) => e.pts), () => uid(), at);
  if (!shifted.length) return app.ui.toast("Nothing to lay out flat");
  const sk: SketchFeature = { ...app.store.newIdentity("sketch"), type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: shifted };
  app.store.add(sk);
  app.ui.toast(`Unrolled: ${flat.area.toFixed(1)} mm² flat`);
}
