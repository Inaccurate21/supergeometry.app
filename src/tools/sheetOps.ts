// Sheet metal and frame tools: Flange (doc FlangeFeature; Hem is a flange bent right back) and Flat Pattern - the sheet laid
// flat with its bend lines and bend table, saved as DXF or put in a sketch.

import type { EdgeRef, FlangeFeature, FrameFeature, MoldFeature, PathRef, SketchFeature, Vec2, Vec3 } from "../doc/types";
import { bendRows, flatEntities, flatToDXF } from "../io/flatDxf";
import { saveFile } from "../io/save";
import type { FlatPattern } from "../kernel/sheetMetal";
import { bendNumbers, bendTableCSV, SHEET_RULES, type BendRow } from "../kernel/sheetPlus";
import type { CutRow } from "../kernel/frame";
import { uid } from "../sketch/edit";
import { arrangement } from "../sketch/regions";
import { flatSlab, refold, sliceForBends } from "../production/refold";
import { copeDXF, copeTemplate } from "../kernel/frame";
import { exactSolidOf, toBase64 } from "./bodies16";
import { tr } from "../i18n";
import { stlOf } from "../io/decimate";
import type { Feature } from "../doc/types";
import type { PanelItem } from "../ui/ui";
import { FeatureOp } from "./featureOp";
import { curvesSlot, planeSlot } from "./slots";
import { edgeRefOf, type AppContext, type Sel } from "./tool";

/** What the last flange was made with (the next starts the same). */
let last: Partial<FlangeFeature> = {};

export class FlangeOp extends FeatureOp<FlangeFeature> {
  readonly id = "flange";
  private picked: Sel[] = [];

  constructor(app: AppContext, edges: EdgeRef[], hem = false, existing?: FlangeFeature) {
    const start: FlangeFeature = {
      ...app.store.newIdentity("flange"),
      type: "flange",
      edges,
      angle: 90,
      length: 20,
      radius: 1,
      kFactor: 0.44,
      ...last,
      ...(hem ? { angle: 180, length: 10, radius: 0.5 } : {}),
    } as FlangeFeature;
    if (hem) start.name = start.name.replace(/^Flange/, "Hem");
    super(app, start, existing);
    const f = this.feature;
    this.slots = [
      {
        label: "Edges",
        multi: true,
        describe: () => (f.edges.length ? `${f.edges.length} edge${f.edges.length > 1 ? "s" : ""}` : "Tap the sheet's edges"),
        filled: () => f.edges.length > 0,
        pick: { profiles: false, planes: false, axes: false },
        shows: () => this.picked,
        accept: (hit) => {
          if (hit.kind !== "edge") return false;
          const ref = edgeRefOf(app, hit);
          if (!ref) return false;
          const at = f.edges.findIndex((e) => Math.hypot(e.mid[0] - ref.mid[0], e.mid[1] - ref.mid[1], e.mid[2] - ref.mid[2]) < 1e-6);
          if (at >= 0) {
            f.edges = f.edges.filter((_, i) => i !== at);
            this.picked = this.picked.filter((s) => !(s.kind === "edge" && s.body === hit.body && s.edge === hit.edge));
          } else {
            f.edges = [...f.edges, ref];
            this.picked.push({ kind: "edge", body: hit.body, edge: hit.edge });
          }
          return true;
        },
      },
    ];
    this.active = f.edges.length ? -1 : 0;
  }

  protected hint(): string {
    return "Tap a sheet's edges: each gets a flange bent off it (180°: a hem folded back). The bend's inside radius, then the straight length past it.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const keep = () => (last = { angle: f.angle, length: f.length, radius: f.radius, kFactor: f.kFactor, inset: f.inset, relief: f.relief });
    const on = (v: number) => (keep(), this.update(), void v);
    const rule = SHEET_RULES.find((x) => Math.abs(x.radius - f.radius) < 1e-9 && Math.abs(x.k - (f.kFactor ?? 0.44)) < 1e-9);
    return [
      {
        type: "choice",
        label: "Material rule",
        list: true,
        options: [...SHEET_RULES.map((x) => ({ id: x.name, label: `${x.name} (R${x.radius}, K ${x.k})` })), { id: "", label: "Own" }],
        value: rule?.name ?? "",
        onChange: (id) => {
          const x = SHEET_RULES.find((y) => y.name === id);
          if (x) {
            f.radius = x.radius;
            f.kFactor = x.k;
            keep();
          }
          this.render();
          this.update();
        },
      },
      this.num("Length (past the bend)", "length", "length", { min: 0, onInput: on }),
      this.num("Angle", "angle", "angle", { onInput: on }),
      this.num("Bend radius (inside)", "radius", "length", { min: 0.01, onInput: on }),
      {
        type: "choice",
        label: "Bend",
        options: [
          { id: "up", label: "Up" },
          { id: "down", label: "Down" },
        ],
        value: f.flip ? "down" : "up",
        onChange: (id) => ((f.flip = id === "down" || undefined), this.render(), this.update()),
      },
      this.num("Shorter at each end", "inset", "length", { min: 0, onInput: on }),
      ...(f.edges.length > 1 && Math.abs(f.angle - 90) < 1e-9 && !((f.inset ?? 0) > 0)
        ? [
            {
              type: "choice",
              label: "Corners",
              options: [
                { id: "open", label: "Left open" },
                { id: "closed", label: "Closed up" },
              ],
              value: f.corner ?? "open",
              onChange: (id: string) => ((f.corner = id === "closed" ? "closed" : undefined), (f.cornerGap = id === "closed" ? (f.cornerGap ?? 0.2) : undefined), this.render(), this.update()),
            } as PanelItem,
            ...(f.corner === "closed" ? [this.num("Corner gap", "cornerGap", "length", { min: 0, onInput: on })] : []),
          ]
        : []),
      this.num("Relief width", "relief", "length", { min: 0, onInput: on }),
      this.num("K-factor", "kFactor", "number", { min: 0, onInput: on }),
    ];
  }

  protected ready(): boolean {
    const f = this.feature;
    return f.edges.length > 0 && f.radius > 0 && f.angle > 0 && f.angle <= 180;
  }
}

/** The flat pattern of a sheet body: shown with its bends, then saved as DXF or laid in a sketch. */
export async function flatPatternOf(app: AppContext, body: string, k?: number): Promise<void> {
  let flat: FlatPattern;
  try {
    flat = await app.kernel.query<FlatPattern>([...app.store.features], "flat", { body, ...(k !== undefined ? { k } : {}) });
  } catch (err) {
    return app.ui.toast(`No flat pattern: ${err instanceof Error ? err.message : String(err)}`, "error");
  }
  const r = (v: number) => (Math.round(v * 100) / 100).toString();
  const name = app.view.body(body)?.name ?? app.store.doc.name;
  const choice = await app.ui.ask(
    "Flat Pattern",
    `${r(flat.size[0])} × ${r(flat.size[1])} mm, thickness ${r(flat.thickness)}, K-factor ${r(flat.k)}, ${flat.bends.length} bend(s).`,
    [
      { id: "dxf", label: "Save DXF", primary: true },
      { id: "sketch", label: "To Sketch" },
      ...(flat.bends.length ? [{ id: "refold", label: "Refold" }] : []),
      ...(flat.bends.length ? [{ id: "csv", label: "Bend Table (CSV)" }] : []),
      { id: "k", label: "K-factor…" },
      { id: "close", label: "Close" },
    ],
    preview(flat),
  );
  if (choice === "dxf") saveFile(new Blob([flatToDXF(flat, name)], { type: "application/dxf" }), `${name} - flat.dxf`);
  else if (choice === "csv") saveFile(new Blob([bendTableCSV(bendTable(flat), flat.thickness, flat.k)], { type: "text/csv" }), `${name} - bends.csv`);
  else if (choice === "sketch") {
    // Beside everything there is (to its right on the ground plane).
    let right = 0;
    for (const b of app.view.bodyList) for (let i = 0; i < b.positions.length; i += 3) right = Math.max(right, b.positions[i]);
    const at: Vec2 = [Math.ceil(right + 10), 0];
    const { outline, bends } = flatEntities(flat, uid, at);
    const sk: SketchFeature = { ...app.store.newIdentity("sketch"), type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: [...outline, ...bends] };
    sk.name = `${name} flat`;
    sk.flatOf = { thickness: flat.thickness, k: flat.k, bends: flat.bends.map((b) => ({ a: [b.a[0] + at[0], b.a[1] + at[1]], b: [b.b[0] + at[0], b.b[1] + at[1]], angle: b.angle, up: b.up, allowance: b.allowance })) };
    app.store.add(sk);
    app.ui.toast("The flat pattern is a sketch (bend lines as construction lines): cut in it, then Refold bends it up again");
  } else if (choice === "refold") {
    // Beside everything, as for the sketch.
    let right = 0;
    for (const b of app.view.bodyList) for (let i = 0; i < b.positions.length; i += 3) right = Math.max(right, b.positions[i]);
    const dx = Math.ceil(right + 10);
    const [outer, ...holes] = [...flat.loops].sort((a, b) => Math.abs(loopArea(b)) - Math.abs(loopArea(a)));
    const shift = (l: Vec2[]) => l.map((p): Vec2 => [p[0] + dx, p[1]]);
    void refoldInto(app, shift(outer), holes.map(shift), { thickness: flat.thickness, k: flat.k, bends: flat.bends.map((b) => ({ ...b, a: [b.a[0] + dx, b.a[1]] as Vec2, b: [b.b[0] + dx, b.b[1]] as Vec2 })) }, `${name} refolded`);
  } else if (choice === "k") {
    const got = await app.ui.dialog("K-factor", [{ key: "k", label: "K-factor (0 to 0.5)", value: String(flat.k) }], "Where the line through the sheet that keeps its length lies: 0.33 for soft, 0.44 most steel, 0.5 the middle.");
    const v = got ? Number(got.k.replace(",", ".")) : NaN;
    if (got && !(v >= 0 && v <= 1)) app.ui.toast("The K-factor goes from 0 to 1", "error");
    if (v >= 0 && v <= 1) return flatPatternOf(app, body, v);
  }
}

/** The bend table of a flat pattern: each bend's angle, radius, length, allowance and deduction. */
export function bendTable(flat: FlatPattern): BendRow[] {
  return flat.bends.map((b, i) => ({ n: i + 1, angle: b.angle, radius: b.radius, length: Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), up: b.up, ...bendNumbers(b.angle, b.radius, flat.thickness, flat.k) }));
}

/** Recognise Sheet: is the body one sheet of one thickness with bends - and what are they (then laid flat). */
export async function recognizeSheet(app: AppContext, body: string): Promise<void> {
  let flat: FlatPattern;
  try {
    flat = await app.kernel.query<FlatPattern>([...app.store.features], "flat", { body });
  } catch (err) {
    return void app.ui.ask("Recognise Sheet", `Not a sheet: ${err instanceof Error ? err.message : String(err)}`, [{ id: "close", label: "Close", primary: true }]);
  }
  const r = (v: number) => (Math.round(v * 100) / 100).toString();
  const radii = [...new Set(flat.bends.map((b) => r(b.radius)))];
  const text = `A sheet ${r(flat.thickness)} mm thick, ${flat.bends.length} bend(s)${radii.length ? `, inside radius ${radii.join(", ")} mm` : ""}; flat ${r(flat.size[0])} × ${r(flat.size[1])} mm.`;
  const choice = await app.ui.ask("Recognise Sheet", text, [
    { id: "flat", label: "Flat Pattern", primary: true },
    ...(flat.bends.length ? [{ id: "csv", label: "Bend Table (CSV)" }] : []),
    { id: "close", label: "Close" },
  ]);
  const name = app.view.body(body)?.name ?? app.store.doc.name;
  if (choice === "flat") return flatPatternOf(app, body);
  if (choice === "csv") saveFile(new Blob([bendTableCSV(bendTable(flat), flat.thickness, flat.k)], { type: "text/csv" }), `${name} - bends.csv`);
}

/** A drawing of the flat with its bend lines, and the bend table under it. */
function preview(flat: FlatPattern): HTMLElement {
  const box = document.createElement("div");
  box.className = "flat-preview";
  const [w, h] = flat.size;
  const pad = Math.max(w, h) * 0.04;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", `${-pad} ${-h - pad} ${w + 2 * pad} ${h + 2 * pad}`);
  svg.setAttribute("style", "width:100%;max-height:40vh;background:var(--panel-bg, transparent)");
  const stroke = Math.max(w, h) / 300;
  const path = (d: string, color: string, dash = false) => {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", color);
    p.setAttribute("stroke-width", String(stroke));
    if (dash) p.setAttribute("stroke-dasharray", `${stroke * 6} ${stroke * 3}`);
    svg.appendChild(p);
  };
  // (y up, as in the sketch.)
  for (const l of flat.loops) path(`M${l.map((p) => `${p[0]},${-p[1]}`).join("L")}Z`, "currentColor");
  for (const b of flat.bends) path(`M${b.a[0]},${-b.a[1]}L${b.b[0]},${-b.b[1]}`, b.up ? "#e5484d" : "#3e8ef7", true);
  box.appendChild(svg);
  if (flat.bends.length) {
    const table = document.createElement("table");
    table.style.cssText = "width:100%;border-collapse:collapse;font-size:12px;margin-top:6px";
    const row = (cells: string[], head = false) => {
      const tr = document.createElement("tr");
      for (const c of cells) {
        const td = document.createElement(head ? "th" : "td");
        td.textContent = c;
        td.style.cssText = "text-align:left;padding:2px 6px";
        tr.appendChild(td);
      }
      table.appendChild(tr);
    };
    row(["#", "Direction", "Angle", "Inside R", "Allowance"], true);
    for (const r of bendRows(flat)) row([r[0], r[1] === "UP" ? "Up" : "Down", r[2], r[3], r[4]]);
    box.appendChild(table);
  }
  return box;
}

/** What the last frame was made with (the next starts the same). */
let lastFrame: Pick<FrameFeature, "profile" | "corner"> = { profile: { shape: "square", w: 20, h: 20, t: 2 }, corner: "mitre" };

const SHAPES: { id: FrameFeature["profile"]["shape"]; label: string }[] = [
  { id: "square", label: "Square tube" },
  { id: "rect", label: "Rectangular tube" },
  { id: "round", label: "Round tube" },
  { id: "flat", label: "Flat bar" },
  { id: "angle", label: "Angle iron" },
  { id: "channel", label: "Channel" },
  { id: "ibeam", label: "I-beam" },
];

/** A frame (doc FrameFeature): straight lines of one sketch tapped, the profile chosen, corners mitred or butted. */
export class FrameOp extends FeatureOp<FrameFeature> {
  readonly id = "frame";

  constructor(app: AppContext, start: PathRef | null, existing?: FrameFeature) {
    const s = start?.kind === "sketch" ? start : null;
    super(app, { ...app.store.newIdentity("frame"), type: "frame", sketch: s?.sketch ?? "", lines: s?.entities ?? [], profile: { ...lastFrame.profile }, corner: lastFrame.corner }, existing);
    const f = this.feature;
    this.slots = [
      curvesSlot(
        app,
        "Lines",
        () => (f.sketch ? [{ kind: "sketch", sketch: f.sketch, entities: f.lines }] : []),
        (paths) => {
          // (Lines of one sketch: the last one tapped.)
          const p = [...paths].reverse().find((x) => x.kind === "sketch") as Extract<PathRef, { kind: "sketch" }> | undefined;
          // (An edge of a body tapped: said, as Rib says it - it was taken without a word and nothing came of it.)
          if (!p && paths.length) app.ui.toast("A frame is made from lines of a sketch: draw them first, then tap them");
          f.sketch = p?.sketch ?? "";
          f.lines = p?.entities ?? [];
        },
      ),
    ];
    this.active = f.lines.length ? -1 : 0;
  }

  protected hint(): string {
    return "Tap straight lines of a sketch (lines, polylines, rectangles): a profile runs along each, cut to fit where they meet. Cut List counts the pieces.";
  }

  protected items(): PanelItem[] {
    const f = this.feature;
    const keep = () => (lastFrame = { profile: { ...f.profile }, corner: f.corner });
    const on = () => (keep(), this.update());
    const p = f.profile;
    const items: PanelItem[] = [
      { type: "choice", label: "Profile", options: SHAPES, value: p.shape, onChange: (id) => ((p.shape = id as typeof p.shape), keep(), this.render(), this.update()) },
      this.num(p.shape === "round" ? "Diameter" : "Width", "profile.w", "length", { min: 0.01, onInput: on }),
    ];
    if (p.shape !== "round" && p.shape !== "square") items.push(this.num("Height", "profile.h", "length", { min: 0.01, onInput: on }));
    if (p.shape !== "flat") items.push(this.num(p.shape === "square" || p.shape === "rect" || p.shape === "round" ? "Wall (0: solid)" : "Wall", "profile.t", "length", { min: 0, onInput: on }));
    items.push({
      type: "choice",
      label: "Corners",
      options: [
        { id: "mitre", label: "Mitre" },
        { id: "butt", label: "Butt" },
        { id: "none", label: "None" },
      ],
      value: f.corner,
      onChange: (id) => ((f.corner = id as FrameFeature["corner"]), keep(), this.render(), this.update()),
    });
    items.push({
      type: "choice",
      label: "Open ends",
      options: [
        { id: "open", label: "Open" },
        { id: "cap", label: "End cap" },
        { id: "plate", label: "Mounting plate" },
      ],
      value: f.ends ?? "open",
      onChange: (id) => ((f.ends = id === "open" ? undefined : (id as "cap" | "plate")), f.ends && f.endThick === undefined && (f.endThick = f.ends === "cap" ? 3 : 6), this.render(), this.update()),
    });
    if (f.ends) items.push(this.num(f.ends === "cap" ? "Cap thickness" : "Plate thickness", "endThick", "length", { min: 0.1, onInput: on }));
    if (f.ends === "plate") {
      if (f.plateMargin === undefined) f.plateMargin = 15;
      if (f.plateHole === undefined) f.plateHole = 9;
      items.push(this.num("Plate past the profile", "plateMargin", "length", { min: 1, onInput: on }), this.num("Plate holes Ø (0: none)", "plateHole", "length", { min: 0, onInput: on }));
    }
    return items;
  }

  protected ready(): boolean {
    return !!this.feature.sketch && this.feature.lines.length > 0;
  }
}

/** The frames' cut list: shown, then saved as CSV. */
export async function cutListOf(app: AppContext): Promise<void> {
  let rows: CutRow[];
  try {
    rows = await app.kernel.query<CutRow[]>([...app.store.features], "cutList", {});
  } catch (err) {
    return app.ui.toast(`No cut list: ${err instanceof Error ? err.message : String(err)}`, "error");
  }
  if (!rows.length) return app.ui.toast("There is no frame to list (Create, Frame)");
  const r = (v: number) => (Math.round(v * 10) / 10).toString();
  const total = rows.reduce((s, x) => s + x.length * x.qty, 0);
  const table = document.createElement("table");
  table.style.cssText = "width:100%;border-collapse:collapse;font-size:12px";
  const row = (cells: string[], head = false) => {
    const tr = document.createElement("tr");
    for (const c of cells) {
      const td = document.createElement(head ? "th" : "td");
      td.textContent = c;
      td.style.cssText = "text-align:left;padding:2px 6px";
      tr.appendChild(td);
    }
    table.appendChild(tr);
  };
  row(["Qty", "Profile", "Length", "End cuts"], true);
  for (const x of rows) row([String(x.qty), x.profile, r(x.length), x.ends.map((a) => `${r(a)}°`).join(" / ")]);
  const choice = await app.ui.ask("Cut List", `${rows.reduce((s, x) => s + x.qty, 0)} pieces, ${r(total)} mm in all.`, [
    { id: "csv", label: "Save CSV", primary: true },
    { id: "close", label: "Close" },
  ], table);
  if (choice === "csv") {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const csv = ["Qty,Profile,Length (mm),End cut 1 (deg),End cut 2 (deg)", ...rows.map((x) => [x.qty, q(x.profile), r(x.length), r(x.ends[0]), r(x.ends[1])].join(","))].join("\n");
    saveFile(new Blob([csv + "\n"], { type: "text/csv" }), `${app.store.doc.name} - cut list.csv`);
  }
}

/**
 * A mould (doc MoldFeature) for a body: the parting plane tapped (to start: level through the part's middle), the
 * wall round it, the shrinkage, a sprue and pins.
 */
export class MoldOp extends FeatureOp<MoldFeature> {
  readonly id = "mold";

  constructor(app: AppContext, body: string, existing?: MoldFeature) {
    // Level through the middle of the part.
    const b = app.view.body(body);
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let i = 2; b && i < b.positions.length; i += 3) (z0 = Math.min(z0, b.positions[i])), (z1 = Math.max(z1, b.positions[i]));
    const mid = Number.isFinite(z0) ? (z0 + z1) / 2 : 0;
    super(app, { ...app.store.newIdentity("mold"), type: "mold", body, plane: { origin: [0, 0, mid], normal: [0, 0, 1] }, margin: 10, shrink: 0, sprue: 0, pins: 0 }, existing);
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
      planeSlot(app, "Parting plane", () => ({ origin: f.plane.origin, normal: f.plane.normal, xDir: [1, 0, 0] }), (p) => (f.plane = { origin: p.origin, normal: p.normal })),
    ];
    this.active = f.body ? -1 : 0;
  }

  protected hint(): string {
    return "A block round the part, the part taken out of it, split on the parting plane into two halves (the cavity is the half the plane faces). Shrinkage grows the hollow for what the material loses as it sets.";
  }

  protected items(): PanelItem[] {
    return [
      this.num("Wall round the part", "margin", "length", { min: 0.1 }),
      this.num("Shrinkage %", "shrink", "number"),
      this.num("Sprue (0: none)", "sprue", "length", { min: 0 }),
      this.num("Pins (0: none)", "pins", "length", { min: 0 }),
      { type: "button", label: "Swap the halves", icon: "flip", onClick: () => ((this.feature.plane = { ...this.feature.plane, normal: this.feature.plane.normal.map((v) => -v) as Vec3 }), this.update()) },
    ];
  }

  protected ready(): boolean {
    return !!this.feature.body && this.feature.margin > 0;
  }
}

const loopArea = (l: Vec2[]) => l.reduce((s, p, i) => s + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2;

/**
 * A flat (outline, holes, bends) made a slab, bent up and put in as a new body: an exact solid (flat parts planes, each
 * bend true cylinders), or - when that does not come out - the bent mesh, said so.
 */
export async function refoldInto(app: AppContext, outer: Vec2[], holes: Vec2[][], f: NonNullable<SketchFeature["flatOf"]>, label: string): Promise<boolean> {
  if (outer.length < 3) return (app.ui.toast("No closed outline to refold", "error"), false);
  const slab = flatSlab(outer, holes, f.thickness);
  let L = 0;
  for (const b of f.bends) L = Math.max(L, b.allowance);
  // (Cut along lines parallel to each bend: every triangle wholly flat or wholly on one row of the bend.)
  const fine = sliceForBends(slab, f.bends, Math.max(0.2, L / 16));
  const bent = refold(fine, f.bends, f.thickness, f.k);
  let why = "";
  try {
    const got = await exactSolidOf(app, bent, "Refold");
    if (got !== "open") {
      const imp = app.store.newIdentity("import");
      app.store.commit((d) => {
        d.features.push({ ...imp, type: "import", format: "brep", fileName: label, data: toBase64(new TextEncoder().encode(got.brep)), apart: true } as unknown as Feature);
      });
      app.ui.toast(`Refolded: ${f.bends.length} bend(s), as an exact solid (${got.kinds})`);
      return true;
    }
    why = tr("it did not come out as a closed solid of true faces");
  } catch (err) {
    why = (err as Error).message;
  }
  const imp = app.store.newIdentity("import");
  app.store.commit((d) => {
    d.features.push({ ...imp, type: "import", format: "stl", fileName: label, data: toBase64(stlOf([bent])) } as unknown as Feature);
  });
  app.ui.toast(`Refolded: ${f.bends.length} bend(s), as a mesh of ${bent.indices.length / 3} triangles (${why})`, "error");
  return true;
}

/** Refold a flat sketch (made by Flat Pattern › To Sketch, then cut in): its biggest closed shape, with its holes. */
export function refoldSketch(app: AppContext, id: string): void {
  const sk = app.store.features.find((x) => x.id === id) as SketchFeature | undefined;
  if (!sk || sk.type !== "sketch" || !sk.flatOf) return void app.ui.toast("Tap a flat pattern made a sketch (Flat Pattern › To Sketch)", "error");
  const regions = arrangement(sk.entities.filter((e) => !(e as { construction?: boolean }).construction)).regions;
  if (!regions.length) return void app.ui.toast("No closed outline to refold", "error");
  const r = regions.reduce((a, b) => (Math.abs(loopArea(b.outer.poly)) > Math.abs(loopArea(a.outer.poly)) ? b : a));
  const o = sk.plane.origin;
  // (Drawn on the ground plane: the sketch's own coordinates are the world's, moved by its origin.)
  const mv = (l: Vec2[]) => l.map((p): Vec2 => [p[0] + o[0], p[1] + o[1]]);
  void refoldInto(app, mv(r.outer.poly), r.holes.map((h) => mv(h.poly)), { ...sk.flatOf, bends: sk.flatOf.bends.map((b) => ({ ...b, a: mv([b.a])[0], b: mv([b.b])[0] })) }, `${sk.name ?? "Sketch"} refolded`);
}

/** Pipe cope template: a round tube cut to sit on another - the curve to wrap round it, as a DXF (and a sketch). */
export async function copeTemplateOf(app: AppContext): Promise<void> {
  const v = await app.ui.dialog(
    "Tube Cope Template",
    [
      { key: "d", label: "Tube Ø (outside)", value: "25" },
      { key: "D", label: "Tube it meets Ø (outside)", value: "40" },
      { key: "a", label: "Angle between them (°)", value: "90" },
    ],
    "Print the template at 100%, wrap it round the tube and cut along the curve.",
  );
  if (!v) return;
  const num = (x: string) => Number(String(x).replace(",", "."));
  const [d, D, a] = [num(v.d), num(v.D), num(v.a)];
  let pts: Vec2[];
  try {
    pts = copeTemplate(d / 2, D / 2, a);
  } catch (err) {
    return void app.ui.toast((err as Error).message, "error");
  }
  const depth = Math.max(...pts.map((p) => p[1]));
  saveFile(new Blob([copeDXF(pts, d / 2, D / 2, a)], { type: "application/dxf" }), `cope ${d} on ${D} at ${a}.dxf`);
  // And as a sketch, beside everything, to dimension or print with a drawing.
  let right = 0;
  for (const b of app.view.bodyList) for (let i = 0; i < b.positions.length; i += 3) right = Math.max(right, b.positions[i]);
  const at: Vec2 = [Math.ceil(right + 10), 0];
  const ents = pts.slice(1).map((q, i) => ({ id: uid(), kind: "line", a: [pts[i][0] + at[0], pts[i][1] + at[1]], b: [q[0] + at[0], q[1] + at[1]] }) as unknown as SketchFeature["entities"][number]);
  const sk: SketchFeature = { ...app.store.newIdentity("sketch"), type: "sketch", plane: { origin: [0, 0, 0], xDir: [1, 0, 0], normal: [0, 0, 1] }, entities: ents };
  sk.name = `Cope ${d} on ${D}`;
  app.store.add(sk);
  app.ui.toast(`Cope template: ${Math.round(Math.PI * d * 10) / 10} mm round, ${Math.round(depth * 10) / 10} mm deep (saved as DXF, and a sketch)`);
}
