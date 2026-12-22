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
    if (existing?.kind === "tenon") this.slots = [slot("a", "Rail (the tenon)"), slot("b", "Stile (the mortise)")];
  }

  private nameOf(id: string): string {
    return this.app.store.doc.names?.[id] ?? this.app.view.bodyList.find((b) => b.id === id)?.name ?? "Body";
  }

  protected hint(): string {
    if (this.feature.kind === "tenon") return "Tap the rail (the tenon's), then the stile it goes into (modelled reaching into it): the rail keeps a tenon, the stile gets its mortise.";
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
          { id: "tenon", label: "Mortise and tenon", demo: "boxJoint" },
        ],
        value: f.kind,
        onChange: (id) => {
          f.kind = id as BoxJointFeature["kind"];
          if (f.kind === "dovetail") f.angle = f.angle ?? 10;
          if (f.kind === "tabs") {
            f.count = Math.min(f.count, 3);
            f.tabWidth = f.tabWidth ?? 10;
          }
          if (f.kind === "tenon") {
            f.tenonThick = f.tenonThick ?? 0;
            f.shoulder = f.shoulder ?? 6;
            f.depth = f.depth ?? 0;
          }
          this.render();
          this.update();
        },
      },
      ...(f.kind === "tenon"
        ? [
            this.num("Tenon thickness (0: a third)", "tenonThick", "length", { min: 0 }),
            this.num("Shoulder each side", "shoulder", "length", { min: 0 }),
            this.num("Depth (0: through)", "depth", "length", { min: 0 }),
            { type: "toggle", label: "Round ends (routed)", value: f.rounded ?? false, onChange: (v: boolean) => ((f.rounded = v || undefined), this.render(), this.update()) } as PanelItem,
            this.num("Clearance", "clearance", "length", { min: 0 }),
          ]
        : []),
      ...(f.kind === "tenon" ? [] : [f.kind === "tabs" ? this.num("Number of tabs", "count", "int", { min: 1 }) : this.num("Fingers", "count", "int", { min: 2 }),
      ...(f.kind === "tabs" ? [this.num("Tab width", "tabWidth", "length", { min: 0 })] : []),
      this.num("Clearance", "clearance", "length", { min: 0 }),
      ...(f.kind === "dovetail" ? [this.num("Angle", "angle", "angle", { min: 0 })] : [])]),
    ];
  }
}
