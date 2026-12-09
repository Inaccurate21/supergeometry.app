// Mechanical parts: spur gears (doc GearFeature) - a gear, or a pair that mesh - and standard parts (screws, nuts,
// washers, bearings, dowels: doc StdPartFeature).

import type { GearFeature, PlaneDef, StdPartFeature } from "../doc/types";
import { hasLength, sizesOf, STD_NAMES, stdName, type StdKind } from "../doc/stdParts";
import { FITS, fitOf, zone } from "../doc/iso286";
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
    const k = this.feature.kind ?? "spur";
    return k === "rack"
      ? "A rack along the plane's X, teeth up its Y, and a gear meshing on it. Turn the gear: the rack moves with it."
      : k === "internal"
        ? "A ring with involute teeth inside, its middle at the plane's origin, and a gear meshing inside it (both turn the same way)."
        : "A spur gear with involute teeth, its middle at the plane's origin. Module: the pitch diameter over the teeth (gears that mesh share it). A mating gear is made beside it, meshing.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const keep = () => (lastGear = { kind: f.kind, module: f.module, teeth: f.teeth, pressureAngle: f.pressureAngle, width: f.width, bore: f.bore, backlash: f.backlash, mate: f.mate, rim: f.rim, back: f.back });
    const on = () => (keep(), this.update());
    const kind = f.kind ?? "spur";
    const m = f.module;
    const d = (m * f.teeth) / 2;
    const sizes =
      kind === "rack"
        ? `Length ${+(Math.PI * m * f.teeth).toFixed(3)}, pitch ${+(Math.PI * m).toFixed(3)}${f.mate ? `, a gear turn moves it ${+(Math.PI * m * f.mate).toFixed(3)}` : ""}`
        : kind === "internal"
          ? `Pitch Ø ${+(2 * d).toFixed(3)}, tips Ø ${+(2 * d - 2 * m).toFixed(3)}, roots Ø ${+(2 * d + 2.5 * m).toFixed(3)}${f.mate ? `, centres ${+((m * (f.teeth - f.mate)) / 2).toFixed(3)}` : ""}`
          : `Pitch Ø ${+(2 * d).toFixed(3)}, tip Ø ${+(2 * d + 2 * m).toFixed(3)}${f.mate ? `, centres ${+((m * (f.teeth + f.mate)) / 2).toFixed(3)}` : ""}`;
    return [
      {
        type: "choice",
        label: "Kind",
        value: kind,
        options: [
          { id: "spur", label: "Outside teeth" },
          { id: "internal", label: "Ring (teeth inside)" },
          { id: "rack", label: "Rack (straight)" },
        ],
        onChange: (v) => {
          f.kind = v === "spur" ? undefined : (v as GearFeature["kind"]);
          if (v === "internal" && f.teeth < 30) f.teeth = 48;
          if (v === "internal" && f.mate && f.mate > f.teeth - 8) f.mate = Math.max(6, f.teeth - 24);
          if (v === "rack" && !f.mate) f.mate = 16;
          on();
          this.render();
          this.setHint();
        },
      },
      this.num("Module", "module", "length", { min: 0.05, onInput: on }),
      this.num(kind === "rack" ? "Teeth along it" : "Teeth", "teeth", "int", { min: kind === "rack" ? 1 : 6, onInput: on }),
      this.num("Pressure angle", "pressureAngle", "angle", { onInput: on }),
      this.num("Width", "width", "length", { min: 0.01, onInput: on }),
      ...(kind === "spur" ? [this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on })] : []),
      ...(kind === "internal" ? [this.num("Outside Ø (0: 2 modules of rim)", "rim", "length", { min: 0, onInput: on })] : []),
      ...(kind === "rack" ? [this.num("Bar under the teeth (0: 2 modules)", "back", "length", { min: 0, onInput: on })] : []),
      this.num("Backlash", "backlash", "length", { min: 0, onInput: on }),
      this.num(kind === "rack" ? "Gear's turn (moves the rack)" : "Turn", "turn", "angle", { onInput: on }),
      this.num(kind === "internal" ? "Gear inside: teeth (0: none)" : kind === "rack" ? "Gear on it: teeth (0: none)" : "Mating gear teeth (0: none)", "mate", "int", { min: 0, onInput: (v) => ((f.mate = v >= 6 ? v : undefined), on()) }),
      { type: "chips", label: "Sizes", chips: [], empty: sizes },
    ];
  }

  protected ready(): boolean {
    const f = this.feature;
    return f.module > 0 && f.teeth >= ((f.kind ?? "spur") === "rack" ? 1 : 6) && f.width > 0;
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

let lastFit = { size: "25", fit: "H7/g6" };

/** The fit calculator (ISO 286): a size and a fit, the hole's and shaft's limits and the play between them. */
export async function fitCalculator(app: AppContext): Promise<void> {
  const got = await app.ui.dialog(
    "Fits (ISO 286)",
    [
      { key: "size", label: "Size (mm)", value: lastFit.size },
      { key: "fit", label: "Fit (hole/shaft)", value: lastFit.fit, placeholder: "H7/g6" },
    ],
    `Common: ${FITS.map((f) => `${f.fit} ${f.use.toLowerCase()}`).join(", ")}. Or one zone alone (H7, g6).`,
  );
  if (!got) return;
  lastFit = { size: got.size, fit: got.fit };
  const size = Number(got.size.replace(",", "."));
  const code = got.fit.trim();
  const f = (v: number) => `${v > 0 ? "+" : ""}${+v.toFixed(3)}`;
  const mm = (v: number) => (+v.toFixed(4)).toString();
  const rows: string[][] = [];
  let note = "";
  if (code.includes("/")) {
    const fit = fitOf(size, code);
    if (!fit) return app.ui.toast("That size or fit is not in the tables (sizes to 500 mm; holes D to P, shafts d to p, grades 5 to 11)", "error");
    const [h, s] = code.split("/");
    rows.push(["", "Upper", "Lower", "Largest", "Smallest"]);
    rows.push([`Hole ${h.trim()}`, f(fit.hole.upper), f(fit.hole.lower), mm(size + fit.hole.upper), mm(size + fit.hole.lower)]);
    rows.push([`Shaft ${s.trim()}`, f(fit.shaft.upper), f(fit.shaft.lower), mm(size + fit.shaft.upper), mm(size + fit.shaft.lower)]);
    const kind = { clearance: "Clearance fit", transition: "Transition fit", interference: "Interference fit" }[fit.kind];
    note = `${kind}: from ${f(fit.minClearance)} to ${f(fit.maxClearance)} mm of play (less than 0: pressed in).`;
  } else {
    const z = zone(size, code);
    if (!z) return app.ui.toast("That size or zone is not in the tables (sizes to 500 mm; D to P, d to p, grades 5 to 11)", "error");
    rows.push(["", "Upper", "Lower", "Largest", "Smallest"]);
    rows.push([`Ø${size} ${code}`, f(z.upper), f(z.lower), mm(size + z.upper), mm(size + z.lower)]);
    note = `Ø${size} ${code}: ${f(z.upper)} / ${f(z.lower)} mm.`;
  }
  const table = document.createElement("table");
  table.style.cssText = "width:100%;border-collapse:collapse;font-size:13px";
  rows.forEach((r, i) => {
    const tr = document.createElement("tr");
    for (const c of r) {
      const td = document.createElement(i ? "td" : "th");
      td.textContent = c;
      td.style.cssText = "text-align:left;padding:3px 6px";
      tr.appendChild(td);
    }
    table.appendChild(tr);
  });
  const again = await app.ui.ask(`Ø${size} ${code}`, note, [
    { id: "again", label: "Another" },
    { id: "close", label: "Close", primary: true },
  ], table);
  if (again === "again") return fitCalculator(app);
}
