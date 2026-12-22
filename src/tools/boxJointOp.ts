// Finger / dovetail joint as a tool: the first plate (it keeps the ends, and the tails) and the second, picked in
// turn; how many fingers, the clearance, a dovetail's angle.
import type { BoxJointFeature } from "../doc/types";
import type { PanelItem } from "../ui/ui";
import { FeatureOp, type Slot } from "./featureOp";
import type { AppContext } from "./tool";

export class BoxJointOp extends FeatureOp<BoxJointFeature> {
  readonly id = "boxJoint";

  constructor(app: AppContext, a = "", b = "", existing?: BoxJointFeature) {
    super(app, { ...app.store.newIdentity("boxJoint", "Joint"), type: "boxJoint", a, b: b !== a ? b : "", kind: "finger", count: 5, clearance: 0.1 }, existing);
    const bodyOf = (hit: { kind: string; body?: string }) => (hit.kind === "body" || hit.kind === "face" || hit.kind === "edge" || hit.kind === "vertex" ? hit.body ?? null : null);
    const slot = (key: "a" | "b", label: string): Slot => ({
      label,
      describe: () => (this.feature[key] ? this.nameOf(this.feature[key]) : "Tap a body"),
      filled: () => !!this.feature[key],
      pick: { profiles: false, planes: false, axes: false },
      shows: () => (this.feature[key] ? [{ kind: "body", body: this.feature[key] }] : []),
      accept: (hit) => {
        const id = bodyOf(hit);
        if (!id || id === this.feature[key === "a" ? "b" : "a"]) return false;
        this.feature[key] = id;
        return true;
      },
    });
    this.slots = [slot("a", "First plate (keeps the ends)"), slot("b", "Second plate")];
  }

  private nameOf(id: string): string {
    return this.app.store.doc.names?.[id] ?? this.app.view.bodyList.find((b) => b.id === id)?.name ?? "Body";
  }

  protected hint(): string {
    if (this.feature.kind === "tabs") return "Tap the plate with the tabs, then the plate it goes into (modelled reaching through it): the first keeps tabs, the second gets a slot for each.";
    return "Tap two plates that overlap at the corner (each reaching through it): the overlap is cut into fingers, taken in turn by each.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    return [
      {
        type: "choice",
        label: "Kind",
        options: [
          { id: "finger", label: "Fingers (box joint)", demo: "boxJoint" },
          { id: "dovetail", label: "Dovetails", demo: "boxJoint" },
          { id: "tabs", label: "Tabs and slots", demo: "boxJoint" },
        ],
        value: f.kind,
        onChange: (id) => {
          f.kind = id as BoxJointFeature["kind"];
          if (f.kind === "dovetail") f.angle = f.angle ?? 10;
          if (f.kind === "tabs") {
            f.count = Math.min(f.count, 3);
            f.tabWidth = f.tabWidth ?? 10;
          }
          this.render();
          this.update();
        },
      },
      f.kind === "tabs" ? this.num("Number of tabs", "count", "int", { min: 1 }) : this.num("Fingers", "count", "int", { min: 2 }),
      ...(f.kind === "tabs" ? [this.num("Tab width", "tabWidth", "length", { min: 0 })] : []),
      this.num("Clearance", "clearance", "length", { min: 0 }),
      ...(f.kind === "dovetail" ? [this.num("Angle", "angle", "angle", { min: 0 })] : []),
    ];
  }
}
