// Parts made from a few numbers (doc GeneratorFeature): a knurled grip, a timing pulley (or two with their belt),
// a hinge printed in one piece - and supports for printing a part (doc SupportsFeature).

import type { GeneratorFeature, PlaneDef, SupportsFeature } from "../doc/types";
import { beltLength, knurlTeeth, pulleySizes } from "../kernel/generators";
import type { PanelItem } from "../ui/ui";
import { FeatureOp } from "./featureOp";
import { planeSlot } from "./slots";
import type { AppContext } from "./tool";

const FIRST: Record<GeneratorFeature["kind"], Partial<GeneratorFeature>> = {
  knurl: { diameter: 20, length: 15, pitch: 1.2, depth: 0.5, pattern: "diamond", bore: 6 },
  pulley: { teeth: 20, width: 7, flanges: true, hubD: 16, hubL: 6, bore: 5, teeth2: 0, centres: 80, belt: true },
  hinge: { length: 40, leaf: 15, thick: 2.4, knuckles: 5, pin: 3, clearance: 0.4 },
};
const last: Partial<Record<GeneratorFeature["kind"], Partial<GeneratorFeature>>> = {};
const NAMES = { knurl: "Knurl", pulley: "Pulley", hinge: "Print-in-place Hinge" };

export class GeneratorOp extends FeatureOp<GeneratorFeature> {
  readonly id = "generator";

  constructor(app: AppContext, kind: GeneratorFeature["kind"], plane: PlaneDef | null, existing?: GeneratorFeature) {
    super(
      app,
      {
        ...app.store.newIdentity("generator"),
        type: "generator",
        kind,
        ...FIRST[kind],
        ...last[kind],
        plane: plane ?? { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
      } as GeneratorFeature,
      existing,
    );
    const f = this.feature;
    if (!existing) f.name = NAMES[kind];
    this.slots = [planeSlot(app, "Plane", () => f.plane, (p) => (f.plane = p))];
    this.active = -1;
  }

  protected hint(): string {
    const k = this.feature.kind;
    return k === "knurl"
      ? "A round grip with a knurl, standing on the plane, its middle at the plane's origin. Fuse it with a knob or a handle, or use it alone."
      : k === "pulley"
        ? "A timing pulley for a 2 mm pitch belt (as GT2), its middle at the plane's origin. With a second pulley's teeth: that one along X and the belt round both, and the belt's length to buy."
        : "A hinge printed in one go, already together: one leaf holds the pin, the other turns on it. Print it flat as it lies; the clearance is the gap between the parts that move (0.3-0.5 mm on most printers).";
  }

  private keep(): void {
    const f = this.feature;
    const { type: _t, id: _i, name: _n, plane: _p, ...rest } = f as GeneratorFeature & { id: string };
    last[f.kind] = rest;
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const on = () => (this.keep(), this.update());
    const again = () => (this.keep(), this.render(), this.update());
    if (f.kind === "knurl") {
      const teeth = knurlTeeth(f.diameter ?? 20, f.pitch ?? 1);
      return [
        { type: "choice", label: "Pattern", value: f.pattern ?? "diamond", options: [{ id: "diamond", label: "Diamond" }, { id: "straight", label: "Straight" }], onChange: (v) => ((f.pattern = v as GeneratorFeature["pattern"]), again()) },
        this.num("Diameter", "diameter", "length", { min: 1, onInput: on }),
        this.num("Length", "length", "length", { min: 0.5, onInput: on }),
        this.num("Pitch", "pitch", "length", { min: 0.3, onInput: on }),
        this.num("Depth", "depth", "length", { min: 0.05, onInput: on }),
        this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
        { type: "chips", label: "Sizes", chips: [], empty: `${teeth} teeth round it` },
      ];
    }
    if (f.kind === "pulley") {
      const d1 = pulleySizes(f.teeth ?? 20);
      const t2 = f.teeth2 ?? 0;
      const belt = t2 >= 10 ? beltLength(d1.pitchD, pulleySizes(t2).pitchD, f.centres ?? 80) : 0;
      return [
        this.num("Teeth", "teeth", "int", { min: 10, onInput: on }),
        this.num("Belt width + play", "width", "length", { min: 1, onInput: on }),
        { type: "toggle", label: "Flanges", value: f.flanges ?? true, onChange: (v) => ((f.flanges = v), again()) },
        this.num("Hub Ø", "hubD", "length", { min: 0, onInput: on }),
        this.num("Hub length (0: none)", "hubL", "length", { min: 0, onInput: on }),
        this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on }),
        this.num("Second pulley: teeth (0: none)", "teeth2", "int", { min: 0, onInput: (v) => ((f.teeth2 = v >= 10 ? v : 0), on()) }),
        ...(t2 >= 10 ? [this.num("Between their centres", "centres", "length", { min: 1, onInput: on }), { type: "toggle", label: "The belt too", value: f.belt ?? true, onChange: (v: boolean) => ((f.belt = v), again()) } as PanelItem] : []),
        { type: "chips", label: "Sizes", chips: [], empty: `Pitch Ø ${+d1.pitchD.toFixed(2)}, outside Ø ${+d1.outsideD.toFixed(2)}${belt ? `, belt ${+belt.toFixed(1)} mm (${Math.round(belt / 2)} teeth)` : ""}` },
      ];
    }
    return [
      this.num("Length", "length", "length", { min: 4, onInput: on }),
      this.num("Leaf width", "leaf", "length", { min: 2, onInput: on }),
      this.num("Thickness", "thick", "length", { min: 0.6, onInput: on }),
      this.num("Knuckles (odd)", "knuckles", "int", { min: 3, onInput: on }),
      this.num("Pin Ø", "pin", "length", { min: 0.8, onInput: on }),
      this.num("Clearance", "clearance", "length", { min: 0.1, onInput: on }),
    ];
  }

  protected ready(): boolean {
    return true;
  }
}

let lastSup = { angle: 45, spacing: 4, column: 1.6, tip: 0.6 };

/** Print Supports: columns under what overhangs, a body of their own (doc SupportsFeature). */
export class SupportsOp extends FeatureOp<SupportsFeature> {
  readonly id = "supports";

  constructor(app: AppContext, body: string, existing?: SupportsFeature) {
    super(app, { ...app.store.newIdentity("supports"), type: "supports", body, ...lastSup } as SupportsFeature, existing);
    const f = this.feature;
    this.slots = [
      {
        label: "Part",
        describe: () => (f.body ? (app.view.body(f.body)?.name ?? "Body") : "Tap the part"),
        filled: () => !!f.body,
        pick: { profiles: false, planes: false, axes: false },
        shows: () => (f.body ? [{ kind: "body", body: f.body }] : []),
        accept: (hit) => (hit.kind === "face" || hit.kind === "edge" ? ((f.body = hit.body), true) : false),
      },
    ];
    this.active = f.body ? -1 : 0;
  }

  protected hint(): string {
    return "Columns under every face that overhangs more than the angle, down to the bed (the part's lowest point) or to the part below - a body of their own, printed with the part and broken off after. Turn the part the way it prints first (Print Orientation).";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const on = () => ((lastSup = { angle: f.angle, spacing: f.spacing, column: f.column, tip: f.tip }), this.update());
    return [
      this.num("Overhang from", "angle", "angle", { min: 1, onInput: on }),
      this.num("Apart", "spacing", "length", { min: 0.6, onInput: on }),
      this.num("Column Ø", "column", "length", { min: 0.2, onInput: on }),
      this.num("Tip Ø", "tip", "length", { min: 0.1, onInput: on }),
    ];
  }

  protected ready(): boolean {
    return !!this.feature.body;
  }
}
