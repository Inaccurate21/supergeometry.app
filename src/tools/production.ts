// Making things: Split for Printing (a part too big for the printer cut in two, with pins to line the halves up),
// Laser / Cut Layout (flat parts laid out on sheets, cut holes first, saved as SVG, DXF or G-code) and Print
// Orientation (which way up a part prints with least support, and whether it fits the bed).

import type { FaceRef, PrintSplitFeature, Vec3 } from "../doc/types";
import { saveFile } from "../io/save";
import { cutDXF, cutSVG, gcode, layout, pathLength, type CutPart, type V2 } from "../production/cutting";
import { bestLays, fitsBed, rotate, type Lay } from "../production/orient";
import { settings } from "../settings";
import type { PanelItem } from "../ui/ui";
import { FeatureOp } from "./featureOp";
import { planeSlot } from "./slots";
import type { AppContext, Tool } from "./tool";

// ---------------------------------------------------------------- Split for Printing

export class PrintSplitOp extends FeatureOp<PrintSplitFeature> {
  readonly id = "printSplit";

  constructor(app: AppContext, body: string, existing?: PrintSplitFeature) {
    // Across the middle of the part's longest side.
    const b = app.view.body(body);
    const lo: Vec3 = [Infinity, Infinity, Infinity];
    const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; b && i < b.positions.length; i++) (lo[i % 3] = Math.min(lo[i % 3], b.positions[i])), (hi[i % 3] = Math.max(hi[i % 3], b.positions[i]));
    const span = [0, 1, 2].map((k) => (Number.isFinite(lo[k]) ? hi[k] - lo[k] : 0));
    const k = span.indexOf(Math.max(...span));
    const normal: Vec3 = [0, 0, 0];
    normal[k] = 1;
    const origin = [0, 1, 2].map((i) => (Number.isFinite(lo[i]) ? (lo[i] + hi[i]) / 2 : 0)) as Vec3;
    super(app, { ...app.store.newIdentity("printSplit"), type: "printSplit", body, plane: { origin, normal, xDir: k === 0 ? [0, 1, 0] : [1, 0, 0] }, pins: 2, pinDiameter: 5, pinDepth: 8, clearance: 0.2, pinBodies: true }, existing);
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
      planeSlot(app, "Cut along", () => f.plane, (p) => (f.plane = p)),
    ];
    this.active = f.body ? -1 : 0;
  }

  protected hint(): string {
    return "The part cut in two where it is too big for the printer, with holes in both cut faces and pins to print apart: pushed in, they line the halves up for gluing. Clearance is what the holes are wider than the pins.";
  }

  protected items(): PanelItem[] {
    return [
      this.num("Pins (0: none)", "pins", "number", { min: 0 }),
      this.num("Pin diameter", "pinDiameter", "length", { min: 0.5 }),
      this.num("Pin depth (each side)", "pinDepth", "length", { min: 0.5 }),
      this.num("Clearance", "clearance", "length", { min: 0 }),
      { type: "toggle", label: "Make the pins", value: this.feature.pinBodies !== false, onChange: (v) => ((this.feature.pinBodies = v), this.render(), this.update()) },
    ];
  }

  protected ready(): boolean {
    const f = this.feature;
    return !!f.body && f.pins >= 0 && f.pinDiameter > 0 && f.pinDepth > 0;
  }
}

// ---------------------------------------------------------------- Laser / Cut Layout

interface Flat {
  id: string;
  loops: V2[][];
  thickness: number;
}

export class CutLayoutTool implements Tool {
  readonly id = "cutLayout";
  private flats: Flat[] = [];
  private copies = 1;
  private sheet = 0;
  private preview: HTMLDivElement | null = null;
  private error = "";

  constructor(
    private app: AppContext,
    private source: { faces?: FaceRef[]; bodies?: string[] },
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Cut Layout", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.preview = document.createElement("div");
    this.preview.className = "cut-preview";
    document.body.append(this.preview);
    this.show();
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.flats = await this.app.kernel.query<Flat[]>([...this.app.store.features], "faceLoops", this.source);
      this.error = this.flats.length ? "" : "Nothing flat to cut";
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    }
    this.show();
  }

  private name(id: string): string {
    return this.app.view.bodyList.find((b) => b.id === id)?.name ?? id;
  }

  private result() {
    const s = settings.value.cutSetup;
    const parts: CutPart[] = this.flats.map((f, i) => ({ id: `${f.id}#${i}`, name: this.name(f.id), loops: f.loops }));
    return layout(parts, s, this.copies);
  }

  private show(): void {
    const s = settings.value.cutSetup;
    const set = (k: keyof typeof s, v: number | string) => (settings.set("cutSetup", { ...settings.value.cutSetup, [k]: v }), this.show());
    const r = this.flats.length ? this.result() : null;
    if (r && this.sheet >= r.sheets.length) this.sheet = 0;
    const paths = r?.sheets[this.sheet] ?? [];
    const lenOf = pathLength(paths);
    const minutes = s.feed > 0 ? ((lenOf.cut * Math.max(1, s.passes) + lenOf.travel / 5) / s.feed) : 0;
    const thick = [...new Set(this.flats.map((f) => Math.round(f.thickness * 100) / 100))];
    const lines = this.error
      ? this.error
      : !r
        ? "Laying out…"
        : [
            `${r.count} part${r.count === 1 ? "" : "s"} on ${r.sheets.length} sheet${r.sheets.length === 1 ? "" : "s"} · ${Math.round(r.used * 100)}% of the material used`,
            `Cut ${(lenOf.cut / 1000).toFixed(2)} m · about ${Math.max(1, Math.round(minutes))} min a sheet`,
            thick.length ? `Material ${thick.map((t) => `${t} mm`).join(", ")} thick` : "",
            r.tooBig.length ? `Too big for the sheet: ${[...new Set(r.tooBig.map((id) => this.name(id.split("#")[0])))].join(", ")}` : "",
          ]
            .filter(Boolean)
            .join("\n");
    this.app.ui.setHint(lines);
    if (this.preview) this.preview.innerHTML = r && r.sheets.length ? cutSVG(paths, { w: s.w, h: s.h }).replace(/width="[^"]*mm" height="[^"]*mm"/, 'width="100%" height="100%"') : "";
    const num = (label: string, k: keyof typeof s, kind: "length" | "number", min = 0): PanelItem => ({ type: "number", label, value: Number(s[k]), kind, min, onInput: (v: number) => set(k, v) });
    const save = (ext: string, text: string, type: string) => saveFile(new Blob([text], { type }), `cut-${this.sheet + 1}.${ext}`);
    const items: PanelItem[] = [
      { type: "number", label: "Copies of each", value: this.copies, kind: "number", min: 1, onInput: (v) => ((this.copies = Math.max(1, Math.round(v))), this.show()) },
      num("Sheet width", "w", "length", 1),
      num("Sheet height", "h", "length", 1),
      num("Gap between parts", "gap", "length"),
      num("Kerf (cut width)", "kerf", "length"),
      { type: "choice", label: "Machine", options: [{ id: "laser", label: "Laser" }, { id: "knife", label: "Plotter / knife" }], value: s.mode, onChange: (v) => set("mode", v) },
      s.mode === "laser" ? num("Power (S)", "power", "number") : num("Knife depth", "z", "length"),
      num("Feed (mm/min)", "feed", "number", 1),
      num("Passes", "passes", "number", 1),
    ];
    if (r && r.sheets.length > 1)
      items.push({ type: "choice", label: "Sheet", options: r.sheets.map((_, i) => ({ id: String(i), label: `${i + 1}` })), value: String(this.sheet), onChange: (v) => ((this.sheet = Number(v)), this.show()) });
    if (paths.length) {
      items.push(
        { type: "button", label: "Save SVG", icon: "sheet", onClick: () => save("svg", cutSVG(paths, { w: s.w, h: s.h }), "image/svg+xml") },
        { type: "button", label: "Save DXF", icon: "sheet", onClick: () => save("dxf", cutDXF(paths, { w: s.w, h: s.h }), "application/dxf") },
        { type: "button", label: "Save G-code", icon: "play", primary: true, onClick: () => save("gcode", gcode(paths, { power: s.power, feed: s.feed, passes: Math.max(1, Math.round(s.passes)), z: s.mode === "knife" ? s.z || 1 : 0 }, "superGeometry cut layout"), "text/plain") },
      );
    }
    this.app.ui.showPanel({ title: "Laser / Cut Layout", beta: true, items, onDone: () => this.app.setTool(null) });
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    this.preview?.remove();
    this.preview = null;
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}

// ---------------------------------------------------------------- Print Orientation

/** The middle of a mesh's box. */
function bodyMiddle(positions: ArrayLike<number>): Vec3 {
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) (lo[i % 3] = Math.min(lo[i % 3], positions[i])), (hi[i % 3] = Math.max(hi[i % 3], positions[i]));
  return [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2) as Vec3;
}

export class PrintOrientTool implements Tool {
  readonly id = "printOrient";
  private lays: Lay[] = [];
  private pick = 0;
  private before = settings.value.analysis;

  constructor(
    private app: AppContext,
    private body: string,
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Print Orientation", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    const b = this.app.view.body(this.body);
    if (!b) {
      this.app.ui.toast("That body is not there", "error");
      this.app.setTool(null);
      return;
    }
    // Its biggest flat faces, each lying on the bed.
    const flats = b.faces
      .filter((f) => f.type === "PLANE")
      .sort((a, c) => c.area - a.area)
      .slice(0, 8)
      .map((f) => f.normal as Vec3);
    this.lays = bestLays(b.positions, b.indices, settings.value.overhangAngle, flats);
    this.before = settings.value.analysis;
    settings.set("analysis", "overhang");
    this.show();
  }

  private show(): void {
    const bed = settings.value.printBed;
    const l = this.lays[this.pick];
    if (!l) return;
    const fit = fitsBed(l.size, bed);
    const f1 = (v: number) => (Math.round(v * 10) / 10).toString();
    const way = (d: Vec3) => {
      const k = [0, 1, 2].find((i) => Math.abs(Math.abs(d[i]) - 1) < 1e-6);
      return k === undefined ? "a flat face" : `${d[k] > 0 ? "+" : "−"}${"XYZ"[k]}`;
    };
    this.app.ui.setHint(
      [
        `Down: ${way(l.down)}${this.pick === 0 ? " (the best way)" : ""}`,
        `Needs support under ${f1(l.overhang / 100)} cm² · on the bed ${f1(l.contact / 100)} cm²`,
        `${f1(l.size[0])} × ${f1(l.size[1])} mm, ${f1(l.size[2])} mm tall`,
        fit.fits ? `Fits the bed (${bed.join(" × ")} mm)${fit.turned ? ", turned a quarter" : ""}` : `Too big for the bed (${bed.join(" × ")} mm): split it (Split for Printing)`,
      ].join("\n"),
    );
    const setBed = (i: number, v: number) => {
      const next = [...settings.value.printBed] as [number, number, number];
      next[i] = v;
      settings.set("printBed", next);
      this.show();
    };
    this.app.ui.showPanel({
      title: "Print Orientation",
      beta: true,
      items: [
        { type: "choice", label: "Lie it", list: true, options: this.lays.map((x, i) => ({ id: String(i), label: `${i + 1}. ${way(x.down)} down · support ${f1(x.overhang / 100)} cm² · ${f1(x.size[2])} mm tall` })), value: String(this.pick), onChange: (v) => ((this.pick = Number(v)), this.show()) },
        { type: "number", label: "Bed X", value: bed[0], kind: "length", min: 1, onInput: (v) => setBed(0, v) },
        { type: "number", label: "Bed Y", value: bed[1], kind: "length", min: 1, onInput: (v) => setBed(1, v) },
        { type: "number", label: "Print height", value: bed[2], kind: "length", min: 1, onInput: (v) => setBed(2, v) },
        { type: "button", label: "Turn it this way", icon: "rotateAxis", primary: true, onClick: () => this.apply() },
      ],
      onDone: () => this.app.setTool(null),
    });
  }

  /** A Move step turning the body the way picked, standing on Z 0. */
  private apply(): void {
    const l = this.lays[this.pick];
    const b = this.app.view.body(this.body);
    if (!l || !b) return;
    if (l.angle < 1e-9) {
      this.app.ui.toast("It already lies this way");
      return;
    }
    // Turned about its middle, then dropped (or lifted) onto Z 0.
    const mid = bodyMiddle(b.positions);
    let low = Infinity;
    for (let i = 0; i < b.positions.length; i += 3) low = Math.min(low, mid[2] + rotate([b.positions[i] - mid[0], b.positions[i + 1] - mid[1], b.positions[i + 2] - mid[2]], l.axis, l.angle)[2]);
    const translate: Vec3 = [0, 0, -low];
    this.app.store.add({
      ...this.app.store.newIdentity("transform"),
      type: "transform",
      bodies: [this.body],
      copy: false,
      op: { kind: "move", translate, rotate: { origin: mid, axis: l.axis as Vec3, angle: (l.angle * 180) / Math.PI } },
    });
    this.app.setTool(null);
  }

  key(e: KeyboardEvent): boolean {
    if (e.key !== "Escape") return false;
    this.app.setTool(null);
    return true;
  }

  exit(): void {
    if (settings.value.analysis === "overhang") settings.set("analysis", this.before);
    this.app.ui.showPanel(null);
    this.app.ui.setHint(null);
  }
}
