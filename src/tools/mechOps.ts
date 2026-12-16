// Mechanical parts: spur gears (doc GearFeature) - a gear, or a pair that mesh - and standard parts (screws, nuts,
// washers, bearings, dowels: doc StdPartFeature).

import { settings } from "../settings";
import type { BoltFeature, GearFeature, PlaneDef, StdPartFeature } from "../doc/types";
import { BOLT_HEADS, BOLT_HOLES, BOLT_NUTS, BOLT_SERIES, boltName, boltSizes, planBolt, type BoltHead, type BoltHole, type BoltNut, type BoltSeries } from "../doc/bolts";
import { hasLength, sizesOf, STD_NAMES, stdName, type StdKind } from "../doc/stdParts";
import { FITS, fitOf, zone } from "../doc/iso286";
import { tr } from "../i18n";
import type { PanelItem } from "../ui/ui";
import { bevelSizes, wormSizes } from "../kernel/gear";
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
    const keep = () => (lastGear = { kind: f.kind, module: f.module, teeth: f.teeth, pressureAngle: f.pressureAngle, width: f.width, bore: f.bore, backlash: f.backlash, mate: f.mate, rim: f.rim, back: f.back, helix: f.helix, starts: f.starts, q: f.q });
    const on = () => (keep(), this.update());
    const kind = f.kind ?? "spur";
    const m = f.module;
    const d = (m * f.teeth) / 2;
    const ws = kind === "worm" ? wormSizes(m, Math.max(1, Math.round(f.starts ?? 1)), f.q ?? 10, f.teeth) : null;
    const bs = kind === "bevel" ? bevelSizes(m, f.teeth, f.mate || f.teeth) : null;
    const sizes = ws
      ? `Worm Ø ${+ws.d1.toFixed(3)} (pitch), lead ${+ws.lead.toFixed(3)}, lead angle ${+((ws.gamma * 180) / Math.PI).toFixed(2)}°, centres ${+ws.centres.toFixed(3)}, ratio ${f.teeth}:${Math.max(1, Math.round(f.starts ?? 1))}`
      : bs
        ? `Pitch Ø ${+(2 * d).toFixed(3)}, cone ${+((bs.delta1 * 180) / Math.PI).toFixed(2)}°, cone distance ${+bs.cone.toFixed(3)}, face width at most ${+bs.face.toFixed(2)}`
        : kind === "rack"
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
          { id: "bevel", label: "Bevel (shafts at 90°)", demo: "gearKinds" },
          { id: "worm", label: "Worm and wheel", demo: "gearKinds" },
        ],
        onChange: (v) => {
          f.kind = v === "spur" ? undefined : (v as GearFeature["kind"]);
          if (v === "internal" && f.teeth < 30) f.teeth = 48;
          if (v === "internal" && f.mate && f.mate > f.teeth - 8) f.mate = Math.max(6, f.teeth - 24);
          if (v === "rack" && !f.mate) f.mate = 16;
          if (v === "worm" && f.teeth < 20) f.teeth = 30;
          if (v === "bevel" && !f.mate) f.mate = f.teeth;
          on();
          this.render();
          this.setHint();
        },
      },
      this.num("Module", "module", "length", { min: 0.05, onInput: on }),
      this.num(kind === "rack" ? "Teeth along it" : "Teeth", "teeth", "int", { min: kind === "rack" ? 1 : 6, onInput: on }),
      this.num("Pressure angle", "pressureAngle", "angle", { onInput: on }),
      this.num("Width", "width", "length", { min: 0.01, onInput: on }),
      ...(kind === "spur" ? [this.num("Helix angle (0: straight)", "helix", "angle", { onInput: on })] : []),
      ...(kind === "worm" ? [this.num("Worm threads (starts)", "starts", "int", { min: 1, onInput: on }), this.num("Worm Ø in modules (q)", "q", "number", { min: 3, onInput: on })] : []),
      ...(kind === "spur" || kind === "bevel" || kind === "worm" ? [this.num("Bore (0: none)", "bore", "length", { min: 0, onInput: on })] : []),
      ...(kind === "internal" ? [this.num("Outside Ø (0: 2 modules of rim)", "rim", "length", { min: 0, onInput: on })] : []),
      ...(kind === "rack" ? [this.num("Bar under the teeth (0: 2 modules)", "back", "length", { min: 0, onInput: on })] : []),
      this.num("Backlash", "backlash", "length", { min: 0, onInput: on }),
      this.num(kind === "rack" ? "Gear's turn (moves the rack)" : "Turn", "turn", "angle", { onInput: on }),
      ...(kind === "worm" ? [] : [this.num(kind === "internal" ? "Gear inside: teeth (0: none)" : kind === "rack" ? "Gear on it: teeth (0: none)" : "Mating gear teeth (0: none)", "mate", "int", { min: 0, onInput: (v) => ((f.mate = v >= 6 ? v : undefined), on()) })]),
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

let lastBolt: Partial<BoltFeature> = {};

/**
 * Bolt & Nut (doc BoltFeature): the thread (series and size), the head, how long, how much of it threaded, the thread
 * modelled or plain; a nut and washers; and the fit - the holes in the parts it goes through, the head sunk, the
 * play a printed pair wants. On a plane or the flat face tapped: the head on it, the shank through the parts.
 */
export class BoltOp extends FeatureOp<BoltFeature> {
  readonly id = "bolt";

  constructor(app: AppContext, plane: PlaneDef | null, existing?: BoltFeature) {
    super(
      app,
      {
        ...app.store.newIdentity("bolt"),
        type: "bolt",
        series: "M",
        size: "M8",
        head: "hex",
        length: 30,
        threadLength: 0,
        modelled: false,
        nut: "hex",
        washers: false,
        grip: 0,
        hole: "none",
        // (The printer's play, as set once for every tool that leaves a gap.)
        play: settings.value.printPlay,
        ...lastBolt,
        plane: plane ?? { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] },
      } as BoltFeature,
      existing,
    );
    const f = this.feature;
    if (!existing) f.name = boltName(f);
    this.slots = [planeSlot(app, "Head sits on", () => f.plane, (p) => (f.plane = p))];
    this.active = plane ? -1 : 0;
  }

  protected hint(): string {
    const f = this.feature;
    const p = planBolt(f);
    const n = (v: number) => +v.toFixed(3);
    let more = p.fault ?? `${f.size}: pitch ${n(p.size.pitch)} mm, tap drill ${p.size.tap} mm`;
    if (!p.fault && p.hole) {
      more += `; through hole ${n(p.hole)} mm`;
      if (p.recess?.kind === "bore") more += `, counterbore ${p.recess.dia} × ${p.recess.depth}`;
      if (p.recess?.kind === "sink") more += `, countersink ${p.recess.dia}`;
    }
    if (!p.fault) more += ".";
    return `Tap the flat face the head sits on: the shank goes through, the nut under the parts (Grip: how thick they are). ${more}`;
  }

  private changed(): void {
    const f = this.feature;
    const { series, size, head, length, threadLength, modelled, nut, washers, grip, hole, sunk, play, left, allHoles } = f;
    lastBolt = { series, size, head, length, threadLength, modelled, nut, washers, grip, hole, sunk, play, left, allHoles };
    f.name = boltName(f);
    this.render();
    this.update();
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const pick = <T extends string>(label: string, list: { id: T; label: string }[], value: T, set: (v: T) => void): PanelItem => ({
      type: "choice",
      label,
      list: true,
      options: list.map((o) => ({ id: o.id, label: o.label })),
      value,
      onChange: (id) => (set(id as T), this.changed()),
    });
    const items: PanelItem[] = [
      pick("Thread", BOLT_SERIES, f.series, (v: BoltSeries) => {
        f.series = v;
        const sizes = boltSizes(v);
        if (!sizes.some((x) => x.name === f.size)) f.size = (sizes.find((x) => x.d >= 6) ?? sizes[0]).name;
      }),
      pick("Size", boltSizes(f.series).map((x) => ({ id: x.name, label: `${x.name}  ·  ${+x.pitch.toFixed(3)}` })), f.size, (v) => (f.size = v)),
      pick("Head", BOLT_HEADS, f.head, (v: BoltHead) => (f.head = v)),
      this.num(f.head === "countersunk" ? "Length (with the head)" : "Length (under the head)", "length", "length", { min: 0.1, onInput: () => this.changed() }),
      this.num("Threaded (0: all of it)", "threadLength", "length", { min: 0, onInput: () => this.changed() }),
      { type: "toggle", label: "Thread modelled (slower; plain: a smooth round)", value: f.modelled, onChange: (v) => ((f.modelled = v), this.changed()) },
      { type: "toggle", label: "Left-hand thread", value: !!f.left, onChange: (v) => ((f.left = v || undefined), this.changed()) },
      pick("Nut", BOLT_NUTS, f.hole === "tapped" ? "none" : f.nut, (v: BoltNut) => (f.nut = v)),
      { type: "toggle", label: "Washers", value: f.washers, onChange: (v) => ((f.washers = v), this.changed()) },
      this.num("Grip (the parts' thickness)", "grip", "length", { min: 0, onInput: () => this.changed() }),
      pick("Holes in the parts", BOLT_HOLES, f.hole, (v: BoltHole) => (f.hole = v)),
      { type: "toggle", label: "In every hole like this one (a pattern's)", value: !!f.allHoles, onChange: (v) => ((f.allHoles = v || undefined), this.changed()) },
    ];
    if (f.hole !== "none" && f.head !== "countersunk" && f.head !== "grub" && f.head !== "rod") items.push({ type: "toggle", label: "Head sunk flush (counterbore)", value: !!f.sunk, onChange: (v) => ((f.sunk = v || undefined), this.changed()) });
    items.push(this.num("Print play (on the diameter)", "play", "length", { min: 0, onInput: () => this.changed() }));
    return items;
  }

  protected ready(): boolean {
    return !planBolt(this.feature).fault;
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
    // (Each use put into the app's language before it is joined: the note is put into it whole, by its pattern.)
    `Common: ${FITS.map((f) => `${f.fit} ${tr(f.use).toLowerCase()}`).join(", ")}. Or one zone alone (H7, g6).`,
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
