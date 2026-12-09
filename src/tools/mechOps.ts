// Mechanical parts: spur gears (doc GearFeature) - a gear, or a pair that mesh - and standard parts (screws, nuts,
// washers, bearings, dowels: doc StdPartFeature).

import type { GearFeature, PlaneDef, StdPartFeature } from "../doc/types";
import { hasLength, sizesOf, STD_NAMES, stdName, type StdKind } from "../doc/stdParts";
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

const KINDS: StdKind[] = ["hexBolt", "socketScrew", "hexNut", "washer", "bearing", "dowel"];
let lastStd: { kind: StdKind; size: string; length: number } = { kind: "hexBolt", size: "M8", length: 30 };

/** A standard part (doc StdPartFeature): its kind and size from the tables, on a plane or flat face tapped. */
export class StdPartOp extends FeatureOp<StdPartFeature> {
  readonly id = "stdPart";

  constructor(app: AppContext, plane: PlaneDef | null, existing?: StdPartFeature) {
    super(
      app,
      {
        ...app.store.newIdentity("stdPart"),
        type: "stdPart",
        kind: lastStd.kind,
        size: lastStd.size,
        length: lastStd.length,
        plane: plane ?? { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
      } as StdPartFeature,
      existing,
    );
    const f = this.feature;
    if (!existing) f.name = stdName(f.kind, f.size, f.length);
    this.slots = [planeSlot(app, "Sits on", () => f.plane, (p) => (f.plane = p))];
    this.active = plane ? -1 : 0;
  }

  protected hint(): string {
    return "Tap the flat face (or plane) it sits on: a screw's head on it and its shank through; a nut, washer or bearing on it. Its middle goes where the face's middle is: move it after if it should be elsewhere.";
  }

  private named(): void {
    const f = this.feature;
    lastStd = { kind: f.kind, size: f.size, length: f.length ?? lastStd.length };
    f.name = stdName(f.kind, f.size, f.length);
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const items: PanelItem[] = [
      {
        type: "choice",
        label: "Part",
        list: true,
        options: KINDS.map((k) => ({ id: k, label: STD_NAMES[k] })),
        value: f.kind,
        onChange: (id) => {
          f.kind = id as StdKind;
          const sizes = sizesOf(f.kind);
          if (!sizes.includes(f.size)) f.size = sizes[Math.min(4, sizes.length - 1)];
          if (hasLength(f.kind) && !(f.length! > 0)) f.length = 20;
          this.named();
          this.render();
          this.update();
        },
      },
      { type: "choice", label: "Size", list: true, options: sizesOf(f.kind).map((s) => ({ id: s, label: s })), value: f.size, onChange: (id) => ((f.size = id), this.named(), this.render(), this.update()) },
    ];
    if (hasLength(f.kind)) items.push(this.num("Length", "length", "length", { min: 0.1, onInput: () => (this.named(), this.update()) }));
    return items;
  }

  protected ready(): boolean {
    return !hasLength(this.feature.kind) || (this.feature.length ?? 0) > 0;
  }
}
