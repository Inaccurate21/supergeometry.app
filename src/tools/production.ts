// Making things: Split for Printing (a part too big for the printer cut in two, with pins to line the halves up),
// Laser / Cut Layout (flat parts laid out on sheets, cut holes first, saved as SVG, DXF or G-code) and Print
// Orientation (which way up a part prints with least support, and whether it fits the bed).

import type { FaceRef, PrintSplitFeature, Vec3 } from "../doc/types";
import { saveFile } from "../io/save";
import { cutDXF, cutSVG, gcode, layout, pathLength, type CutPart, type V2 } from "../production/cutting";
import { millGcode, millMoves, millTime, type MillMove, type MillPart } from "../production/milling";
import { bestLays, fitsBed, rotate, type Lay } from "../production/orient";
import { tr } from "../i18n";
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
    super(app, { ...app.store.newIdentity("printSplit"), type: "printSplit", body, plane: { origin, normal, xDir: k === 0 ? [0, 1, 0] : [1, 0, 0] }, pins: 2, pinDiameter: 5, pinDepth: 8, clearance: settings.value.printPlay, pinBodies: true }, existing);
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
  /** Which material (thickness) is laid out, when the parts are of more than one: each its own sheets. */
  private material: number | null = null;
  /** A sheet size for this layout only (boards: a full board), not the laser's saved one. */
  private own: { w: number; h: number } | null = null;

  constructor(
    private app: AppContext,
    private source: { faces?: FaceRef[]; bodies?: string[]; pieces?: { step: string; body: string }; sheet?: { w: number; h: number } },
  ) {
    this.own = source.sheet ? { ...source.sheet } : null;
  }

  /** The thicknesses of the parts, the most parts first. */
  private materials(): number[] {
    const count = new Map<number, number>();
    for (const f of this.flats) {
      const t = Math.round(f.thickness * 100) / 100;
      count.set(t, (count.get(t) ?? 0) + 1);
    }
    return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || b - a);
  }

  private setup() {
    const s = settings.value.cutSetup;
    return this.own ? { ...s, ...this.own } : s;
  }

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
    const s = this.setup();
    const mats = this.materials();
    const m = mats.length > 1 ? (this.material !== null && mats.includes(this.material) ? this.material : mats[0]) : null;
    const parts: CutPart[] = this.flats.flatMap((f, i) => (m === null || Math.round(f.thickness * 100) / 100 === m ? [{ id: `${f.id}#${i}`, name: this.name(f.id), loops: f.loops }] : []));
    return layout(parts, s, this.copies);
  }

  private show(): void {
    const s = this.setup();
    const set = (k: keyof typeof s, v: number | string) => {
      if (this.own && (k === "w" || k === "h")) this.own = { ...this.own, [k]: Number(v) };
      else settings.set("cutSetup", { ...settings.value.cutSetup, [k]: v });
      this.show();
    };
    const r = this.flats.length ? this.result() : null;
    if (r && this.sheet >= r.sheets.length) this.sheet = 0;
    const paths = r?.sheets[this.sheet] ?? [];
    const lenOf = pathLength(paths);
    const minutes = s.feed > 0 ? ((lenOf.cut * Math.max(1, s.passes) + lenOf.travel / 5) / s.feed) : 0;
    const mats = this.materials();
    const thick = mats.length > 1 ? [this.material !== null && mats.includes(this.material) ? this.material : mats[0]] : mats;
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
      // (What it comes to, kept in sight: the hint that said it is hidden while the guide shows. A line a note: each
      // translated on its own - all in one, none was.)
      ...lines.split("\n").map((text): PanelItem => ({ type: "note", text })),
      ...(mats.length > 1
        ? [{ type: "choice" as const, label: "Material (each its own sheets)", options: mats.map((t) => ({ id: String(t), label: `${t} mm` })), value: String(thick[0]), onChange: (v: string) => ((this.material = Number(v)), (this.sheet = 0), this.show()) }]
        : []),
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

// ---------------------------------------------------------------- Mill 2.5D

/**
 * Mill 2.5D: a part of flat steps milled from the top - its pockets cleared and finished, its outline cut round -
 * the paths seen from above and saved as G-code. The part as it lies: Z up, its top the stock's top.
 */
export class MillTool implements Tool {
  readonly id = "mill";
  private part: (MillPart & { other: number }) | null = null;
  private preview: HTMLDivElement | null = null;
  private error = "";

  constructor(
    private app: AppContext,
    private body: string,
  ) {}

  enter(): void {
    this.app.ui.setTools([{ id: "exit", label: "Close Mill 2.5D", icon: "exit", shortcut: "Esc", run: () => this.app.setTool(null) }]);
    this.preview = document.createElement("div");
    this.preview.className = "cut-preview";
    document.body.append(this.preview);
    this.show();
    void this.load();
  }

  private async load(): Promise<void> {
    if (!this.body) {
      this.error = "Tap the part to mill first";
      return this.show();
    }
    try {
      this.part = await this.app.kernel.query<MillPart & { other: number }>([...this.app.store.features], "millPart", { body: this.body });
      this.error = "";
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err);
    }
    this.show();
  }

  /** The paths from above: clearing thin, the walls' finishing passes and the outline bolder. */
  private svg(moves: MillMove[]): string {
    const part = this.part!;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const l of [...part.outline, ...moves.map((m) => m.pts)]) for (const [x, y] of l) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
    if (!Number.isFinite(x0)) return "";
    const pad = settings.value.millSetup.tool;
    const vb = `${x0 - pad} ${-(y1 + pad)} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`;
    const pathOf = (pts: V2[]) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)},${(-p[1]).toFixed(2)}`).join("");
    const seen = new Set<string>();
    const lines: string[] = [];
    for (const m of moves) {
      // (Each run once, whatever the depth: seen from above they lie on one another.)
      const key = `${m.kind}:${m.pts.length}:${m.pts[0][0].toFixed(2)},${m.pts[0][1].toFixed(2)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push(`<path class="mill-${m.kind}" d="${pathOf(m.pts)}"/>`);
    }
    const shape = part.outline.map((l) => `<path class="mill-part" d="${pathOf([...l, l[0]])}"/>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">${shape}${lines.join("")}</svg>`;
  }

  private show(): void {
    const s = settings.value.millSetup;
    const set = (k: keyof typeof s, v: number | boolean) => (settings.set("millSetup", { ...settings.value.millSetup, [k]: v }), this.show());
    const plan = this.part ? millMoves(this.part, s) : null;
    const moves = plan?.moves ?? [];
    const t = millTime(moves, s);
    const part = this.part;
    const summary =
      this.error ||
        (!part
          ? "Reading the part…"
          : [
              `${part.floors.length} pocket floor${part.floors.length === 1 ? "" : "s"} · ${+(part.top - part.bottom).toFixed(2)} mm of stock · ${moves.length} passes`,
              `Cut ${(t.cut / 1000).toFixed(2)} m · about ${Math.max(1, Math.round(t.minutes))} min`,
              plan?.skipped ? `${plan.skipped} pocket${plan.skipped === 1 ? " is" : "s are"} too narrow for a Ø${s.tool} tool: left out` : "",
              part.other ? `${part.other} face${part.other === 1 ? " leans or is" : "s lean or are"} curved: not 2.5D - milled only as far as the flat steps go` : "",
              "Z up, the part's top is Z 0 of the G-code; X, Y as modelled.",
            ]
              .filter(Boolean)
              .join("\n"));
    this.app.ui.setHint(summary);
    if (this.preview) this.preview.innerHTML = part && moves.length ? this.svg(moves) : "";
    const num = (label: string, k: "tool" | "stepDown" | "feed" | "plunge" | "rpm" | "safe", kind: "length" | "number", min = 0): PanelItem => ({ type: "number", label, value: s[k], kind, min, onInput: (v: number) => v > 0 && set(k, v) });
    const items: PanelItem[] = [
      // (What it comes to, kept in sight: the hint that said it is hidden while the guide shows.)
      { type: "note", text: summary },
      num("Tool Ø", "tool", "length", 0.1),
      num("Step down", "stepDown", "length", 0.05),
      { type: "number", label: "Step over %", value: Math.round(s.stepOver * 100), kind: "int", min: 5, onInput: (v) => v >= 5 && v <= 95 && set("stepOver", v / 100) },
      num("Feed (mm/min)", "feed", "number", 1),
      num("Plunge (mm/min)", "plunge", "number", 1),
      num("Spindle (rpm)", "rpm", "number", 1),
      num("Clear height", "safe", "length", 0.5),
      { type: "toggle", label: "Cut the outline", value: s.outline, onChange: (v) => set("outline", v) },
    ];
    if (part && moves.length)
      items.push({ type: "button", label: "Save G-code", icon: "play", primary: true, onClick: () => saveFile(new Blob([millGcode(moves, part, s, `superGeometry mill: ${this.app.view.body(this.body)?.name ?? "part"}`)], { type: "text/plain" }), "mill.gcode") });
    this.app.ui.showPanel({ title: "Mill 2.5D", beta: true, items, onDone: () => this.app.setTool(null) });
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
    const said = [
        // (Said in two parts: "Down: {0}{1}" with nothing between the two could not be matched to its Polish.)
        `${tr("Down:")} ${tr(way(l.down))}${this.pick === 0 ? ` ${tr(" (the best way)").trim()}` : ""}`,
        `Needs support under ${f1(l.overhang / 100)} cm² · on the bed ${f1(l.contact / 100)} cm²`,
        `${f1(l.size[0])} × ${f1(l.size[1])} mm, ${f1(l.size[2])} mm tall`,
        fit.fits ? `Fits the bed (${bed.join(" × ")} mm)${fit.turned ? ", turned a quarter" : ""}` : `Too big for the bed (${bed.join(" × ")} mm): split it (Split for Printing)`,
      ];
    this.app.ui.setHint(said.join("\n"));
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
        // (What it comes to, a line a note, kept in sight: the hint line shows only warnings now.)
        ...said.map((text): PanelItem => ({ type: "note", text })),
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
