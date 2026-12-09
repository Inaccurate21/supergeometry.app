// Mechanical parts: spur gears (doc GearFeature) - a gear, or a pair that mesh.

import type { GearFeature, PlaneDef } from "../doc/types";
import type { PanelItem } from "../ui/ui";
import { FeatureOp } from "./featureOp";
import { planeSlot } from "./slots";
import type { AppContext } from "./tool";

let lastGear: Partial<GearFeature> = {};

export class GearOp extends FeatureOp<GearFeature> {
  readonly id = "gear";

  constructor(app: AppContext, plane: PlaneDef | null, existing?: GearFeature) {
    super(
      app,
      {
        ...app.store.newIdentity("gear"),
        type: "gear",
        module: 2,
        teeth: 20,
        pressureAngle: 20,
        width: 10,
        bore: 8,
        backlash: 0.1,
        ...lastGear,
        plane: plane ?? { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
      } as GearFeature,
      existing,
    );
    const f = this.feature;
    this.slots = [planeSlot(app, "Plane", () => f.plane, (p) => (f.plane = p))];
    this.active = -1;
  }

  protected hint(): string {
    return "A spur gear with involute teeth, its middle at the plane's origin. Module: the pitch diameter over the teeth (gears that mesh share it). A mating gear is made beside it, meshing.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const keep = () => (lastGear = { module: f.module, teeth: f.teeth, pressureAngle: f.pressureAngle, width: f.width, bore: f.bore, backlash: f.backlash, mate: f.mate });
    const on = () => (keep(), this.update());
    const d = (f.module * f.teeth) / 2;
    return [
      this.num("Module", "module", "length", { min: 0.05, onInput: on }),
      this.num("Teeth", "teeth", "int", { min: 6, onInput: on }),
      this.num("Pressure angle", "pressureAngle", "angle", { onInput: on }),
      this.num("Width", "width", "length", { min: 0.01, onInput: on }),
      this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
      this.num("Backlash", "backlash", "length", { min: 0, onInput: on }),
      this.num("Turn", "turn", "angle", { onInput: on }),
      this.num("Mating gear teeth (0: none)", "mate", "int", { min: 0, onInput: (v) => ((f.mate = v >= 6 ? v : undefined), on()) }),
      { type: "chips", label: "Sizes", chips: [], empty: `Pitch Ø ${+(2 * d).toFixed(3)}, tip Ø ${+(2 * d + 2 * f.module).toFixed(3)}${f.mate ? `, centres ${+((f.module * (f.teeth + f.mate)) / 2).toFixed(3)}` : ""}` },
    ];
  }

  protected ready(): boolean {
    const f = this.feature;
    return f.module > 0 && f.teeth >= 6 && f.width > 0;
  }
}
